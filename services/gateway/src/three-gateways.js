const { startGatewayCluster } = require("./cluster");

const { startAll } = startGatewayCluster();

startAll()
    .then((results) => {
        if (results.length === 0) {
            console.error("No gateways could be started");
            process.exit(1);
        }
    })
    .catch((err) => {
        console.error("Failed to start gateway cluster:", err);
        process.exit(1);
    });
