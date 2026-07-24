import React, { useState, useRef, useEffect } from 'react';
import { Send, Bot, User, Sparkles, Clock, AlertTriangle, ShieldAlert, Cpu, RefreshCw, Zap } from 'lucide-react';

const GATEWAY_URL = import.meta.env.VITE_GATEWAY_URL || 'http://localhost:8001';

export default function EnlargedChatbot({ onMetricsUpdate, systemStatus }) {
  const [messages, setMessages] = useState([
    {
      id: 1,
      sender: 'ai',
      text: 'Hello! I am connected to the Rate-Limited AI Gateway. Your prompts are categorized and summarized via **Groq**, rate-limited using a Redis Token Bucket with **FIFO queuing**, and routed to active model providers with automatic failover circuit breakers.\n\nWhen traffic is high, requests are queued (not rejected) and served first-in-first-out as tokens refill.\n\nHow can I help you today?',
      category: 'system',
      provider: 'Groq Llama-3.3',
      latencyMs: 120,
      timestamp: new Date().toLocaleTimeString(),
    }
  ]);

  const [inputMessage, setInputMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [tokenBucket, setTokenBucket] = useState({ remaining: 10, capacity: 10, retryAfter: null });
  const [lastError, setLastError] = useState(null);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading]);

  const quickPrompts = [
    'Summarize how the Gateway token bucket rate limiter protects backend services',
    'Explain the importance of fast language models like Groq and Gemini',
    'Classify and analyze: Write a Python function for rate limiting algorithms',
    'Simulate a burst of high-concurrency requests to test system resilience'
  ];

  const handleSend = async (messageText) => {
    const textToSend = messageText || inputMessage;
    if (!textToSend.trim() || loading) return;

    const userMsgId = Date.now();
    const newUserMessage = {
      id: userMsgId,
      sender: 'user',
      text: textToSend,
      timestamp: new Date().toLocaleTimeString(),
    };

    setMessages((prev) => [...prev, newUserMessage]);
    setInputMessage('');
    setLoading(true);
    setLastError(null);

    const startTime = Date.now();

    try {
      const response = await fetch(`${GATEWAY_URL}/api/completion`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': 'demo-client-key-1',
        },
        body: JSON.stringify({ message: textToSend }),
      });

      const elapsed = Date.now() - startTime;

      // Extract Rate Limiter Headers
      const limit = Number(response.headers.get('X-RateLimit-Limit')) || 10;
      const remaining = Number(response.headers.get('X-RateLimit-Remaining'));
      const retryAfter = response.headers.get('Retry-After');

      if (!isNaN(remaining)) {
        setTokenBucket({ capacity: limit, remaining, retryAfter });
      }

      // Record metric update for dashboard
      if (onMetricsUpdate) {
        onMetricsUpdate({
          status: response.status,
          latency: elapsed,
          remaining: !isNaN(remaining) ? remaining : 10,
        });
      }

      if (response.status === 429) {
        const errorData = await response.json().catch(() => ({}));
        const queuedMs = errorData.queuedMs || 0;
        setLastError(`Request queued for ${(queuedMs / 1000).toFixed(1)}s but still rate limited. Try again later.`);

        setMessages((prev) => [
          ...prev,
          {
            id: Date.now(),
            sender: 'ai',
            text: `⚠️ **Rate Limit Exceeded (HTTP 429)**\n\nYour request was queued for **${(queuedMs / 1000).toFixed(1)}s** but the token bucket did not refill in time. Please wait **${errorData.retryAfter || retryAfter || 1} second(s)** before trying again.`,
            category: 'rate-limited',
            provider: 'TokenBucket Limiter',
            latencyMs: elapsed,
            isError: true,
            timestamp: new Date().toLocaleTimeString(),
          }
        ]);
        return;
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Server responded with HTTP ${response.status}`);
      }

      const data = await response.json();

      // Format response text
      let answerText = '';
      if (data.choices && data.choices[0]) {
        answerText = data.choices[0].message?.content || data.choices[0].text || JSON.stringify(data.choices[0]);
      } else if (data.candidates && data.candidates[0]) {
        answerText = data.candidates[0].content?.parts?.[0]?.text || JSON.stringify(data.candidates[0]);
      } else {
        answerText = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
      }

      const category = data.classifiedCategory || 'General / Summarized';
      const provider = data.model || 'Groq Llama-3.3';
      const cached = Boolean(data.cached || data.cacheHit);

      setMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          sender: 'ai',
          text: answerText,
          category,
          provider,
          cached,
          latencyMs: elapsed,
          timestamp: new Date().toLocaleTimeString(),
        }
      ]);
    } catch (err) {
      console.error('Chat error:', err);
      setLastError(err.message);
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          sender: 'ai',
          text: `❌ **Backend Error**: ${err.message}\n\nMake sure the Gateway service is running on \`http://localhost:8001\` (\`npm run dev\` or \`docker compose up\`).`,
          category: 'error',
          provider: 'Gateway Error Handler',
          latencyMs: Date.now() - startTime,
          isError: true,
          timestamp: new Date().toLocaleTimeString(),
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="glass-panel chatbot-section">
      {/* Chatbot Header */}
      <div className="chatbot-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div className="avatar-ai message-avatar" style={{ width: '40px', height: '40px' }}>
            <Bot size={22} />
          </div>
          <div>
            <h2 style={{ fontSize: '1.05rem', fontWeight: 700 }}>AI Gateway Assistant</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>


            </div>
          </div>
        </div>

        {/* Token Bucket Live Counter */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.3rem', justifyContent: 'flex-end' }}>
              <Zap size={13} style={{ color: 'var(--accent-amber)' }} />
              <span>Token Bucket</span>
            </div>
            <div style={{ fontSize: '0.9rem', fontWeight: 700, color: tokenBucket.remaining <= 2 ? 'var(--accent-rose)' : 'var(--accent-emerald)' }}>
              {tokenBucket.remaining} / {tokenBucket.capacity} <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>tokens</span>
            </div>
          </div>
          <button
            onClick={() => handleSend('Tell me about rate limiting')}
            disabled={loading}
            className="prompt-chip"
            style={{ padding: '0.45rem 0.75rem' }}
            title="Test Rate Limiter"
          >
            <RefreshCw size={13} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      {/* Chatbot Message Stream */}
      <div className="chatbot-messages">
        {messages.map((msg) => (
          <div key={msg.id} className={`message-bubble ${msg.sender}`}>
            <div className={`message-avatar ${msg.sender === 'user' ? 'avatar-user' : 'avatar-ai'}`}>
              {msg.sender === 'user' ? <User size={18} /> : <Bot size={18} />}
            </div>

            <div className="message-content-wrapper">
              <div className="message-card">
                {msg.text}
              </div>

              <div className="message-meta">
                <span>{msg.timestamp}</span>

                {msg.sender === 'ai' && (
                  <>
                    <span>•</span>
                    {msg.cached && (
                      <span className="badge badge-warning" style={{ fontSize: '0.68rem', padding: '0.15rem 0.55rem', background: 'rgba(245, 158, 11, 0.18)', color: 'var(--accent-amber)' }}>
                        <Zap size={11} />
                        <span>Redis Cache HIT (0ms API)</span>
                      </span>
                    )}

                    {msg.category && (
                      <span className="badge badge-purple" style={{ fontSize: '0.68rem', padding: '0.15rem 0.5rem' }}>
                        <Sparkles size={11} />
                        <span>Groq Class: {msg.category}</span>
                      </span>
                    )}

                    {msg.provider && (
                      <span className="badge badge-success" style={{ fontSize: '0.68rem', padding: '0.15rem 0.5rem' }}>
                        <Cpu size={11} />
                        <span>{msg.provider}</span>
                      </span>
                    )}

                    {msg.latencyMs && (
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', color: 'var(--text-muted)' }}>
                        <Clock size={11} />
                        <span>{msg.latencyMs}ms</span>
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        ))}

        {loading && (
          <div className="message-bubble ai">
            <div className="message-avatar avatar-ai">
              <Bot size={18} />
            </div>
            <div className="message-content-wrapper">
              <div className="message-card" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: 'var(--text-muted)' }}>
                <RefreshCw size={16} className="spin" />
                <span>searching....</span>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Area & Preset Chips */}
      <div className="chatbot-input-area">
        {/* Preset Prompt Shortcuts */}
        <div className="quick-prompts">
          {quickPrompts.map((prompt, idx) => (
            <button
              key={idx}
              className="prompt-chip"
              onClick={() => handleSend(prompt)}
              disabled={loading}
            >
              {prompt}
            </button>
          ))}
        </div>

        {lastError && (
          <div style={{ fontSize: '0.78rem', color: 'var(--accent-rose)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <AlertTriangle size={14} />
            <span>{lastError}</span>
          </div>
        )}

        <div className="input-box-wrapper">
          <input
            type="text"
            className="chatbot-input"
            placeholder="Type your message... "
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            disabled={loading}
          />

          <button
            className="btn-send"
            onClick={() => handleSend()}
            disabled={loading || !inputMessage.trim()}
          >
            <span>Send</span>
            <Send size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
