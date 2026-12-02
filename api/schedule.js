// Publishes a new schedule from the admin page by committing docs/schedule.txt to GitHub; Vercel then redeploys.
//   GET  /api/schedule                -> { publish: true|false }  (whether publishing is set up)
//   POST /api/schedule { text, pin }  -> { ok, unchanged, commit, text }
// Needs two Vercel environment variables:
//   ADMIN_PIN     the committee's PIN for the admin page
//   GITHUB_TOKEN  fine-grained token for this repo with "Contents: Read and write"

const crypto = require("crypto");
const { parseSchedule, normalizeSchedule, MONTH_NAMES } = require("../docs/schedule.js");

const PIN = process.env.ADMIN_PIN || "";
const TOKEN = process.env.GITHUB_TOKEN || "";
const OWNER = process.env.VERCEL_GIT_REPO_OWNER || "kevinsusanto97";
const REPO = process.env.VERCEL_GIT_REPO_SLUG || "tenniscourtschedule";
const BRANCH = process.env.SCHEDULE_BRANCH || "main";
const FILE = "docs/schedule.txt";
const API = (process.env.GITHUB_API_URL || "https://api.github.com").replace(/\/$/, "");

function pinMatches(given) {
  const a = crypto.createHash("sha256").update(String(given || "")).digest();
  const b = crypto.createHash("sha256").update(PIN).digest();
  return crypto.timingSafeEqual(a, b);
}

async function github(path, options = {}) {
  const r = await fetch(API + "/repos/" + OWNER + "/" + REPO + path, {
    ...options,
    headers: {
      Authorization: "Bearer " + TOKEN,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "tenniscourtschedule-admin",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error("GitHub " + r.status + " " + (body.message || ""));
    err.status = r.status;
    throw err;
  }
  return body;
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const ready = Boolean(PIN && TOKEN);

  if (req.method === "GET") return res.status(200).json({ publish: ready });
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed." });
  }
  if (!ready) return res.status(503).json({ error: "Publishing from this page isn't set up yet. Use GitHub instead." });

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  if (!pinMatches(body.pin)) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    return res.status(401).json({ error: "Wrong PIN. Check it with the club committee." });
  }

  const text = String(body.text || "");
  if (text.length > 20000) return res.status(400).json({ error: "The schedule is too long." });
  const parsed = parseSchedule(text);
  if (!parsed.days.length) return res.status(400).json({ error: "No days found. Start each day with a date like 30 November 2026." });
  if (parsed.warnings.length) return res.status(400).json({ error: "Fix the schedule first: " + parsed.warnings[0] });

  const clean = normalizeSchedule(text);
  const first = parsed.days[0].date, last = parsed.days[parsed.days.length - 1].date;
  const range = first.getDate() + " " + MONTH_NAMES[first.getMonth()].slice(0, 3) + " – " +
    last.getDate() + " " + MONTH_NAMES[last.getMonth()].slice(0, 3) + " " + last.getFullYear();

  try {
    const current = await github("/contents/" + FILE + "?ref=" + encodeURIComponent(BRANCH));
    const currentText = Buffer.from(current.content || "", "base64").toString("utf8");
    if (currentText.trim() === clean.trim()) return res.status(200).json({ ok: true, unchanged: true, text: clean });

    const result = await github("/contents/" + FILE, {
      method: "PUT",
      body: JSON.stringify({
        message: "Update schedule for " + range + " (from the admin page)",
        content: Buffer.from(clean, "utf8").toString("base64"),
        sha: current.sha,
        branch: BRANCH,
      }),
    });
    return res.status(200).json({ ok: true, commit: (result.commit && result.commit.sha || "").slice(0, 7), text: clean });
  } catch (e) {
    console.error(e);
    if (e.status === 401 || e.status === 403 || e.status === 404) {
      return res.status(502).json({ error: "GitHub refused the update. The site's GitHub token may have expired; ask the site owner to renew it." });
    }
    if (e.status === 409) return res.status(409).json({ error: "The schedule changed at the same moment. Try again." });
    return res.status(502).json({ error: "Couldn't reach GitHub. Try again in a minute." });
  }
};
