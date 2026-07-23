const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { user } = require("../database/mongodb.js");
const { client: redisClient } = require("../../../../packages/shared/redisClient");
const { getClientKey } = require("../middleware/rateLimiter.middleware");
const dotenv = require("dotenv");
const CircuitBreaker = require('opossum');

let currentDir = __dirname;
let envPath = null;
while (currentDir) {
    const potentialPath = path.join(currentDir, ".env");
    if (fs.existsSync(potentialPath)) {
        envPath = potentialPath;
        break;
    }
    const parentDir = path.dirname(currentDir);
    if (parentDir === currentDir) {
        break;
    }
    currentDir = parentDir;
}

if (envPath) {
    dotenv.config({ path: envPath });
} else {
    dotenv.config();
}

// Category lists mapping prompt types to different providers
const deepseek = [
    "code",
    "debug",
    "explain",
    "write",
    "analyze",
    "plan",
    "brainstorm",
    "learn",
    "teach",
    "review",
    "email"
];

const gemma = [
    "research",
    "search",
    "calculate",
    "quiz",
    "resume",
    "health",
    "math",
    "science",
    "history",
    "help"
];

const gemini = [
    "summarize",
    "translate",
    "travel",
    "recipe",
    "fitness",
    "other"
];

const groq = [
    "chat"
];

const openrouter = [
    "fallback_for_all"
];

// ─── Provider Error Detection ─────────────────────────────────────────────────
// HTTP statuses that mean rate-limited, out of quota, or not subscribed.
const PROVIDER_ERROR_STATUSES = new Set([429, 402, 403, 503, 529]);
// Google returns HTTP 200 with these error codes when quota is exhausted.
const GOOGLE_QUOTA_CODES = new Set(["RESOURCE_EXHAUSTED", "QUOTA_EXCEEDED"]);

/**
 * Throws a descriptive, typed error when a provider signals a rate-limit,
 * quota, subscription, or server-overload problem. Throwing causes opossum
 * to count the call as a failure and eventually open the circuit.
 * @param {string} providerName
 * @param {Response} response
 * @param {object} data
 */
function throwIfProviderError(providerName, response, data) {
    // Standard HTTP error statuses
    if (PROVIDER_ERROR_STATUSES.has(response.status)) {
        const msg = data?.error?.message || data?.message || `HTTP ${response.status}`;
        const err = new Error(`[${providerName}] ${msg}`);
        err.status = response.status;
        err.isProviderError = true;
        throw err;
    }
    // Google quota: HTTP 200 but error body contains RESOURCE_EXHAUSTED / QUOTA_EXCEEDED
    const googleErrStatus = data?.error?.status || "";
    if (GOOGLE_QUOTA_CODES.has(googleErrStatus)) {
        const msg = data.error.message || "Quota exceeded";
        const err = new Error(`[${providerName}] ${msg}`);
        err.status = 429;
        err.isProviderError = true;
        throw err;
    }
    // OpenAI-compatible: error object present in response body
    if (data?.error && !data?.choices) {
        const msg = data.error.message || JSON.stringify(data.error);
        const err = new Error(`[${providerName}] ${msg}`);
        err.status = response.status || 500;
        err.isProviderError = true;
        throw err;
    }
}

// ─── API Request Functions ────────────────────────────────────────────────────

/**
 * Classifies the user message into a prompt category using Groq.
 * @param {string} message
 * @returns {{ response: Response, data: object }}
 */
async function classifyPrompt(message) {
    const response = await fetch(`https://api.groq.com/openai/v1/chat/completions`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${process.env.GROQ}`,
        },
        body: JSON.stringify({
            model: "llama-3.3-70b-versatile",
            messages: [
                {
                    role: "system",
                    content: `You are a query classification system. Classify the user's request into exactly one of the following categories: code, debug, explain, summarize, translate, write, research, search, analyze, plan, brainstorm, calculate, learn, teach, quiz, review, email, resume, travel, recipe, health, fitness, math, science, history, weather, news, chat, help, or other. Return only the category name exactly as written in the list. Your response must contain only one word, with no punctuation, quotes, markdown, explanations, or additional text. If more than one category could apply, choose the single most specific one. If none clearly matches, return "other". User request: ${message}`
                }
            ]
        })
    });

    const data = await response.json();
    return { response, data };
}

/**
 * Sends the message to the DeepSeek API.
 * @param {string} message
 * @returns {{ response: Response, data: object }}
 */
