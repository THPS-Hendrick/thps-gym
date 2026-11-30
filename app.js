import { firebaseConfig, isFirebaseConfigured } from "./firebase-config.js";

// ============================================================
// 1. DEFAULT 6-DAY WORKOUT PLAN (Matches Your Equipment & Plan)
// ============================================================
const DEFAULT_WORKOUT_PLAN = [
  {
    id: "sun",
    dayIndex: 0,
    short: "Sun",
    tag: "Upper A",
    title: "Sunday — Upper A",
    subtitle: "Flat Bench & Chin-Up Volume",
    exercises: [
      {
        id: "flat_bench",
        name: "Barbell Flat Bench Press",
        type: "reps",
        sets: 3,
        reps: 6,
        weight: 47.5,
        rpe: 7,
        secPerRep: 4,
        restSec: 120,
        cue: "3s lower, crisp press up (RIR 3)"
      },
      {
        id: "chinups",
        name: "Bodyweight Chin-Ups",
        type: "reps",
        sets: 5,
        reps: 3,
        weight: 88,
        rpe: 7,
        secPerRep: 4,
        restSec: 60,
        cue: "Crisp reps — stop well before failure"
      },
      {
        id: "incline_db_press",
        name: "30° Incline Dumbbell Press",
        type: "reps",
        sets: 3,
        reps: 10,
        weight: 16,
        rpe: 7,
        secPerRep: 3.5,
        restSec: 60,
        cue: "Weight per dumbbell"
      },
      {
        id: "db_lateral_raise",
        name: "Dumbbell Lateral Raises",
        type: "reps",
        sets: 2,
        reps: 14,
        weight: 8,
        rpe: 7.5,
        secPerRep: 3,
        restSec: 60,
        cue: "Controlled tempo, no swing"
      }
    ]
  },
  {
    id: "mon",
    dayIndex: 1,
    short: "Mon",
    tag: "Lower A",
    title: "Monday — Lower A",
    subtitle: "Quad Dominant & Hinge",
    exercises: [
      {
        id: "barbell_squat",
        name: "Barbell Squat (Back / Front / Zercher)",
        type: "reps",
        sets: 3,
        reps: 8,
        weight: 65,
        rpe: 7,
        secPerRep: 4,
        restSec: 120,
        cue: "Controlled descent, strong drive up"
      },
      {
        id: "rdl_light",
        name: "Barbell Romanian Deadlift (RDL)",
        type: "reps",
        sets: 3,
        reps: 9,
        weight: 65,
        rpe: 7,
        secPerRep: 4,
        restSec: 75,
        cue: "Hinge hips back, feel hamstring stretch"
      },
      {
        id: "weighted_stepups",
        name: "Weighted Vest Step-Ups / Split Squats",
        type: "reps",
        sets: 2,
        reps: 10,
        weight: 10,
        rpe: 7,
        secPerRep: 3.5,
        restSec: 75,
        cue: "10 reps per leg (vest or DBs)"
      }
    ]
  },
  {
    id: "tue",
    dayIndex: 2,
    short: "Tue",
    tag: "Bike Z2",
    title: "Tuesday — Assault Bike & Core",
    subtitle: "Zone 2 Aerobic Base + Hanging Core",
    exercises: [
      {
        id: "bike_zone2",
        name: "Assault Bike (Steady Zone 2)",
        type: "timed",
        sets: 1,
        reps: 1200,
        weight: 0,
        rpe: 6,
        secPerRep: 1,
        restSec: 60,
        cue: "20 min conversational nose-breathing pace"
      },
      {
        id: "hanging_leg_raises",
        name: "Hanging Knee / Leg Raises",
        type: "reps",
        sets: 2,
        reps: 10,
        weight: 0,
        rpe: 7,
        secPerRep: 3.5,
        restSec: 60,
        cue: "Curl pelvis up, slow lower"
      },
      {
        id: "front_plank",
        name: "Front Plank",
        type: "timed",
        sets: 2,
        reps: 45,
        weight: 0,
        rpe: 7,
        secPerRep: 1,
        restSec: 60,
        cue: "Brace abs & glutes tightly"
      }
    ]
  },
  {
    id: "wed",
    dayIndex: 3,
    short: "Wed",
    tag: "Upper B",
    title: "Wednesday — Upper B",
    subtitle: "Overhead Pressing, Rows & Shoulder Health",
    exercises: [
      {
        id: "seated_ohp",
        name: "Seated Overhead Press (75–85°)",
        type: "reps",
        sets: 3,
        reps: 8,
        weight: 32.5,
        rpe: 7,
        secPerRep: 4,
        restSec: 120,
        cue: "Barbell or DBs — full lockout"
      },
      {
        id: "barbell_row",
        name: "Barbell Bent-Over Row",
        type: "reps",
        sets: 3,
        reps: 9,
        weight: 55,
        rpe: 7,
        secPerRep: 3.5,
        restSec: 60,
        cue: "Pull to lower ribs, pause briefly"
      },
      {
        id: "decline_bench",
        name: "Decline Bench Press (-20°)",
        type: "reps",
        sets: 3,
        reps: 9,
        weight: 47.5,
        rpe: 7,
        secPerRep: 4,
        restSec: 60,
        cue: "Or weighted push-ups with 10kg vest"
      },
      {
        id: "db_curls",
        name: "Dumbbell Bicep Curls",
        type: "reps",
        sets: 2,
        reps: 11,
        weight: 12,
        rpe: 7.5,
        secPerRep: 3.5,
        restSec: 60,
        cue: "Weight per dumbbell"
      }
    ]
  },
  {
    id: "thu",
    dayIndex: 4,
    short: "Thu",
    tag: "Lower B",
    title: "Thursday — Lower B",
    subtitle: "Posterior Chain & Heavy Unilateral",
    exercises: [
      {
        id: "rdl_heavy",
        name: "Barbell Romanian Deadlift (Heavy)",
        type: "reps",
        sets: 3,
        reps: 6,
        weight: 75,
        rpe: 7,
        secPerRep: 4,
        restSec: 120,
        cue: "Crisp hinge, RIR 3"
      },
      {
        id: "bulgarian_split_squat",
        name: "Bulgarian Split Squats",
        type: "reps",
        sets: 3,
        reps: 8,
        weight: 12,
        rpe: 7.5,
        secPerRep: 4,
        restSec: 75,
        cue: "8 reps/leg — weight per DB or vest"
      },
      {
        id: "barbell_hip_thrust",
        name: "Barbell Hip Thrusts",
        type: "reps",
        sets: 3,
        reps: 10,
        weight: 65,
        rpe: 7,
        secPerRep: 3.5,
        restSec: 75,
        cue: "Back on bench, squeeze glutes at top"
      }
    ]
  },
  {
    id: "fri",
    dayIndex: 5,
    short: "Fri",
    tag: "Intervals",
    title: "Friday — Assault Bike Intervals",
    subtitle: "20s Hard / 100s Easy + Core",
    exercises: [
      {
        id: "bike_intervals",
        name: "Assault Bike Intervals (20s / 100s)",
        type: "timed",
        sets: 8,
        reps: 20,
        weight: 0,
        rpe: 8.5,
        secPerRep: 1,
        restSec: 100,
        cue: "85% hard push for 20s, easy spin 100s"
      },
      {
        id: "hanging_leg_raises_fri",
        name: "Hanging Knee / Leg Raises",
        type: "reps",
        sets: 2,
        reps: 10,
        weight: 0,
        rpe: 7,
        secPerRep: 3.5,
        restSec: 60,
        cue: "Controlled core finisher"
      }
    ]
  }
];

const RPE_DESCRIPTIONS = {
  1: "1.0 — Very light, warm-up effort",
  2: "2.0 — Easy, effortless movement",
  3: "3.0 — Light, many reps in reserve",
  4: "4.0 — Light-moderate, very comfortable",
  5: "5.0 — Moderate, ~5+ reps in reserve",
  6: "6.0 — Moderate-hard, ~4 reps in reserve",
  7: "7.0 — Hard, ~3 reps left in reserve",
  8: "8.0 — Very hard, ~2 reps left in reserve",
  9: "9.0 — Near max, ~1 rep left in reserve",
  10: "10.0 — Max vein-straining effort, zero reps left"
};

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function buildDefaultLibrary() {
  const lib = {};
  DEFAULT_WORKOUT_PLAN.forEach((day) => {
    day.exercises.forEach((ex) => {
      lib[ex.id] = { ...deepClone(ex), originDayId: day.id };
    });
  });
  return lib;
}

