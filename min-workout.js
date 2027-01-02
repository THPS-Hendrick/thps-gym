import { audio } from "./audio.js";
import { playerTracker } from "./barTracker.js";
import { liftCam } from "./liftCam.js";

const MIN_CONFIG_KEY = "strength_journal_min_workout_config_v1";
const MIN_LOGS_KEY = "strength_journal_min_workout_logs_v1";
const RING_CIRCUMFERENCE = 2 * Math.PI * 98;

const DEFAULT_CONFIG = {
  preset: "full", // "full" | "strength" | "emom"
  eccentricSec: 3,
  pauseSec: 1,
  concentricSec: 1,
  restBetweenMovesSec: 30,
  restBetweenRoundsSec: 90,
  useBarTracker: false,
  useRepCam: false
};

// Structured Intermediate Two-Chair Workout Blocks
const WORKOUT_BLOCKS = {
  warmup: [
    { id: "wu_hip", name: "Chair Hip Flexor Stretch", type: "hold", durationSec: 30, cue: "Per side — pulse gently forward" },
    { id: "wu_jacks", name: "Jumping Jacks", type: "hold", durationSec: 45, cue: "Get warm and loose" },
    { id: "wu_ham", name: "Chair Hamstring Fold", type: "hold", durationSec: 30, cue: "Per side — flat back hinge" },
    { id: "wu_push", name: "Chair-Elevated Push-Ups", type: "reps", reps: 8, cue: "Easy reps to grease the shoulders" }
  ],
  supersets: [
    {
      label: "Superset A",
      rounds: 4,
      exercises: [
        { id: "a1_bss", name: "Bulgarian Split Squats", type: "reps", reps: 10, perSide: true, cue: "Back foot on chair • 3s down, 1s pause" },
        { id: "a2_lsit", name: "L-Sit Holds / Knee Tucks", type: "hold", durationSec: 25, cue: "Press shoulders down away from ears" }
      ]
    },
    {
      label: "Superset B",
      rounds: 4,
      exercises: [
        { id: "b1_push", name: "Deficit Chair Push-Ups", type: "reps", reps: 12, cue: "Drop chest deep below hands" },
        { id: "b2_glute", name: "Single-Leg Glute Bridges", type: "reps", reps: 10, perSide: true, cue: "Upper back on chair • 2s squeeze top" }
      ]
    },
    {
      label: "Superset C",
      rounds: 3,
      exercises: [
        { id: "c1_dips", name: "Chair-Back Dips", type: "reps", reps: 10, cue: "Push straight down so chairs stay planted" },
        { id: "c2_pike", name: "Feet-Elevated Pike Push-Ups", type: "reps", reps: 8, cue: "Walk hands closer for steeper angle" }
      ]
    }
  ],
  emom: [
    { id: "emom_1", minute: 1, name: "Chair-Elevated Burpees", target: "12–15 reps fast", durationSec: 60 },
    { id: "emom_2", minute: 2, name: "Elevated Mountain Climbers", target: "40s sprint / 20s rest", durationSec: 60 },
    { id: "emom_3", minute: 3, name: "Chair-Elevated Burpees", target: "12–15 reps fast", durationSec: 60 },
    { id: "emom_4", minute: 4, name: "Elevated Mountain Climbers", target: "40s sprint / 20s rest", durationSec: 60 },
    { id: "emom_5", minute: 5, name: "Chair-Elevated Burpees", target: "12–15 reps fast", durationSec: 60 },
    { id: "emom_6", minute: 6, name: "Elevated Mountain Climbers", target: "40s sprint / 20s rest", durationSec: 60 }
  ]
};

const minState = {
  config: loadConfig(),
  logs: loadLocalLogs(),
  queue: [],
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
    stepIndex: 0,
    phase: "prep", // "prep" | "work" | "rest"
    phaseElapsedMs: 0,
    phaseDurationMs: 5000,
    totalElapsedMs: 0,
    lastTickStamp: 0,
    lastBeatKey: "",
    rafId: null,
    wakeLock: null,
    completedSteps: 0,
    lastTrackerSession: null
  }
};

