const express = require("express");
const router = express.Router();
const { aiprovider } = require("../controllers/aiprovider");

router.get("/aiprovider", aiprovider);
router.post("/aiprovider", aiprovider);
router.post("/completion", aiprovider);

module.exports = { router };