// ============================================================
// 2. STATE & STORAGE (LocalStorage + Optional Firebase Firestore)
// ============================================================
const LOCAL_LOGS_KEY = "strength_journal_logs_v1";
const LOCAL_SETTINGS_KEY = "strength_journal_settings_v1";
const LOCAL_PLAN_KEY = "strength_journal_plan_v2";
const LOCAL_LIBRARY_KEY = "strength_journal_library_v2";

const state = {
  selectedDayId: getInitialDayId(),
  editMode: false,
  plan: loadLocalPlan(),
  library: loadLocalLibrary(),
  logs: [],
  settings: loadSettings(),
  chartMetric: "weight",
  chartInstance: null,
  firebase: {
    enabled: false,
    ready: false,
    auth: null,
    db: null,
    user: null,
    fsModule: null,
    authModule: null
  }
};

function getInitialDayId() {
  const todayIdx = new Date().getDay(); // 0=Sun..6=Sat
  const match = DEFAULT_WORKOUT_PLAN.find((d) => d.dayIndex === todayIdx);
  return match ? match.id : "sun";
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(LOCAL_SETTINGS_KEY);
    return raw ? { prepSeconds: 5, ...JSON.parse(raw) } : { prepSeconds: 5 };
  } catch {
    return { prepSeconds: 5 };
  }
}

function saveSettings() {
  localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(state.settings));
}

