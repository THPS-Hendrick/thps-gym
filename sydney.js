import { audio } from "./audio.js";

const SYDNEY_CONFIG_KEY = "strength_journal_sydney_config_v1";
const SYDNEY_LOGS_KEY = "strength_journal_sydney_logs_v1";
const RING_CIRCUMFERENCE = 2 * Math.PI * 98;

const DEFAULT_CONFIG = {
  pullups: 3,
  pushups: 8,
  squats: 12,
  transitionSec: 6,
  secPerRep: 2.5
};

const sydneyState = {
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
    phase: "prep", // "prep" | "work" | "transition"
    round: 1,
    completedRounds: 0,
    exIndex: 0, // 0=Pull-ups, 1=Push-ups, 2=Squats
    repsCompletedInEx: 0,
    phaseElapsedMs: 0,
    phaseDurationMs: 5000,
    totalElapsedMs: 0,
    lastTickStamp: 0,
    lastBeatIndex: -1,
    rafId: null,
    wakeLock: null
  }
};

function loadConfig() {
  try {
    const raw = localStorage.getItem(SYDNEY_CONFIG_KEY);
    return raw ? { ...DEFAULT_CONFIG, ...JSON.parse(raw) } : { ...DEFAULT_CONFIG };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function saveConfig() {
  localStorage.setItem(SYDNEY_CONFIG_KEY, JSON.stringify(sydneyState.config));
}

function loadLocalLogs() {
  try {
    const raw = localStorage.getItem(SYDNEY_LOGS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalLogs() {
  localStorage.setItem(SYDNEY_LOGS_KEY, JSON.stringify(sydneyState.logs));
}

function getExerciseSequence() {
  const c = sydneyState.config;
  return [
    { key: "pullups", name: "Pull-ups", targetReps: c.pullups },
    { key: "pushups", name: "Push-ups", targetReps: c.pushups },
    { key: "squats", name: "Squats", targetReps: c.squats }
  ];
}

function formatClock(totalSec) {
  const sec = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function getSydneyBestSummary() {
  if (!sydneyState.logs.length) return "No attempts logged yet";
  const best = sydneyState.logs.reduce((acc, cur) => {
    const accScore = acc.rounds * 1000 + (acc.partialReps || 0);
    const curScore = cur.rounds * 1000 + (cur.partialReps || 0);
    return curScore > accScore ? cur : acc;
  }, sydneyState.logs[0]);

  const partial = best.partialReps > 0 ? ` + ${best.partialReps} ${best.partialExercise}` : "";
  return `Best: ${best.rounds} rds${partial} (${best.configLabel})`;
}

export async function fetchSydneyCloudLogs() {
  const { db, user, fsModule } = sydneyState.hooks.getFirebase();
  if (!db || !user) return;
  try {
    const colRef = fsModule.collection(db, "users", user.uid, "sydneyLogs");
    const q = fsModule.query(colRef, fsModule.orderBy("timestamp", "asc"));
    const snap = await fsModule.getDocs(q);
    const cloudLogs = [];
    snap.forEach((docSnap) => {
      cloudLogs.push({ id: docSnap.id, ...docSnap.data() });
    });
    sydneyState.logs = cloudLogs;
    saveLocalLogs();
    renderSydneyView();
    sydneyState.hooks.onLogsChanged();
  } catch (err) {
    console.warn("Could not load Sydney cloud logs:", err);
  }
}

async function persistSydneyLog(entry) {
  const { db, user, fsModule } = sydneyState.hooks.getFirebase();
  if (db && user) {
    try {
      const colRef = fsModule.collection(db, "users", user.uid, "sydneyLogs");
      const docRef = await fsModule.addDoc(colRef, entry);
      entry.id = docRef.id;
    } catch (err) {
      console.warn("Sydney cloud save failed, saving locally:", err);
      entry.id = "local_syd_" + Date.now();
    }
  } else {
    entry.id = "local_syd_" + Date.now();
  }

  sydneyState.logs.push(entry);
  sydneyState.logs.sort((a, b) => a.timestamp - b.timestamp);
  saveLocalLogs();
  renderSydneyView();
  sydneyState.hooks.onLogsChanged();
}

async function deleteSydneyLog(logId) {
  const { db, user, fsModule } = sydneyState.hooks.getFirebase();
  if (db && user && !String(logId).startsWith("local_")) {
    try {
      const docRef = fsModule.doc(db, "users", user.uid, "sydneyLogs", logId);
      await fsModule.deleteDoc(docRef);
    } catch (err) {
      console.warn("Sydney cloud delete failed:", err);
    }
  }
  sydneyState.logs = sydneyState.logs.filter((l) => l.id !== logId);
  saveLocalLogs();
  renderSydneyView();
  sydneyState.hooks.onLogsChanged();
  sydneyState.hooks.showToast("Sydney entry deleted");
}

// ============================================================
// RENDER SYDNEY SETUP & HISTORY
// ============================================================
export function renderSydneyView() {
  const c = sydneyState.config;
  const pullEl = document.getElementById("syd-pullups-val");
  if (!pullEl) return;

  pullEl.textContent = c.pullups;
  document.getElementById("syd-pushups-val").textContent = c.pushups;
  document.getElementById("syd-squats-val").textContent = c.squats;
  document.getElementById("syd-transition-val").textContent = `${c.transitionSec}s`;
  document.getElementById("syd-pace-val").textContent = `${c.secPerRep.toFixed(1)}s`;

  // Highlight matching preset chip
  document.querySelectorAll("[data-syd-preset]").forEach((btn) => {
    const [p1, p2, p3] = btn.dataset.sydPreset.split("-").map(Number);
    btn.classList.toggle("active", c.pullups === p1 && c.pushups === p2 && c.squats === p3);
  });

  // Update cue mode button in setup & player
  syncSydneyCueUI();

  // Render best & history
  const bestEl = document.getElementById("syd-best-badge");
  if (bestEl) bestEl.textContent = getSydneyBestSummary();

  const histEl = document.getElementById("syd-history-list");
  if (!histEl) return;
  histEl.innerHTML = "";

  if (sydneyState.logs.length === 0) {
    histEl.innerHTML = `<p class="muted small">No Sydney workouts logged yet. Pick your rep scheme above and hit Start!</p>`;
    return;
  }

  [...sydneyState.logs].reverse().forEach((l) => {
    const partialStr = l.partialReps > 0 ? ` + ${l.partialReps} ${l.partialExercise}` : "";
    const row = document.createElement("div");
    row.className = "history-item";
    row.innerHTML = `
      <div class="history-item-main">
        <strong>${l.dateStr} — ${l.rounds} Round${l.rounds === 1 ? "" : "s"}${partialStr}</strong>
        <span>Scheme ${l.configLabel} • Time ${formatClock(l.durationSec)}${l.notes ? " • " + l.notes : ""}</span>
      </div>
      <button class="del-btn" title="Delete entry" aria-label="Delete entry">✕</button>
    `;
    row.querySelector(".del-btn").addEventListener("click", () => {
      if (confirm("Delete this Sydney log?")) deleteSydneyLog(l.id);
    });
    histEl.appendChild(row);
  });
}

export function syncSydneyCueUI() {
  const isVoice = sydneyState.hooks.getSettings().cueMode === "voice";
  const label = isVoice ? "🗣️ Voice" : "🎵 Metronome";
  ["syd-setup-cue-btn", "syd-player-cue-btn"].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.textContent = label;
      btn.classList.toggle("active", isVoice);
    }
  });
  const audioBtn = document.getElementById("syd-audio-btn");
  if (audioBtn) {
    audioBtn.textContent = audio.enabled ? "🔊 On" : "🔇 Muted";
    audioBtn.classList.toggle("active", audio.enabled);
  }
}

// ============================================================
// INFINITE-LOOP SYDNEY PLAYER
// ============================================================
async function requestWakeLock() {
  try {
    if ("wakeLock" in navigator) {
      sydneyState.player.wakeLock = await navigator.wakeLock.request("screen");
    }
  } catch {
    // Ignore
  }
}

function releaseWakeLock() {
  if (sydneyState.player.wakeLock) {
    sydneyState.player.wakeLock.release().catch(() => {});
    sydneyState.player.wakeLock = null;
  }
}

function openSydneyPlayer() {
  audio.unlock();
  requestWakeLock();

  const p = sydneyState.player;
  p.active = true;
  p.paused = false;
  p.round = 1;
  p.completedRounds = 0;
  p.exIndex = 0;
  p.repsCompletedInEx = 0;
  p.totalElapsedMs = 0;
  p.lastTickStamp = performance.now();

  const c = sydneyState.config;
  document.getElementById("syd-player-scheme").textContent = `${c.pullups} Pull-ups • ${c.pushups} Push-ups • ${c.squats} Squats`;
  document.getElementById("syd-tempo-display").textContent = `${c.secPerRep.toFixed(1)}s/rep`;
  document.getElementById("syd-pause-btn").textContent = "Pause";
  syncSydneyCueUI();

  document.getElementById("sydney-player-modal").classList.remove("hidden");
  startSydneyPhase("prep");
  loopSydneyPlayer();
}

function closeSydneyPlayer() {
  const p = sydneyState.player;
  p.active = false;
  audio.cancelSpeech();
  if (p.rafId) cancelAnimationFrame(p.rafId);
  releaseWakeLock();
  document.getElementById("sydney-player-modal").classList.add("hidden");
}

function triggerRingPop() {
  const ring = document.getElementById("syd-pulse-ring");
  if (!ring) return;
  ring.classList.add("beat-pop");
  setTimeout(() => ring.classList.remove("beat-pop"), 110);
}

function startSydneyPhase(phase) {
  const p = sydneyState.player;
  const seq = getExerciseSequence();
  const currentEx = seq[p.exIndex];
  const settings = sydneyState.hooks.getSettings();
  const isVoice = settings.cueMode === "voice";

  p.phase = phase;
  p.phaseElapsedMs = 0;
  p.lastTickStamp = performance.now();
  p.lastBeatIndex = -1;

  const ring = document.getElementById("syd-pulse-ring");
  ring.classList.remove("phase-prep", "phase-work", "phase-rest");

  document.getElementById("syd-round-badge").textContent = `Round ${p.round}`;
  document.getElementById("syd-ex-heading").textContent = currentEx.name;

  if (phase === "prep") {
    const prepSec = settings.prepSeconds || 5;
    p.phaseDurationMs = prepSec * 1000;
    ring.classList.add("phase-prep");
    document.getElementById("syd-phase-label").textContent = "GET IN POSITION";
    document.getElementById("syd-sub-counter").textContent = `Round 1 • ${currentEx.name}`;
    if (isVoice) {
      audio.speak(`Round 1, ${currentEx.name}`, 1.1, 1.0);
    }
  } else if (phase === "work") {
    p.repsCompletedInEx = 0;
    p.phaseDurationMs = currentEx.targetReps * sydneyState.config.secPerRep * 1000;
    ring.classList.add("phase-work");
    document.getElementById("syd-phase-label").textContent = currentEx.name.toUpperCase();
    document.getElementById("syd-sub-counter").textContent = `of ${currentEx.targetReps} reps`;
    audio.playGoChime();
    triggerRingPop();
  } else if (phase === "transition") {
    p.phaseDurationMs = Math.max(3, sydneyState.config.transitionSec) * 1000;
    ring.classList.add("phase-rest");
    document.getElementById("syd-phase-label").textContent = "SWITCH STATION";
    document.getElementById("syd-sub-counter").textContent = `Next: Round ${p.round} • ${currentEx.name}`;
    if (isVoice) {
      const announcement = p.exIndex === 0 ? `Round ${p.round}, ${currentEx.name}` : `Next, ${currentEx.name}`;
      audio.speak(announcement, 1.12, 1.02);
    } else {
      audio.playSetComplete();
    }
  }
}

function loopSydneyPlayer() {
  const p = sydneyState.player;
  if (!p.active) return;

  const now = performance.now();
  const dt = now - p.lastTickStamp;
  p.lastTickStamp = now;

  if (!p.paused) {
    p.phaseElapsedMs += dt;
    if (p.phase !== "prep") {
      p.totalElapsedMs += dt;
    }
    updateSydneyPlayerUI();

    if (p.phaseElapsedMs >= p.phaseDurationMs) {
      advanceSydneyPhase();
    }
  }

  p.rafId = requestAnimationFrame(loopSydneyPlayer);
}

function updateSydneyPlayerUI() {
  const p = sydneyState.player;
  const seq = getExerciseSequence();
  const currentEx = seq[p.exIndex];
  const secPerRep = sydneyState.config.secPerRep;
  const isVoice = sydneyState.hooks.getSettings().cueMode === "voice";

  document.getElementById("syd-elapsed-clock").textContent = formatClock(p.totalElapsedMs / 1000);

  const ratio = Math.min(1, p.phaseElapsedMs / Math.max(1, p.phaseDurationMs));
  const ringFg = document.getElementById("syd-ring-progress");
  ringFg.style.strokeDashoffset = (RING_CIRCUMFERENCE * (1 - ratio)).toFixed(2);

  const bigCounter = document.getElementById("syd-big-counter");
  const subCounter = document.getElementById("syd-sub-counter");

  if (p.phase === "prep" || p.phase === "transition") {
    const remainingSec = Math.ceil((p.phaseDurationMs - p.phaseElapsedMs) / 1000);
    bigCounter.textContent = Math.max(1, remainingSec);
    // Metronome countdown ticks on the last 3 seconds (or every second during prep)
    const shouldTick = p.phase === "prep" ? remainingSec <= 3 : remainingSec <= 3;
    if (remainingSec !== p.lastBeatIndex && remainingSec > 0 && shouldTick) {
      p.lastBeatIndex = remainingSec;
      audio.playPrepTick();
      triggerRingPop();
    }
  } else if (p.phase === "work") {
    const repMs = secPerRep * 1000;
    const repIdx = Math.min(currentEx.targetReps - 1, Math.floor(p.phaseElapsedMs / repMs));
    const currentRep = repIdx + 1;

    bigCounter.textContent = currentRep;
    subCounter.textContent = `of ${currentEx.targetReps} ${currentEx.name}`;
    p.repsCompletedInEx = currentRep;

    if (repIdx !== p.lastBeatIndex) {
      p.lastBeatIndex = repIdx;
      if (isVoice) {
        audio.speak(String(currentRep), 1.15, 1.0);
      } else {
        audio.playRepComplete();
      }
      triggerRingPop();
    }
  }
}

function advanceSydneyPhase() {
  const p = sydneyState.player;
  if (p.phase === "prep" || p.phase === "transition") {
    startSydneyPhase("work");
  } else if (p.phase === "work") {
    // Move to next exercise in infinite cycle
    if (p.exIndex === 2) {
      p.completedRounds += 1;
      p.round += 1;
      p.exIndex = 0;
    } else {
      p.exIndex += 1;
    }
    startSydneyPhase("transition");
  }
}

function stopSydneyAndOpenLog() {
  const p = sydneyState.player;
  const seq = getExerciseSequence();
  const currentEx = seq[p.exIndex];

  // Calculate partial progress cleanly
  let partialExName = currentEx.name;
  let partialReps = 0;

  if (p.phase === "work") {
    // User stopped during this exercise; subtract 1 if they failed on the current rep, keep >= 0
    partialReps = Math.max(0, p.repsCompletedInEx - 1);
  } else if (p.phase === "transition" && p.exIndex > 0) {
    // They finished previous exercise(s) in this round
    const prevEx = seq[p.exIndex - 1];
    partialExName = prevEx.name;
    partialReps = prevEx.targetReps;
  }

  const rounds = p.completedRounds;
  const durationSec = Math.max(1, Math.round(p.totalElapsedMs / 1000));

  closeSydneyPlayer();
  openSydneyLogModal({
    rounds,
    partialExercise: partialExName,
    partialReps,
    durationSec
  });
}

function openSydneyLogModal(prefill) {
  const c = sydneyState.config;
  document.getElementById("syd-log-scheme").textContent = `${c.pullups} / ${c.pushups} / ${c.squats}`;
  document.getElementById("syd-log-rounds").value = prefill.rounds;
  document.getElementById("syd-log-partial-ex").value = prefill.partialExercise;
  document.getElementById("syd-log-partial-reps").value = prefill.partialReps;
  document.getElementById("syd-log-duration").value = prefill.durationSec;
  document.getElementById("syd-log-notes").value = "";
  document.getElementById("sydney-log-modal").classList.remove("hidden");
}

function closeSydneyLogModal() {
  document.getElementById("sydney-log-modal").classList.add("hidden");
}

// ============================================================
// INIT & EVENT WIRING
// ============================================================
export function initSydney(hooks) {
  sydneyState.hooks = { ...sydneyState.hooks, ...hooks };
  renderSydneyView();

  // Steppers
  const bindStepper = (minusId, plusId, key, step, min, max, isFloat = false) => {
    const minus = document.getElementById(minusId);
    const plus = document.getElementById(plusId);
    if (!minus || !plus) return;

    minus.addEventListener("click", () => {
      const val = sydneyState.config[key] - step;
      sydneyState.config[key] = isFloat ? Math.max(min, Math.round(val * 10) / 10) : Math.max(min, val);
      saveConfig();
      renderSydneyView();
    });
    plus.addEventListener("click", () => {
      const val = sydneyState.config[key] + step;
      sydneyState.config[key] = isFloat ? Math.min(max, Math.round(val * 10) / 10) : Math.min(max, val);
      saveConfig();
      renderSydneyView();
    });
  };

  bindStepper("syd-pullups-minus", "syd-pullups-plus", "pullups", 1, 1, 30);
  bindStepper("syd-pushups-minus", "syd-pushups-plus", "pushups", 1, 1, 60);
  bindStepper("syd-squats-minus", "syd-squats-plus", "squats", 1, 1, 80);
  bindStepper("syd-transition-minus", "syd-transition-plus", "transitionSec", 1, 3, 20);
  bindStepper("syd-pace-minus", "syd-pace-plus", "secPerRep", 0.5, 1.5, 6.0, true);

  // Preset chips
  document.querySelectorAll("[data-syd-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const [p1, p2, p3] = btn.dataset.sydPreset.split("-").map(Number);
      sydneyState.config.pullups = p1;
      sydneyState.config.pushups = p2;
      sydneyState.config.squats = p3;
      saveConfig();
      renderSydneyView();
    });
  });

  // Cue mode toggle buttons
  ["syd-setup-cue-btn", "syd-player-cue-btn"].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.addEventListener("click", () => {
        sydneyState.hooks.onToggleCueMode();
        syncSydneyCueUI();
      });
    }
  });

  // Start Sydney
  document.getElementById("start-sydney-btn").addEventListener("click", openSydneyPlayer);

  // Player controls
  document.getElementById("syd-player-close-btn").addEventListener("click", closeSydneyPlayer);
  document.getElementById("syd-pause-btn").addEventListener("click", () => {
    const p = sydneyState.player;
    p.paused = !p.paused;
    if (p.paused) audio.cancelSpeech();
    p.lastTickStamp = performance.now();
    document.getElementById("syd-pause-btn").textContent = p.paused ? "Resume" : "Pause";
  });
  document.getElementById("syd-skip-btn").addEventListener("click", () => {
    audio.cancelSpeech();
    advanceSydneyPhase();
  });
  document.getElementById("syd-stop-btn").addEventListener("click", stopSydneyAndOpenLog);

  document.getElementById("syd-audio-btn").addEventListener("click", () => {
    audio.enabled = !audio.enabled;
    if (!audio.enabled) audio.cancelSpeech();
    syncSydneyCueUI();
  });

  document.getElementById("syd-player-tempo-minus").addEventListener("click", () => {
    sydneyState.config.secPerRep = Math.max(1.5, Math.round((sydneyState.config.secPerRep - 0.5) * 10) / 10);
    saveConfig();
    document.getElementById("syd-tempo-display").textContent = `${sydneyState.config.secPerRep.toFixed(1)}s/rep`;
    const p = sydneyState.player;
    if (p.phase === "work") {
      const curEx = getExerciseSequence()[p.exIndex];
      p.phaseDurationMs = curEx.targetReps * sydneyState.config.secPerRep * 1000;
    }
    renderSydneyView();
  });

  document.getElementById("syd-player-tempo-plus").addEventListener("click", () => {
    sydneyState.config.secPerRep = Math.min(6.0, Math.round((sydneyState.config.secPerRep + 0.5) * 10) / 10);
    saveConfig();
    document.getElementById("syd-tempo-display").textContent = `${sydneyState.config.secPerRep.toFixed(1)}s/rep`;
    const p = sydneyState.player;
    if (p.phase === "work") {
      const curEx = getExerciseSequence()[p.exIndex];
      p.phaseDurationMs = curEx.targetReps * sydneyState.config.secPerRep * 1000;
    }
    renderSydneyView();
  });

  // Sydney Log Modal
  document.getElementById("syd-log-close-btn").addEventListener("click", closeSydneyLogModal);
  document.getElementById("syd-log-cancel-btn").addEventListener("click", closeSydneyLogModal);
  document.getElementById("syd-log-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const c = sydneyState.config;
    const entry = {
      dateStr: new Date().toISOString().slice(0, 10),
      timestamp: Date.now(),
      configLabel: `${c.pullups}/${c.pushups}/${c.squats}`,
      rounds: Math.max(0, parseInt(document.getElementById("syd-log-rounds").value, 10) || 0),
      partialExercise: document.getElementById("syd-log-partial-ex").value,
      partialReps: Math.max(0, parseInt(document.getElementById("syd-log-partial-reps").value, 10) || 0),
      durationSec: Math.max(0, parseInt(document.getElementById("syd-log-duration").value, 10) || 0),
      notes: document.getElementById("syd-log-notes").value.trim()
    };
    closeSydneyLogModal();
    await persistSydneyLog(entry);
    sydneyState.hooks.showToast("Sydney score saved!");
  });
}
