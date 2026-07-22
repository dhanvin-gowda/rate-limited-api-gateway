// Start the worker queue consumer when the service boots
const { worker, events } = require("./queue/consumer");

worker.on("completed", (job) => {
	console.log("[Worker] job completed", job.id);
});

worker.on("failed", (job, err) => {
	console.error("[Worker] job failed", job.id, err && err.message);
});

console.log("Worker started");
