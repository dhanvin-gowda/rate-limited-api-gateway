const mongoose = require("mongoose");
mongoose.connect("mongodb://127.0.0.1:27017/rate-limited-api-gateway")
    .then(console.log("connected"))
    .catch((err) => { console.log(err) })

const data_schema = new mongoose.Schema(
    {
        question: {
            type: String,

        },
        answer: {
            type: String,

        }
    }
)

const user = mongoose.model("chat-data", data_schema)

module.exports = { user }