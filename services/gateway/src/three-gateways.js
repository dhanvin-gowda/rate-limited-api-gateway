const { startGateway } = require("./cluster");

const ports = [8000, 8001, 8002];

ports.forEach((port) => {
    startGateway(port);
});

console.log(`Started ${ports.length} gateways on ports: ${ports.join(", ")}`);
