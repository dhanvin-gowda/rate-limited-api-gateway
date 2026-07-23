const mongoose = require("mongoose");

const mongoUri = process.env.MONGODB_URI || "mongodb://atlas-sql-6a37e20a93691b3b61f1a86f-9d96a6.a.query.mongodb.net/dbname?ssl=true&authSource=admin";

let isConnected = false;

mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 3000,
})
    .then(() => {
        isConnected = true;
        console.log("[MongoDB] Connected successfully");
    })
    .catch((err) => {
        console.warn("[MongoDB] Cloud cluster unreachable (DNS/Network). Gateway operating in fallback mode:", err.message);
    });

const data_schema = new mongoose.Schema({
    question: { type: String },
    answer: { type: String }
});

const userModel = mongoose.model("chat-data", data_schema);

// Safe wrapper to prevent connection errors from crashing API calls
const user = {
    create: async (data) => {
        if (!isConnected && mongoose.connection.readyState !== 1) {
            return Promise.resolve(data);
        }
        try {
            return await userModel.create(data);
        } catch (err) {
            return Promise.resolve(data);
        }
    },
    find: (...args) => userModel.find(...args),
    findOne: (...args) => userModel.findOne(...args),
};

module.exports = { user };