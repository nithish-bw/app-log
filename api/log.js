// Vercel function for the app's debug log. POST saves lines; GET returns a session's log.
// Env: MONGODB_URI, LOG_WRITE_KEY (sent by the app), LOG_READ_KEY (for reading).
const { MongoClient } = require("mongodb");

const MAX_RESPONSE_CHARS = 4_000_000;
let client;

const collection = () => {
    client = client || new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
    return client.db("bw_debug").collection("app_logs");
};

const readBody = async (req) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    return Buffer.concat(chunks).toString("utf8");
};

module.exports = async (req, res) => {
    const { searchParams } = new URL(req.url, "http://localhost");
    const session = String(searchParams.get("session") ?? "").replace(/[^\w-]/g, "");
    const key = req.headers["x-log-key"];
    const reply = (status, text) => {
        res.statusCode = status;
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end(text);
    };
    try {
        if (req.method === "POST") {
            if (!process.env.LOG_WRITE_KEY || key !== process.env.LOG_WRITE_KEY) return reply(401, "unauthorized");
            const log = await readBody(req);
            if (!session || !log) return reply(400, "session and log are required");
            await collection().insertOne({ receivedAt: new Date(), session, log });
            return reply(200, "ok");
        }
        if (req.method === "GET") {
            if (!process.env.LOG_READ_KEY || key !== process.env.LOG_READ_KEY) return reply(401, "unauthorized");
            if (searchParams.has("list")) {
                const sessions = await collection()
                    .aggregate([{ $group: { _id: "$session", last: { $max: "$receivedAt" } } }, { $sort: { last: -1 } }, { $limit: 50 }])
                    .toArray();
                return reply(200, sessions.map((s) => `${s.last.toISOString()} ${s._id}`).join("\n"));
            }
            const latest = session || (await collection().find().sort({ receivedAt: -1 }).limit(1).next())?.session;
            const entries = await collection().find({ session: latest }).sort({ receivedAt: 1, _id: 1 }).toArray();
            return reply(200, entries.map((e) => e.log).join("").slice(-MAX_RESPONSE_CHARS) || "No logs yet.");
        }
        return reply(405, "method not allowed");
    } catch (e) {
        console.error("Log request failed:", e.message);
        client = undefined;
        // Only callers with a valid key get this far.
        return reply(500, `${e.name}: ${e.message}`);
    }
};
