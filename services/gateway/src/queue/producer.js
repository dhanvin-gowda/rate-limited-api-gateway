const { Queue, QueueScheduler } = require("bullmq");
const { connection } = require("../../../../packages/shared/redisClient");

const QUEUE_NAME = process.env.JOB_QUEUE_NAME || "completion-jobs";

const queue = new Queue(QUEUE_NAME, { connection });
const scheduler = new QueueScheduler(QUEUE_NAME, { connection });

async function enqueueJob(name, data, opts = {}) {
    const jobOptions = {
        attempts: opts.attempts || 3,
        backoff: opts.backoff || { type: "exponential", delay: 500 },
        removeOnComplete: opts.removeOnComplete ?? true,
        removeOnFail: opts.removeOnFail ?? false,
        priority: opts.priority || 1,
        delay: opts.delay || 0,
        repeat: opts.repeat || undefined,
    };

    return queue.add(name, data, jobOptions);
}

module.exports = { queue, scheduler, enqueueJob };