async function callDeepseek(message) {
    const response = await fetch("https://api.deepseek.com/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${process.env.DEEPSEEK}`
        },
        body: JSON.stringify({
            model: "deepseek-chat",
            messages: [{ role: "user", content: message }],
            stream: false
        })
    });

    const data = await response.json();
    throwIfProviderError("DeepSeek", response, data);
    return { response, data };
}

async function callGemma(message) {
    const response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemma-4-26b-a4b-it:generateContent",
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": process.env.GOOGLE_GEMINI,
            },
            body: JSON.stringify({
                contents: [{ parts: [{ text: message }] }]
            })
        }
    );

    const data = await response.json();
    throwIfProviderError("Gemma", response, data);
    return { response, data };
}

/**
 * Sends the message to the Gemini API (OpenAI-compatible endpoint).
 * @param {string} message
 * @returns {{ response: Response, data: object }}
 */
async function callGemini(message) {
    const response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${process.env.GOOGLE_GEMINI}`
            },
            body: JSON.stringify({
                model: "gemini-2.0-flash",
                messages: [{ role: "user", content: message }]
            })
        }
    );

    const data = await response.json();
    throwIfProviderError("Gemini", response, data);
    return { response, data };
}

/**
 * Sends the message to the Groq chat API.
 * @param {string} message
 * @returns {{ response: Response, data: object }}
 */
async function callGroq(message) {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${process.env.GROQ}`
        },
        body: JSON.stringify({
            model: "llama-3.3-70b-versatile",
            messages: [{ role: "user", content: message }]
        })
    });

    const data = await response.json();
    throwIfProviderError("Groq", response, data);
    return { response, data };
}

/**
 * Sends the message to OpenRouter with a specific model.
 * @param {string} message
 * @param {string} model  - OpenRouter model identifier
 * @returns {{ response: Response, data: object }}
 */
