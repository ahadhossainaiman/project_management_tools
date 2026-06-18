require("dotenv").config();
const express  = require("express");
const mongoose = require("mongoose");
const cors     = require("cors");
const path     = require("path");

const app = express();
app.use(cors({ origin: true, credentials: true }));  // allow all origins incl. file://
app.use(express.json());
app.use(express.static(path.join(__dirname)));  // serve index.html

// ── Activity Schema ──────────────────────────────

const activitySchema = new mongoose.Schema(
  {
    ts:        { type: Date, default: Date.now },
    leader:    { type: String, index: true },
    userEmail: String,
    action:    String,   // assign | unassign | status | co_assign | co_remove
    orderId:   String,
    project:   String,
    from:      String,
    to:        String,
    member:    String,
  },
  { versionKey: false }
);

const Activity = mongoose.model("Activity", activitySchema);

// ── Leaderboard Schema ───────────────────────────
const leaderboardSchema = new mongoose.Schema(
  {
    ts:      { type: Date, default: Date.now, index: true },
    savedBy: String,
    entries: [
      {
        rank:           Number,
        member:         String,
        leaderKey:      String,
        deliveredCount: Number,
        deliveredAmount:Number,
        workloadCount:  Number,
        workloadAmount: Number,
        cancelCount:    Number,
        cancelAmount:   Number,
        score:          Number,
      },
    ],
  },
  { versionKey: false }
);
const Leaderboard = mongoose.model("Leaderboard", leaderboardSchema);

// ── Routes ───────────────────────────────────────

// POST  /api/activity   — save a new log entry
app.post("/api/activity", async (req, res) => {
  try {
    const entry = await Activity.create(req.body);
    res.json({ success: true, id: entry._id });
  } catch (e) {
    console.error("POST /api/activity error:", e.message);
    res.status(500).json({ error: e.message });
  }
});

// GET   /api/activity   — fetch logs (?leader=niloy&limit=200)
app.get("/api/activity", async (req, res) => {
  try {
    const { leader, limit = "200" } = req.query;
    const filter = {};
    if (leader) filter.leader = leader;

    const logs = await Activity
      .find(filter)
      .sort({ ts: -1 })
      .limit(Math.min(parseInt(limit) || 200, 500))
      .lean();

    res.json(logs);
  } catch (e) {
    console.error("GET /api/activity error:", e.message);
    res.status(500).json({ error: e.message });
  }
});

// DELETE /api/activity  — clear logs for a leader (?leader=niloy)
app.delete("/api/activity", async (req, res) => {
  try {
    const { leader } = req.query;
    const filter = {};
    if (leader) filter.leader = leader;
    const result = await Activity.deleteMany(filter);
    res.json({ success: true, deleted: result.deletedCount });
  } catch (e) {
    console.error("DELETE /api/activity error:", e.message);
    res.status(500).json({ error: e.message });
  }
});

// ── Leaderboard Routes ───────────────────────────

// POST /api/leaderboard — save a snapshot
app.post("/api/leaderboard", async (req, res) => {
  try {
    const snap = await Leaderboard.create(req.body);
    res.json({ success: true, id: snap._id, ts: snap.ts });
  } catch (e) {
    console.error("POST /api/leaderboard error:", e.message);
    res.status(500).json({ error: e.message });
  }
});

// GET /api/leaderboard — fetch latest snapshot (or history with ?history=true&limit=N)
app.get("/api/leaderboard", async (req, res) => {
  try {
    const history = req.query.history === "true";
    const limit   = Math.min(parseInt(req.query.limit) || 1, 50);
    const snaps   = await Leaderboard
      .find({})
      .sort({ ts: -1 })
      .limit(history ? limit : 1)
      .lean();
    res.json(history ? snaps : (snaps[0] || null));
  } catch (e) {
    console.error("GET /api/leaderboard error:", e.message);
    res.status(500).json({ error: e.message });
  }
});

// DELETE /api/leaderboard — clear all snapshots
app.delete("/api/leaderboard", async (req, res) => {
  try {
    const result = await Leaderboard.deleteMany({});
    res.json({ success: true, deleted: result.deletedCount });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// GET /api/config — expose front-end config from .env (read-only, safe values only)
app.get("/api/config", (req, res) => {
  res.json({
    staScriptUrl: process.env.sta_script_url || "",
  });
});

// Fallback — serve index.html for any unmatched route
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// ── Connect & Start ──────────────────────────────
const PORT = process.env.PORT || 5005;

mongoose
  .connect(process.env.database_url)
  .then(() => {
    console.log("✅ MongoDB connected");
    app.listen(PORT, () =>
      console.log(`🚀 Server running → http://localhost:${PORT}`)
    );
  })
  .catch((err) => {
    console.error("❌ MongoDB connection failed:", err.message);
    process.exit(1);
  });
