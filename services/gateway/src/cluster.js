const app = require("./app");

function startGateway(port) {
    return app.listen(port, () => {
        console.log(`Gateway listening on port ${port}`);
    });
}

module.exports = { startGateway };