function loadConfig() {
  try {
    const raw = localStorage.getItem(MIN_CONFIG_KEY);
    return raw ? { ...DEFAULT_CONFIG, ...JSON.parse(raw) } : { ...DEFAULT_CONFIG };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function saveConfig() {
  localStorage.setItem(MIN_CONFIG_KEY, JSON.stringify(minState.config));
}

function loadLocalLogs() {
  try {
    const raw = localStorage.getItem(MIN_LOGS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalLogs() {
  localStorage.setItem(MIN_LOGS_KEY, JSON.stringify(minState.logs));
}

function formatClock(totalSec) {
  const sec = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function buildQueue(preset = minState.config.preset) {
  const q = [];
  const c = minState.config;

  if (preset === "full") {
    WORKOUT_BLOCKS.warmup.forEach((w) => {
      q.push({ ...w, blockLabel: "Warm-Up", restAfterSec: 15, isEmom: false });
    });
  }

  if (preset === "full" || preset === "strength") {
    WORKOUT_BLOCKS.supersets.forEach((ss) => {
      for (let r = 1; r <= ss.rounds; r++) {
        ss.exercises.forEach((ex, idx) => {
          const isLastInRound = idx === ss.exercises.length - 1;
          q.push({
            ...ex,
            blockLabel: `${ss.label} • Round ${r}/${ss.rounds}`,
            restAfterSec: isLastInRound ? c.restBetweenRoundsSec : c.restBetweenMovesSec,
            isEmom: false
          });
        });
      }
    });
  }

  if (preset === "full" || preset === "emom") {
    WORKOUT_BLOCKS.emom.forEach((em) => {
      q.push({
        id: em.id,
        name: em.name,
        type: "hold",
        durationSec: em.durationSec,
        cue: em.target,
        blockLabel: `EMOM Finisher • Min ${em.minute}/6`,
        restAfterSec: 0,
        isEmom: true
      });
    });
  }

  return q;
}

export function getMinWorkoutBestSummary() {
  if (!minState.logs.length) return "No chair sessions logged yet";
  const last = minState.logs[minState.logs.length - 1];
  return `Last: ${last.preset.toUpperCase()} • ${formatClock(last.durationSec)}`;
}

// ============================================================
// CLOUD SYNC (Firestore: users/{uid}/minWorkoutLogs)
// ============================================================
export async function fetchMinWorkoutCloudLogs() {
  const { db, user, fsModule } = minState.hooks.getFirebase();
  if (!db || !user) return;
  try {
    const colRef = fsModule.collection(db, "users", user.uid, "minWorkoutLogs");
    const q = fsModule.query(colRef, fsModule.orderBy("timestamp", "asc"));
    const snap = await fsModule.getDocs(q);
    const cloudLogs = [];
    snap.forEach((docSnap) => cloudLogs.push({ id: docSnap.id, ...docSnap.data() }));
    minState.logs = cloudLogs;
    saveLocalLogs();
    renderMinWorkoutView();
    minState.hooks.onLogsChanged();
  } catch (err) {
    console.warn("Could not load Min Workout cloud logs:", err);
  }
}

async function persistMinWorkoutLog(entry) {
  const { db, user, fsModule } = minState.hooks.getFirebase();
  if (db && user) {
    try {
      const colRef = fsModule.collection(db, "users", user.uid, "minWorkoutLogs");
      const docRef = await fsModule.addDoc(colRef, entry);
      entry.id = docRef.id;
    } catch (err) {
      console.warn("Min Workout cloud save failed, saving locally:", err);
      entry.id = "local_min_" + Date.now();
    }
  } else {
    entry.id = "local_min_" + Date.now();
  }

  minState.logs.push(entry);
  minState.logs.sort((a, b) => a.timestamp - b.timestamp);
  saveLocalLogs();
  renderMinWorkoutView();
  minState.hooks.onLogsChanged();
}

async function deleteMinWorkoutLog(logId) {
  const { db, user, fsModule } = minState.hooks.getFirebase();
  if (db && user && !String(logId).startsWith("local_")) {
    try {
      const docRef = fsModule.doc(db, "users", user.uid, "minWorkoutLogs", logId);
      await fsModule.deleteDoc(docRef);
    } catch (err) {
      console.warn("Min Workout cloud delete failed:", err);
    }
  }
  minState.logs = minState.logs.filter((l) => l.id !== logId);
  saveLocalLogs();
  renderMinWorkoutView();
  minState.hooks.onLogsChanged();
  minState.hooks.showToast("Min Workout entry deleted");
}

// ============================================================
// RENDER SETUP VIEW & HISTORY
// ============================================================
export function renderMinWorkoutView() {
  const c = minState.config;
  const eccEl = document.getElementById("min-ecc-val");
  if (!eccEl) return;

  eccEl.textContent = `${c.eccentricSec}s`;
  document.getElementById("min-pause-val").textContent = `${c.pauseSec}s`;
  document.getElementById("min-rest-move-val").textContent = `${c.restBetweenMovesSec}s`;
  document.getElementById("min-rest-round-val").textContent = `${c.restBetweenRoundsSec}s`;

  document.querySelectorAll("[data-min-preset]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.minPreset === c.preset);
  });

  const btBtn = document.getElementById("min-track-toggle-btn");
  if (btBtn) {
    btBtn.textContent = c.useBarTracker ? "📈 Bar Tracker: ON" : "📈 Bar Tracker: OFF";
    btBtn.classList.toggle("active", c.useBarTracker);
  }

  const camBtn = document.getElementById("min-cam-toggle-btn");
  if (camBtn) {
    camBtn.textContent = c.useRepCam ? "📹 Rep Cam: ON" : "📹 Rep Cam: OFF";
    camBtn.classList.toggle("active", c.useRepCam);
  }

  syncMinWorkoutCueUI();

  const bestEl = document.getElementById("min-best-badge");
  if (bestEl) bestEl.textContent = getMinWorkoutBestSummary();

  const histEl = document.getElementById("min-history-list");
  if (!histEl) return;
  histEl.innerHTML = "";

  if (minState.logs.length === 0) {
    histEl.innerHTML = `<p class="muted small">No Min Workout sessions yet. Grab two sturdy chairs and hit Start!</p>`;
    return;
  }

  [...minState.logs].reverse().forEach((l) => {
    const row = document.createElement("div");
    row.className = "history-item";
    row.innerHTML = `
      <div class="history-item-main">
        <strong>${l.dateStr} — ${l.preset.toUpperCase()} (${l.completedSteps}/${l.totalSteps} sets)</strong>
        <span>Time ${formatClock(l.durationSec)}${l.tempoLabel ? " • Tempo " + l.tempoLabel : ""}${l.notes ? " • " + l.notes : ""}</span>
      </div>
      <button class="del-btn" title="Delete entry" aria-label="Delete entry">✕</button>
    `;
    row.querySelector(".del-btn").addEventListener("click", () => {
      if (confirm("Delete this Min Workout log?")) deleteMinWorkoutLog(l.id);
    });
    histEl.appendChild(row);
  });
}

export function syncMinWorkoutCueUI() {
  const isVoice = minState.hooks.getSettings().cueMode === "voice";
  const label = isVoice ? "🗣️ Voice" : "🎵 Metronome";
  ["min-setup-cue-btn", "min-player-cue-btn"].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.textContent = label;
      btn.classList.toggle("active", isVoice);
    }
  });
  const audioBtn = document.getElementById("min-audio-btn");
  if (audioBtn) {
    audioBtn.textContent = audio.enabled ? "🔊 On" : "🔇 Muted";
    audioBtn.classList.toggle("active", audio.enabled);
  }
}

// ============================================================
// INFUSED PLAYER (METRONOME + VOICE + BAR TRACKER + REP CAM)
// ============================================================
async function requestWakeLock() {
  try {
    if ("wakeLock" in navigator) {
      minState.player.wakeLock = await navigator.wakeLock.request("screen");
    }
  } catch {
    // Ignore
  }
}

function releaseWakeLock() {
  if (minState.player.wakeLock) {
    minState.player.wakeLock.release().catch(() => {});
    minState.player.wakeLock = null;
  }
}

async function openMinWorkoutPlayer() {
  audio.unlock();
  await requestWakeLock();

  if (minState.config.useBarTracker) {
    await playerTracker.ensurePermission();
  }
  if (minState.config.useRepCam) {
    await liftCam.enable();
  }

  minState.queue = buildQueue();
  const p = minState.player;
  p.active = true;
  p.paused = false;
  p.stepIndex = 0;
  p.completedSteps = 0;
  p.totalElapsedMs = 0;
  p.lastTickStamp = performance.now();
  p.lastTrackerSession = null;

  document.getElementById("min-player-ecg-wrap")?.classList.add("hidden");
  document.getElementById("min-pause-btn").textContent = "Pause";
  syncMinWorkoutCueUI();

  document.getElementById("min-player-modal").classList.remove("hidden");
  startMinPhase("prep");
  loopMinPlayer();
}

function closeMinWorkoutPlayer() {
  const p = minState.player;
  p.active = false;
  audio.cancelSpeech();
  if (p.rafId) cancelAnimationFrame(p.rafId);
  playerTracker.abort();
  playerTracker.destroyMiniChart();
  liftCam.stopRecording(false);
  if (minState.config.useRepCam) liftCam.disable();
  releaseWakeLock();
  document.getElementById("min-player-modal").classList.add("hidden");
}

function triggerRingPop() {
  const ring = document.getElementById("min-pulse-ring");
  if (!ring) return;
  ring.classList.add("beat-pop");
  setTimeout(() => ring.classList.remove("beat-pop"), 110);
}

function startMinPhase(phase) {
  const p = minState.player;
  const c = minState.config;
  const step = minState.queue[p.stepIndex];
  if (!step) {
    finishMinWorkout();
    return;
  }

  const settings = minState.hooks.getSettings();
  const isVoice = settings.cueMode === "voice";

  p.phase = phase;
  p.phaseElapsedMs = 0;
  p.lastTickStamp = performance.now();
  p.lastBeatKey = "";

  const ring = document.getElementById("min-pulse-ring");
  ring.classList.remove("phase-prep", "phase-work", "phase-rest");

  const ecgWrap = document.getElementById("min-player-ecg-wrap");
  document.getElementById("min-block-badge").textContent = step.blockLabel;
  document.getElementById("min-ex-heading").textContent = step.name;
  document.getElementById("min-ex-cue").textContent = step.cue || "";

  if (phase === "prep") {
    const prepSec = settings.prepSeconds || 5;
    p.phaseDurationMs = prepSec * 1000;
    ring.classList.add("phase-prep");
    ecgWrap?.classList.add("hidden");
    document.getElementById("min-phase-label").textContent = "GET IN POSITION";
    document.getElementById("min-sub-counter").textContent = `Next: ${step.name}`;

    if (c.useBarTracker && step.type === "reps") {
      playerTracker.startCalibration();
    }
    if (c.useRepCam) {
      liftCam.prepareLiveForNextSet();
    }
    if (isVoice) {
      audio.speak(`Get ready for ${step.name}`, 1.1, 1.0);
    }
  } else if (phase === "work") {
    ecgWrap?.classList.add("hidden");
    ring.classList.add("phase-work");

    if (step.type === "reps") {
      const secPerRep = c.eccentricSec + c.pauseSec + c.concentricSec;
      const totalReps = step.perSide ? step.reps * 2 : step.reps;
      p.phaseDurationMs = totalReps * secPerRep * 1000;
      document.getElementById("min-phase-label").textContent = "DOWN • PAUSE • UP";
      document.getElementById("min-sub-counter").textContent =
        `${step.reps}${step.perSide ? "/side" : ""} reps (${c.eccentricSec}-${c.pauseSec}-${c.concentricSec})`;
    } else {
      p.phaseDurationMs = step.durationSec * 1000;
      document.getElementById("min-phase-label").textContent = step.isEmom ? "EMOM WORK" : "HOLD / WORK";
      document.getElementById("min-sub-counter").textContent = `${step.durationSec}s`;
    }

    if (c.useBarTracker && step.type === "reps") {
      playerTracker.beginRecording();
    }
    if (c.useRepCam) {
      liftCam.startRecording();
    }
    audio.playGoChime();
    triggerRingPop();
    if (isVoice) {
      audio.speak(step.isEmom ? `Go! ${step.name}` : "Go!", 1.12, 1.05);
    }
  } else if (phase === "rest") {
    p.phaseDurationMs = Math.max(5, step.restAfterSec) * 1000;
    ring.classList.add("phase-rest");
    const nextStep = minState.queue[p.stepIndex + 1];
    document.getElementById("min-phase-label").textContent = "REST";
    document.getElementById("min-sub-counter").textContent =
      nextStep ? `Up next: ${nextStep.name}` : "Cooling down";

    if (c.useBarTracker && step.type === "reps") {
      const session = playerTracker.finishSet(step.name);
      if (session) {
        p.lastTrackerSession = session;
        ecgWrap?.classList.remove("hidden");
        const sumEl = document.getElementById("min-player-ecg-summary");
        if (sumEl) {
          sumEl.textContent = `${session.repCount} reps • ${session.velocityLossPct}% vel loss • ${session.avgWobble}°/s`;
        }
        playerTracker.renderMiniChart("min-player-ecg-chart", session);
      }
    }
    if (c.useRepCam) {
      liftCam.stopRecording(true);
    }
    audio.playSetComplete();
    triggerRingPop();
    if (isVoice) {
      audio.speak(`Rest ${step.restAfterSec} seconds`, 1.08, 1.0);
    }
  }
}

function loopMinPlayer() {
  const p = minState.player;
  if (!p.active) return;

  const now = performance.now();
  const dt = now - p.lastTickStamp;
  p.lastTickStamp = now;

  if (!p.paused) {
    p.phaseElapsedMs += dt;
    if (p.phase !== "prep") p.totalElapsedMs += dt;
    updateMinPlayerUI();

    if (p.phaseElapsedMs >= p.phaseDurationMs) {
      advanceMinPhase();
    }
  }

  p.rafId = requestAnimationFrame(loopMinPlayer);
}

function updateMinPlayerUI() {
  const p = minState.player;
  const c = minState.config;
  const step = minState.queue[p.stepIndex];
  if (!step) return;

  const isVoice = minState.hooks.getSettings().cueMode === "voice";
  document.getElementById("min-elapsed-clock").textContent = formatClock(p.totalElapsedMs / 1000);

  const ratio = Math.min(1, p.phaseElapsedMs / Math.max(1, p.phaseDurationMs));
  document.getElementById("min-ring-progress").style.strokeDashoffset =
    (RING_CIRCUMFERENCE * (1 - ratio)).toFixed(2);

  const bigCounter = document.getElementById("min-big-counter");
  const subCounter = document.getElementById("min-sub-counter");

  if (p.phase === "prep" || p.phase === "rest") {
    const remainingSec = Math.max(1, Math.ceil((p.phaseDurationMs - p.phaseElapsedMs) / 1000));
    bigCounter.textContent = remainingSec;
    const key = `${p.phase}_${remainingSec}`;
    if (key !== p.lastBeatKey && remainingSec <= 3) {
      p.lastBeatKey = key;
      audio.playPrepTick();
      triggerRingPop();
    }
    return;
  }

  // Work phase
  if (step.type === "reps") {
    const secPerRep = c.eccentricSec + c.pauseSec + c.concentricSec;
    const totalReps = step.perSide ? step.reps * 2 : step.reps;
    const elapsedSec = p.phaseElapsedMs / 1000;
    const repIdx = Math.min(totalReps - 1, Math.floor(elapsedSec / secPerRep));
    const currentRep = repIdx + 1;
    const inRepSec = elapsedSec - repIdx * secPerRep;

    let tempoStage = "LOWER";
    if (inRepSec >= c.eccentricSec + c.pauseSec) tempoStage = "DRIVE UP";
    else if (inRepSec >= c.eccentricSec) tempoStage = "PAUSE";

    bigCounter.textContent = currentRep;
    subCounter.textContent = `Rep ${currentRep}/${totalReps} • ${tempoStage}`;

    const beatKey = `r${repIdx}_${tempoStage}`;
    if (beatKey !== p.lastBeatKey) {
      p.lastBeatKey = beatKey;
      if (tempoStage === "LOWER") {
        if (isVoice) audio.speakRep(currentRep, totalReps, true);
        else audio.playRepComplete();
        triggerRingPop();
      } else if (tempoStage === "PAUSE") {
        if (isVoice) audio.speak("Pause", 1.15, 1.0);
        else audio.playSubBeat();
      } else {
        if (isVoice) audio.speak("Up", 1.2, 1.08);
        else audio.playPrepTick();
      }
    }
  } else {
    const remainingSec = Math.max(1, Math.ceil((p.phaseDurationMs - p.phaseElapsedMs) / 1000));
    bigCounter.textContent = step.isEmom ? formatClock(remainingSec) : remainingSec;
    const key = `h_${remainingSec}`;
    if (key !== p.lastBeatKey) {
      p.lastBeatKey = key;
      if (remainingSec === 20 && step.isEmom) {
        if (isVoice) audio.speak("20 seconds rest", 1.12, 1.02);
        else audio.playSubBeat();
        triggerRingPop();
      } else if (remainingSec <= 3) {
        audio.playPrepTick();
        triggerRingPop();
      }
    }
  }
}

function advanceMinPhase() {
  const p = minState.player;
  const step = minState.queue[p.stepIndex];
  if (!step) return;

  if (p.phase === "prep") {
    startMinPhase("work");
  } else if (p.phase === "work") {
    p.completedSteps += 1;
    if (p.stepIndex >= minState.queue.length - 1) {
      finishMinWorkout();
    } else if (step.restAfterSec > 0) {
      startMinPhase("rest");
    } else {
      p.stepIndex += 1;
      startMinPhase("work");
    }
  } else if (p.phase === "rest") {
    p.stepIndex += 1;
    startMinPhase("prep");
  }
}

function finishMinWorkout() {
  const p = minState.player;
  const durationSec = Math.max(1, Math.round(p.totalElapsedMs / 1000));
  const completedSteps = p.completedSteps;
  const totalSteps = minState.queue.length;
  closeMinWorkoutPlayer();
  audio.playWorkoutComplete();
  if (minState.hooks.getSettings().cueMode === "voice") {
    audio.speak("Workout complete! Great work.", 1.05, 1.05);
  }
  openMinLogModal({ completedSteps, totalSteps, durationSec });
}

function stopMinAndOpenLog() {
  const p = minState.player;
  const durationSec = Math.max(1, Math.round(p.totalElapsedMs / 1000));
  const completedSteps = p.completedSteps;
  const totalSteps = minState.queue.length || 1;
  closeMinWorkoutPlayer();
  openMinLogModal({ completedSteps, totalSteps, durationSec });
}

function openMinLogModal(prefill) {
  document.getElementById("min-log-preset").textContent = minState.config.preset.toUpperCase();
  document.getElementById("min-log-sets").value = prefill.completedSteps;
  document.getElementById("min-log-total-sets").value = prefill.totalSteps;
  document.getElementById("min-log-duration").value = prefill.durationSec;
  document.getElementById("min-log-notes").value = "";
  document.getElementById("min-log-modal").classList.remove("hidden");
}

function closeMinLogModal() {
  document.getElementById("min-log-modal").classList.add("hidden");
}

// ============================================================
// INIT & EVENT WIRING
// ============================================================
export function initMinWorkout(hooks) {
  minState.hooks = { ...minState.hooks, ...hooks };
  renderMinWorkoutView();

  const bindStepper = (minusId, plusId, key, step, min, max) => {
    document.getElementById(minusId)?.addEventListener("click", () => {
      minState.config[key] = Math.max(min, minState.config[key] - step);
      saveConfig();
      renderMinWorkoutView();
    });
    document.getElementById(plusId)?.addEventListener("click", () => {
      minState.config[key] = Math.min(max, minState.config[key] + step);
      saveConfig();
      renderMinWorkoutView();
    });
  };

  bindStepper("min-ecc-minus", "min-ecc-plus", "eccentricSec", 1, 1, 6);
  bindStepper("min-pause-minus", "min-pause-plus", "pauseSec", 1, 0, 4);
  bindStepper("min-rest-move-minus", "min-rest-move-plus", "restBetweenMovesSec", 10, 10, 90);
  bindStepper("min-rest-round-minus", "min-rest-round-plus", "restBetweenRoundsSec", 15, 30, 180);

  document.querySelectorAll("[data-min-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      minState.config.preset = btn.dataset.minPreset;
      saveConfig();
      renderMinWorkoutView();
    });
  });

  document.getElementById("min-track-toggle-btn")?.addEventListener("click", () => {
    minState.config.useBarTracker = !minState.config.useBarTracker;
    saveConfig();
    renderMinWorkoutView();
  });

  document.getElementById("min-cam-toggle-btn")?.addEventListener("click", () => {
    minState.config.useRepCam = !minState.config.useRepCam;
    saveConfig();
    renderMinWorkoutView();
  });

  ["min-setup-cue-btn", "min-player-cue-btn"].forEach((id) => {
    document.getElementById(id)?.addEventListener("click", () => {
      minState.hooks.onToggleCueMode();
      syncMinWorkoutCueUI();
    });
  });

  document.getElementById("start-min-btn")?.addEventListener("click", openMinWorkoutPlayer);

  // Player controls
  document.getElementById("min-player-close-btn")?.addEventListener("click", closeMinWorkoutPlayer);
  document.getElementById("min-pause-btn")?.addEventListener("click", () => {
    const p = minState.player;
    p.paused = !p.paused;
    if (p.paused) audio.cancelSpeech();
    p.lastTickStamp = performance.now();
    document.getElementById("min-pause-btn").textContent = p.paused ? "Resume" : "Pause";
  });
  document.getElementById("min-skip-btn")?.addEventListener("click", () => {
    audio.cancelSpeech();
    advanceMinPhase();
  });
  document.getElementById("min-stop-btn")?.addEventListener("click", stopMinAndOpenLog);
  document.getElementById("min-audio-btn")?.addEventListener("click", () => {
    audio.enabled = !audio.enabled;
    if (!audio.enabled) audio.cancelSpeech();
    syncMinWorkoutCueUI();
  });

  // Log Modal
  document.getElementById("min-log-close-btn")?.addEventListener("click", closeMinLogModal);
  document.getElementById("min-log-cancel-btn")?.addEventListener("click", closeMinLogModal);
  document.getElementById("min-log-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const c = minState.config;
    const entry = {
      dateStr: new Date().toISOString().slice(0, 10),
      timestamp: Date.now(),
      preset: c.preset,
      tempoLabel: `${c.eccentricSec}-${c.pauseSec}-${c.concentricSec}`,
      completedSteps: Math.max(0, parseInt(document.getElementById("min-log-sets").value, 10) || 0),
      totalSteps: Math.max(1, parseInt(document.getElementById("min-log-total-sets").value, 10) || 1),
      durationSec: Math.max(1, parseInt(document.getElementById("min-log-duration").value, 10) || 1),
      notes: document.getElementById("min-log-notes").value.trim()
    };
    closeMinLogModal();
    await persistMinWorkoutLog(entry);
    minState.hooks.showToast("Min Workout saved!");
  });
}
