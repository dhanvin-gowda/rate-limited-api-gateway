const express = require("express");
const router = express.Router();
const { aiprovider } = require("../controllers/aiprovider");
const { getSystemStatus, getChatHistory } = require("../controllers/systemStatusController");

router.get("/system-status", getSystemStatus);
router.get("/chat-history", getChatHistory);
router.get("/aiprovider", aiprovider);
router.post("/aiprovider", aiprovider);
router.post("/completion", aiprovider);

module.exports = { router };