function loadLocalPlan() {
  try {
    const raw = localStorage.getItem(LOCAL_PLAN_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // fall through
  }
  return deepClone(DEFAULT_WORKOUT_PLAN);
}

function loadLocalLibrary() {
  const base = buildDefaultLibrary();
  try {
    const raw = localStorage.getItem(LOCAL_LIBRARY_KEY);
    if (raw) {
      return { ...base, ...JSON.parse(raw) };
    }
  } catch {
    // fall through
  }
  return base;
}

function saveLocalPlanAndLibrary() {
  localStorage.setItem(LOCAL_PLAN_KEY, JSON.stringify(state.plan));
  localStorage.setItem(LOCAL_LIBRARY_KEY, JSON.stringify(state.library));
}

function loadLocalLogs() {
  try {
    const raw = localStorage.getItem(LOCAL_LOGS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalLogs() {
  localStorage.setItem(LOCAL_LOGS_KEY, JSON.stringify(state.logs));
}

function syncLibraryFromPlan() {
  state.plan.forEach((day) => {
    day.exercises.forEach((ex) => {
      state.library[ex.id] = {
        ...(state.library[ex.id] || {}),
        ...deepClone(ex),
        originDayId: state.library[ex.id]?.originDayId || day.id
      };
    });
  });
}

async function persistPlanAndLibrary() {
  syncLibraryFromPlan();
  saveLocalPlanAndLibrary();

  const { db, user, fsModule } = state.firebase;
  if (db && user) {
    try {
      const docRef = fsModule.doc(db, "users", user.uid, "routine", "activePlan");
      await fsModule.setDoc(docRef, {
        plan: state.plan,
        library: state.library,
        updatedAt: Date.now()
      });
    } catch (err) {
      console.warn("Could not sync routine to Firestore (update rules if needed):", err);
    }
  }
}

async function fetchCloudPlanAndLibrary() {
  const { db, user, fsModule } = state.firebase;
  if (!db || !user) return;
  try {
    const docRef = fsModule.doc(db, "users", user.uid, "routine", "activePlan");
    const snap = await fsModule.getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data();
      if (Array.isArray(data.plan) && data.plan.length > 0) {
        state.plan = data.plan;
      }
      if (data.library && typeof data.library === "object") {
        state.library = { ...buildDefaultLibrary(), ...data.library };
      }
      saveLocalPlanAndLibrary();
    }
  } catch (err) {
    console.warn("Routine cloud fetch skipped:", err);
  }
}

async function initFirebaseIfConfigured() {
  state.logs = loadLocalLogs();
  syncLibraryFromPlan();
  renderAll();

  if (!isFirebaseConfigured()) {
    updateSyncBadge("Local Mode", false);
    return;
  }

  try {
    const appMod = await import("https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js");
    const authMod = await import("https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js");
    const fsMod = await import("https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js");

    const fbApp = appMod.initializeApp(firebaseConfig);
    const auth = authMod.getAuth(fbApp);
    const db = fsMod.getFirestore(fbApp);

    state.firebase = {
      enabled: true,
      ready: true,
      auth,
      db,
      user: null,
      fsModule: fsMod,
      authModule: authMod
    };

    authMod.onAuthStateChanged(auth, async (user) => {
      state.firebase.user = user;
      if (user) {
        updateSyncBadge("Cloud Synced", true);
        await fetchCloudPlanAndLibrary();
        await fetchCloudLogs();
      } else {
        updateSyncBadge("Sign In to Sync", false);
      }
      renderAuthModalState();
    });
  } catch (err) {
    console.error("Firebase init failed:", err);
    updateSyncBadge("Local Mode", false);
  }
}

async function fetchCloudLogs() {
  const { db, user, fsModule } = state.firebase;
  if (!db || !user) return;
  try {
    const colRef = fsModule.collection(db, "users", user.uid, "workoutLogs");
    const q = fsModule.query(colRef, fsModule.orderBy("timestamp", "asc"));
    const snap = await fsModule.getDocs(q);
    const cloudLogs = [];
    snap.forEach((docSnap) => {
      cloudLogs.push({ id: docSnap.id, ...docSnap.data() });
    });
    state.logs = cloudLogs;
    saveLocalLogs();
    renderAll();
  } catch (err) {
    console.error("Failed to fetch cloud logs:", err);
    showToast("Could not load cloud data (check Firestore rules)");
  }
}

async function persistLog(entry) {
  const { db, user, fsModule } = state.firebase;
  if (db && user) {
    try {
      const colRef = fsModule.collection(db, "users", user.uid, "workoutLogs");
      const docRef = await fsModule.addDoc(colRef, entry);
      entry.id = docRef.id;
    } catch (err) {
      console.error("Cloud save failed, saving locally:", err);
      entry.id = "local_" + Date.now();
      showToast("Saved locally (cloud sync failed)");
    }
  } else {
    entry.id = "local_" + Date.now();
  }

  state.logs.push(entry);
  state.logs.sort((a, b) => a.timestamp - b.timestamp);
  saveLocalLogs();
  renderAll();
}

async function deleteLog(logId) {
  const { db, user, fsModule } = state.firebase;
  if (db && user && !String(logId).startsWith("local_")) {
    try {
      const docRef = fsModule.doc(db, "users", user.uid, "workoutLogs", logId);
      await fsModule.deleteDoc(docRef);
    } catch (err) {
      console.error("Cloud delete failed:", err);
    }
  }
  state.logs = state.logs.filter((l) => l.id !== logId);
  saveLocalLogs();
  renderAll();
  showToast("Entry deleted");
}

// ============================================================
// 3. HELPERS (Catalog, Duration, Latest Stats, E1RM, Formatting)
// ============================================================
function getCurrentDay() {
  return state.plan.find((d) => d.id === state.selectedDayId) || state.plan[0];
}

function getAllTrackableExercises() {
  const map = new Map();

  // 1. Active exercises in the current plan
  state.plan.forEach((day) => {
    day.exercises.forEach((ex) => {
      if (!map.has(ex.id)) {
        map.set(ex.id, {
          ...ex,
          dayTitle: `${day.short} — ${day.tag}`,
          archived: false
        });
      }
    });
  });

  // 2. Removed/archived exercises in library
  Object.values(state.library).forEach((ex) => {
    if (!map.has(ex.id)) {
      map.set(ex.id, {
        ...ex,
        dayTitle: "Archived / Library",
        archived: true
      });
    }
  });

  // 3. Any orphaned logs
  state.logs.forEach((l) => {
    if (!map.has(l.exerciseId)) {
      map.set(l.exerciseId, {
        id: l.exerciseId,
        name: l.exerciseName || l.exerciseId,
        type: "reps",
        dayTitle: "Past History",
        archived: true
      });
    }
  });

  return Array.from(map.values());
}

function getLatestLogForExercise(exerciseId) {
  const matches = state.logs.filter((l) => l.exerciseId === exerciseId);
  return matches.length ? matches[matches.length - 1] : null;
}

function isLoggedToday(exerciseId) {
  const todayStr = new Date().toISOString().slice(0, 10);
  return state.logs.some(
    (l) => l.exerciseId === exerciseId && l.dateStr === todayStr
  );
}

function getEffectiveTarget(ex) {
  const latest = getLatestLogForExercise(ex.id);
  return {
    ...ex,
    sets: latest ? latest.sets : ex.sets,
    reps: latest ? latest.reps : ex.reps,
    weight: latest ? latest.weight : ex.weight,
    rpe: latest ? latest.rpe : ex.rpe
  };
}

function calcExpectedDurationSec(ex) {
  const prep = state.settings.prepSeconds || 5;
  const workPerSet = ex.type === "timed" ? ex.reps : Math.round(ex.reps * (ex.secPerRep || 4));
  const totalWork = ex.sets * (prep + workPerSet);
  const totalRest = Math.max(0, ex.sets - 1) * (ex.restSec || 60);
  return totalWork + totalRest;
}

function formatDuration(totalSec) {
  const sec = Math.max(0, Math.round(totalSec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return `${s}s`;
  return s === 0 ? `${m}m` : `${m}m ${s}s`;
}

function formatClock(totalSec) {
  const sec = Math.max(0, Math.ceil(totalSec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function calcE1RM(weight, reps) {
  if (!weight || weight <= 0) return 0;
  if (reps <= 1) return weight;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

function getRpeDescription(val) {
  const rounded = Math.min(10, Math.max(1, Math.round(val)));
  return RPE_DESCRIPTIONS[rounded] || `${val} / 10`;
}

function slugifyId(name) {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 32);
  return `${base || "exercise"}_${Date.now().toString(36)}`;
}

// ============================================================
// 4. WEB AUDIO METRONOME ENGINE (Zero External Audio Files)
// ============================================================
class AudioMetronome {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  }

  beep(freq = 660, duration = 0.08, type = "sine", volume = 0.35) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playPrepTick() {
    this.beep(440, 0.07, "triangle", 0.3);
  }

  playGoChime() {
    this.beep(880, 0.16, "sine", 0.45);
  }

  playSubBeat() {
    this.beep(520, 0.05, "triangle", 0.2);
  }

  playRepComplete() {
    this.beep(784, 0.12, "sine", 0.42);
  }

  playSetComplete() {
    this.beep(660, 0.1, "sine", 0.35);
    setTimeout(() => this.beep(990, 0.18, "sine", 0.4), 120);
  }

  playWorkoutComplete() {
    this.beep(523.25, 0.12, "sine", 0.35);
    setTimeout(() => this.beep(659.25, 0.12, "sine", 0.35), 130);
    setTimeout(() => this.beep(783.99, 0.22, "sine", 0.45), 260);
  }
}

const audio = new AudioMetronome();

// ============================================================
// 5. GUIDED EXERCISE PLAYER (Metronome + Rep Counter + Rest)
// ============================================================
const player = {
  active: false,
  paused: false,
  exercise: null,
  phase: "prep",
  currentSet: 1,
  setsCompleted: 0,
  repsCompletedInCurrentSet: 0,
  totalRepsAcrossSets: [],
  secPerRep: 4,
  phaseElapsedMs: 0,
  phaseDurationMs: 5000,
  lastTickStamp: 0,
  lastBeatIndex: -1,
  startedAtMs: 0,
  rafId: null,
  wakeLock: null
};

const RING_CIRCUMFERENCE = 2 * Math.PI * 98;

async function requestWakeLock() {
  try {
    if ("wakeLock" in navigator) {
      player.wakeLock = await navigator.wakeLock.request("screen");
    }
  } catch {
    // Ignore if unsupported
  }
}

function releaseWakeLock() {
  if (player.wakeLock) {
    player.wakeLock.release().catch(() => {});
    player.wakeLock = null;
  }
}

function openPlayer(ex) {
  audio.unlock();
  requestWakeLock();

  const target = getEffectiveTarget(ex);
  player.active = true;
  player.paused = false;
  player.exercise = target;
  player.currentSet = 1;
  player.setsCompleted = 0;
  player.repsCompletedInCurrentSet = 0;
  player.totalRepsAcrossSets = [];
  player.secPerRep = target.secPerRep || 4;
  player.startedAtMs = Date.now();

  document.getElementById("player-ex-name").textContent = target.name;
  document.getElementById("player-ex-meta").textContent =
    target.type === "timed"
      ? `${target.sets} × ${formatDuration(target.reps)} • Rest ${target.restSec}s`
      : `${target.weight} kg • Target ${target.reps} reps • Rest ${target.restSec}s`;

  document.getElementById("tempo-control-wrap").classList.toggle("hidden", target.type === "timed");
  document.getElementById("tempo-display").textContent = `${player.secPerRep.toFixed(1)}s/rep`;
  document.getElementById("player-pause-btn").textContent = "Pause";

  document.getElementById("player-modal").classList.remove("hidden");
  startPhase("prep");
  loopPlayer();
}

function closePlayer() {
  player.active = false;
  if (player.rafId) cancelAnimationFrame(player.rafId);
  releaseWakeLock();
  document.getElementById("player-modal").classList.add("hidden");
}

function startPhase(phase) {
  player.phase = phase;
  player.phaseElapsedMs = 0;
  player.lastTickStamp = performance.now();
  player.lastBeatIndex = -1;

  const ex = player.exercise;
  const ring = document.getElementById("pulse-ring");
  const addRestBtn = document.getElementById("player-add-rest-btn");
  ring.classList.remove("phase-prep", "phase-work", "phase-rest");
  ring.classList.add(`phase-${phase}`);

  document.getElementById("player-set-badge").textContent = `Set ${player.currentSet} of ${ex.sets}`;

  if (phase === "prep") {
    const prepSec = state.settings.prepSeconds || 5;
    player.phaseDurationMs = prepSec * 1000;
    document.getElementById("phase-label").textContent = "GET IN POSITION";
    document.getElementById("sub-counter").textContent = `Set ${player.currentSet} starts soon`;
    addRestBtn.classList.add("hidden");
    renderBeatDots(prepSec);
  } else if (phase === "work") {
    player.repsCompletedInCurrentSet = 0;
    addRestBtn.classList.add("hidden");
    if (ex.type === "timed") {
      player.phaseDurationMs = ex.reps * 1000;
      document.getElementById("phase-label").textContent = "WORK";
      document.getElementById("sub-counter").textContent = "Hold steady pace";
      renderBeatDots(0);
    } else {
      player.phaseDurationMs = ex.reps * player.secPerRep * 1000;
      document.getElementById("phase-label").textContent = "LIFTING";
      document.getElementById("sub-counter").textContent = `of ${ex.reps} reps`;
      renderBeatDots(Math.max(2, Math.round(player.secPerRep)));
    }
    audio.playGoChime();
    triggerRingPop();
  } else if (phase === "rest") {
    player.phaseDurationMs = ex.restSec * 1000;
    document.getElementById("phase-label").textContent = "REST";
    document.getElementById("sub-counter").textContent = `Next: Set ${player.currentSet + 1} of ${ex.sets}`;
    addRestBtn.classList.remove("hidden");
    renderBeatDots(0);
  }
}

function renderBeatDots(count) {
  const container = document.getElementById("beat-dots");
  container.innerHTML = "";
  const capped = Math.min(count, 8);
  for (let i = 0; i < capped; i++) {
    const dot = document.createElement("span");
    dot.className = "beat-dot";
    container.appendChild(dot);
  }
}

function highlightBeatDot(index, isAccent = false) {
  const dots = document.querySelectorAll("#beat-dots .beat-dot");
  dots.forEach((d, i) => {
    d.classList.remove("active", "accent");
    if (i === index) {
      d.classList.add(isAccent ? "accent" : "active");
    }
  });
}

function triggerRingPop() {
  const ring = document.getElementById("pulse-ring");
  ring.classList.add("beat-pop");
  setTimeout(() => ring.classList.remove("beat-pop"), 110);
}

function loopPlayer() {
  if (!player.active) return;

  const now = performance.now();
  const dt = now - player.lastTickStamp;
  player.lastTickStamp = now;

  if (!player.paused) {
    player.phaseElapsedMs += dt;
    updatePlayerUI();

    if (player.phaseElapsedMs >= player.phaseDurationMs) {
      advancePlayerPhase();
    }
  }

  player.rafId = requestAnimationFrame(loopPlayer);
}

function updatePlayerUI() {
  const ex = player.exercise;
  const ratio = Math.min(1, player.phaseElapsedMs / Math.max(1, player.phaseDurationMs));
  const ringFg = document.getElementById("ring-progress");
  ringFg.style.strokeDashoffset = (RING_CIRCUMFERENCE * (1 - ratio)).toFixed(2);

  const bigCounter = document.getElementById("big-counter");
  const subCounter = document.getElementById("sub-counter");

  if (player.phase === "prep") {
    const remainingSec = Math.ceil((player.phaseDurationMs - player.phaseElapsedMs) / 1000);
    bigCounter.textContent = Math.max(1, remainingSec);
    const beatIdx = Math.floor(player.phaseElapsedMs / 1000);
    if (beatIdx !== player.lastBeatIndex && beatIdx < Math.ceil(player.phaseDurationMs / 1000)) {
      player.lastBeatIndex = beatIdx;
      audio.playPrepTick();
      triggerRingPop();
      highlightBeatDot(beatIdx, true);
    }
  } else if (player.phase === "work") {
    if (ex.type === "timed") {
      const remainingSec = Math.max(0, (player.phaseDurationMs - player.phaseElapsedMs) / 1000);
      bigCounter.textContent = formatClock(remainingSec);
      const secTick = Math.ceil(remainingSec);
      if (secTick !== player.lastBeatIndex && secTick <= 3 && secTick > 0) {
        player.lastBeatIndex = secTick;
        audio.playPrepTick();
        triggerRingPop();
      }
      player.repsCompletedInCurrentSet = Math.round(player.phaseElapsedMs / 1000);
    } else {
      const beatsPerRep = Math.max(2, Math.round(player.secPerRep));
      const beatMs = (player.secPerRep * 1000) / beatsPerRep;
      const totalBeatIdx = Math.floor(player.phaseElapsedMs / beatMs);

      const currentRep = Math.min(ex.reps, Math.floor(player.phaseElapsedMs / (player.secPerRep * 1000)) + 1);
      const beatWithinRep = totalBeatIdx % beatsPerRep;

      bigCounter.textContent = currentRep;
      const cueWord = beatWithinRep === beatsPerRep - 1 ? "UP! (Drive)" : `Down (${beatWithinRep + 1}/${beatsPerRep - 1})`;
      subCounter.textContent = `Rep ${currentRep}/${ex.reps} • ${cueWord}`;

      player.repsCompletedInCurrentSet = Math.min(
        ex.reps,
        Math.floor((player.phaseElapsedMs + beatMs * 0.3) / (player.secPerRep * 1000)) + 1
      );

      if (totalBeatIdx !== player.lastBeatIndex) {
        player.lastBeatIndex = totalBeatIdx;
        const isTopBeat = beatWithinRep === beatsPerRep - 1;
        if (isTopBeat) {
          audio.playRepComplete();
          triggerRingPop();
          highlightBeatDot(beatWithinRep, true);
        } else {
          audio.playSubBeat();
          highlightBeatDot(beatWithinRep, false);
        }
      }
    }
  } else if (player.phase === "rest") {
    const remainingSec = Math.max(0, (player.phaseDurationMs - player.phaseElapsedMs) / 1000);
    bigCounter.textContent = formatClock(remainingSec);
    const secTick = Math.ceil(remainingSec);
    if (secTick !== player.lastBeatIndex && secTick <= 3 && secTick > 0) {
      player.lastBeatIndex = secTick;
      audio.playPrepTick();
      triggerRingPop();
    }
  }
}

function advancePlayerPhase() {
  const ex = player.exercise;
  if (player.phase === "prep") {
    startPhase("work");
  } else if (player.phase === "work") {
    player.setsCompleted += 1;
    const completedReps = player.repsCompletedInCurrentSet || ex.reps;
    player.totalRepsAcrossSets.push(completedReps);

    if (player.currentSet >= ex.sets) {
      audio.playWorkoutComplete();
      finishPlayerAndOpenLog();
    } else {
      audio.playSetComplete();
      startPhase("rest");
    }
  } else if (player.phase === "rest") {
    player.currentSet += 1;
    startPhase("prep");
  }
}

function finishPlayerAndOpenLog() {
  const ex = player.exercise;
  const elapsedSec = Math.max(1, Math.round((Date.now() - player.startedAtMs) / 1000));

  let setsDone = player.setsCompleted;
  const repsList = [...player.totalRepsAcrossSets];
  if (player.phase === "work" && player.repsCompletedInCurrentSet > 0) {
    setsDone += 1;
    repsList.push(player.repsCompletedInCurrentSet);
  }
  if (setsDone === 0) setsDone = ex.sets;

  const avgReps = repsList.length
    ? Math.round(repsList.reduce((a, b) => a + b, 0) / repsList.length)
    : ex.reps;

  closePlayer();
  openLogModal(ex, {
    sets: setsDone,
    reps: avgReps,
    weight: ex.weight,
    rpe: ex.rpe,
    durationSec: elapsedSec
  });
}

// ============================================================
// 6. LOG MODAL (Auto-populated & Editable)
// ============================================================
let activeLogExercise = null;

function openLogModal(ex, prefill = null) {
  const target = getEffectiveTarget(ex);
  activeLogExercise = target;
  const data = prefill || {
    sets: target.sets,
    reps: target.reps,
    weight: target.weight,
    rpe: target.rpe,
    durationSec: calcExpectedDurationSec(target)
  };

  document.getElementById("log-modal-title").textContent = target.name;
  document.getElementById("log-reps-label").textContent =
    target.type === "timed" ? "Seconds per Set" : "Reps per Set";

  document.getElementById("log-sets").value = data.sets;
  document.getElementById("log-reps").value = data.reps;
  document.getElementById("log-weight").value = data.weight;
  document.getElementById("log-duration").value = data.durationSec;
  document.getElementById("log-rpe").value = data.rpe;
  document.getElementById("log-notes").value = "";

  updateRpePreview(data.rpe);
  document.getElementById("log-modal").classList.remove("hidden");
}

function closeLogModal() {
  document.getElementById("log-modal").classList.add("hidden");
  activeLogExercise = null;
}

function updateRpePreview(val) {
  const num = parseFloat(val);
  document.getElementById("log-rpe-value").textContent = num.toFixed(1).replace(".0", "");
  document.getElementById("log-rpe-desc").textContent = getRpeDescription(num);
}

// ============================================================
// 7. CUSTOM EXERCISE EDITOR (Add, Edit, Remove & Restore)
// ============================================================
let editingExerciseId = null;

function setEditorTypeUI(type) {
  const isTimed = type === "timed";
  document.getElementById("ed-reps-label").textContent = isTimed ? "Duration (sec)" : "Target Reps";
  document.getElementById("ed-tempo-wrap").classList.toggle("hidden", isTimed);
}

function switchEditorTab(tabName) {
  document.querySelectorAll(".sub-tab-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.editorTab === tabName);
  });
  document.getElementById("editor-tab-library").classList.toggle("hidden", tabName !== "library");
  document.getElementById("ex-editor-form").classList.toggle("hidden", tabName !== "custom");
}

function openAddExerciseModal() {
  editingExerciseId = null;
  const day = getCurrentDay();
  document.getElementById("ex-editor-badge").textContent = day.short + " — " + day.tag;
  document.getElementById("ex-editor-title").textContent = "Add or Restore Exercise";
  document.getElementById("editor-mode-tabs").classList.remove("hidden");
  document.getElementById("ed-remove-btn").classList.add("hidden");
  document.getElementById("ed-save-btn").textContent = "Add to Routine";

  // Reset form defaults
  document.getElementById("ed-name").value = "";
  document.getElementById("ed-type").value = "reps";
  document.getElementById("ed-sets").value = 3;
  document.getElementById("ed-reps").value = 8;
  document.getElementById("ed-weight").value = 20;
  document.getElementById("ed-rpe").value = 7;
  document.getElementById("ed-rest").value = 90;
  document.getElementById("ed-tempo").value = 4;
  document.getElementById("ed-cue").value = "";
  setEditorTypeUI("reps");

  renderLibraryList();

  // Default to Restore/Library if there are removed exercises for this day, otherwise Create New
  const hasRestorable = getRestorableExercisesForDay(day).removedFromHere.length > 0;
  switchEditorTab(hasRestorable ? "library" : "custom");

  document.getElementById("ex-editor-modal").classList.remove("hidden");
}

function openEditExerciseModal(ex) {
  editingExerciseId = ex.id;
  const day = getCurrentDay();
  document.getElementById("ex-editor-badge").textContent = "Edit Exercise";
  document.getElementById("ex-editor-title").textContent = ex.name;
  document.getElementById("editor-mode-tabs").classList.add("hidden");
  document.getElementById("editor-tab-library").classList.add("hidden");
  document.getElementById("ex-editor-form").classList.remove("hidden");
  document.getElementById("ed-remove-btn").classList.remove("hidden");
  document.getElementById("ed-save-btn").textContent = "Save Changes";

  document.getElementById("ed-name").value = ex.name;
  document.getElementById("ed-type").value = ex.type || "reps";
  document.getElementById("ed-sets").value = ex.sets;
  document.getElementById("ed-reps").value = ex.reps;
  document.getElementById("ed-weight").value = ex.weight;
  document.getElementById("ed-rpe").value = ex.rpe;
  document.getElementById("ed-rest").value = ex.restSec || 60;
  document.getElementById("ed-tempo").value = ex.secPerRep || 4;
  document.getElementById("ed-cue").value = ex.cue || "";
  setEditorTypeUI(ex.type || "reps");

  document.getElementById("ex-editor-modal").classList.remove("hidden");
}

function closeExerciseEditor() {
  document.getElementById("ex-editor-modal").classList.add("hidden");
  editingExerciseId = null;
}

function getRestorableExercisesForDay(day) {
  const activeIdsOnDay = new Set(day.exercises.map((e) => e.id));
  const activeAnywhereIds = new Set(
    state.plan.flatMap((d) => d.exercises.map((e) => e.id))
  );

  const removedFromHere = [];
  const otherLibrary = [];

  Object.values(state.library).forEach((ex) => {
    if (activeIdsOnDay.has(ex.id)) return;
    if (ex.originDayId === day.id || !activeAnywhereIds.has(ex.id)) {
      removedFromHere.push(ex);
    } else {
      otherLibrary.push(ex);
    }
  });

  return { removedFromHere, otherLibrary };
}

function renderLibraryList() {
  const day = getCurrentDay();
  const list = document.getElementById("library-list");
  list.innerHTML = "";

  const { removedFromHere, otherLibrary } = getRestorableExercisesForDay(day);

  const appendSection = (label, items, btnLabel) => {
    if (items.length === 0) return;
    const h = document.createElement("div");
    h.className = "library-section-label";
    h.textContent = label;
    list.appendChild(h);

    items.forEach((ex) => {
      const latest = getLatestLogForExercise(ex.id);
      const repStr = ex.type === "timed" ? formatDuration(ex.reps) : `${ex.reps} reps`;
      const weightStr = ex.weight > 0 ? `${ex.weight} kg` : "BW";
      const logNote = latest ? ` • Last: ${latest.weight}kg (${latest.dateStr})` : "";

      const row = document.createElement("div");
      row.className = "library-item";
      row.innerHTML = `
        <div class="library-item-info">
          <strong>${ex.name}</strong>
          <span>${ex.sets} × ${repStr} @ ${weightStr}${logNote}</span>
        </div>
        <button type="button" class="library-add-btn">${btnLabel}</button>
      `;
      row.querySelector(".library-add-btn").addEventListener("click", async () => {
        day.exercises.push(deepClone(ex));
        await persistPlanAndLibrary();
        closeExerciseEditor();
        renderAll();
        showToast(`Added "${ex.name}" back to ${day.short}`);
      });
      list.appendChild(row);
    });
  };

  appendSection("Removed / Archived Exercises", removedFromHere, "+ Add Back");
  appendSection("From Other Workout Days", otherLibrary, "+ Add to Day");

  if (removedFromHere.length === 0 && otherLibrary.length === 0) {
    list.innerHTML = `<p class="empty-msg">All library exercises are already on this day. Switch to "+ Create New" to add a brand-new exercise.</p>`;
  }
}

async function removeExerciseFromCurrentDay(exId) {
  const day = getCurrentDay();
  const target = day.exercises.find((e) => e.id === exId);
  if (!target) return;

  // Preserve in library with originDayId so it shows up at the top of "Add Back"
  state.library[exId] = {
    ...deepClone(target),
    originDayId: day.id
  };

  day.exercises = day.exercises.filter((e) => e.id !== exId);
  await persistPlanAndLibrary();
  renderAll();
  showToast(`Removed "${target.name}" (saved in Library to add back anytime)`);
}

async function moveExerciseInCurrentDay(index, delta) {
  const day = getCurrentDay();
  const newIndex = index + delta;
  if (newIndex < 0 || newIndex >= day.exercises.length) return;
  const [moved] = day.exercises.splice(index, 1);
  day.exercises.splice(newIndex, 0, moved);
  await persistPlanAndLibrary();
  renderWorkoutDay();
}

async function resetCurrentDayToDefault() {
  const day = getCurrentDay();
  const def = DEFAULT_WORKOUT_PLAN.find((d) => d.id === day.id);
  if (!def) return;
  if (!confirm(`Reset ${day.title} back to the original default exercises? (Your logged workout history will NOT be deleted.)`)) {
    return;
  }
  day.exercises = deepClone(def.exercises);
  await persistPlanAndLibrary();
  renderAll();
  showToast(`${day.short} restored to defaults`);
}

// ============================================================
// 8. RENDERING WORKOUT VIEW & PROGRESS CHARTS
// ============================================================
function renderAll() {
  renderDayPills();
  renderWorkoutDay();
  renderProgressSelect();
  renderProgressDashboard();
}

function renderDayPills() {
  const wrap = document.getElementById("day-pills");
  wrap.innerHTML = "";
  state.plan.forEach((day) => {
    const btn = document.createElement("button");
    btn.className = `day-pill ${day.id === state.selectedDayId ? "active" : ""}`;
    btn.innerHTML = `${day.short}<span>${day.tag}</span>`;
    btn.addEventListener("click", () => {
      state.selectedDayId = day.id;
      renderDayPills();
      renderWorkoutDay();
    });
    wrap.appendChild(btn);
  });
}

function renderWorkoutDay() {
  const day = getCurrentDay();
  document.getElementById("day-title").textContent = day.title;
  document.getElementById("day-subtitle").textContent = day.subtitle;

  const editBtn = document.getElementById("toggle-edit-mode-btn");
  editBtn.classList.toggle("active", state.editMode);
  editBtn.textContent = state.editMode ? "✓ Done" : "✎ Edit";
  editBtn.setAttribute("aria-pressed", String(state.editMode));
  document.getElementById("edit-mode-banner").classList.toggle("hidden", !state.editMode);

  let totalSec = day.exercises.length > 0 ? 180 : 0; // 3-min warm-up
  const listEl = document.getElementById("exercise-list");
  listEl.innerHTML = "";

  if (day.exercises.length === 0) {
    listEl.innerHTML = `<div class="card"><p class="empty-msg">No exercises on ${day.short} yet. Tap "+ Add or Restore Exercise" below to add one.</p></div>`;
  }

  day.exercises.forEach((baseEx, idx) => {
    const ex = getEffectiveTarget(baseEx);
    const estSec = calcExpectedDurationSec(ex);
    totalSec += estSec;
    const doneToday = isLoggedToday(ex.id);

    const card = document.createElement("article");
    card.className = `exercise-card ${doneToday ? "done-today" : ""} ${state.editMode ? "editing-card" : ""}`;

    const repsDisplay = ex.type === "timed" ? formatDuration(ex.reps) : `${ex.reps}`;
    const weightDisplay = ex.weight > 0 ? `${ex.weight} kg` : "BW";

    const editControlsHtml = state.editMode
      ? `
        <div class="ex-edit-bar">
          <div class="reorder-group">
            <button type="button" class="edit-btn-sm move-up-btn" ${idx === 0 ? "disabled" : ""} aria-label="Move up">↑</button>
            <button type="button" class="edit-btn-sm move-down-btn" ${idx === day.exercises.length - 1 ? "disabled" : ""} aria-label="Move down">↓</button>
          </div>
          <div class="reorder-group">
            <button type="button" class="edit-btn-sm edit-ex-btn">✎ Tweak</button>
            <button type="button" class="edit-btn-sm danger remove-ex-btn">✕ Remove</button>
          </div>
        </div>
      `
      : `
        <div class="ex-actions">
          <button class="btn btn-primary play-btn">▶ Play Metronome</button>
          <button class="btn btn-secondary quick-log-btn">Log</button>
        </div>
      `;

    card.innerHTML = `
      <div class="ex-card-top">
        <div class="ex-title-wrap">
          <h3>${ex.name}</h3>
          <div class="ex-sub">${ex.cue || ""}</div>
        </div>
        ${doneToday ? '<span class="done-badge">Logged ✓</span>' : ""}
      </div>

      <div class="ex-metrics">
        <div class="ex-metric">
          <span class="m-label">Sets × ${ex.type === "timed" ? "Time" : "Reps"}</span>
          <span class="m-val">${ex.sets} × ${repsDisplay}</span>
        </div>
        <div class="ex-metric">
          <span class="m-label">Weight</span>
          <span class="m-val">${weightDisplay}</span>
        </div>
        <div class="ex-metric">
          <span class="m-label">RPE</span>
          <span class="m-val">${ex.rpe}/10</span>
        </div>
        <div class="ex-metric">
          <span class="m-label">Duration</span>
          <span class="m-val">${formatDuration(estSec)}</span>
        </div>
      </div>

      ${editControlsHtml}
    `;

    if (state.editMode) {
      card.querySelector(".move-up-btn").addEventListener("click", () => moveExerciseInCurrentDay(idx, -1));
      card.querySelector(".move-down-btn").addEventListener("click", () => moveExerciseInCurrentDay(idx, 1));
      card.querySelector(".edit-ex-btn").addEventListener("click", () => openEditExerciseModal(baseEx));
      card.querySelector(".remove-ex-btn").addEventListener("click", () => removeExerciseFromCurrentDay(baseEx.id));
    } else {
      card.querySelector(".play-btn").addEventListener("click", () => openPlayer(baseEx));
      card.querySelector(".quick-log-btn").addEventListener("click", () => openLogModal(baseEx));
    }

    listEl.appendChild(card);
  });

  document.getElementById("day-total-duration").textContent = formatDuration(totalSec);
}

function renderProgressSelect() {
  const select = document.getElementById("progress-exercise-select");
  const currentVal = select.value;
  const all = getAllTrackableExercises();
  select.innerHTML = "";
  all.forEach((ex) => {
    const opt = document.createElement("option");
    opt.value = ex.id;
    opt.textContent = `${ex.name} (${ex.dayTitle})`;
    select.appendChild(opt);
  });
  if (currentVal && all.some((e) => e.id === currentVal)) {
    select.value = currentVal;
  }
}

function renderProgressDashboard() {
  const all = getAllTrackableExercises();
  if (all.length === 0) return;

  const select = document.getElementById("progress-exercise-select");
  const exId = select.value || all[0].id;
  const exMeta = all.find((e) => e.id === exId);
  const logs = state.logs.filter((l) => l.exerciseId === exId);

  document.getElementById("stat-sessions").textContent = logs.length;
  if (logs.length === 0) {
    document.getElementById("stat-best-weight").textContent = "—";
    document.getElementById("stat-best-e1rm").textContent = "—";
    document.getElementById("stat-last-rpe").textContent = "—";
  } else {
    const bestW = Math.max(...logs.map((l) => l.weight || 0));
    const bestE1 = Math.max(...logs.map((l) => calcE1RM(l.weight, l.reps)));
    const last = logs[logs.length - 1];
    document.getElementById("stat-best-weight").textContent = bestW > 0 ? `${bestW} kg` : "BW";
    document.getElementById("stat-best-e1rm").textContent = bestE1 > 0 ? `${bestE1} kg` : "—";
    document.getElementById("stat-last-rpe").textContent = `${last.rpe}/10`;
  }

  const emptyMsg = document.getElementById("chart-empty-msg");
  const canvas = document.getElementById("progress-chart");
  document.getElementById("chart-title").textContent = exMeta ? exMeta.name : "Progression";

  if (state.chartInstance) {
    state.chartInstance.destroy();
    state.chartInstance = null;
  }

  if (logs.length === 0) {
    emptyMsg.classList.remove("hidden");
    canvas.classList.add("hidden");
  } else {
    emptyMsg.classList.add("hidden");
    canvas.classList.remove("hidden");

    const labels = logs.map((l) => l.dateStr.slice(5));
    const metricData = logs.map((l) => {
      if (state.chartMetric === "e1rm") return calcE1RM(l.weight, l.reps);
      if (state.chartMetric === "volume") {
        const load = l.weight > 0 ? l.weight : 1;
        return Math.round(l.sets * l.reps * load);
      }
      return l.weight;
    });
    const rpeData = logs.map((l) => l.rpe);

    const metricLabel =
      state.chartMetric === "e1rm"
        ? "Est. 1RM (kg)"
        : state.chartMetric === "volume"
        ? "Volume (kg·reps)"
        : "Weight (kg)";

    state.chartInstance = new Chart(canvas, {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: metricLabel,
            data: metricData,
            borderColor: "#38bdf8",
            backgroundColor: "rgba(56, 189, 248, 0.14)",
            fill: true,
            tension: 0.25,
            borderWidth: 2.5,
            pointRadius: 4,
            yAxisID: "y"
          },
          {
            label: "RPE (1–10)",
            data: rpeData,
            borderColor: "#f59e0b",
            borderDash: [5, 5],
            tension: 0.25,
            borderWidth: 2,
            pointRadius: 3,
            yAxisID: "y1"
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: false }
        },
        scales: {
          x: {
            ticks: { color: "#94a3b8" },
            grid: { color: "rgba(38, 53, 84, 0.45)" }
          },
          y: {
            position: "left",
            ticks: { color: "#38bdf8" },
            grid: { color: "rgba(38, 53, 84, 0.45)" }
          },
          y1: {
            position: "right",
            min: 1,
            max: 10,
            ticks: { color: "#f59e0b", stepSize: 2 },
            grid: { drawOnChartArea: false }
          }
        }
      }
    });
  }

  const histEl = document.getElementById("history-list");
  histEl.innerHTML = "";
  if (logs.length === 0) {
    histEl.innerHTML = `<p class="muted small">No entries recorded yet.</p>`;
  } else {
    [...logs].reverse().forEach((l) => {
      const row = document.createElement("div");
      row.className = "history-item";
      const repStr = exMeta && exMeta.type === "timed" ? formatDuration(l.reps) : `${l.reps} reps`;
      row.innerHTML = `
        <div class="history-item-main">
          <strong>${l.dateStr} — ${l.sets} × ${repStr} @ ${l.weight > 0 ? l.weight + " kg" : "BW"}</strong>
          <span>RPE ${l.rpe}/10${l.notes ? " • " + l.notes : ""}</span>
        </div>
        <button class="del-btn" title="Delete entry" aria-label="Delete entry">✕</button>
      `;
      row.querySelector(".del-btn").addEventListener("click", () => {
        if (confirm("Delete this workout log?")) deleteLog(l.id);
      });
      histEl.appendChild(row);
    });
  }
}

// ============================================================
// 9. AUTH MODAL & UI HELPERS
// ============================================================
function updateSyncBadge(text, isCloud) {
  const badge = document.getElementById("sync-badge");
  badge.textContent = text;
  badge.classList.toggle("cloud", isCloud);
  badge.classList.toggle("local", !isCloud);
}

function renderAuthModalState() {
  const statusBox = document.getElementById("auth-status-box");
  const authForm = document.getElementById("auth-form");
  const signedInBox = document.getElementById("auth-signed-in-box");
  const emailLabel = document.getElementById("auth-user-email");

  if (!state.firebase.enabled) {
    statusBox.innerHTML =
      "<strong>Local Mode Active.</strong> Workouts are saved on this device. To sync privately across devices, paste your Firebase config into <code>firebase-config.js</code>.";
    authForm.classList.add("hidden");
    signedInBox.classList.add("hidden");
  } else if (state.firebase.user) {
    statusBox.innerHTML = "<strong>Firebase Connected.</strong> Your workout logs and custom routines sync privately to Firestore.";
    authForm.classList.add("hidden");
    signedInBox.classList.remove("hidden");
    emailLabel.textContent = `Signed in as ${state.firebase.user.email}`;
  } else {
    statusBox.innerHTML = "<strong>Sign in to your private Firebase account</strong> to sync your workout logs and custom routines.";
    authForm.classList.remove("hidden");
    signedInBox.classList.add("hidden");
  }
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 2800);
}


// ============================================================
// 9B. FAIL WIZARD DECISION TREE
// ============================================================
const FAIL_WIZARD_DATA = {
  "0": {
    fresh: {
      heading: "Structural & Neural Ceiling",
      types: [
        "Structural cross-bridge ceiling (load exceeds current 1RM)",
        "Neural drive limit & protective tendon inhibition"
      ],
      restMin: 180,
      restMax: 240,
      actionTemplate: "The load is above your current max. Drop the weight by 5–10%, rest {REST}, and try again."
    },
    fatigued: {
      heading: "Severe PCr Depletion & CNS Fatigue",
      types: [
        "Severe local phosphocreatine (PCr) depletion",
        "Central nervous system (CNS) fatigue"
      ],
      restMin: 240,
      restMax: 300,
      actionTemplate: "You don't have enough juice left for this weight. Drop the load by 10–15% for remaining sets (after resting {REST}), or end the exercise here."
    }
  },
  "1-5": {
    fresh: {
      heading: "Immediate ATP-PCr Drain & Neural Dip",
      types: [
        "Immediate ATP-PCr drain (zero margin for fatigue)",
        "Transient high-threshold neural drop-off"
      ],
      restMin: 180,
      restMax: 240,
      actionTemplate: "You hit a high-tension strength limit. Rest {REST} to replenish phosphocreatine, then repeat the weight."
    },
    fatigued: {
      heading: "Incomplete PCr Recovery & Motor Unit Fatigue",
      types: [
        "Incomplete phosphocreatine (PCr) recovery",
        "High-threshold motor unit fatigue"
      ],
      restMin: 240,
      restMax: 300,
      actionTemplate: "Rest {REST} before your next set, or drop the weight by 5–10% to hit your target reps cleanly."
    }
  },
  "6-15": {
    fresh: {
      heading: "Peripheral Metabolic Fatigue",
      types: [
        "Inorganic phosphate (Pi) & hydrogen ion (H+) buildup",
        "Potassium (K+) efflux blunting muscle contraction"
      ],
      restMin: 120,
      restMax: 180,
      actionTemplate: "Prime hypertrophy stimulus. Rest {REST} to clear metabolic byproducts, then repeat the weight."
    },
    fatigued: {
      heading: "Glycolytic Exhaustion & Afferent Fatigue",
      types: [
        "Local glycolytic fuel depletion",
        "Afferent central fatigue (brain dialing down motor drive)"
      ],
      restMin: 150,
      restMax: 180,
      actionTemplate: "Rest {REST} and drop the weight by 5–10% if you have sets left, or log it and move on."
    }
  },
  "15+": {
    fresh: {
      heading: "Metabolic Acidosis & Effort Ceiling",
      types: [
        "Metabolic acidosis (intense local burn)",
        "Perceived effort / afferent ceiling"
      ],
      restMin: 90,
      restMax: 120,
      actionTemplate: "Rest {REST} and focus on steady breathing. If strength is your goal, increase the weight next session."
    },
    fatigued: {
      heading: "Muscular Endurance & Cardio Limit",
      types: [
        "Local muscular endurance depletion",
        "Cardiovascular / breathing limit"
      ],
      restMin: 120,
      restMax: 180,
      actionTemplate: "Rest {REST} until your breathing settles, or wrap up the exercise—extra sets here mostly add junk volume."
    }
  }
};

const FAIL_WIZARD_ROM_TIPS = {
  start: "Stalled at Start (Bottom / Stretched): Weakness in the lengthened position or lost tightness/bracing. Control the last inch of the descent and brace hard before driving.",
  middle: "Stalled in Middle (Mid-Range): Normal mechanical sticking point (worst leverage). Accelerate faster out of the bottom to carry momentum through.",
  end: "Stalled at End (Lockout): A smaller synergist muscle gave out first (e.g., triceps on bench, grip/biceps on chin-ups) or shortened-range fatigue. Note which muscle failed in your log."
};

const fwState = {
  rep: null,
  readiness: null,
  exType: null,
  rom: null
};

function openFailWizard() {
  document.getElementById("fail-wizard-modal").classList.remove("hidden");
  renderFailWizard();
}

function closeFailWizard() {
  document.getElementById("fail-wizard-modal").classList.add("hidden");
}

function resetFailWizard() {
  fwState.rep = null;
  fwState.readiness = null;
  fwState.exType = null;
  fwState.rom = null;
  renderFailWizard();
}

function formatRestRange(minSec, maxSec) {
  const lo = Math.max(45, minSec);
  const hi = Math.max(60, maxSec);
  return `${lo}–${hi}s`;
}

function renderFailWizard() {
  document.querySelectorAll("[data-fw-rep]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.fwRep === fwState.rep);
  });
  document.querySelectorAll("[data-fw-state]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.fwState === fwState.readiness);
  });
  document.querySelectorAll("[data-fw-extype]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.fwExtype === fwState.exType);
  });
  document.querySelectorAll("[data-fw-rom]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.fwRom === fwState.rom);
  });

  const resultWrap = document.getElementById("fw-result-wrap");
  if (!fwState.rep || !fwState.readiness) {
    resultWrap.classList.add("hidden");
    return;
  }

  const entry = FAIL_WIZARD_DATA[fwState.rep][fwState.readiness];
  resultWrap.classList.remove("hidden");

  let restMin = entry.restMin;
  let restMax = entry.restMax;
  const modNoteEl = document.getElementById("fw-modifier-note");

  if (fwState.exType === "compound") {
    restMin += 60;
    restMax += 60;
    modNoteEl.textContent = "Compound lift (+60s rest): Systemic & CNS fatigue is higher on multi-joint lifts—take the extra minute.";
    modNoteEl.classList.remove("hidden");
  } else if (fwState.exType === "isolation") {
    restMin -= 30;
    restMax -= 60;
    modNoteEl.textContent = "Isolation lift (−30–60s rest): Local muscles clear metabolites faster than whole-body lifts.";
    modNoteEl.classList.remove("hidden");
  } else {
    modNoteEl.classList.add("hidden");
  }

  document.getElementById("fw-result-heading").textContent = entry.heading;

  const listEl = document.getElementById("fw-failure-types");
  listEl.innerHTML = "";
  entry.types.forEach((t) => {
    const li = document.createElement("li");
    li.textContent = t;
    listEl.appendChild(li);
  });

  const restLabel = formatRestRange(restMin, restMax);
  document.getElementById("fw-action-text").textContent = entry.actionTemplate.replace("{REST}", restLabel);

  const romNoteEl = document.getElementById("fw-rom-note");
  if (fwState.rom && FAIL_WIZARD_ROM_TIPS[fwState.rom]) {
    romNoteEl.textContent = FAIL_WIZARD_ROM_TIPS[fwState.rom];
    romNoteEl.classList.remove("hidden");
  } else {
    romNoteEl.classList.add("hidden");
  }
}

