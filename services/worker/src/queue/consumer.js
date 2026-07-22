const { Worker, QueueEvents } = require("bullmq");
const { connection } = require("../../../../packages/shared/redisClient");
const { router } = require("../router/router");

const QUEUE_NAME = process.env.JOB_QUEUE_NAME || "completion-jobs";

// Worker options: concurrency and optional limiter
const concurrency = Number(process.env.WORKER_CONCURRENCY) || 4;
const limiterMax = process.env.WORKER_RATE_LIMIT_MAX ? Number(process.env.WORKER_RATE_LIMIT_MAX) : undefined;
const limiterDuration = process.env.WORKER_RATE_LIMIT_DURATION ? Number(process.env.WORKER_RATE_LIMIT_DURATION) : undefined;

const workerOptions = {
    connection,
    concurrency,
};
if (limiterMax && limiterDuration) {
    workerOptions.limiter = { max: limiterMax, duration: limiterDuration };
}

const worker = new Worker(
    QUEUE_NAME,
    async (job) => {
        // report progress and process via router
        job.updateProgress(10);
        const result = await router.handle(job.name, job.data, (progress) => job.updateProgress(progress));
        job.updateProgress(100);
        return result;
    },
    workerOptions
);

const events = new QueueEvents(QUEUE_NAME, { connection });

events.on("completed", ({ jobId }) => {
    console.log(`[Queue] Job completed: ${jobId}`);
});

events.on("failed", ({ jobId, failedReason }) => {
    console.error(`[Queue] Job failed: ${jobId} reason=${failedReason}`);
});

events.on("progress", ({ jobId, data }) => {
    console.log(`[Queue] Job progress: ${jobId} -> ${JSON.stringify(data)}`);
});

module.exports = { worker, events };
