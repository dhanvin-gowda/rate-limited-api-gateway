const app = require("./app");

const PORT = process.env.PORT || process.env.GATEWAY_PORT || 8001;

const server = app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});

server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
        console.error(`Port ${PORT} is already in use. Retry in 2s...`);
        setTimeout(() => {
            server.close();
            server.listen(PORT, () => {
                console.log(`Server is running on port ${PORT} (retry)`);
            });
        }, 2000);
    } else {
        console.error("Server error:", err);
        process.exit(1);
    }
});
