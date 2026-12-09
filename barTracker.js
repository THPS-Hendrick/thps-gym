import { audio } from "./audio.js";

const BT_CONFIG_KEY = "strength_journal_bartracker_config_v1";
const BT_LOGS_KEY = "strength_journal_bartracker_logs_v1";

const DEFAULT_CONFIG = {
  exerciseLabel: "Barbell Squat",
  mount: "chest", // "chest" | "barbell"
  sensitivity: 1.0, // 0.6 (less sensitive) to 1.6 (more sensitive)
  prepSec: 5
};

const btState = {
  config: loadConfig(),
  logs: loadLocalLogs(),
  chartInstance: null,
  playerChartInstance: null,
  lastCompletedSession: null,
  hooks: {
    getSettings: () => ({ prepSeconds: 5, cueMode: "metronome" }),
    onToggleCueMode: () => {},
    showToast: () => {},
    getFirebase: () => ({ db: null, user: null, fsModule: null }),
    onLogsChanged: () => {}
  },
  rec: createEmptyRecorder()
};

function createEmptyRecorder() {
  return {
    active: false,
    mode: "standalone", // "standalone" | "player"
    phase: "idle", // "idle" | "prep" | "recording"
    prepTimerId: null,
    prepRemaining: 5,
    startTimeMs: 0,
    lastSampleTs: 0,
    gSum: { x: 0, y: 0, z: 0 },
    gCount: 0,
    gUnit: { x: 0, y: 1, z: 0 },
    vel: 0,
    pos: 0,
    trace: [],
    lastTraceSaveMs: 0,
    repPhase: "top",
    repCount: 0,
    repStartMs: 0,
    minPosInRep: 0,
    maxVelUpInRep: 0,
    wobbleSumInRep: 0,
    wobbleCountInRep: 0,
    repStats: [],
    wakeLock: null
  };
}

