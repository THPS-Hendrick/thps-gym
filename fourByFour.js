import { audio } from "./audio.js";

const FBF_CONFIG_KEY = "strength_journal_4x4x4_config_v1";
const FBF_LOGS_KEY = "strength_journal_4x4x4_logs_v1";
const RING_CIRCUMFERENCE = 2 * Math.PI * 98;

const DEFAULT_CONFIG = {
  workSec: 240,
  restSec: 240,
  rounds: 4
};

const fbfState = {
  config: loadConfig(),
  logs: loadLocalLogs(),
  hooks: {
    getSettings: () => ({ prepSeconds: 5, cueMode: "metronome" }),
    onToggleCueMode: () => {},
    showToast: () => {},
    getFirebase: () => ({ db: null, user: null, fsModule: null }),
    onLogsChanged: () => {}
  },
  player: {
    active: false,
    paused: false,
    phase: "prep", // "prep" | "work" | "rest"
    round: 1,
    completedRounds: 0,
    phaseElapsedMs: 0,
    phaseDurationMs: 5000,
    totalElapsedMs: 0,
    lastTickStamp: 0,
    lastAnnouncedSec: -1,
    rafId: null,
    wakeLock: null
  }
};

function loadConfig() {
  try {
    const raw = localStorage.getItem(FBF_CONFIG_KEY);
    return raw ? { ...DEFAULT_CONFIG, ...JSON.parse(raw) } : { ...DEFAULT_CONFIG };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function saveConfig() {
  localStorage.setItem(FBF_CONFIG_KEY, JSON.stringify(fbfState.config));
}

function loadLocalLogs() {
  try {
    const raw = localStorage.getItem(FBF_LOGS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalLogs() {
  localStorage.setItem(FBF_LOGS_KEY, JSON.stringify(fbfState.logs));
}

function formatClock(totalSec) {
  const sec = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function formatSpokenDuration(totalSec) {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  if (m > 0 && s === 0) return `${m} ${m === 1 ? "minute" : "minutes"}`;
  if (m > 0) return `${m} ${m === 1 ? "minute" : "minutes"} ${s} seconds`;
  return `${s} seconds`;
}

function getConfigLabel(c = fbfState.config) {
  return `${formatClock(c.workSec)}/${formatClock(c.restSec)} × ${c.rounds}`;
}

function getEstimatedTotalSec(c = fbfState.config) {
  return c.workSec * c.rounds + c.restSec * Math.max(0, c.rounds - 1);
}

export function getFourByFourBestSummary() {
  if (!fbfState.logs.length) return "No attempts logged yet";
  const best = fbfState.logs.reduce((acc, cur) => {
    if (cur.rounds !== acc.rounds) return cur.rounds > acc.rounds ? cur : acc;
    return cur.timestamp > acc.timestamp ? cur : acc;
  }, fbfState.logs[0]);

  return `Best: ${best.rounds} rds • ${formatClock(best.durationSec)} (${best.configLabel})`;
}

export async function fetchFourByFourCloudLogs() {
  const { db, user, fsModule } = fbfState.hooks.getFirebase();
  if (!db || !user) return;
  try {
    const colRef = fsModule.collection(db, "users", user.uid, "fourByFourLogs");
    const q = fsModule.query(colRef, fsModule.orderBy("timestamp", "asc"));
    const snap = await fsModule.getDocs(q);
    const cloudLogs = [];
    snap.forEach((docSnap) => {
      cloudLogs.push({ id: docSnap.id, ...docSnap.data() });
    });
    fbfState.logs = cloudLogs;
    saveLocalLogs();
    renderFourByFourView();
    fbfState.hooks.onLogsChanged();
  } catch (err) {
    console.warn("Could not load 4x4x4 cloud logs:", err);
  }
}

async function persistFourByFourLog(entry) {
  const { db, user, fsModule } = fbfState.hooks.getFirebase();
  if (db && user) {
    try {
      const colRef = fsModule.collection(db, "users", user.uid, "fourByFourLogs");
      const docRef = await fsModule.addDoc(colRef, entry);
      entry.id = docRef.id;
    } catch (err) {
      console.warn("4x4x4 cloud save failed, saving locally:", err);
      entry.id = "local_fbf_" + Date.now();
    }
  } else {
    entry.id = "local_fbf_" + Date.now();
  }

  fbfState.logs.push(entry);
  fbfState.logs.sort((a, b) => a.timestamp - b.timestamp);
  saveLocalLogs();
  renderFourByFourView();
  fbfState.hooks.onLogsChanged();
}

async function deleteFourByFourLog(logId) {
  const { db, user, fsModule } = fbfState.hooks.getFirebase();
  if (db && user && !String(logId).startsWith("local_")) {
    try {
      const docRef = fsModule.doc(db, "users", user.uid, "fourByFourLogs", logId);
      await fsModule.deleteDoc(docRef);
    } catch (err) {
      console.warn("4x4x4 cloud delete failed:", err);
    }
  }
  fbfState.logs = fbfState.logs.filter((l) => l.id !== logId);
  saveLocalLogs();
  renderFourByFourView();
  fbfState.hooks.onLogsChanged();
  fbfState.hooks.showToast("4x4x4 entry deleted");
}

// ============================================================
// RENDER 4x4x4 SETUP & HISTORY
// ============================================================
export function renderFourByFourView() {
  const c = fbfState.config;
  const workEl = document.getElementById("fbf-work-val");
  if (!workEl) return;

  workEl.textContent = formatClock(c.workSec);
  document.getElementById("fbf-rest-val").textContent = formatClock(c.restSec);
  document.getElementById("fbf-rounds-val").textContent = c.rounds;
  document.getElementById("fbf-total-est").textContent =
    `Total session time: ${formatClock(getEstimatedTotalSec(c))} (${c.rounds - 1} rest ${c.rounds - 1 === 1 ? "interval" : "intervals"})`;

  document.querySelectorAll("[data-fbf-preset]").forEach((btn) => {
    const [w, r, rds] = btn.dataset.fbfPreset.split("-").map(Number);
    btn.classList.toggle("active", c.workSec === w && c.restSec === r && c.rounds === rds);
  });

  syncFourByFourCueUI();

  const bestEl = document.getElementById("fbf-best-badge");
  if (bestEl) bestEl.textContent = getFourByFourBestSummary();

  const histEl = document.getElementById("fbf-history-list");
  if (!histEl) return;
  histEl.innerHTML = "";

  if (fbfState.logs.length === 0) {
    histEl.innerHTML = `<p class="muted small">No 4x4x4 sessions logged yet. Hop on the bike and hit Start!</p>`;
    return;
  }

  [...fbfState.logs].reverse().forEach((l) => {
    const row = document.createElement("div");
    row.className = "history-item";
    const main = document.createElement("div");
    main.className = "history-item-main";
    const title = document.createElement("strong");
    title.textContent = `${l.dateStr} — ${l.rounds} Round${l.rounds === 1 ? "" : "s"}`;
    const meta = document.createElement("span");
    meta.textContent = `Scheme ${l.configLabel} • Time ${formatClock(l.durationSec)}${l.notes ? " • " + l.notes : ""}`;
    main.appendChild(title);
    main.appendChild(meta);

    const delBtn = document.createElement("button");
    delBtn.className = "del-btn";
    delBtn.title = "Delete entry";
    delBtn.setAttribute("aria-label", "Delete entry");
    delBtn.textContent = "✕";
    delBtn.addEventListener("click", () => {
      if (confirm("Delete this 4x4x4 log?")) deleteFourByFourLog(l.id);
    });

    row.appendChild(main);
    row.appendChild(delBtn);
    histEl.appendChild(row);
  });
}

export function syncFourByFourCueUI() {
  const isVoice = fbfState.hooks.getSettings().cueMode === "voice";
  const label = isVoice ? "🗣️ Voice" : "🎵 Metronome";
  ["fbf-setup-cue-btn", "fbf-player-cue-btn"].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.textContent = label;
      btn.classList.toggle("active", isVoice);
    }
  });
  const audioBtn = document.getElementById("fbf-audio-btn");
  if (audioBtn) {
    audioBtn.textContent = audio.enabled ? "🔊 On" : "🔇 Muted";
    audioBtn.classList.toggle("active", audio.enabled);
  }
}

// ============================================================
// INTERVAL TIMER PLAYER (WORK → REST × ROUNDS)
// ============================================================
async function requestWakeLock() {
  try {
    if ("wakeLock" in navigator) {
      fbfState.player.wakeLock = await navigator.wakeLock.request("screen");
    }
  } catch {
    // Ignore
  }
}

function releaseWakeLock() {
  if (fbfState.player.wakeLock) {
    fbfState.player.wakeLock.release().catch(() => {});
    fbfState.player.wakeLock = null;
  }
}

function openFourByFourPlayer() {
  audio.unlock();
  requestWakeLock();

  const p = fbfState.player;
  const c = fbfState.config;
  p.active = true;
  p.paused = false;
  p.round = 1;
  p.completedRounds = 0;
  p.totalElapsedMs = 0;
  p.lastTickStamp = performance.now();

  document.getElementById("fbf-player-scheme").textContent =
    `${formatClock(c.workSec)} Hard • ${formatClock(c.restSec)} Rest • ${c.rounds} Rounds`;
  document.getElementById("fbf-pause-btn").textContent = "Pause";
  syncFourByFourCueUI();

  document.getElementById("fbf-player-modal").classList.remove("hidden");
  startFourByFourPhase("prep");
  loopFourByFourPlayer();
}

function closeFourByFourPlayer() {
  const p = fbfState.player;
  p.active = false;
  audio.cancelSpeech();
  if (p.rafId) cancelAnimationFrame(p.rafId);
  releaseWakeLock();
  document.getElementById("fbf-player-modal").classList.add("hidden");
}

function triggerRingPop() {
  const ring = document.getElementById("fbf-pulse-ring");
  if (!ring) return;
  ring.classList.add("beat-pop");
  setTimeout(() => ring.classList.remove("beat-pop"), 110);
}

function startFourByFourPhase(phase) {
  const p = fbfState.player;
  const c = fbfState.config;
  const settings = fbfState.hooks.getSettings();
  const isVoice = settings.cueMode === "voice";

  p.phase = phase;
  p.phaseElapsedMs = 0;
  p.lastTickStamp = performance.now();
  p.lastAnnouncedSec = -1;

  const ring = document.getElementById("fbf-pulse-ring");
  ring.classList.remove("phase-prep", "phase-work", "phase-rest");

  const addRestBtn = document.getElementById("fbf-add-rest-btn");
  document.getElementById("fbf-round-badge").textContent = `Round ${p.round} of ${c.rounds}`;

  if (phase === "prep") {
    const prepSec = settings.prepSeconds || 5;
    p.phaseDurationMs = prepSec * 1000;
    ring.classList.add("phase-prep");
    addRestBtn.classList.add("hidden");
    document.getElementById("fbf-phase-heading").textContent = "Assault Bike — Ready";
    document.getElementById("fbf-phase-label").textContent = "GET IN POSITION";
    document.getElementById("fbf-sub-counter").textContent = `Round 1 of ${c.rounds} • ${formatClock(c.workSec)} hard`;
    if (isVoice) {
      audio.speak(`Round 1, ${formatSpokenDuration(c.workSec)} hard`, 1.08, 1.0);
    }
  } else if (phase === "work") {
    p.phaseDurationMs = c.workSec * 1000;
    ring.classList.add("phase-work");
    addRestBtn.classList.add("hidden");
    document.getElementById("fbf-phase-heading").textContent = "Assault Bike — Hard Effort";
    document.getElementById("fbf-phase-label").textContent = "PUSH HARD";
    document.getElementById("fbf-sub-counter").textContent = `Round ${p.round} of ${c.rounds}`;
    audio.playGoChime();
    triggerRingPop();
    if (isVoice) {
      audio.speak(`Go! Round ${p.round}`, 1.1, 1.05);
    }
  } else if (phase === "rest") {
    p.phaseDurationMs = c.restSec * 1000;
    ring.classList.add("phase-rest");
    addRestBtn.classList.remove("hidden");
    document.getElementById("fbf-phase-heading").textContent = "Rest & Recover";
    document.getElementById("fbf-phase-label").textContent = "REST";
    document.getElementById("fbf-sub-counter").textContent = `Next: Round ${p.round + 1} of ${c.rounds}`;
    audio.playSetComplete();
    triggerRingPop();
    if (isVoice) {
      audio.speak(`Rest ${formatSpokenDuration(c.restSec)}`, 1.08, 1.0);
    }
  }
}

function loopFourByFourPlayer() {
  const p = fbfState.player;
  if (!p.active) return;

  const now = performance.now();
  const dt = now - p.lastTickStamp;
  p.lastTickStamp = now;

  if (!p.paused) {
    p.phaseElapsedMs += dt;
    if (p.phase !== "prep") {
      p.totalElapsedMs += dt;
    }
    updateFourByFourPlayerUI();

    if (p.phaseElapsedMs >= p.phaseDurationMs) {
      advanceFourByFourPhase();
    }
  }

  p.rafId = requestAnimationFrame(loopFourByFourPlayer);
}

function updateFourByFourPlayerUI() {
  const p = fbfState.player;
  const c = fbfState.config;
  const isVoice = fbfState.hooks.getSettings().cueMode === "voice";

  document.getElementById("fbf-elapsed-clock").textContent = formatClock(p.totalElapsedMs / 1000);

  const ratio = Math.min(1, p.phaseElapsedMs / Math.max(1, p.phaseDurationMs));
  const ringFg = document.getElementById("fbf-ring-progress");
  ringFg.style.strokeDashoffset = (RING_CIRCUMFERENCE * (1 - ratio)).toFixed(2);

  const remainingSec = Math.max(1, Math.ceil((p.phaseDurationMs - p.phaseElapsedMs) / 1000));
  const bigCounter = document.getElementById("fbf-big-counter");
  bigCounter.textContent = p.phase === "prep" ? remainingSec : formatClock(remainingSec);

  if (remainingSec !== p.lastAnnouncedSec) {
    p.lastAnnouncedSec = remainingSec;

    if (p.phase === "prep") {
      if (remainingSec <= 3) {
        audio.playPrepTick();
        triggerRingPop();
      }
    } else if (p.phase === "work") {
      const halfway = Math.floor(c.workSec / 2);
      if (c.workSec >= 60 && remainingSec === halfway) {
        if (isVoice) audio.speak("Halfway", 1.1, 1.02);
        else audio.playSubBeat();
        triggerRingPop();
      } else if (c.workSec > 90 && remainingSec === 60) {
        if (isVoice) audio.speak("1 minute left", 1.1, 1.02);
        else audio.playSubBeat();
        triggerRingPop();
      } else if (c.workSec >= 30 && remainingSec === 10) {
        if (isVoice) audio.speak("10 seconds", 1.12, 1.05);
        else audio.playPrepTick();
        triggerRingPop();
      } else if (remainingSec <= 3) {
        audio.playPrepTick();
        triggerRingPop();
      }
    } else if (p.phase === "rest") {
      if (c.restSec >= 30 && remainingSec === 10) {
        if (isVoice) audio.speak("10 seconds, get ready", 1.1, 1.02);
        else audio.playPrepTick();
        triggerRingPop();
      } else if (remainingSec <= 3) {
        audio.playPrepTick();
        triggerRingPop();
      }
    }
  }
}

function advanceFourByFourPhase() {
  const p = fbfState.player;
  const c = fbfState.config;

  if (p.phase === "prep") {
    startFourByFourPhase("work");
  } else if (p.phase === "work") {
    p.completedRounds += 1;
    if (p.round >= c.rounds) {
      finishFourByFourWorkout();
    } else {
      startFourByFourPhase("rest");
    }
  } else if (p.phase === "rest") {
    p.round += 1;
    startFourByFourPhase("work");
  }
}

function finishFourByFourWorkout() {
  const p = fbfState.player;
  const isVoice = fbfState.hooks.getSettings().cueMode === "voice";
  const rounds = p.completedRounds;
  const durationSec = Math.max(1, Math.round(p.totalElapsedMs / 1000));

  closeFourByFourPlayer();
  audio.playWorkoutComplete();
  if (isVoice) {
    audio.speak("Workout complete! Great effort.", 1.05, 1.05);
  }
  openFourByFourLogModal({ rounds, durationSec });
}

function stopFourByFourAndOpenLog() {
  const p = fbfState.player;
  const rounds = p.completedRounds;
  const durationSec = Math.max(1, Math.round(p.totalElapsedMs / 1000));

  closeFourByFourPlayer();
  openFourByFourLogModal({ rounds, durationSec });
}

function openFourByFourLogModal(prefill) {
  const c = fbfState.config;
  document.getElementById("fbf-log-scheme").textContent =
    `${formatClock(c.workSec)} Work / ${formatClock(c.restSec)} Rest × ${c.rounds} Rounds`;
  document.getElementById("fbf-log-rounds").value = prefill.rounds;
  document.getElementById("fbf-log-duration").value = prefill.durationSec;
  document.getElementById("fbf-log-notes").value = "";
  document.getElementById("fbf-log-modal").classList.remove("hidden");
}

function closeFourByFourLogModal() {
  document.getElementById("fbf-log-modal").classList.add("hidden");
}

// ============================================================
// INIT & EVENT WIRING
// ============================================================
export function initFourByFour(hooks) {
  fbfState.hooks = { ...fbfState.hooks, ...hooks };
  renderFourByFourView();

  const bindStepper = (minusId, plusId, key, step, min, max) => {
    const minus = document.getElementById(minusId);
    const plus = document.getElementById(plusId);
    if (!minus || !plus) return;

    minus.addEventListener("click", () => {
      fbfState.config[key] = Math.max(min, fbfState.config[key] - step);
      saveConfig();
      renderFourByFourView();
    });
    plus.addEventListener("click", () => {
      fbfState.config[key] = Math.min(max, fbfState.config[key] + step);
      saveConfig();
      renderFourByFourView();
    });
  };

  bindStepper("fbf-work-minus", "fbf-work-plus", "workSec", 30, 30, 600);
  bindStepper("fbf-rest-minus", "fbf-rest-plus", "restSec", 30, 30, 600);
  bindStepper("fbf-rounds-minus", "fbf-rounds-plus", "rounds", 1, 1, 12);

  document.querySelectorAll("[data-fbf-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const [w, r, rds] = btn.dataset.fbfPreset.split("-").map(Number);
      fbfState.config.workSec = w;
      fbfState.config.restSec = r;
      fbfState.config.rounds = rds;
      saveConfig();
      renderFourByFourView();
    });
  });

  ["fbf-setup-cue-btn", "fbf-player-cue-btn"].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.addEventListener("click", () => {
        fbfState.hooks.onToggleCueMode();
        syncFourByFourCueUI();
      });
    }
  });

  document.getElementById("start-fbf-btn").addEventListener("click", openFourByFourPlayer);

  // Player controls
  document.getElementById("fbf-player-close-btn").addEventListener("click", closeFourByFourPlayer);
  document.getElementById("fbf-pause-btn").addEventListener("click", () => {
    const p = fbfState.player;
    p.paused = !p.paused;
    if (p.paused) audio.cancelSpeech();
    p.lastTickStamp = performance.now();
    document.getElementById("fbf-pause-btn").textContent = p.paused ? "Resume" : "Pause";
  });
  document.getElementById("fbf-skip-btn").addEventListener("click", () => {
    audio.cancelSpeech();
    advanceFourByFourPhase();
  });
  document.getElementById("fbf-add-rest-btn").addEventListener("click", () => {
    if (fbfState.player.phase === "rest") {
      fbfState.player.phaseDurationMs += 30000;
      fbfState.hooks.showToast("+30s added to rest");
    }
  });
  document.getElementById("fbf-stop-btn").addEventListener("click", stopFourByFourAndOpenLog);

  document.getElementById("fbf-audio-btn").addEventListener("click", () => {
    audio.enabled = !audio.enabled;
    if (!audio.enabled) audio.cancelSpeech();
    syncFourByFourCueUI();
  });

  // Log Modal
  document.getElementById("fbf-log-close-btn").addEventListener("click", closeFourByFourLogModal);
  document.getElementById("fbf-log-cancel-btn").addEventListener("click", closeFourByFourLogModal);
  document.getElementById("fbf-log-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const entry = {
      dateStr: new Date().toISOString().slice(0, 10),
      timestamp: Date.now(),
      configLabel: getConfigLabel(),
      rounds: Math.max(0, parseInt(document.getElementById("fbf-log-rounds").value, 10) || 0),
      durationSec: Math.max(1, parseInt(document.getElementById("fbf-log-duration").value, 10) || 1),
      notes: document.getElementById("fbf-log-notes").value.trim()
    };
    closeFourByFourLogModal();
    await persistFourByFourLog(entry);
    fbfState.hooks.showToast("4x4x4 session saved!");
  });
}