async function callOpenRouter(message, model = "tencent/hy3:free") {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${process.env.OPEN_ROUTER}`
        },
        body: JSON.stringify({
            model,
            messages: [{ role: "user", content: message }]
        })
    });

    const data = await response.json();
    throwIfProviderError(`OpenRouter(${model})`, response, data);
    return { response, data };
}

// ─── Circuit Breaker Options (shared) ────────────────────────────────────────
const circuitOptions = {
    timeout: 5000,                 // abort if the call takes longer than 5 s
    errorThresholdPercentage: 50,  // open the circuit when ≥50 % of calls fail
    resetTimeout: 3000,            // move to half-open and retry after 3 s
};

// ─── Primary Route Circuit Breakers ──────────────────────────────────────────
// Created ONCE at module level — state (CLOSED/OPEN/HALF-OPEN) persists across
// all incoming requests so repeated failures trigger fast-fail correctly.
const deepseekPrimaryCircuit = new CircuitBreaker(callDeepseek, circuitOptions);
const gemmaPrimaryCircuit = new CircuitBreaker(callGemma, circuitOptions);
const geminiPrimaryCircuit = new CircuitBreaker(callGemini, circuitOptions);
const groqPrimaryCircuit = new CircuitBreaker(callGroq, circuitOptions);

// ─── Fallback Chain ───────────────────────────────────────────────────────────
// Circuits are created ONCE at module level so their state (CLOSED / OPEN /
// HALF-OPEN) accumulates across requests.  When a provider keeps failing the
// circuit opens and subsequent requests skip it instantly (fast-fail).
const FALLBACK_CHAIN = [
    {
        name: "DeepSeek (deepseek-chat)",
        circuit: new CircuitBreaker(callDeepseek, circuitOptions)
    },
    {
        name: "Gemini 2.5 Flash",
        circuit: new CircuitBreaker(callGemini, circuitOptions)
    },
    {
        name: "Gemma 4 26B",
        circuit: new CircuitBreaker(callGemma, circuitOptions)
    },
    {
        name: "Groq llama-3.3-70b",
        circuit: new CircuitBreaker(callGroq, circuitOptions)
    },
    {
        name: "OpenRouter – mistralai/mistral-7b-instruct:free",
        circuit: new CircuitBreaker(
            (msg) => callOpenRouter(msg, "mistralai/mistral-7b-instruct:free"),
            circuitOptions
        )
    },
    {
        name: "OpenRouter – google/gemma-3-4b-it:free",
        circuit: new CircuitBreaker(
            (msg) => callOpenRouter(msg, "google/gemma-3-4b-it:free"),
            circuitOptions
        )
    },
    {
        name: "OpenRouter – tencent/hy3:free",
        circuit: new CircuitBreaker(
            (msg) => callOpenRouter(msg, "tencent/hy3:free"),
            circuitOptions
        )
    },
];

/**
 * Walks FALLBACK_CHAIN top → bottom, each step protected by its CircuitBreaker.
 * - If the circuit is OPEN (provider repeatedly failing) the fire() call throws
 *   immediately (fast-fail) and we skip to the next provider.
 * - If the circuit is CLOSED or HALF-OPEN, the real HTTP call is made.
 * Returns the first result whose response.ok is true.
 * Throws when every provider is exhausted.
 * @param {string} message
 * @returns {{ response: Response, data: object }}
 */
async function callWithFallback(message) {
    for (const { name, circuit } of FALLBACK_CHAIN) {
        const state = circuit.opened ? "OPEN" : circuit.halfOpen ? "HALF-OPEN" : "CLOSED";
        console.log(`[Fallback] Trying: ${name}  (circuit: ${state})`);
        try {
            const result = await circuit.fire(message);
            if (result.response.ok) {
                console.log(`[Fallback] ✅ Success with: ${name}`);
                return result;
            }
            console.warn(`[Fallback] ⚠️  ${name} → HTTP ${result.response.status} — skipping to next...`);
        } catch (err) {
            console.warn(`[Fallback] ❌ ${name} → ${err.message} — skipping to next...`);
        }
    }
    throw new Error("All fallback providers exhausted. No provider returned a successful response.");
}


const aiprovider = async (req, res) => {
    try {
        const message = req.body?.message || "Explain the importance of fast language models";

        const normalizedMsg = message.trim().toLowerCase();
        const cacheHash = crypto.createHash("md5").update(normalizedMsg).digest("hex");
        const cacheKey = `chat:cache:${cacheHash}`;

        // Check Redis Cache for duplicate prompt
        try {
            if (redisClient.status !== "ready") {
                await redisClient.connect().catch(() => {});
            }
            const cachedResponse = await redisClient.get(cacheKey);
            if (cachedResponse) {
                console.log(`[Redis Cache HIT] Returning cached response for prompt: "${message.substring(0, 30)}..."`);
                const parsedPayload = JSON.parse(cachedResponse);
                res.header("X-Cache", "HIT");
                return res.status(200).json({
                    ...parsedPayload,
                    cached: true,
                    cacheHit: true,
                });
            }
        } catch (cacheErr) {
            console.warn("[Redis Cache] Lookup warning:", cacheErr.message);
        }

        try { await user.create({ question: message, answer: "processing" }); } catch (e) {}

        // 1. Classify the prompt using Groq
        const { response: classificationResponse, data: classResp } = await classifyPrompt(message);

        if (!classificationResponse.ok) {
            console.error("Groq classification API response error:", classResp);
            return res.status(classificationResponse.status).json(classResp);
        }

        // Retrieve prompt type from response
        let promptType = "";
        if (classResp.choices && classResp.choices[0]) {
            const msg = classResp.choices[0].message;
            promptType = (typeof msg === "object" && msg !== null) ? (msg.content || "") : (msg || "");
        }

        promptType = promptType.trim().toLowerCase();
        console.log(`Classified prompt type: "${promptType}"`);

        // 2. Route to the appropriate provider; on rate-limit / subscription
        //    failure automatically drain to the full fallback chain.
        let providerResponse, finalData;

        if (deepseek.includes(promptType)) {
            const state = deepseekPrimaryCircuit.opened ? "OPEN" : deepseekPrimaryCircuit.halfOpen ? "HALF-OPEN" : "CLOSED";
            console.log(`Routing to DeepSeek (circuit: ${state}) for prompt type: "${promptType}"`);
            try {
                ({ response: providerResponse, data: finalData } = await deepseekPrimaryCircuit.fire(message));
            } catch (err) {
                console.warn(`[Primary] DeepSeek failed — ${err.message}. Falling back to chain...`);
                ({ response: providerResponse, data: finalData } = await callWithFallback(message));
            }

        } else if (gemma.includes(promptType)) {
            const state = gemmaPrimaryCircuit.opened ? "OPEN" : gemmaPrimaryCircuit.halfOpen ? "HALF-OPEN" : "CLOSED";
            console.log(`Routing to Gemma (circuit: ${state}) for prompt type: "${promptType}"`);
            try {
                ({ response: providerResponse, data: finalData } = await gemmaPrimaryCircuit.fire(message));
            } catch (err) {
                console.warn(`[Primary] Gemma failed — ${err.message}. Falling back to chain...`);
                ({ response: providerResponse, data: finalData } = await callWithFallback(message));
            }

        } else if (gemini.includes(promptType)) {
            const state = geminiPrimaryCircuit.opened ? "OPEN" : geminiPrimaryCircuit.halfOpen ? "HALF-OPEN" : "CLOSED";
            console.log(`Routing to Gemini (circuit: ${state}) for prompt type: "${promptType}"`);
            try {
                ({ response: providerResponse, data: finalData } = await geminiPrimaryCircuit.fire(message));
            } catch (err) {
                console.warn(`[Primary] Gemini failed — ${err.message}. Falling back to chain...`);
                ({ response: providerResponse, data: finalData } = await callWithFallback(message));
            }

        } else if (groq.includes(promptType)) {
            const state = groqPrimaryCircuit.opened ? "OPEN" : groqPrimaryCircuit.halfOpen ? "HALF-OPEN" : "CLOSED";
            console.log(`Routing to Groq (circuit: ${state}) for prompt type: "${promptType}"`);
            try {
                ({ response: providerResponse, data: finalData } = await groqPrimaryCircuit.fire(message));
            } catch (err) {
                console.warn(`[Primary] Groq failed — ${err.message}. Falling back to chain...`);
                ({ response: providerResponse, data: finalData } = await callWithFallback(message));
            }

        } else {
            console.log(`No direct provider matched "${promptType}" — running full fallback chain...`);
            ({ response: providerResponse, data: finalData } = await callWithFallback(message));
        }

        console.log(finalData);
        const answerContent = finalData?.choices?.[0]?.message?.content ||
            finalData?.candidates?.[0]?.content?.parts?.[0]?.text ||
            JSON.stringify(finalData);

        // 1. Store in MongoDB if available
        try {
            await user.create({ question: message, answer: answerContent });
        } catch (e) {}

        // 2. Store in Redis Chat History List
        try {
            if (redisClient.status !== "ready") {
                await redisClient.connect().catch(() => {});
            }
            const clientKey = getClientKey(req);
            const chatEntry = JSON.stringify({
                id: `chat_${Date.now()}`,
                clientKey,
                question: message,
                answer: answerContent,
                classifiedCategory: promptType,
                provider: finalData?.model || "Groq Llama-3.3",
                timestamp: new Date().toISOString()
            });

            await redisClient.rpush(`chat:history:${clientKey}`, chatEntry);
            await redisClient.ltrim(`chat:history:${clientKey}`, -50, -1);

            await redisClient.rpush("chat:history:global", chatEntry);
            await redisClient.ltrim("chat:history:global", -50, -1);

            console.log(`[Redis] Successfully stored chat data in Redis key "chat:history:${clientKey}" & "chat:history:global"`);
        } catch (redisErr) {
            console.warn("[Redis] Chat storage warning:", redisErr.message);
        }

        res.header("X-Cache", "MISS");
        const responsePayload = {
            ...finalData,
            classifiedCategory: promptType,
            cached: false,
            cacheHit: false,
        };

        // Cache successful completion response in Redis for 24 hours (86400 seconds)
        try {
            if (providerResponse.status === 200) {
                await redisClient.set(cacheKey, JSON.stringify(responsePayload), "EX", 86400);
                console.log(`[Redis Cache STORE] Saved response to Redis key: ${cacheKey}`);
            }
        } catch (cacheStoreErr) {
            console.warn("[Redis Cache] Store warning:", cacheStoreErr.message);
        }

        res.status(providerResponse.status).json(responsePayload);
    } catch (error) {
        console.error("Request failed:", error);
        res.status(500).json({ error: error.message });
    }
};

function getCircuitStatuses() {
    return {
        deepseek: deepseekPrimaryCircuit.opened ? "OPEN" : deepseekPrimaryCircuit.halfOpen ? "HALF-OPEN" : "CLOSED",
        gemma: gemmaPrimaryCircuit.opened ? "OPEN" : gemmaPrimaryCircuit.halfOpen ? "HALF-OPEN" : "CLOSED",
        gemini: geminiPrimaryCircuit.opened ? "OPEN" : geminiPrimaryCircuit.halfOpen ? "HALF-OPEN" : "CLOSED",
        groq: groqPrimaryCircuit.opened ? "OPEN" : groqPrimaryCircuit.halfOpen ? "HALF-OPEN" : "CLOSED",
        fallbackChain: FALLBACK_CHAIN.map(item => ({
            name: item.name,
            state: item.circuit.opened ? "OPEN" : item.circuit.halfOpen ? "HALF-OPEN" : "CLOSED"
        }))
    };
}

module.exports = { aiprovider, getCircuitStatuses };
