// PulseBoard: a small habit-tracking web app on Cloudflare Workers + D1 + static assets.
// API:
//   GET    /api/board?space=...&days=7
//   POST   /api/habits          { space, name, color }
//   DELETE /api/habits/:id      ?space=...
//   POST   /api/checkins/toggle { space, habitId, day }
// Static UI served from public/ via Assets binding.

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function cleanSpace(raw) {
  const s = String(raw || "demo")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, "")
    .slice(0, 32);
  return s || "demo";
}

function cleanName(raw) {
  const s = String(raw || "").trim().slice(0, 40);
  if (!s) throw new HttpError(400, "Habit name is required.");
  return s;
}

function cleanColor(raw) {
  const s = String(raw || "#4f8cff").trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : "#4f8cff";
}

function cleanDay(raw) {
  const s = String(raw || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new HttpError(400, "Invalid day.");
  return s;
}

function lastNDays(n) {
  const days = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    d.setUTCDate(d.getUTCDate() - i);
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "Invalid JSON body.");
  }
}

async function getBoard(db, space, daysCount) {
  const habitsRes = await db
    .prepare("SELECT id, name, color, created_at FROM habits WHERE space = ? ORDER BY id")
    .bind(space)
    .all();
  const habits = habitsRes.results || [];
  const days = lastNDays(daysCount);
  if (habits.length === 0) return { space, days, habits: [] };

  const ids = habits.map((h) => h.id);
  const placeholders = ids.map(() => "?").join(",");
  const since = days[0];
  const checksRes = await db
    .prepare(
      `SELECT habit_id, day FROM checkins WHERE habit_id IN (${placeholders}) AND day >= ?`
    )
    .bind(...ids, since)
    .all();
  const checkSet = new Set((checksRes.results || []).map((r) => `${r.habit_id}|${r.day}`));

  return {
    space,
    days,
    habits: habits.map((h) => ({
      ...h,
      checks: Object.fromEntries(days.map((d) => [d, checkSet.has(`${h.id}|${d}`)])),
      streak: calcStreak(days, (d) => checkSet.has(`${h.id}|${d}`)),
    })),
  };
}

function calcStreak(days, hasDay) {
  let streak = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    if (hasDay(days[i])) streak++;
    else break;
  }
  return streak;
}

async function createHabit(db, body) {
  const space = cleanSpace(body.space);
  const name = cleanName(body.name);
  const color = cleanColor(body.color);
  const count = await db
    .prepare("SELECT COUNT(*) AS c FROM habits WHERE space = ?")
    .bind(space)
    .first();
  if ((count?.c || 0) >= 20) throw new HttpError(400, "Limit 20 habits per space.");
  const r = await db
    .prepare("INSERT INTO habits (space, name, color) VALUES (?, ?, ?)")
    .bind(space, name, color)
    .run();
  return { id: r.meta.last_row_id, space, name, color };
}

async function deleteHabit(db, space, id) {
  const owned = await db
    .prepare("SELECT id FROM habits WHERE id = ? AND space = ?")
    .bind(id, space)
    .first();
  if (!owned) throw new HttpError(404, "Habit not found.");
  await db.batch([
    db.prepare("DELETE FROM checkins WHERE habit_id = ?").bind(id),
    db.prepare("DELETE FROM habits WHERE id = ?").bind(id),
  ]);
  return { ok: true };
}

async function toggleCheckin(db, body) {
  const space = cleanSpace(body.space);
  const habitId = Number(body.habitId);
  const day = cleanDay(body.day);
  if (!Number.isInteger(habitId) || habitId <= 0) throw new HttpError(400, "Invalid habitId.");
  const owned = await db
    .prepare("SELECT id FROM habits WHERE id = ? AND space = ?")
    .bind(habitId, space)
    .first();
  if (!owned) throw new HttpError(404, "Habit not found.");
  const existing = await db
    .prepare("SELECT id FROM checkins WHERE habit_id = ? AND day = ?")
    .bind(habitId, day)
    .first();
  if (existing) {
    await db.prepare("DELETE FROM checkins WHERE id = ?").bind(existing.id).run();
    return { checked: false };
  }
  await db
    .prepare("INSERT INTO checkins (habit_id, day) VALUES (?, ?)")
    .bind(habitId, day)
    .run();
  return { checked: true };
}

async function handleApi(request, env, url) {
  const db = env.DB;
  if (!db) throw new HttpError(500, "Missing D1 binding DB.");
  const p = url.pathname;

  if (p === "/api/board" && request.method === "GET") {
    const space = cleanSpace(url.searchParams.get("space"));
    const daysRaw = Number(url.searchParams.get("days") || 7);
    const days = Math.min(30, Math.max(7, Number.isFinite(daysRaw) ? Math.floor(daysRaw) : 7));
    return json(await getBoard(db, space, days));
  }
  if (p === "/api/habits" && request.method === "POST") {
    return json(await createHabit(db, await readJson(request)), 201);
  }
  if (p.startsWith("/api/habits/") && request.method === "DELETE") {
    const id = Number(p.split("/")[3]);
    const space = cleanSpace(url.searchParams.get("space"));
    return json(await deleteHabit(db, space, id));
  }
  if (p === "/api/checkins/toggle" && request.method === "POST") {
    return json(await toggleCheckin(db, await readJson(request)));
  }
  throw new HttpError(404, "Not found.");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        return await handleApi(request, env, url);
      } catch (e) {
        const status = e instanceof HttpError ? e.status : 500;
        return json({ error: e.message || "Server error" }, status);
      }
    }
    return env.ASSETS.fetch(request);
  },
};