function loadConfig() {
  try {
    const raw = localStorage.getItem(BT_CONFIG_KEY);
    return raw ? { ...DEFAULT_CONFIG, ...JSON.parse(raw) } : { ...DEFAULT_CONFIG };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function saveConfig() {
  localStorage.setItem(BT_CONFIG_KEY, JSON.stringify(btState.config));
}

function loadLocalLogs() {
  try {
    const raw = localStorage.getItem(BT_LOGS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalLogs() {
  localStorage.setItem(BT_LOGS_KEY, JSON.stringify(btState.logs));
}

export function getBarTrackerBestSummary() {
  if (!btState.logs.length) return "No tracked sets yet";
  const last = btState.logs[btState.logs.length - 1];
  return `Last: ${last.repCount} reps • ${last.velocityLossPct}% vel loss`;
}

// ============================================================
// CLOUD SYNC (Firestore: users/{uid}/barTrackerLogs)
// ============================================================
export async function fetchBarTrackerCloudLogs() {
  const { db, user, fsModule } = btState.hooks.getFirebase();
  if (!db || !user) return;
  try {
    const colRef = fsModule.collection(db, "users", user.uid, "barTrackerLogs");
    const q = fsModule.query(colRef, fsModule.orderBy("timestamp", "asc"));
    const snap = await fsModule.getDocs(q);
    const cloudLogs = [];
    snap.forEach((docSnap) => {
      cloudLogs.push({ id: docSnap.id, ...docSnap.data() });
    });
    btState.logs = cloudLogs;
    saveLocalLogs();
    renderBarTrackerView();
    btState.hooks.onLogsChanged();
  } catch (err) {
    console.warn("Could not load Bar Tracker cloud logs:", err);
  }
}

async function persistBarTrackerLog(entry) {
  const { db, user, fsModule } = btState.hooks.getFirebase();
  if (db && user) {
    try {
      const colRef = fsModule.collection(db, "users", user.uid, "barTrackerLogs");
      const docRef = await fsModule.addDoc(colRef, entry);
      entry.id = docRef.id;
    } catch (err) {
      console.warn("Bar Tracker cloud save failed, saving locally:", err);
      entry.id = "local_bt_" + Date.now();
    }
  } else {
    entry.id = "local_bt_" + Date.now();
  }

  btState.logs.push(entry);
  btState.logs.sort((a, b) => a.timestamp - b.timestamp);
  saveLocalLogs();
  renderBarTrackerView();
  btState.hooks.onLogsChanged();
}

async function deleteBarTrackerLog(logId) {
  const { db, user, fsModule } = btState.hooks.getFirebase();
  if (db && user && !String(logId).startsWith("local_")) {
    try {
      const docRef = fsModule.doc(db, "users", user.uid, "barTrackerLogs", logId);
      await fsModule.deleteDoc(docRef);
    } catch (err) {
      console.warn("Bar Tracker cloud delete failed:", err);
    }
  }
  btState.logs = btState.logs.filter((l) => l.id !== logId);
  saveLocalLogs();
  renderBarTrackerView();
  btState.hooks.onLogsChanged();
  btState.hooks.showToast("Tracked set deleted");
}

// ============================================================
// SENSOR PERMISSIONS & WAKE LOCK
// ============================================================
export async function requestMotionPermission() {
  if (typeof DeviceMotionEvent === "undefined") {
    btState.hooks.showToast("Motion sensors not supported on this device/browser.");
    return false;
  }
  if (typeof DeviceMotionEvent.requestPermission === "function") {
    try {
      const res = await DeviceMotionEvent.requestPermission();
      if (res !== "granted") {
        btState.hooks.showToast("Motion sensor permission denied.");
        return false;
      }
    } catch (err) {
      console.error("Motion permission error:", err);
      btState.hooks.showToast("Could not request motion permission.");
      return false;
    }
  }
  return true;
}

async function requestWakeLock() {
  try {
    if ("wakeLock" in navigator) {
      btState.rec.wakeLock = await navigator.wakeLock.request("screen");
    }
  } catch {
    // Ignore
  }
}

function releaseWakeLock() {
  if (btState.rec.wakeLock) {
    btState.rec.wakeLock.release().catch(() => {});
    btState.rec.wakeLock = null;
  }
}

// ============================================================
// MOTION SIGNAL PROCESSING (60Hz -> Drift-Free ECG + Rep Counter)
// ============================================================
function resetRecorderBuffers(mode) {
  const r = btState.rec;
  r.active = true;
  r.mode = mode;
  r.phase = "prep";
  r.gSum = { x: 0, y: 0, z: 0 };
  r.gCount = 0;
  r.gUnit = { x: 0, y: 1, z: 0 };
  r.vel = 0;
  r.pos = 0;
  r.trace = [];
  r.lastTraceSaveMs = -100;
  r.lastSampleTs = 0;
  r.repPhase = "top";
  r.repCount = 0;
  r.repStats = [];
}

function finalizeGravityCalibration() {
  const r = btState.rec;
  if (r.gCount > 0) {
    const gx = r.gSum.x / r.gCount;
    const gy = r.gSum.y / r.gCount;
    const gz = r.gSum.z / r.gCount;
    const mag = Math.sqrt(gx * gx + gy * gy + gz * gz) || 9.81;
    r.gUnit = { x: gx / mag, y: gy / mag, z: gz / mag };
  }
  r.phase = "recording";
  r.startTimeMs = performance.now();
  r.lastSampleTs = r.startTimeMs;
}

function buildSessionSummary(exerciseLabel) {
  const r = btState.rec;
  if (r.trace.length < 5) return null;

  const durationSec = r.trace[r.trace.length - 1].t;
  const stats = r.repStats;

  let velocityLossPct = 0;
  let worstWobbleRep = null;
  let avgWobble = 0;

  if (stats.length >= 2) {
    const speeds = stats.map((s) => s.peakSpeed).filter((v) => v > 0);
    if (speeds.length >= 2) {
      const fastest = Math.max(...speeds);
      const lastSpeed = speeds[speeds.length - 1];
      velocityLossPct = Math.max(0, Math.round(((fastest - lastSpeed) / fastest) * 100));
    }
  }

  if (stats.length >= 1) {
    const worst = stats.reduce((a, b) => (b.avgWobble > a.avgWobble ? b : a), stats[0]);
    worstWobbleRep = worst.rep;
    avgWobble = Math.round(stats.reduce((sum, s) => sum + s.avgWobble, 0) / stats.length);
  } else {
    avgWobble = Math.round(r.trace.reduce((sum, pt) => sum + pt.w, 0) / r.trace.length);
  }

  return {
    dateStr: new Date().toISOString().slice(0, 10),
    timestamp: Date.now(),
    exerciseLabel,
    mount: btState.config.mount,
    repCount: r.repCount,
    durationSec,
    velocityLossPct,
    avgWobble,
    worstWobbleRep,
    repStats: stats,
    trace: r.trace
  };
}

function handleDeviceMotion(event) {
  const r = btState.rec;
  if (!r.active) return;

  const accG = event.accelerationIncludingGravity;
  const accLin = event.acceleration;
  const rot = event.rotationRate;

  // Phase 1: Calibrate gravity vector while user stands/holds still in position
  if (r.phase === "prep") {
    if (accG && accG.x != null && accG.y != null && accG.z != null) {
      r.gSum.x += accG.x;
      r.gSum.y += accG.y;
      r.gSum.z += accG.z;
      r.gCount += 1;
    }
    return;
  }

  if (r.phase !== "recording") return;

  const now = performance.now();
  const dt = r.lastSampleTs ? Math.min(0.1, (now - r.lastSampleTs) / 1000) : 0.016;
  r.lastSampleTs = now;
  if (dt <= 0) return;

  // 1. Get linear acceleration
  let ax = 0, ay = 0, az = 0;
  if (accLin && accLin.x != null && accLin.y != null && accLin.z != null) {
    ax = accLin.x;
    ay = accLin.y;
    az = accLin.z;
  } else if (accG && accG.x != null) {
    ax = accG.x - r.gUnit.x * 9.81;
    ay = accG.y - r.gUnit.y * 9.81;
    az = accG.z - r.gUnit.z * 9.81;
  }

  const clampLimit = btState.config.mount === "barbell" ? 14 : 18;
  ax = Math.max(-clampLimit, Math.min(clampLimit, ax));
  ay = Math.max(-clampLimit, Math.min(clampLimit, ay));
  az = Math.max(-clampLimit, Math.min(clampLimit, az));

  const aVert = -(ax * r.gUnit.x + ay * r.gUnit.y + az * r.gUnit.z);

  // 2. Leaky integration (high-pass damping prevents drift)
  const velDecay = Math.exp(-dt * 1.4);
  const posDecay = Math.exp(-dt * 0.9);
  r.vel = r.vel * velDecay + aVert * dt;
  r.pos = r.pos * posDecay + r.vel * dt;

  // 3. Wobble metric from gyroscope (deg/s magnitude)
  let wobble = 0;
  if (rot && (rot.alpha != null || rot.beta != null || rot.gamma != null)) {
    const ra = rot.alpha || 0;
    const rb = rot.beta || 0;
    const rg = rot.gamma || 0;
    wobble = Math.sqrt(ra * ra + rb * rb + rg * rg);
  }

  r.wobbleSumInRep += wobble;
  r.wobbleCountInRep += 1;

  // 4. Rep detection state machine
  const sens = btState.config.sensitivity || 1.0;
  const downThresh = -0.055 / sens;
  const upThresh = 0.025 / sens;
  const minRepMs = 650;

  if (r.repPhase === "top") {
    if (r.pos < downThresh) {
      r.repPhase = "down";
      r.repStartMs = now;
      r.minPosInRep = r.pos;
      r.maxVelUpInRep = 0;
      r.wobbleSumInRep = wobble;
      r.wobbleCountInRep = 1;
    }
  } else if (r.repPhase === "down") {
    if (r.pos < r.minPosInRep) r.minPosInRep = r.pos;
    if (r.vel > 0.12 / sens) {
      r.repPhase = "up";
    }
  } else if (r.repPhase === "up") {
    if (r.vel > r.maxVelUpInRep) r.maxVelUpInRep = r.vel;
    if (r.pos > upThresh && (now - r.repStartMs) >= minRepMs) {
      r.repCount += 1;
      const repDur = Math.round(((now - r.repStartMs) / 1000) * 100) / 100;
      const avgWobble = Math.round((r.wobbleSumInRep / Math.max(1, r.wobbleCountInRep)) * 10) / 10;
      const peakSpeed = Math.round(r.maxVelUpInRep * 100) / 100;

      r.repStats.push({
        rep: r.repCount,
        durationSec: repDur,
        peakSpeed,
        avgWobble
      });

      // Only play rep audio in standalone mode (main player already has its own metronome/voice)
      if (r.mode === "standalone") {
        const isVoice = btState.hooks.getSettings().cueMode === "voice";
        if (isVoice) {
          audio.speak(String(r.repCount), 1.15, 1.0);
        } else {
          audio.playRepComplete();
        }
        const countEl = document.getElementById("bt-live-reps");
        if (countEl) countEl.textContent = r.repCount;
      }

      r.repPhase = "top";
    }
  }

  // 5. Downsample ECG trace to ~10 Hz (capped at 600 points = 60s)
  const elapsedMs = now - r.startTimeMs;
  if (elapsedMs - r.lastTraceSaveMs >= 100 && r.trace.length < 600) {
    r.lastTraceSaveMs = elapsedMs;
    r.trace.push({
      t: Math.round((elapsedMs / 1000) * 10) / 10,
      y: Math.round(r.pos * 1000) / 10,
      w: Math.round(wobble)
    });

    if (r.mode === "standalone") {
      const clockEl = document.getElementById("bt-live-clock");
      if (clockEl) clockEl.textContent = `${(elapsedMs / 1000).toFixed(1)}s`;
      const wobEl = document.getElementById("bt-live-wobble");
      if (wobEl) wobEl.textContent = `${Math.round(wobble)}°/s`;
    }
  }
}

// ============================================================
// REUSABLE PLAYER TRACKER API (For Main Strength Plan Lifts)
// ============================================================
export const playerTracker = {
  async ensurePermission() {
    return requestMotionPermission();
  },

  startCalibration() {
    this.abort();
    resetRecorderBuffers("player");
    window.addEventListener("devicemotion", handleDeviceMotion);
  },

  beginRecording() {
    if (!btState.rec.active || btState.rec.mode !== "player") {
      resetRecorderBuffers("player");
      window.addEventListener("devicemotion", handleDeviceMotion);
    }
    finalizeGravityCalibration();
  },

  finishSet(exerciseLabel) {
    const r = btState.rec;
    if (!r.active || r.mode !== "player") return null;
    r.active = false;
    r.phase = "idle";
    window.removeEventListener("devicemotion", handleDeviceMotion);
    return buildSessionSummary(exerciseLabel);
  },

  abort() {
    const r = btState.rec;
    if (r.mode === "player" && r.active) {
      r.active = false;
      r.phase = "idle";
      window.removeEventListener("devicemotion", handleDeviceMotion);
    }
  },

  renderMiniChart(canvasId, session) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || !session || !session.trace) return;

    if (btState.playerChartInstance) {
      btState.playerChartInstance.destroy();
      btState.playerChartInstance = null;
    }

    btState.playerChartInstance = buildEcgChartInstance(canvas, session);
  },

  destroyMiniChart() {
    if (btState.playerChartInstance) {
      btState.playerChartInstance.destroy();
      btState.playerChartInstance = null;
    }
  }
};

// ============================================================
// STANDALONE FUN WORKOUTS BAR TRACKER CONTROLS
// ============================================================
async function startTrackingSession() {
  audio.unlock();
  const ok = await requestMotionPermission();
  if (!ok) return;

  await requestWakeLock();
  resetRecorderBuffers("standalone");

  const r = btState.rec;
  r.prepRemaining = btState.config.prepSec || 5;

  document.getElementById("bt-live-reps").textContent = "0";
  document.getElementById("bt-live-clock").textContent = "0.0s";
  document.getElementById("bt-live-wobble").textContent = "0°/s";
  document.getElementById("bt-live-status").textContent = `Hold still — Calibrating (${r.prepRemaining}s)`;
  document.getElementById("bt-start-btn").classList.add("hidden");
  document.getElementById("bt-stop-btn").classList.remove("hidden");

  window.addEventListener("devicemotion", handleDeviceMotion);
  audio.playPrepTick();

  r.prepTimerId = setInterval(() => {
    r.prepRemaining -= 1;
    if (r.prepRemaining > 0) {
      document.getElementById("bt-live-status").textContent = `Hold still — Calibrating (${r.prepRemaining}s)`;
      audio.playPrepTick();
    } else {
      clearInterval(r.prepTimerId);
      r.prepTimerId = null;
      finalizeGravityCalibration();
      document.getElementById("bt-live-status").textContent = "● Recording — Lift now!";
      audio.playGoChime();
    }
  }, 1000);
}

function stopTrackingSession() {
  const r = btState.rec;
  if (!r.active || r.mode !== "standalone") return;

  r.active = false;
  r.phase = "idle";
  if (r.prepTimerId) {
    clearInterval(r.prepTimerId);
    r.prepTimerId = null;
  }
  window.removeEventListener("devicemotion", handleDeviceMotion);
  releaseWakeLock();

  document.getElementById("bt-start-btn").classList.remove("hidden");
  document.getElementById("bt-stop-btn").classList.add("hidden");
  document.getElementById("bt-live-status").textContent = "Ready to track";

  const session = buildSessionSummary(btState.config.exerciseLabel);
  if (!session) {
    btState.hooks.showToast("Recording too short — no trace captured.");
    return;
  }

  audio.playSetComplete();
  btState.lastCompletedSession = session;
  renderEcgChart(session);
  document.getElementById("bt-save-btn").classList.remove("hidden");
  btState.hooks.showToast(`Captured ${session.repCount} reps (${session.durationSec}s)`);
}

// ============================================================
// SHARED ECG CHART BUILDER & STANDALONE HISTORY
// ============================================================
function buildEcgChartInstance(canvas, session) {
  const labels = session.trace.map((pt) => `${pt.t}s`);
  const pathData = session.trace.map((pt) => pt.y);
  const wobbleData = session.trace.map((pt) => pt.w);

  return new Chart(canvas, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "Vertical Path (ECG)",
          data: pathData,
          borderColor: "#38bdf8",
          backgroundColor: "rgba(56, 189, 248, 0.12)",
          fill: true,
          tension: 0.3,
          borderWidth: 2.2,
          pointRadius: 0,
          yAxisID: "y"
        },
        {
          label: "Wobble (°/s)",
          data: wobbleData,
          borderColor: "#f59e0b",
          borderDash: [4, 4],
          tension: 0.25,
          borderWidth: 1.5,
          pointRadius: 0,
          yAxisID: "y1"
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: { mode: "index", intersect: false },
      plugins: { legend: { display: false } },
      scales: {
        x: {
          ticks: { color: "#94a3b8", maxTicksLimit: 7 },
          grid: { color: "rgba(38, 53, 84, 0.45)" }
        },
        y: {
          position: "left",
          ticks: { color: "#38bdf8" },
          grid: { color: "rgba(38, 53, 84, 0.45)" }
        },
        y1: {
          position: "right",
          min: 0,
          ticks: { color: "#f59e0b" },
          grid: { drawOnChartArea: false }
        }
      }
    }
  });
}

function renderEcgChart(session) {
  const wrap = document.getElementById("bt-result-card");
  const canvas = document.getElementById("bt-ecg-chart");
  if (!wrap || !canvas) return;

  wrap.classList.remove("hidden");

  document.getElementById("bt-res-reps").textContent = session.repCount;
  document.getElementById("bt-res-vel-loss").textContent = `${session.velocityLossPct}%`;
  document.getElementById("bt-res-wobble").textContent = `${session.avgWobble}°/s`;
  document.getElementById("bt-res-worst-rep").textContent =
    session.worstWobbleRep ? `Rep ${session.worstWobbleRep}` : "—";

  if (btState.chartInstance) {
    btState.chartInstance.destroy();
    btState.chartInstance = null;
  }

  btState.chartInstance = buildEcgChartInstance(canvas, session);
}

export function renderBarTrackerView() {
  const c = btState.config;
  const exSelect = document.getElementById("bt-exercise-select");
  if (!exSelect) return;

  exSelect.value = c.exerciseLabel;
  document.getElementById("bt-sens-val").textContent = `${c.sensitivity.toFixed(1)}x`;

  document.querySelectorAll("[data-bt-mount]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.btMount === c.mount);
  });

  const histEl = document.getElementById("bt-history-list");
  if (!histEl) return;
  histEl.innerHTML = "";

  if (btState.logs.length === 0) {
    histEl.innerHTML = `<p class="muted small">No tracked sets saved yet. Strap your phone on, tap Start, and do 5 test reps!</p>`;
    return;
  }

  [...btState.logs].reverse().forEach((l) => {
    const row = document.createElement("div");
    row.className = "history-item";
    row.innerHTML = `
      <div class="history-item-main" style="cursor:pointer;">
        <strong>${l.dateStr} — ${l.exerciseLabel} (${l.repCount} reps)</strong>
        <span>Vel Loss: ${l.velocityLossPct}% • Wobble: ${l.avgWobble}°/s • ${l.durationSec}s (Tap to view ECG)</span>
      </div>
      <button class="del-btn" title="Delete entry" aria-label="Delete entry">✕</button>
    `;
    row.querySelector(".history-item-main").addEventListener("click", () => {
      renderEcgChart(l);
      document.getElementById("bt-save-btn").classList.add("hidden");
      document.getElementById("bt-result-card").scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    row.querySelector(".del-btn").addEventListener("click", () => {
      if (confirm("Delete this tracked set?")) deleteBarTrackerLog(l.id);
    });
    histEl.appendChild(row);
  });
}

// ============================================================
// INIT & EVENT WIRING
// ============================================================
export function initBarTracker(hooks) {
  btState.hooks = { ...btState.hooks, ...hooks };
  renderBarTrackerView();

  const exSelect = document.getElementById("bt-exercise-select");
  if (exSelect) {
    exSelect.addEventListener("change", (e) => {
      btState.config.exerciseLabel = e.target.value;
      saveConfig();
    });
  }

  document.querySelectorAll("[data-bt-mount]").forEach((btn) => {
    btn.addEventListener("click", () => {
      btState.config.mount = btn.dataset.btMount;
      saveConfig();
      renderBarTrackerView();
    });
  });

  document.getElementById("bt-sens-minus")?.addEventListener("click", () => {
    btState.config.sensitivity = Math.max(0.6, Math.round((btState.config.sensitivity - 0.1) * 10) / 10);
    saveConfig();
    renderBarTrackerView();
  });

  document.getElementById("bt-sens-plus")?.addEventListener("click", () => {
    btState.config.sensitivity = Math.min(1.6, Math.round((btState.config.sensitivity + 0.1) * 10) / 10);
    saveConfig();
    renderBarTrackerView();
  });

  document.getElementById("bt-start-btn")?.addEventListener("click", startTrackingSession);
  document.getElementById("bt-stop-btn")?.addEventListener("click", stopTrackingSession);

  document.getElementById("bt-save-btn")?.addEventListener("click", async () => {
    if (!btState.lastCompletedSession) return;
    const toSave = btState.lastCompletedSession;
    btState.lastCompletedSession = null;
    document.getElementById("bt-save-btn").classList.add("hidden");
    await persistBarTrackerLog(toSave);
    btState.hooks.showToast("ECG & rep metrics saved to memory!");
  });
}
