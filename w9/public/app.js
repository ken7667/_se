(() => {
  const $ = (id) => document.getElementById(id);
  const spaceInput = $("spaceInput");
  const boardHead = $("boardHead");
  const boardBody = $("boardBody");
  const msgEl = $("msg");

  const state = { space: "demo", days: [], habits: [], loading: false };

  function getInitialSpace() {
    const p = new URLSearchParams(location.search);
    return cleanSpace(p.get("space") || localStorage.getItem("pulseboard_space") || randomSpace());
  }
  function cleanSpace(s) {
    const v = String(s || "").trim().toLowerCase().replace(/[^a-z0-9-_]/g, "").slice(0, 32);
    return v || "demo";
  }
  function randomSpace() {
    return "my-" + Math.random().toString(36).slice(2, 8);
  }
  function setMsg(text, kind = "") {
    msgEl.textContent = text || "";
    msgEl.className = "msg " + (kind || "");
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  }
  function fmtDay(iso) {
    const d = new Date(iso + "T00:00:00Z");
    return { date: `${d.getUTCMonth() + 1}/${d.getUTCDate()}`, wk: ["日","一","二","三","四","五","六"][d.getUTCDay()] };
  }
  function todayIso() { return new Date().toISOString().slice(0, 10); }

  async function api(path, opts = {}) {
    const res = await fetch(path, {
      headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
      ...opts,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  function syncUrl() {
    const url = new URL(location.href);
    url.searchParams.set("space", state.space);
    history.replaceState(null, "", url);
    localStorage.setItem("pulseboard_space", state.space);
    $("shareLink").href = url.toString();
  }

  async function loadBoard() {
    state.loading = true;
    setMsg("載入中…");
    try {
      const data = await api(`/api/board?space=${encodeURIComponent(state.space)}&days=7`);
      state.days = data.days;
      state.habits = data.habits;
      render();
      setMsg("");
    } catch (e) {
      setMsg(e.message, "error");
      boardBody.innerHTML = `<tr><td class="empty">載入失敗：${escapeHtml(e.message)}</td></tr>`;
    } finally {
      state.loading = false;
    }
  }

  function render() {
    renderHead();
    renderBody();
    renderStats();
  }

  function renderHead() {
    const today = todayIso();
    const dayThs = state.days.map((d) => {
      const f = fmtDay(d);
      const isToday = d === today;
      return `<th class="day-head ${isToday ? "today" : ""}"><span class="date">${f.date}</span><span class="wk">週${f.wk}${isToday ? " · 今天" : ""}</span></th>`;
    }).join("");
    boardHead.innerHTML = `<tr>
      <th class="habit-col">習慣</th>
      ${dayThs}
      <th class="streak-col">連續</th>
      <th class="action-col"></th>
    </tr>`;
  }

  function renderBody() {
    if (!state.habits.length) {
      boardBody.innerHTML = `<tr><td class="empty" colspan="${state.days.length + 3}">
        還沒有習慣。先新增一個吧，例如「運動 30 分鐘」或「早睡」。
      </td></tr>`;
      return;
    }
    const today = todayIso();
    boardBody.innerHTML = state.habits.map((h) => {
      const cells = state.days.map((d) => {
        const checked = !!h.checks[d];
        const label = `${h.name} ${d} ${checked ? "已打卡" : "未打卡"}`;
        const style = checked ? `style="background:${h.color};"` : "";
        return `<td>
          <button class="cell-btn ${checked ? "checked" : ""}" ${style}
            data-action="toggle" data-habit="${h.id}" data-day="${d}"
            aria-label="${escapeHtml(label)}" aria-pressed="${checked}" title="${d}">
            ${checked ? "✓" : ""}
          </button>
        </td>`;
      }).join("");
      const streakClass = h.streak >= 3 ? "hot" : "";
      return `<tr>
        <td class="habit-col">
          <div class="habit-name">
            <span class="dot-color" style="background:${escapeHtml(h.color)}"></span>
            <span>${escapeHtml(h.name)}</span>
          </div>
        </td>
        ${cells}
        <td class="streak-col"><span class="streak-pill ${streakClass}">${h.streak} 天</span></td>
        <td class="action-col">
          <button class="del-btn" data-action="delete" data-habit="${h.id}" aria-label="刪除 ${escapeHtml(h.name)}" title="刪除">×</button>
        </td>
      </tr>`;
    }).join("");
  }

  function renderStats() {
    const habits = state.habits;
    const today = todayIso();
    $("statHabits").textContent = String(habits.length);
    let totalChecks = 0;
    let todayDone = 0;
    let best = 0;
    for (const h of habits) {
      for (const d of state.days) if (h.checks[d]) totalChecks++;
      if (h.checks[today]) todayDone++;
      if (h.streak > best) best = h.streak;
    }
    const pct = habits.length ? Math.round((todayDone / habits.length) * 100) : 0;
    $("statToday").textContent = pct + "%";
    $("statChecks").textContent = String(totalChecks);
    $("statBest").textContent = String(best);
  }

  async function addHabit() {
    const name = $("habitName").value.trim();
    const color = $("habitColor").value;
    if (!name) { setMsg("請輸入習慣名稱。", "error"); $("habitName").focus(); return; }
    const btn = $("addHabitBtn");
    btn.disabled = true;
    try {
      await api("/api/habits", { method: "POST", body: JSON.stringify({ space: state.space, name, color }) });
      $("habitName").value = "";
      setMsg("已新增習慣。", "ok");
      await loadBoard();
    } catch (e) {
      setMsg(e.message, "error");
    } finally {
      btn.disabled = false;
    }
  }

  async function toggleHabit(habitId, day) {
    const habit = state.habits.find((h) => h.id === habitId);
    if (!habit) return;
    const prev = !!habit.checks[day];
    habit.checks[day] = !prev; // optimistic
    render();
    try {
      const r = await api("/api/checkins/toggle", {
        method: "POST",
        body: JSON.stringify({ space: state.space, habitId, day }),
      });
      habit.checks[day] = !!r.checked;
      // recompute streak locally
      habit.streak = calcStreak(state.days, (d) => !!habit.checks[d]);
      render();
    } catch (e) {
      habit.checks[day] = prev;
      render();
      setMsg(e.message, "error");
    }
  }

  function calcStreak(days, hasDay) {
    let streak = 0;
    for (let i = days.length - 1; i >= 0; i--) {
      if (hasDay(days[i])) streak++;
      else break;
    }
    return streak;
  }

  async function deleteHabit(habitId) {
    const habit = state.habits.find((h) => h.id === habitId);
    if (!habit) return;
    if (!confirm(`確定要刪除「${habit.name}」嗎？打卡紀錄也會一起刪除。`)) return;
    try {
      await api(`/api/habits/${habitId}?space=${encodeURIComponent(state.space)}`, { method: "DELETE" });
      setMsg("已刪除。", "ok");
      await loadBoard();
    } catch (e) {
      setMsg(e.message, "error");
    }
  }

  function switchSpace() {
    const next = cleanSpace(spaceInput.value);
    if (!next) { setMsg("請輸入看板代號。", "error"); return; }
    state.space = next;
    spaceInput.value = next;
    syncUrl();
    loadBoard();
  }

  // events
  $("addHabitBtn").addEventListener("click", addHabit);
  $("habitName").addEventListener("keydown", (e) => { if (e.key === "Enter") addHabit(); });
  $("loadSpaceBtn").addEventListener("click", switchSpace);
  spaceInput.addEventListener("keydown", (e) => { if (e.key === "Enter") switchSpace(); });
  $("shareLink").addEventListener("click", async (e) => {
    e.preventDefault();
    syncUrl();
    try {
      await navigator.clipboard.writeText(location.href);
      setMsg("已複製看板連結。", "ok");
    } catch {
      prompt("複製這個連結：", location.href);
    }
  });
  boardBody.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    const habitId = Number(btn.dataset.habit);
    if (action === "toggle") toggleHabit(habitId, btn.dataset.day);
    if (action === "delete") deleteHabit(habitId);
  });

  // init
  state.space = getInitialSpace();
  spaceInput.value = state.space;
  syncUrl();
  loadBoard();
})();