// ============================================================
// 10. EVENT WIRING
// ============================================================
function wireEvents() {
  // Main tabs
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const target = btn.dataset.tab;
      document.getElementById("view-workout").classList.toggle("active", target === "workout");
      document.getElementById("view-progress").classList.toggle("active", target === "progress");
      if (target === "progress") renderProgressDashboard();
    });
  });

  // Routine Edit Mode & Add Exercise
  document.getElementById("toggle-edit-mode-btn").addEventListener("click", () => {
    state.editMode = !state.editMode;
    renderWorkoutDay();
  });
  document.getElementById("open-add-exercise-btn").addEventListener("click", openAddExerciseModal);
  document.getElementById("reset-day-btn").addEventListener("click", resetCurrentDayToDefault);

  // Exercise Editor Modal
  document.getElementById("ex-editor-close-btn").addEventListener("click", closeExerciseEditor);
  document.getElementById("ed-cancel-btn").addEventListener("click", closeExerciseEditor);
  document.querySelectorAll(".sub-tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchEditorTab(btn.dataset.editorTab));
  });
  document.getElementById("ed-type").addEventListener("change", (e) => setEditorTypeUI(e.target.value));

  document.getElementById("ed-remove-btn").addEventListener("click", async () => {
    if (!editingExerciseId) return;
    const id = editingExerciseId;
    closeExerciseEditor();
    await removeExerciseFromCurrentDay(id);
  });

  document.getElementById("ex-editor-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const day = getCurrentDay();
    const type = document.getElementById("ed-type").value;
    const name = document.getElementById("ed-name").value.trim();
    if (!name) return;

    const exData = {
      id: editingExerciseId || slugifyId(name),
      name,
      type,
      sets: Math.max(1, parseInt(document.getElementById("ed-sets").value, 10) || 3),
      reps: Math.max(1, parseInt(document.getElementById("ed-reps").value, 10) || 8),
      weight: Math.max(0, parseFloat(document.getElementById("ed-weight").value) || 0),
      rpe: Math.min(10, Math.max(1, parseFloat(document.getElementById("ed-rpe").value) || 7)),
      restSec: Math.max(10, parseInt(document.getElementById("ed-rest").value, 10) || 60),
      secPerRep: type === "timed" ? 1 : Math.max(2, parseFloat(document.getElementById("ed-tempo").value) || 4),
      cue: document.getElementById("ed-cue").value.trim()
    };

    if (editingExerciseId) {
      const idx = day.exercises.findIndex((x) => x.id === editingExerciseId);
      if (idx !== -1) {
        day.exercises[idx] = exData;
      }
      // Also update library entry
      state.library[exData.id] = { ...(state.library[exData.id] || {}), ...deepClone(exData) };
      showToast(`Updated "${exData.name}"`);
    } else {
      day.exercises.push(exData);
      state.library[exData.id] = { ...deepClone(exData), originDayId: day.id };
      showToast(`Added "${exData.name}" to ${day.short}`);
    }

    await persistPlanAndLibrary();
    closeExerciseEditor();
    renderAll();
  });

  // Progress controls
  document.getElementById("progress-exercise-select").addEventListener("change", renderProgressDashboard);
  document.querySelectorAll(".metric-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".metric-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.chartMetric = btn.dataset.metric;
      renderProgressDashboard();
    });
  });

  document.getElementById("export-btn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify({ plan: state.plan, logs: state.logs }, null, 2)], {
      type: "application/json"
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `strength-journal-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  // Player controls
  document.getElementById("player-close-btn").addEventListener("click", closePlayer);
  document.getElementById("player-pause-btn").addEventListener("click", () => {
    player.paused = !player.paused;
    player.lastTickStamp = performance.now();
    document.getElementById("player-pause-btn").textContent = player.paused ? "Resume" : "Pause";
  });
  document.getElementById("player-skip-btn").addEventListener("click", () => {
    advancePlayerPhase();
  });
  document.getElementById("player-add-rest-btn").addEventListener("click", () => {
    if (player.phase === "rest") {
      player.phaseDurationMs += 15000;
      showToast("+15s added to rest");
    }
  });
  document.getElementById("player-finish-early-btn").addEventListener("click", finishPlayerAndOpenLog);

  const audioBtn = document.getElementById("audio-toggle-btn");
  audioBtn.addEventListener("click", () => {
    audio.enabled = !audio.enabled;
    audioBtn.textContent = audio.enabled ? "🔊 Sound On" : "🔇 Muted";
    audioBtn.classList.toggle("active", audio.enabled);
  });

  document.getElementById("tempo-minus").addEventListener("click", () => {
    player.secPerRep = Math.max(2, Math.round((player.secPerRep - 0.5) * 10) / 10);
    document.getElementById("tempo-display").textContent = `${player.secPerRep.toFixed(1)}s/rep`;
    if (player.phase === "work" && player.exercise.type === "reps") {
      player.phaseDurationMs = player.exercise.reps * player.secPerRep * 1000;
    }
  });
  document.getElementById("tempo-plus").addEventListener("click", () => {
    player.secPerRep = Math.min(8, Math.round((player.secPerRep + 0.5) * 10) / 10);
    document.getElementById("tempo-display").textContent = `${player.secPerRep.toFixed(1)}s/rep`;
    if (player.phase === "work" && player.exercise.type === "reps") {
      player.phaseDurationMs = player.exercise.reps * player.secPerRep * 1000;
    }
  });

  // Log Modal
  document.getElementById("log-close-btn").addEventListener("click", closeLogModal);
  document.getElementById("log-cancel-btn").addEventListener("click", closeLogModal);
  document.getElementById("log-rpe").addEventListener("input", (e) => updateRpePreview(e.target.value));

  document.getElementById("log-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!activeLogExercise) return;

    const entry = {
      exerciseId: activeLogExercise.id,
      exerciseName: activeLogExercise.name,
      dateStr: new Date().toISOString().slice(0, 10),
      timestamp: Date.now(),
      sets: parseInt(document.getElementById("log-sets").value, 10),
      reps: parseInt(document.getElementById("log-reps").value, 10),
      weight: parseFloat(document.getElementById("log-weight").value),
      rpe: parseFloat(document.getElementById("log-rpe").value),
      durationSec: parseInt(document.getElementById("log-duration").value, 10) || 0,
      notes: document.getElementById("log-notes").value.trim()
    };

    closeLogModal();
    await persistLog(entry);
    showToast("Workout saved to memory!");
  });

  // Auth / Settings Modal
  document.getElementById("auth-btn").addEventListener("click", () => {
    document.getElementById("prep-seconds-input").value = state.settings.prepSeconds || 5;
    renderAuthModalState();
    document.getElementById("auth-modal").classList.remove("hidden");
  });
  document.getElementById("auth-close-btn").addEventListener("click", () => {
    document.getElementById("auth-modal").classList.add("hidden");
  });
  document.getElementById("prep-seconds-input").addEventListener("change", (e) => {
    const val = Math.min(15, Math.max(3, parseInt(e.target.value, 10) || 5));
    state.settings.prepSeconds = val;
    saveSettings();
    renderWorkoutDay();
  });

  document.getElementById("auth-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("auth-email").value.trim();
    const pass = document.getElementById("auth-password").value;
    try {
      await state.firebase.authModule.signInWithEmailAndPassword(state.firebase.auth, email, pass);
      showToast("Signed in & synced!");
      document.getElementById("auth-modal").classList.add("hidden");
    } catch (err) {
      showToast(err.message || "Sign in failed");
    }
  });

  document.getElementById("sign-out-btn").addEventListener("click", async () => {
    if (state.firebase.auth) {
      await state.firebase.authModule.signOut(state.firebase.auth);
      showToast("Signed out");
    }
  });

  // Fail Wizard
  document.getElementById("open-fail-wizard-btn").addEventListener("click", openFailWizard);
  document.getElementById("fw-close-btn").addEventListener("click", closeFailWizard);
  document.getElementById("fw-done-btn").addEventListener("click", closeFailWizard);
  document.getElementById("fw-reset-btn").addEventListener("click", resetFailWizard);

  document.querySelectorAll("[data-fw-rep]").forEach((btn) => {
    btn.addEventListener("click", () => {
      fwState.rep = btn.dataset.fwRep;
      renderFailWizard();
    });
  });

  document.querySelectorAll("[data-fw-state]").forEach((btn) => {
    btn.addEventListener("click", () => {
      fwState.readiness = btn.dataset.fwState;
      renderFailWizard();
    });
  });

  document.querySelectorAll("[data-fw-extype]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = btn.dataset.fwExtype;
      fwState.exType = fwState.exType === val ? null : val;
      renderFailWizard();
    });
  });

  document.querySelectorAll("[data-fw-rom]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = btn.dataset.fwRom;
      fwState.rom = fwState.rom === val ? null : val;
      renderFailWizard();
    });
  });

}

wireEvents();
initFirebaseIfConfigured();
