import { firebaseConfig, isFirebaseConfigured } from "./firebase-config.js";
import { audio } from "./audio.js";
import { initSydney, fetchSydneyCloudLogs, getSydneyBestSummary, syncSydneyCueUI } from "./sydney.js";
import { initFourByFour, fetchFourByFourCloudLogs, getFourByFourBestSummary, syncFourByFourCueUI } from "./fourByFour.js";
import { initBarTracker, fetchBarTrackerCloudLogs, getBarTrackerBestSummary, playerTracker } from "./barTracker.js";
import { liftCam } from "./liftCam.js";
import { initMinWorkout, fetchMinWorkoutCloudLogs, getMinWorkoutBestSummary, syncMinWorkoutCueUI } from "./min-workout.js";

// ============================================================
// 1. TRAINING PERIODS (Session-Based: 4 Cycles × 6 Sessions = 24)
// ============================================================
const CYCLES_PER_PERIOD = 4;

const TRAINING_PERIODS = [
  {
    id: "hypertrophy",
    order: 1,
    badge: "Period 1 • Hypertrophy",
    name: "Foundation & Hypertrophy",
    nextId: "strength",
    repMin: 8,
    repMax: 12,
    tempoSec: 3.5,
    targetRpe: 8,
    restMult: 1.0,
    ruleSummary: "8–12 reps @ RPE 7.5–8.5. Loadable DBs (2.5kg jumps) + 12kg Slam Ball active."
  },
  {
    id: "strength",
    order: 2,
    badge: "Period 2 • Strength",
    name: "Strength & Braking Forces",
    nextId: "power",
    repMin: 5,
    repMax: 8,
    tempoSec: 4.5,
    targetRpe: 8,
    restMult: 1.25,
    ruleSummary: "5–8 reps @ RPE 7.5–8.5 with 3s lowers. Auto-unlocks 130kg barbell cap + Landmine work."
  },
  {
    id: "power",
    order: 3,
    badge: "Period 3 • Golf Power",
    name: "Golf Power & Rotational Speed",
    nextId: "hypertrophy",
    repMin: 4,
    repMax: 6,
    tempoSec: 3.0,
    targetRpe: 7,
    restMult: 1.15,
    ruleSummary: "Crisp 4–6 rep strength @ RPE 7 + Explosive Landmine Presses, 12kg Slams & ropes."
  }
];

const CATEGORY_DEFAULTS = {
  compound_upper: { weightInc: 2.5, maxWeight: 100 },
  compound_lower: { weightInc: 5, maxWeight: 100 },
  db_isolation: { weightInc: 2.5, maxWeight: 35 },
  bodyweight: { weightInc: 2.5, maxWeight: 0 },
  power: { weightInc: 0, maxWeight: 0 },
  cardio: { weightInc: 0, maxWeight: 0 }
};

// ============================================================
// 2. DEFAULT 6-SESSION GOLF-SPECIFIC WORKOUT PLAN
// ============================================================
const DEFAULT_WORKOUT_PLAN = [
  {
    id: "sun",
    short: "Day 1",
    tag: "Upper A",
    title: "Day 1 — Upper Strength & Anti-Rotation",
    subtitle: "Flat Bench, Chin-Ups & Core Bracing",
    exercises: [
      {
        id: "flat_bench",
        name: "Barbell Flat Bench Press",
        type: "reps",
        category: "compound_upper",
        sets: 3,
        reps: 8,
        weight: 47.5,
        maxWeight: 100,
        weightInc: 2.5,
        rpe: 7.5,
        secPerRep: 3.5,
        restSec: 120,
        cue: "Controlled lower, crisp press up (1–2 slow final reps)"
      },
      {
        id: "chinups",
        name: "Bodyweight Chin-Ups",
        type: "reps",
        category: "bodyweight",
        sets: 5,
        reps: 3,
        weight: 88,
        maxWeight: 0,
        weightInc: 2.5,
        rpe: 7.5,
        secPerRep: 3.5,
        restSec: 60,
        cue: "Crisp reps — stop before mechanical failure"
      },
      {
        id: "incline_db_press",
        name: "30° Incline Dumbbell Press",
        type: "reps",
        category: "db_isolation",
        sets: 3,
        reps: 10,
        weight: 16,
        maxWeight: 35,
        weightInc: 2.5,
        rpe: 8,
        secPerRep: 3.5,
        restSec: 60,
        cue: "Weight per dumbbell"
      },
      {
        id: "band_pallof_press",
        name: "Band Pallof Press (Anti-Rotation)",
        type: "reps",
        category: "bodyweight",
        sets: 3,
        reps: 10,
        weight: 0,
        maxWeight: 0,
        weightInc: 0,
        rpe: 7.5,
        secPerRep: 3,
        restSec: 45,
        cue: "10 reps/side — resist band pulling torso into rotation"
      }
    ]
  },
  {
    id: "mon",
    short: "Day 2",
    tag: "Lower A",
    title: "Day 2 — Lower Strength & Braking",
    subtitle: "Squats, Hinge & Eccentric Lead-Leg Control",
    exercises: [
      {
        id: "barbell_squat",
        name: "Barbell Squat (Back / Front / Zercher)",
        type: "reps",
        category: "compound_lower",
        sets: 3,
        reps: 8,
        weight: 65,
        maxWeight: 100,
        weightInc: 5,
        rpe: 7.5,
        secPerRep: 4,
        restSec: 120,
        cue: "Controlled descent, strong drive out of bottom"
      },
      {
        id: "rdl_light",
        name: "Barbell Romanian Deadlift (RDL)",
        type: "reps",
        category: "compound_lower",
        sets: 3,
        reps: 9,
        weight: 65,
        maxWeight: 100,
        weightInc: 5,
        rpe: 7.5,
        secPerRep: 4,
        restSec: 75,
        cue: "Hinge hips back, feel hamstring stretch"
      },
      {
        id: "eccentric_split_squat",
        name: "Eccentric-Focus Split Squats",
        type: "reps",
        category: "db_isolation",
        sets: 3,
        reps: 8,
        weight: 10,
        maxWeight: 35,
        weightInc: 2.5,
        rpe: 7.5,
        secPerRep: 4.5,
        restSec: 75,
        cue: "8 reps/leg — 3s slow lower + brief pause (braking force)"
      }
    ]
  },
  {
    id: "tue",
    short: "Day 3",
    tag: "Golf + Z2",
    title: "Day 3 — Golf Rotation & Zone 2 Bike",
    subtitle: "Explosive Rotational Speed + Aerobic Base",
    exercises: [
      {
        id: "medball_rotational_throws",
        name: "Med Ball Rotational Throws / Band Chops",
        type: "reps",
        category: "power",
        sets: 3,
        reps: 5,
        weight: 5,
        maxWeight: 0,
        weightInc: 0,
        rpe: 7,
        secPerRep: 2.5,
        restSec: 75,
        cue: "5 reps/side — 100% explosive intent, full reset each rep"
      },
      {
        id: "slamball_rotational_slams",
        name: "12kg Slam Ball Rotational Slams",
        type: "reps",
        category: "power",
        sets: 3,
        reps: 5,
        weight: 12,
        maxWeight: 0,
        weightInc: 0,
        rpe: 7.5,
        secPerRep: 3,
        restSec: 75,
        cue: "5 reps/side — drive ball hard into floor with lats & hips"
      },
      {
        id: "bike_zone2",
        name: "Assault Bike (Steady Zone 2)",
        type: "timed",
        category: "cardio",
        sets: 1,
        reps: 1200,
        weight: 0,
        maxWeight: 0,
        weightInc: 0,
        rpe: 6,
        secPerRep: 1,
        restSec: 60,
        cue: "20 min conversational nose-breathing pace"
      },
      {
        id: "hanging_leg_raises",
        name: "Hanging Knee / Leg Raises",
        type: "reps",
        category: "bodyweight",
        sets: 2,
        reps: 10,
        weight: 0,
        maxWeight: 0,
        weightInc: 0,
        rpe: 7.5,
        secPerRep: 3.5,
        restSec: 60,
        cue: "Curl pelvis up, slow controlled lower"
      }
    ]
  },
  {
    id: "wed",
    short: "Day 4",
    tag: "Upper B",
    title: "Day 4 — Upper Angles & Shoulder Health",
    subtitle: "Overhead Press, Rows & Thoracic Posture",
    exercises: [
      {
        id: "seated_ohp",
        name: "Seated Overhead Press (75–85°)",
        type: "reps",
        category: "compound_upper",
        sets: 3,
        reps: 8,
        weight: 32.5,
        maxWeight: 100,
        weightInc: 2.5,
        rpe: 7.5,
        secPerRep: 3.5,
        restSec: 120,
        cue: "Barbell or DBs — full lockout, ribs stacked"
      },
      {
        id: "barbell_row",
        name: "Barbell Bent-Over Row",
        type: "reps",
        category: "compound_upper",
        sets: 3,
        reps: 9,
        weight: 55,
        maxWeight: 100,
        weightInc: 2.5,
        rpe: 7.5,
        secPerRep: 3.5,
        restSec: 60,
        cue: "Pull to lower ribs, pause briefly"
      },
      {
        id: "decline_bench",
        name: "Decline Bench Press (-20°)",
        type: "reps",
        category: "compound_upper",
        sets: 3,
        reps: 9,
        weight: 47.5,
        maxWeight: 100,
        weightInc: 2.5,
        rpe: 7.5,
        secPerRep: 3.5,
        restSec: 60,
        cue: "Or weighted push-ups with 10kg vest"
      },
      {
        id: "band_face_pulls",
        name: "Band Face Pulls (Shoulder Health)",
        type: "reps",
        category: "bodyweight",
        sets: 3,
        reps: 15,
        weight: 0,
        maxWeight: 0,
        weightInc: 0,
        rpe: 7.5,
        secPerRep: 3,
        restSec: 45,
        cue: "Pull to forehead, externally rotate thumbs back"
      }
    ]
  },
  {
    id: "thu",
    short: "Day 5",
    tag: "Lower B",
    title: "Day 5 — Posterior Chain & Single-Leg",
    subtitle: "Heavy Hinge & Lead-Hip Golf Stability",
    exercises: [
      {
        id: "rdl_heavy",
        name: "Barbell Romanian Deadlift (Heavy)",
        type: "reps",
        category: "compound_lower",
        sets: 3,
        reps: 6,
        weight: 75,
        maxWeight: 100,
        weightInc: 5,
        rpe: 7.5,
        secPerRep: 4,
        restSec: 120,
        cue: "Crisp hinge, powerful glute lockout"
      },
      {
        id: "bulgarian_split_squat",
        name: "Bulgarian Split Squats",
        type: "reps",
        category: "db_isolation",
        sets: 3,
        reps: 8,
        weight: 12,
        maxWeight: 35,
        weightInc: 2.5,
        rpe: 8,
        secPerRep: 4,
        restSec: 75,
        cue: "8 reps/leg — lead-leg stability (weight per DB or vest)"
      },
      {
        id: "barbell_hip_thrust",
        name: "Barbell Hip Thrusts",
        type: "reps",
        category: "compound_lower",
        sets: 3,
        reps: 10,
        weight: 65,
        maxWeight: 100,
        weightInc: 5,
        rpe: 7.5,
        secPerRep: 3.5,
        restSec: 75,
        cue: "Back on bench, squeeze glutes at top"
      }
    ]
  },
  {
    id: "fri",
    short: "Day 6",
    tag: "Power + HIIT",
    title: "Day 6 — Explosive Power & Intervals",
    subtitle: "Battle Rope Rotational Slams + Assault Bike",
    exercises: [
      {
        id: "battle_rope_slams",
        name: "Battle Rope Rotational Slams",
        type: "timed",
        category: "power",
        sets: 4,
        reps: 15,
        weight: 0,
        maxWeight: 0,
        weightInc: 0,
        rpe: 8,
        secPerRep: 1,
        restSec: 75,
        cue: "15s max-speed rotational slams — pivot hips hard"
      },
      {
        id: "bike_intervals",
        name: "Assault Bike Intervals (20s / 100s)",
        type: "timed",
        category: "cardio",
        sets: 8,
        reps: 20,
        weight: 0,
        maxWeight: 0,
        weightInc: 0,
        rpe: 8.5,
        secPerRep: 1,
        restSec: 100,
        cue: "85% hard push for 20s, easy spin 100s"
      },
      {
        id: "hanging_leg_raises_fri",
        name: "Hanging Knee / Leg Raises",
        type: "reps",
        category: "bodyweight",
        sets: 2,
        reps: 10,
        weight: 0,
        maxWeight: 0,
        weightInc: 0,
        rpe: 7.5,
        secPerRep: 3.5,
        restSec: 60,
        cue: "Controlled core finisher"
      }
    ]
  }
];

// Extra library items & phased Period 2/3 Landmine unlocks
const EXTRA_LIBRARY_ITEMS = [
  {
    id: "landmine_anti_rotation",
    name: "Landmine Anti-Rotation (Rainbows)",
    type: "reps",
    category: "compound_upper",
    sets: 3,
    reps: 8,
    weight: 20,
    maxWeight: 60,
    weightInc: 2.5,
    rpe: 7.5,
    secPerRep: 3.5,
    restSec: 60,
    cue: "8 reps/side — lock ribs down, control arc side-to-side",
    originDayId: "sun"
  },
  {
    id: "landmine_half_kneeling_press",
    name: "Half-Kneeling Landmine Press",
    type: "reps",
    category: "compound_upper",
    sets: 3,
    reps: 8,
    weight: 20,
    maxWeight: 60,
    weightInc: 2.5,
    rpe: 7.5,
    secPerRep: 3.5,
    restSec: 90,
    cue: "8 reps/arm — ribs stacked, glute squeezed, smooth arc",
    originDayId: "wed"
  },
  {
    id: "landmine_rotational_press",
    name: "Explosive Landmine Rotational Press",
    type: "reps",
    category: "power",
    sets: 3,
    reps: 5,
    weight: 20,
    maxWeight: 50,
    weightInc: 2.5,
    rpe: 7,
    secPerRep: 2.5,
    restSec: 75,
    cue: "5 reps/side — pivot trail hip, punch bar explosively",
    originDayId: "tue"
  },
  {
    id: "db_lateral_raise",
    name: "Dumbbell Lateral Raises",
    type: "reps",
    category: "db_isolation",
    sets: 2,
    reps: 14,
    weight: 8,
    maxWeight: 35,
    weightInc: 2.5,
    rpe: 8,
    secPerRep: 3,
    restSec: 60,
    cue: "Controlled tempo, no swing",
    originDayId: "sun"
  },
  {
    id: "db_curls",
    name: "Dumbbell Bicep Curls",
    type: "reps",
    category: "db_isolation",
    sets: 2,
    reps: 11,
    weight: 12,
    maxWeight: 35,
    weightInc: 2.5,
    rpe: 8,
    secPerRep: 3.5,
    restSec: 60,
    cue: "Weight per dumbbell",
    originDayId: "wed"
  },
  {
    id: "weighted_stepups",
    name: "Weighted Vest Step-Ups",
    type: "reps",
    category: "db_isolation",
    sets: 2,
    reps: 10,
    weight: 10,
    maxWeight: 35,
    weightInc: 2.5,
    rpe: 7.5,
    secPerRep: 3.5,
    restSec: 75,
    cue: "10 reps per leg (vest or DBs)",
    originDayId: "mon"
  },
  {
    id: "front_plank",
    name: "Front Plank",
    type: "timed",
    category: "bodyweight",
    sets: 2,
    reps: 45,
    weight: 0,
    maxWeight: 0,
    weightInc: 0,
    rpe: 7,
    secPerRep: 1,
    restSec: 60,
    cue: "Brace abs & glutes tightly",
    originDayId: "tue"
  }
];

const RPE_DESCRIPTIONS = {
  1: "1.0 — Very light, warm-up effort",
  2: "2.0 — Easy, effortless movement",
  3: "3.0 — Light, many reps in reserve",
  4: "4.0 — Light-moderate, very comfortable",
  5: "5.0 — Moderate, ~5+ reps in reserve",
  6: "6.0 — Moderate-hard, fast bar speed",
  7: "7.0 — Hard, ~3 reps in reserve (1st subtle slowdown)",
  8: "8.0 — Very hard, ~2 reps in reserve (clear slowdown)",
  9: "9.0 — Near max, ~1 rep in reserve (heavy grind)",
  10: "10.0 — Max vein-straining effort, mechanical failure"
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
  EXTRA_LIBRARY_ITEMS.forEach((ex) => {
    if (!lib[ex.id]) lib[ex.id] = deepClone(ex);
  });
  return lib;
}

function defaultPeriodState() {
  return {
    currentPeriodId: "hypertrophy",
    cycleNumber: 1,
    completedDaysInCycle: [],
    periodCompletePending: false
  };
}

// ============================================================
// 3. STATE & STORAGE (LocalStorage + Optional Firebase Firestore)
// ============================================================
const LOCAL_LOGS_KEY = "strength_journal_logs_v1";
const LOCAL_SETTINGS_KEY = "strength_journal_settings_v1";
const LOCAL_PLAN_KEY = "strength_journal_plan_v4";
const LOCAL_LIBRARY_KEY = "strength_journal_library_v4";
const LOCAL_PERIOD_KEY = "strength_journal_period_v4";

const state = {
  plan: loadLocalPlan(),
  library: loadLocalLibrary(),
  periodState: loadLocalPeriodState(),
  selectedDayId: "sun",
  editMode: false,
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

// Upgrade existing saved DB caps (18kg -> 35kg, 2kg -> 2.5kg) without wiping custom edits
function applyCurrentGearUpgrades() {
  let changed = false;
  state.plan.forEach((day) => {
    day.exercises.forEach((ex) => {
      if (ex.category === "db_isolation") {
        if (ex.maxWeight === 18) {
          ex.maxWeight = 35;
          changed = true;
        }
        if (ex.weightInc === 2) {
          ex.weightInc = 2.5;
          changed = true;
        }
      }
    });
  });

  // Ensure new Slam Ball & Landmine items exist in library
  const defLib = buildDefaultLibrary();
  Object.keys(defLib).forEach((id) => {
    if (!state.library[id]) {
      state.library[id] = defLib[id];
      changed = true;
    }
  });

  if (changed) saveLocalRoutineState();
}

applyCurrentGearUpgrades();
state.selectedDayId = getNextUncompletedDayId();

function loadSettings() {
  try {
    const raw = localStorage.getItem(LOCAL_SETTINGS_KEY);
    return raw
      ? { prepSeconds: 5, cueMode: "metronome", barTrackEnabled: false, ...JSON.parse(raw) }
      : { prepSeconds: 5, cueMode: "metronome", barTrackEnabled: false };
  } catch {
    return { prepSeconds: 5, cueMode: "metronome", barTrackEnabled: false };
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

function loadLocalPeriodState() {
  try {
    const raw = localStorage.getItem(LOCAL_PERIOD_KEY);
    if (raw) {
      return { ...defaultPeriodState(), ...JSON.parse(raw) };
    }
  } catch {
    // fall through
  }
  return defaultPeriodState();
}

function saveLocalRoutineState() {
  localStorage.setItem(LOCAL_PLAN_KEY, JSON.stringify(state.plan));
  localStorage.setItem(LOCAL_LIBRARY_KEY, JSON.stringify(state.library));
  localStorage.setItem(LOCAL_PERIOD_KEY, JSON.stringify(state.periodState));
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

async function persistRoutineState() {
  syncLibraryFromPlan();
  saveLocalRoutineState();

  const { db, user, fsModule } = state.firebase;
  if (db && user) {
    try {
      const docRef = fsModule.doc(db, "users", user.uid, "routine", "activePlanV4");
      await fsModule.setDoc(docRef, {
        plan: state.plan,
        library: state.library,
        periodState: state.periodState,
        updatedAt: Date.now()
      });
    } catch (err) {
      console.warn("Could not sync routine to Firestore:", err);
    }
  }
}

async function fetchCloudRoutineState() {
  const { db, user, fsModule } = state.firebase;
  if (!db || !user) return;
  try {
    const docRef = fsModule.doc(db, "users", user.uid, "routine", "activePlanV4");
    const snap = await fsModule.getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data();
      if (Array.isArray(data.plan) && data.plan.length > 0) {
        state.plan = data.plan;
      }
      if (data.library && typeof data.library === "object") {
        state.library = { ...buildDefaultLibrary(), ...data.library };
      }
      if (data.periodState && typeof data.periodState === "object") {
        state.periodState = { ...defaultPeriodState(), ...data.periodState };
      }
      applyCurrentGearUpgrades();
      state.selectedDayId = getNextUncompletedDayId();
      saveLocalRoutineState();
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
        await fetchCloudRoutineState();
        await fetchCloudLogs();
        await fetchSydneyCloudLogs();
        await fetchFourByFourCloudLogs();
        await fetchBarTrackerCloudLogs();
        await fetchMinWorkoutCloudLogs();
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

  await checkAutoCompleteCurrentSession();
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
// 4. SESSION-BASED PERIODIZATION ENGINE + AUTO-UNLOCKS
// ============================================================
function getActivePeriod() {
  return (
    TRAINING_PERIODS.find((p) => p.id === state.periodState.currentPeriodId) ||
    TRAINING_PERIODS[0]
  );
}

function getNextPeriod(period) {
  return (
    TRAINING_PERIODS.find((p) => p.id === period.nextId) ||
    TRAINING_PERIODS[0]
  );
}

function getSessionsPerCycle() {
  return state.plan.length || 6;
}

function getTotalSessionsPerPeriod() {
  return CYCLES_PER_PERIOD * getSessionsPerCycle();
}

function getCompletedSessionsInPeriod() {
  if (state.periodState.periodCompletePending) {
    return getTotalSessionsPerPeriod();
  }
  const perCycle = getSessionsPerCycle();
  return (
    (state.periodState.cycleNumber - 1) * perCycle +
    state.periodState.completedDaysInCycle.length
  );
}

function getNextUncompletedDayId() {
  const doneSet = new Set(state.periodState.completedDaysInCycle || []);
  const next = state.plan.find((d) => !doneSet.has(d.id));
  return next ? next.id : state.plan[0].id;
}

async function toggleSessionComplete(dayId, forceComplete = false) {
  const ps = state.periodState;
  const idx = ps.completedDaysInCycle.indexOf(dayId);

  if (idx !== -1) {
    if (forceComplete) return;
    ps.completedDaysInCycle.splice(idx, 1);
    ps.periodCompletePending = false;
    await persistRoutineState();
    renderAll();
    showToast("Session unmarked");
    return;
  }

  ps.completedDaysInCycle.push(dayId);
  const perCycle = getSessionsPerCycle();

  if (ps.completedDaysInCycle.length >= perCycle) {
    if (ps.cycleNumber >= CYCLES_PER_PERIOD) {
      ps.periodCompletePending = true;
      await persistRoutineState();
      renderAll();
      openPeriodDoneModal();
      return;
    } else {
      ps.cycleNumber += 1;
      ps.completedDaysInCycle = [];
      state.selectedDayId = state.plan[0].id;
      await persistRoutineState();
      renderAll();
      showToast(`Cycle ${ps.cycleNumber - 1} complete! Starting Cycle ${ps.cycleNumber} of ${CYCLES_PER_PERIOD}.`);
      return;
    }
  }

  await persistRoutineState();
  renderAll();
  showToast("Session marked complete ✓");
}

async function checkAutoCompleteCurrentSession() {
  const day = getCurrentDay();
  if (!day || day.exercises.length === 0) return;
  if (state.periodState.completedDaysInCycle.includes(day.id)) return;

  const allLoggedToday = day.exercises.every((ex) => isLoggedToday(ex.id));
  if (allLoggedToday) {
    await toggleSessionComplete(day.id, true);
  }
}

// Auto-unlocks 130kg barbell caps & Landmine exercises on Period 2 & Period 3
function applyPeriodGearUnlocks(periodId) {
  const unlockedNotes = [];
  const defLib = buildDefaultLibrary();

  const swapExercise = (dayId, oldId, newId) => {
    const day = state.plan.find((d) => d.id === dayId);
    if (!day) return false;
    if (day.exercises.some((e) => e.id === newId)) return false;
    const newEx = state.library[newId] || defLib[newId];
    if (!newEx) return false;

    const oldIdx = day.exercises.findIndex((e) => e.id === oldId);
    if (oldIdx !== -1) {
      const oldEx = day.exercises[oldIdx];
      state.library[oldEx.id] = { ...deepClone(oldEx), originDayId: dayId };
      day.exercises[oldIdx] = deepClone(newEx);
      return true;
    }
    return false;
  };

  if (periodId === "strength" || periodId === "power") {
    let capRaised = false;
    state.plan.forEach((day) => {
      day.exercises.forEach((ex) => {
        if (
          (ex.category === "compound_lower" || ex.category === "compound_upper") &&
          ex.maxWeight === 100
        ) {
          ex.maxWeight = 130;
          capRaised = true;
        }
      });
    });
    if (capRaised) unlockedNotes.push("130kg barbell cap");

    if (swapExercise("sun", "band_pallof_press", "landmine_anti_rotation")) {
      unlockedNotes.push("Landmine Anti-Rotation");
    }
    if (swapExercise("wed", "seated_ohp", "landmine_half_kneeling_press")) {
      unlockedNotes.push("Half-Kneeling Landmine Press");
    }
  }

  if (periodId === "power") {
    const day3 = state.plan.find((d) => d.id === "tue");
    const newEx = state.library.landmine_rotational_press || defLib.landmine_rotational_press;
    if (day3 && newEx && !day3.exercises.some((e) => e.id === "landmine_rotational_press")) {
      day3.exercises.unshift(deepClone(newEx));
      unlockedNotes.push("Explosive Landmine Press");
    }
  }

  return unlockedNotes;
}

async function switchToPeriod(periodId) {
  state.periodState = {
    currentPeriodId: periodId,
    cycleNumber: 1,
    completedDaysInCycle: [],
    periodCompletePending: false
  };
  const unlocked = applyPeriodGearUnlocks(periodId);
  state.selectedDayId = state.plan[0].id;
  await persistRoutineState();
  closePeriodModal();
  closePeriodDoneModal();
  renderAll();
  const p = getActivePeriod();
  const unlockMsg = unlocked.length ? ` • Unlocked: ${unlocked.join(", ")}` : "";
  showToast(`Switched to ${p.badge}${unlockMsg}`);
}

function openPeriodModal() {
  renderPeriodModal();
  document.getElementById("period-modal").classList.remove("hidden");
}

function closePeriodModal() {
  document.getElementById("period-modal").classList.add("hidden");
}

function openPeriodDoneModal() {
  const curr = getActivePeriod();
  const next = getNextPeriod(curr);
  document.getElementById("pd-title").textContent = `${curr.name} Complete!`;
  document.getElementById("pd-body").textContent =
    `You finished all ${getTotalSessionsPerPeriod()} sessions of ${curr.badge}. Your body has built the adaptation—advance to ${next.badge} (${next.name}) to capitalize on it!`;
  document.getElementById("pd-next-btn").textContent = `Start ${next.badge} →`;
  document.getElementById("period-done-modal").classList.remove("hidden");
}

function closePeriodDoneModal() {
  document.getElementById("period-done-modal").classList.add("hidden");
}

function renderPeriodBar() {
  const period = getActivePeriod();
  const doneCount = getCompletedSessionsInPeriod();
  const totalCount = getTotalSessionsPerPeriod();
  const pct = Math.min(100, Math.round((doneCount / Math.max(1, totalCount)) * 100));

  const badge = document.getElementById("period-badge");
  badge.textContent = period.badge;
  badge.className = `period-pill period-${period.id}`;

  document.getElementById("period-cycle-text").textContent =
    state.periodState.periodCompletePending
      ? "All 4 Cycles Done!"
      : `Cycle ${state.periodState.cycleNumber} of ${CYCLES_PER_PERIOD}`;

  document.getElementById("period-progress-fill").style.width = `${pct}%`;
  document.getElementById("period-session-count").textContent = `${doneCount} / ${totalCount} sessions`;

  const banner = document.getElementById("period-complete-banner");
  if (state.periodState.periodCompletePending) {
    const next = getNextPeriod(period);
    document.getElementById("period-complete-title").textContent = `🎉 ${period.badge} Complete!`;
    document.getElementById("period-complete-sub").textContent = `Ready to move on to ${next.badge} (${next.name}).`;
    document.getElementById("advance-period-banner-btn").textContent = `Start ${next.badge.split("•")[1].trim()} →`;
    banner.classList.remove("hidden");
  } else {
    banner.classList.add("hidden");
  }
}

function renderPeriodModal() {
  const active = getActivePeriod();
  const wrap = document.getElementById("period-cards");
  wrap.innerHTML = "";

  TRAINING_PERIODS.forEach((p) => {
    const isActive = p.id === active.id;
    const card = document.createElement("div");
    card.className = `period-card ${isActive ? "active" : ""}`;
    card.innerHTML = `
      <div class="period-card-top">
        <strong>${p.badge} — ${p.name}</strong>
        ${isActive ? '<span class="done-badge">Active</span>' : ""}
      </div>
      <p>${p.ruleSummary}</p>
    `;
    card.addEventListener("click", () => {
      if (p.id === active.id) return;
      if (confirm(`Switch active training period to ${p.badge}? (Resets period session counter to 0/24; all workout logs stay safe.)`)) {
        switchToPeriod(p.id);
      }
    });
    wrap.appendChild(card);
  });

  const doneCount = getCompletedSessionsInPeriod();
  const totalCount = getTotalSessionsPerPeriod();
  document.getElementById("pm-progress-label").textContent = `Current Progress: ${doneCount} / ${totalCount} sessions`;
  document.getElementById("pm-cycle-detail").textContent =
    `Cycle ${state.periodState.cycleNumber} of ${CYCLES_PER_PERIOD} • ${state.periodState.completedDaysInCycle.length} of ${getSessionsPerCycle()} sessions done`;
}

// ============================================================
// 5. RPE-THERMOSTAT SMART PROGRESSION ENGINE
// ============================================================
function getLogsForExercise(exerciseId) {
  return state.logs.filter((l) => l.exerciseId === exerciseId);
}

function getLatestLogForExercise(exerciseId) {
  const matches = getLogsForExercise(exerciseId);
  return matches.length ? matches[matches.length - 1] : null;
}

function isLoggedToday(exerciseId) {
  const todayStr = new Date().toISOString().slice(0, 10);
  return state.logs.some(
    (l) => l.exerciseId === exerciseId && l.dateStr === todayStr
  );
}

function getExerciseProfile(ex) {
  const cat = ex.category || (ex.type === "timed" ? "cardio" : "compound_upper");
  const defaults = CATEGORY_DEFAULTS[cat] || CATEGORY_DEFAULTS.compound_upper;
  return {
    category: cat,
    weightInc: ex.weightInc !== undefined ? ex.weightInc : defaults.weightInc,
    maxWeight: ex.maxWeight !== undefined ? ex.maxWeight : defaults.maxWeight
  };
}

function getEffectiveTarget(ex) {
  const period = getActivePeriod();
  const latest = getLatestLogForExercise(ex.id);
  const profile = getExerciseProfile(ex);

  const useManual = !latest || (ex.manualOverrideAt && ex.manualOverrideAt > latest.timestamp);

  let sets = useManual ? ex.sets : latest.sets;
  let reps = useManual ? ex.reps : latest.reps;
  let weight = useManual ? ex.weight : latest.weight;
  let rpe = useManual ? ex.rpe : latest.rpe;
  let secPerRep = ex.secPerRep || 4;
  let restSec = ex.restSec || 60;

  const isStrengthLift =
    ex.type === "reps" &&
    profile.category !== "power" &&
    profile.category !== "cardio";

  if (isStrengthLift) {
    if (!ex.manualOverrideAt) {
      secPerRep = period.tempoSec;
      restSec = Math.round((ex.restSec || 60) * period.restMult);
    }
    if (!latest && !ex.manualOverrideAt && ex.id !== "chinups" && ex.id !== "band_face_pulls" && ex.id !== "band_pallof_press") {
      reps = Math.min(period.repMax, Math.max(period.repMin, ex.reps));
      rpe = period.targetRpe;
    }
  }

  return {
    ...ex,
    category: profile.category,
    weightInc: profile.weightInc,
    maxWeight: profile.maxWeight,
    sets,
    reps,
    weight,
    rpe,
    secPerRep,
    restSec
  };
}

function computeProgressionNudge(baseEx) {
  const ex = getEffectiveTarget(baseEx);
  const period = getActivePeriod();
  const logs = getLogsForExercise(ex.id);

  if (ex.category === "cardio") return null;

  if (ex.category === "power") {
    return {
      tone: "info",
      text: "⚡ Max speed & intent — stop if rep speed drops",
      applyPatch: null
    };
  }

  if (logs.length === 0) {
    return {
      tone: "info",
      text: `Period target: ${period.repMin}–${period.repMax} reps • stop after 1–2 slower reps (RPE ${period.targetRpe})`,
      applyPatch: null
    };
  }

  const latest = logs[logs.length - 1];
  const prev = logs.length >= 2 ? logs[logs.length - 2] : null;
  const twoCleanInARow =
    prev &&
    prev.weight === latest.weight &&
    prev.reps === latest.reps &&
    prev.rpe <= 8.5 &&
    latest.rpe <= 8.5;

  const readyToProgress = latest.rpe <= 7.5 || twoCleanInARow;
  const atCap = ex.maxWeight > 0 && latest.weight >= ex.maxWeight;
  const inc = ex.weightInc || 0;

  if (latest.rpe >= 9.5) {
    return {
      tone: "hold",
      text: `Last RPE ${latest.rpe} (near failure) — hold ${latest.weight > 0 ? latest.weight + " kg" : "BW"} until reps move cleanly`,
      applyPatch: null
    };
  }

  if (period.id === "power") {
    if (latest.rpe <= 6.5 && inc > 0 && !atCap) {
      const nextW = Math.round((latest.weight + inc) * 10) / 10;
      return {
        tone: "up",
        text: `↗ Last RPE ${latest.rpe} (very fast) — try ${nextW} kg × ${Math.min(latest.reps, period.repMax)}`,
        applyPatch: { weight: nextW, reps: Math.min(latest.reps, period.repMax) }
      };
    }
    return {
      tone: "info",
      text: `✓ Power phase: keep ${latest.weight > 0 ? latest.weight + " kg" : "BW"} explosive (RPE 7)`,
      applyPatch: null
    };
  }

  if (period.id === "hypertrophy") {
    if (readyToProgress) {
      if (latest.reps < period.repMax) {
        const nextReps = latest.reps + 1;
        return {
          tone: "up",
          text: `↗ Last RPE ${latest.rpe} — try ${nextReps} reps @ ${latest.weight > 0 ? latest.weight + " kg" : "BW"}`,
          applyPatch: { reps: nextReps, weight: latest.weight }
        };
      } else if (inc > 0 && !atCap) {
        const nextW = Math.round((latest.weight + inc) * 10) / 10;
        return {
          tone: "up",
          text: `↗ Top of rep range hit! Level up to ${nextW} kg × ${period.repMin}`,
          applyPatch: { weight: nextW, reps: period.repMin }
        };
      } else {
        const nextTempo = Math.min(6, Math.round(((ex.secPerRep || 3.5) + 0.5) * 10) / 10);
        return {
          tone: "up",
          text: `↗ At equipment cap — try +1 rep (${latest.reps + 1}) or slower ${nextTempo}s tempo`,
          applyPatch: { reps: latest.reps + 1, secPerRep: nextTempo }
        };
      }
    }
    return {
      tone: "hold",
      text: `Last RPE ${latest.rpe} (adaptation zone) — own ${latest.reps} reps 1 more session`,
      applyPatch: null
    };
  }

  if (period.id === "strength") {
    if (readyToProgress) {
      if (inc > 0 && !atCap) {
        const nextW = Math.round((latest.weight + inc) * 10) / 10;
        const targetReps = Math.min(period.repMax, Math.max(period.repMin, latest.reps));
        return {
          tone: "up",
          text: `↗ Last RPE ${latest.rpe} — bump weight to ${nextW} kg × ${targetReps}`,
          applyPatch: { weight: nextW, reps: targetReps }
        };
      } else {
        const nextTempo = Math.min(6, Math.round(((ex.secPerRep || 4.5) + 0.5) * 10) / 10);
        return {
          tone: "up",
          text: `↗ At equipment cap — try ${latest.reps + 1} reps or ${nextTempo}s braking tempo`,
          applyPatch: { reps: latest.reps + 1, secPerRep: nextTempo }
        };
      }
    }
    return {
      tone: "hold",
      text: `Last RPE ${latest.rpe} (solid slowdown) — consolidate ${latest.weight > 0 ? latest.weight + " kg" : "BW"} once more`,
      applyPatch: null
    };
  }

  return null;
}

async function applyProgressionPatch(exId, patch) {
  const day = getCurrentDay();
  const idx = day.exercises.findIndex((e) => e.id === exId);
  if (idx === -1) return;

  const current = getEffectiveTarget(day.exercises[idx]);
  day.exercises[idx] = {
    ...day.exercises[idx],
    sets: patch.sets !== undefined ? patch.sets : current.sets,
    reps: patch.reps !== undefined ? patch.reps : current.reps,
    weight: patch.weight !== undefined ? patch.weight : current.weight,
    secPerRep: patch.secPerRep !== undefined ? patch.secPerRep : current.secPerRep,
    manualOverrideAt: Date.now()
  };

  await persistRoutineState();
  renderAll();
  showToast("Progression applied for today's set!");
}

// ============================================================
// 6. HELPERS (Catalog, Duration, E1RM, Formatting)
// ============================================================
function getCurrentDay() {
  return state.plan.find((d) => d.id === state.selectedDayId) || state.plan[0];
}

function getAllTrackableExercises() {
  const map = new Map();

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

  Object.values(state.library).forEach((ex) => {
    if (!map.has(ex.id)) {
      map.set(ex.id, {
        ...ex,
        dayTitle: "Archived / Library",
        archived: true
      });
    }
  });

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

// Audio engine imported from ./audio.js

// ============================================================
// 8. GUIDED EXERCISE PLAYER (Pre-Start Setup + Metronome + Bar Tracker + Tripod Cam)
// ============================================================
const player = {
  active: false,
  started: false,
  paused: false,
  exercise: null,
  phase: "ready", // "ready" | "prep" | "work" | "rest"
  currentSet: 1,
  setsCompleted: 0,
  repsCompletedInCurrentSet: 0,
  totalRepsAcrossSets: [],
  trackedSets: [],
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
    // Ignore
  }
}

function releaseWakeLock() {
  if (player.wakeLock) {
    player.wakeLock.release().catch(() => {});
    player.wakeLock = null;
  }
}

function refreshPlayerHeaderMeta() {
  const target = player.exercise;
  if (!target) return;
  document.getElementById("player-set-badge").textContent = `Set ${player.currentSet} of ${target.sets}`;
  document.getElementById("player-ex-meta").textContent =
    target.type === "timed"
      ? `${target.sets} × ${formatDuration(target.reps)} • Rest ${target.restSec}s`
      : `${target.weight > 0 ? target.weight + " kg" : "BW"} • Target ${target.reps} reps • Rest ${target.restSec}s`;
}

function openPlayer(ex) {
  audio.unlock();
  requestWakeLock();

  const target = getEffectiveTarget(ex);
  player.active = true;
  player.started = false;
  player.paused = false;
  player.exercise = target;
  player.phase = "ready";
  player.currentSet = 1;
  player.setsCompleted = 0;
  player.repsCompletedInCurrentSet = 0;
  player.totalRepsAcrossSets = [];
  player.trackedSets = [];
  player.secPerRep = target.secPerRep || 4;
  player.startedAtMs = Date.now();

  document.getElementById("player-ex-name").textContent = target.name;
  refreshPlayerHeaderMeta();

  // Populate pre-start inline setup inputs
  document.getElementById("player-edit-weight").value = target.weight;
  document.getElementById("player-edit-sets").value = target.sets;
  document.getElementById("player-edit-reps").value = target.reps;
  document.getElementById("player-edit-reps-label").textContent =
    target.type === "timed" ? "Sec" : "Reps";

  document.getElementById("player-setup-bar").classList.remove("hidden");
  document.getElementById("player-start-btn").classList.remove("hidden");
  document.getElementById("player-active-controls").classList.add("hidden");
  document.getElementById("player-add-rest-btn").classList.add("hidden");

  document.getElementById("tempo-control-wrap").classList.toggle("hidden", target.type === "timed");
  document.getElementById("tempo-display").textContent = `${player.secPerRep.toFixed(1)}s/rep`;
  document.getElementById("player-pause-btn").textContent = "Pause";
  document.getElementById("player-ecg-wrap")?.classList.add("hidden");
  playerTracker.destroyMiniChart();

  // Reset ring to Ready state
  const ring = document.getElementById("pulse-ring");
  ring.classList.remove("phase-work", "phase-rest");
  ring.classList.add("phase-prep");
  document.getElementById("ring-progress").style.strokeDashoffset = "0";
  document.getElementById("phase-label").textContent = "READY";
  document.getElementById("big-counter").textContent = "▶";
  document.getElementById("sub-counter").textContent = "Adjust weight or tap Start";
  renderBeatDots(0);

  updateCueModeBtnUI();
  updatePlayerTrackBtnUI();
  updatePlayerCamBtnUI();

  document.getElementById("player-modal").classList.remove("hidden");
}

function startPlayerSession() {
  if (!player.active || player.started) return;
  audio.unlock();

  // Apply any pre-start edits to weight, sets, reps
  const wVal = Math.max(0, parseFloat(document.getElementById("player-edit-weight").value) || 0);
  const sVal = Math.max(1, parseInt(document.getElementById("player-edit-sets").value, 10) || 1);
  const rVal = Math.max(1, parseInt(document.getElementById("player-edit-reps").value, 10) || 1);
  player.exercise.weight = wVal;
  player.exercise.sets = sVal;
  player.exercise.reps = rVal;
  refreshPlayerHeaderMeta();

  player.started = true;
  player.startedAtMs = Date.now();
  document.getElementById("player-setup-bar").classList.add("hidden");
  document.getElementById("player-start-btn").classList.add("hidden");
  document.getElementById("player-active-controls").classList.remove("hidden");

  startPhase("prep");
  loopPlayer();
}

function updateCueModeBtnUI() {
  const btn = document.getElementById("cue-mode-btn");
  if (!btn) return;
  const isVoice = state.settings.cueMode === "voice";
  btn.textContent = isVoice ? "🗣️ Voice" : "🎵 Metronome";
  btn.classList.toggle("active", isVoice);
}

function updatePlayerTrackBtnUI() {
  const btn = document.getElementById("player-track-btn");
  if (!btn) return;
  const isTimed = player.exercise && player.exercise.type === "timed";
  btn.classList.toggle("hidden", Boolean(isTimed));
  const on = Boolean(state.settings.barTrackEnabled);
  btn.textContent = on ? "📡 Track On" : "📡 Track Off";
  btn.classList.toggle("active", on);
}

function updatePlayerCamBtnUI() {
  const btn = document.getElementById("player-cam-btn");
  if (!btn) return;
  const on = liftCam.isEnabled();
  btn.textContent = on ? "📹 Cam On" : "📹 Cam Off";
  btn.classList.toggle("active", on);
}

function closePlayer() {
  player.active = false;
  player.started = false;
  audio.cancelSpeech();
  playerTracker.abort();
  playerTracker.destroyMiniChart();
  liftCam.disable();
  updatePlayerCamBtnUI();
  document.getElementById("player-ecg-wrap")?.classList.add("hidden");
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
  const ecgWrap = document.getElementById("player-ecg-wrap");
  const trackActive = Boolean(state.settings.barTrackEnabled && ex.type !== "timed");

  ring.classList.remove("phase-prep", "phase-work", "phase-rest");
  ring.classList.add(`phase-${phase}`);

  document.getElementById("player-set-badge").textContent = `Set ${player.currentSet} of ${ex.sets}`;

  if (phase === "prep") {
    const prepSec = state.settings.prepSeconds || 5;
    player.phaseDurationMs = prepSec * 1000;
    document.getElementById("phase-label").textContent = trackActive ? "CALIBRATING" : "GET IN POSITION";
    document.getElementById("sub-counter").textContent = trackActive
      ? `Hold still • Set ${player.currentSet} starts soon`
      : `Set ${player.currentSet} starts soon`;
    addRestBtn.classList.add("hidden");
    ecgWrap?.classList.add("hidden");
    renderBeatDots(prepSec);

    if (trackActive) {
      playerTracker.startCalibration();
    }
    if (liftCam.isEnabled()) {
      liftCam.prepareLiveForNextSet();
    }
  } else if (phase === "work") {
    player.repsCompletedInCurrentSet = 0;
    addRestBtn.classList.add("hidden");
    ecgWrap?.classList.add("hidden");
    if (ex.type === "timed") {
      player.phaseDurationMs = ex.reps * 1000;
      document.getElementById("phase-label").textContent = "WORK";
      document.getElementById("sub-counter").textContent = "Hold steady pace";
      renderBeatDots(0);
    } else {
      player.phaseDurationMs = ex.reps * player.secPerRep * 1000;
      document.getElementById("phase-label").textContent = ex.category === "power" ? "EXPLOSIVE" : "LIFTING";
      document.getElementById("sub-counter").textContent = `of ${ex.reps} reps`;
      renderBeatDots(Math.max(2, Math.round(player.secPerRep)));
      if (trackActive) {
        playerTracker.beginRecording();
      }
    }
    if (liftCam.isEnabled()) {
      liftCam.startRecording();
    }
    audio.playGoChime();
    triggerRingPop();
  } else if (phase === "rest") {
    player.phaseDurationMs = ex.restSec * 1000;
    document.getElementById("phase-label").textContent = "REST";
    document.getElementById("sub-counter").textContent = `Next: Set ${player.currentSet + 1} of ${ex.sets}`;
    addRestBtn.classList.remove("hidden");
    renderBeatDots(0);

    const lastTracked = player.trackedSets[player.trackedSets.length - 1];
    if (lastTracked && ecgWrap) {
      const worstTxt = lastTracked.worstWobbleRep ? ` • Wobbliest: Rep ${lastTracked.worstWobbleRep}` : "";
      document.getElementById("player-ecg-summary").textContent =
        `Vel Loss: ${lastTracked.velocityLossPct}% • Wobble: ${lastTracked.avgWobble}°/s${worstTxt}`;
      ecgWrap.classList.remove("hidden");
      playerTracker.renderMiniChart("player-ecg-chart", lastTracked);
    } else {
      ecgWrap?.classList.add("hidden");
    }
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
  if (!player.active || !player.started) return;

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
      const cueWord =
        ex.category === "power"
          ? beatWithinRep === 0 ? "EXPLODE!" : "Reset"
          : beatWithinRep === beatsPerRep - 1 ? "UP! (Drive)" : `Down (${beatWithinRep + 1}/${beatsPerRep - 1})`;
      subCounter.textContent = `Rep ${currentRep}/${ex.reps} • ${cueWord}`;

      player.repsCompletedInCurrentSet = Math.min(
        ex.reps,
        Math.floor((player.phaseElapsedMs + beatMs * 0.3) / (player.secPerRep * 1000)) + 1
      );

      if (totalBeatIdx !== player.lastBeatIndex) {
        player.lastBeatIndex = totalBeatIdx;
        const isAccent = ex.category === "power" ? beatWithinRep === 0 : beatWithinRep === beatsPerRep - 1;
        const isVoiceMode = state.settings.cueMode === "voice";
        if (isAccent) {
          if (isVoiceMode) {
            const isLastSet = player.currentSet >= ex.sets;
            audio.speakRep(currentRep, ex.reps, isLastSet);
          } else {
            audio.playRepComplete();
          }
          triggerRingPop();
          highlightBeatDot(beatWithinRep, true);
        } else {
          if (!isVoiceMode) {
            audio.playSubBeat();
          }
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
    if (state.settings.barTrackEnabled && ex.type !== "timed") {
      const setEcg = playerTracker.finishSet(ex.name);
      if (setEcg) player.trackedSets.push(setEcg);
    }

    player.setsCompleted += 1;
    const completedReps = player.repsCompletedInCurrentSet || ex.reps;
    player.totalRepsAcrossSets.push(completedReps);

    if (player.currentSet >= ex.sets) {
      if (liftCam.isEnabled()) liftCam.stopRecording(false);
      audio.playWorkoutComplete();
      finishPlayerAndOpenLog(true);
    } else {
      if (liftCam.isEnabled()) liftCam.stopRecording(true);
      audio.playSetComplete();
      startPhase("rest");
    }
  } else if (player.phase === "rest") {
    player.currentSet += 1;
    startPhase("prep");
  }
}

function finishPlayerAndOpenLog(fromAutoComplete = false) {
  const ex = player.exercise;
  const elapsedSec = player.started
    ? Math.max(1, Math.round((Date.now() - player.startedAtMs) / 1000))
    : calcExpectedDurationSec(ex);

  if (!fromAutoComplete && player.phase === "work" && state.settings.barTrackEnabled && ex.type !== "timed") {
    const setEcg = playerTracker.finishSet(ex.name);
    if (setEcg) player.trackedSets.push(setEcg);
  }
  if (liftCam.isEnabled()) {
    liftCam.stopRecording(false);
  }

  let setsDone = player.setsCompleted;
  const repsList = [...player.totalRepsAcrossSets];
  if (!fromAutoComplete && player.phase === "work" && player.repsCompletedInCurrentSet > 0) {
    setsDone += 1;
    repsList.push(player.repsCompletedInCurrentSet);
  }
  if (setsDone === 0) setsDone = ex.sets;

  const avgReps = repsList.length
    ? Math.round(repsList.reduce((a, b) => a + b, 0) / repsList.length)
    : ex.reps;

  const capturedSets = [...player.trackedSets];
  closePlayer();
  openLogModal(ex, {
    sets: setsDone,
    reps: avgReps,
    weight: ex.weight,
    rpe: ex.rpe,
    durationSec: elapsedSec,
    trackedSets: capturedSets
  });
}

// ============================================================
// 9. LOG MODAL (Auto-populated & Editable)
// ============================================================
let activeLogExercise = null;
let activeLogTrackedSets = [];

function openLogModal(ex, prefill = null) {
  const target = getEffectiveTarget(ex);
  activeLogExercise = target;
  activeLogTrackedSets = prefill && Array.isArray(prefill.trackedSets) ? prefill.trackedSets : [];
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
  activeLogTrackedSets = [];
}

function updateRpePreview(val) {
  const num = parseFloat(val);
  document.getElementById("log-rpe-value").textContent = num.toFixed(1).replace(".0", "");
  document.getElementById("log-rpe-desc").textContent = getRpeDescription(num);
}

// ============================================================
// 10. CUSTOM EXERCISE EDITOR (Add, Edit, Remove & Restore)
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

  document.getElementById("ed-name").value = "";
  document.getElementById("ed-type").value = "reps";
  document.getElementById("ed-category").value = "compound_upper";
  document.getElementById("ed-sets").value = 3;
  document.getElementById("ed-reps").value = 8;
  document.getElementById("ed-weight").value = 20;
  document.getElementById("ed-max-weight").value = 100;
  document.getElementById("ed-rpe").value = 7.5;
  document.getElementById("ed-rest").value = 90;
  document.getElementById("ed-tempo").value = 4;
  document.getElementById("ed-cue").value = "";
  setEditorTypeUI("reps");

  renderLibraryList();

  const hasRestorable = getRestorableExercisesForDay(day).removedFromHere.length > 0;
  switchEditorTab(hasRestorable ? "library" : "custom");

  document.getElementById("ex-editor-modal").classList.remove("hidden");
}

function openEditExerciseModal(baseEx) {
  const ex = getEffectiveTarget(baseEx);
  editingExerciseId = ex.id;
  document.getElementById("ex-editor-badge").textContent = "Edit Exercise";
  document.getElementById("ex-editor-title").textContent = ex.name;
  document.getElementById("editor-mode-tabs").classList.add("hidden");
  document.getElementById("editor-tab-library").classList.add("hidden");
  document.getElementById("ex-editor-form").classList.remove("hidden");
  document.getElementById("ed-remove-btn").classList.remove("hidden");
  document.getElementById("ed-save-btn").textContent = "Save Changes";

  document.getElementById("ed-name").value = ex.name;
  document.getElementById("ed-type").value = ex.type || "reps";
  document.getElementById("ed-category").value = ex.category || "compound_upper";
  document.getElementById("ed-sets").value = ex.sets;
  document.getElementById("ed-reps").value = ex.reps;
  document.getElementById("ed-weight").value = ex.weight;
  document.getElementById("ed-max-weight").value = ex.maxWeight || 0;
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
        await persistRoutineState();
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

  state.library[exId] = {
    ...deepClone(target),
    originDayId: day.id
  };

  day.exercises = day.exercises.filter((e) => e.id !== exId);
  await persistRoutineState();
  renderAll();
  showToast(`Removed "${target.name}" (saved in Library to add back anytime)`);
}

async function moveExerciseInCurrentDay(index, delta) {
  const day = getCurrentDay();
  const newIndex = index + delta;
  if (newIndex < 0 || newIndex >= day.exercises.length) return;
  const [moved] = day.exercises.splice(index, 1);
  day.exercises.splice(newIndex, 0, moved);
  await persistRoutineState();
  renderWorkoutDay();
}

async function resetCurrentDayToDefault() {
  const day = getCurrentDay();
  const def = DEFAULT_WORKOUT_PLAN.find((d) => d.id === day.id);
  if (!def) return;
  if (!confirm(`Reset ${day.title} back to the golf-periodized default exercises? (Your logged workout history will NOT be deleted.)`)) {
    return;
  }
  day.exercises = deepClone(def.exercises);
  await persistRoutineState();
  renderAll();
  showToast(`${day.short} restored to defaults`);
}

// ============================================================
// 11. RENDERING WORKOUT VIEW & PROGRESS CHARTS
// ============================================================
let activeSection = "home"; // "home" | "plan" | "fun"

function navigateToSection(sectionName) {
  activeSection = sectionName;
  document.getElementById("section-home").classList.toggle("active", sectionName === "home");
  document.getElementById("section-plan").classList.toggle("active", sectionName === "plan");
  document.getElementById("section-fun").classList.toggle("active", sectionName === "fun");

  const backBtn = document.getElementById("back-home-btn");
  const titleEl = document.getElementById("header-title");
  if (sectionName === "home") {
    backBtn.classList.add("hidden");
    titleEl.textContent = "Strength Journal";
    renderHomeCards();
  } else if (sectionName === "plan") {
    backBtn.classList.remove("hidden");
    titleEl.textContent = "Strength Plan";
  } else if (sectionName === "fun") {
    backBtn.classList.remove("hidden");
    titleEl.textContent = "Fun Workouts";
  }
  window.scrollTo({ top: 0, behavior: "instant" });
}

function renderHomeCards() {
  const period = getActivePeriod();
  const doneCount = getCompletedSessionsInPeriod();
  const totalCount = getTotalSessionsPerPeriod();
  const nextDayId = getNextUncompletedDayId();
  const nextDay = state.plan.find((d) => d.id === nextDayId) || state.plan[0];

  const pill = document.getElementById("home-period-pill");
  if (pill) {
    pill.textContent = period.badge;
    pill.className = `period-pill period-${period.id}`;
  }
  const nextEl = document.getElementById("home-next-session");
  if (nextEl) {
    nextEl.textContent = state.periodState.periodCompletePending
      ? "🎉 Period complete — tap to advance!"
      : `Next Up: ${nextDay.short} — ${nextDay.tag}`;
  }
  const progEl = document.getElementById("home-period-progress");
  if (progEl) {
    progEl.textContent = `${doneCount} / ${totalCount} sessions complete`;
  }
  const sydBest = document.getElementById("home-sydney-best");
  if (sydBest) {
    const hasSyd = getSydneyBestSummary() !== "No attempts logged yet";
    const hasFbf = getFourByFourBestSummary() !== "No attempts logged yet";
    const hasBt = getBarTrackerBestSummary() !== "No tracked sets yet";
    const hasMin = getMinWorkoutBestSummary() !== "No chair sessions logged yet";
    if (hasSyd && hasFbf) {
      sydBest.textContent = hasMin ? "Sydney • 4x4x4 • Bar Tracker • Min" : (hasBt ? "Sydney • 4x4x4 • Bar Tracker" : "Sydney & 4x4x4 active");
    } else if (hasSyd) {
      sydBest.textContent = `Sydney • ${getSydneyBestSummary()}`;
    } else if (hasFbf) {
      sydBest.textContent = `4x4x4 • ${getFourByFourBestSummary()}`;
    } else if (hasBt) {
      sydBest.textContent = `Bar Tracker • ${getBarTrackerBestSummary()}`;
    } else if (hasMin) {
      sydBest.textContent = `Min Workout • ${getMinWorkoutBestSummary()}`;
    } else {
      sydBest.textContent = "Includes: The Sydney • 4x4x4 • Bar Tracker • Min Workout";
    }
  }
}

function renderAll() {
  renderHomeCards();
  renderPeriodBar();
  renderDayPills();
  renderWorkoutDay();
  renderProgressSelect();
  renderProgressDashboard();
}

function renderDayPills() {
  const wrap = document.getElementById("day-pills");
  wrap.innerHTML = "";
  const doneSet = new Set(state.periodState.completedDaysInCycle || []);
  const nextId = getNextUncompletedDayId();

  state.plan.forEach((day) => {
    const isDone = doneSet.has(day.id);
    const isNext = !state.periodState.periodCompletePending && day.id === nextId;
    const btn = document.createElement("button");
    btn.className = `day-pill ${day.id === state.selectedDayId ? "active" : ""} ${isDone ? "done-cycle" : ""} ${isNext ? "next-up" : ""}`;
    btn.innerHTML = `${day.short}${isDone ? " ✓" : ""}<span>${day.tag}</span>`;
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
  const doneSet = new Set(state.periodState.completedDaysInCycle || []);
  const isDayDone = doneSet.has(day.id);
  const isNext = !state.periodState.periodCompletePending && day.id === getNextUncompletedDayId();

  document.getElementById("day-title").textContent = day.title;
  document.getElementById("day-subtitle").textContent = day.subtitle;
  document.getElementById("day-next-badge").classList.toggle("hidden", !isNext);

  const editBtn = document.getElementById("toggle-edit-mode-btn");
  editBtn.classList.toggle("active", state.editMode);
  editBtn.textContent = state.editMode ? "✓ Done" : "✎ Edit";
  editBtn.setAttribute("aria-pressed", String(state.editMode));
  document.getElementById("edit-mode-banner").classList.toggle("hidden", !state.editMode);

  const loggedCount = day.exercises.filter((ex) => isLoggedToday(ex.id)).length;
  document.getElementById("session-status-text").textContent = isDayDone
    ? `Session completed in Cycle ${state.periodState.cycleNumber} ✓`
    : `${loggedCount} of ${day.exercises.length} exercises logged today`;
  const compBtn = document.getElementById("complete-session-btn");
  compBtn.classList.toggle("completed", isDayDone);
  compBtn.textContent = isDayDone ? "Completed ✓ (Undo)" : "Mark Session Done ✓";

  let totalSec = day.exercises.length > 0 ? 180 : 0;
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
    const nudge = !state.editMode ? computeProgressionNudge(baseEx) : null;

    const card = document.createElement("article");
    card.className = `exercise-card ${doneToday ? "done-today" : ""} ${state.editMode ? "editing-card" : ""}`;

    const repsDisplay = ex.type === "timed" ? formatDuration(ex.reps) : `${ex.reps}`;
    const weightDisplay = ex.weight > 0 ? `${ex.weight} kg` : "BW";

    const nudgeHtml = nudge
      ? `
        <div class="progression-nudge ${nudge.tone === "up" ? "nudge-up" : nudge.tone === "hold" ? "nudge-hold" : ""}">
          <span>${nudge.text}</span>
          ${nudge.applyPatch ? '<button type="button" class="apply-nudge-btn">Apply</button>' : ""}
        </div>
      `
      : "";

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

      ${nudgeHtml}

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

    if (nudge && nudge.applyPatch) {
      const applyBtn = card.querySelector(".apply-nudge-btn");
      if (applyBtn) {
        applyBtn.addEventListener("click", () => applyProgressionPatch(baseEx.id, nudge.applyPatch));
      }
    }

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
        plugins: { legend: { display: false } },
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
      const periodTag = l.periodId ? ` • ${l.periodId}` : "";
      const trackTag = l.barTracking
        ? ` • 📡 ${l.barTracking.velocityLossPct}% loss / ${l.barTracking.avgWobble}°/s`
        : "";
      row.innerHTML = `
        <div class="history-item-main">
          <strong>${l.dateStr} — ${l.sets} × ${repStr} @ ${l.weight > 0 ? l.weight + " kg" : "BW"}</strong>
          <span>RPE ${l.rpe}/10${periodTag}${trackTag}${l.notes ? " • " + l.notes : ""}</span>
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
// 12. AUTH MODAL & UI HELPERS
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
    statusBox.innerHTML = "<strong>Firebase Connected.</strong> Your workout logs, custom routines, and training period progress sync privately to Firestore.";
    authForm.classList.add("hidden");
    signedInBox.classList.remove("hidden");
    emailLabel.textContent = `Signed in as ${state.firebase.user.email}`;
  } else {
    statusBox.innerHTML = "<strong>Sign in to your private Firebase account</strong> to sync your workout logs and training period.";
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
  toastTimer = setTimeout(() => el.classList.add("hidden"), 3200);
}

// ============================================================
// 13. FAIL WIZARD DECISION TREE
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

const fwState = { rep: null, readiness: null, exType: null, rom: null };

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
  return `${Math.max(45, minSec)}–${Math.max(60, maxSec)}s`;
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

  document.getElementById("fw-action-text").textContent =
    entry.actionTemplate.replace("{REST}", formatRestRange(restMin, restMax));

  const romNoteEl = document.getElementById("fw-rom-note");
  if (fwState.rom && FAIL_WIZARD_ROM_TIPS[fwState.rom]) {
    romNoteEl.textContent = FAIL_WIZARD_ROM_TIPS[fwState.rom];
    romNoteEl.classList.remove("hidden");
  } else {
    romNoteEl.classList.add("hidden");
  }
}

// ============================================================
// 14. EVENT WIRING
// ============================================================
function wireEvents() {
  // Training Period Bar & Modals
  const periodBar = document.getElementById("period-bar");
  periodBar.addEventListener("click", openPeriodModal);
  periodBar.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openPeriodModal();
    }
  });
  document.getElementById("period-close-btn").addEventListener("click", closePeriodModal);
  document.getElementById("pm-advance-btn").addEventListener("click", () => {
    const next = getNextPeriod(getActivePeriod());
    if (confirm(`Advance now to ${next.badge} (${next.name})?`)) {
      switchToPeriod(next.id);
    }
  });
  document.getElementById("advance-period-banner-btn").addEventListener("click", () => {
    const next = getNextPeriod(getActivePeriod());
    switchToPeriod(next.id);
  });
  document.getElementById("pd-close-btn").addEventListener("click", closePeriodDoneModal);
  document.getElementById("pd-stay-btn").addEventListener("click", closePeriodDoneModal);
  document.getElementById("pd-next-btn").addEventListener("click", () => {
    const next = getNextPeriod(getActivePeriod());
    switchToPeriod(next.id);
  });

  // Mark Session Complete button
  document.getElementById("complete-session-btn").addEventListener("click", () => {
    toggleSessionComplete(state.selectedDayId, false);
  });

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
  document.getElementById("ed-category").addEventListener("change", (e) => {
    const defs = CATEGORY_DEFAULTS[e.target.value];
    if (defs && !editingExerciseId) {
      document.getElementById("ed-max-weight").value = defs.maxWeight;
    }
  });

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
    const category = document.getElementById("ed-category").value;
    const catDefs = CATEGORY_DEFAULTS[category] || CATEGORY_DEFAULTS.compound_upper;
    const name = document.getElementById("ed-name").value.trim();
    if (!name) return;

    const exData = {
      id: editingExerciseId || slugifyId(name),
      name,
      type,
      category,
      weightInc: catDefs.weightInc,
      maxWeight: Math.max(0, parseFloat(document.getElementById("ed-max-weight").value) || 0),
      sets: Math.max(1, parseInt(document.getElementById("ed-sets").value, 10) || 3),
      reps: Math.max(1, parseInt(document.getElementById("ed-reps").value, 10) || 8),
      weight: Math.max(0, parseFloat(document.getElementById("ed-weight").value) || 0),
      rpe: Math.min(10, Math.max(1, parseFloat(document.getElementById("ed-rpe").value) || 7.5)),
      restSec: Math.max(10, parseInt(document.getElementById("ed-rest").value, 10) || 60),
      secPerRep: type === "timed" ? 1 : Math.max(1.5, parseFloat(document.getElementById("ed-tempo").value) || 4),
      cue: document.getElementById("ed-cue").value.trim(),
      manualOverrideAt: Date.now()
    };

    if (editingExerciseId) {
      const idx = day.exercises.findIndex((x) => x.id === editingExerciseId);
      if (idx !== -1) day.exercises[idx] = exData;
      state.library[exData.id] = { ...(state.library[exData.id] || {}), ...deepClone(exData) };
      showToast(`Updated "${exData.name}"`);
    } else {
      day.exercises.push(exData);
      state.library[exData.id] = { ...deepClone(exData), originDayId: day.id };
      showToast(`Added "${exData.name}" to ${day.short}`);
    }

    await persistRoutineState();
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
    const blob = new Blob(
      [JSON.stringify({ periodState: state.periodState, plan: state.plan, logs: state.logs }, null, 2)],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `strength-journal-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  // Player controls
  document.getElementById("player-close-btn").addEventListener("click", closePlayer);
  document.getElementById("player-start-btn").addEventListener("click", startPlayerSession);

  // Pre-start inline edits update the player header live
  ["player-edit-weight", "player-edit-sets", "player-edit-reps"].forEach((id) => {
    const inp = document.getElementById(id);
    if (!inp) return;
    inp.addEventListener("input", () => {
      if (!player.exercise) return;
      player.exercise.weight = Math.max(0, parseFloat(document.getElementById("player-edit-weight").value) || 0);
      player.exercise.sets = Math.max(1, parseInt(document.getElementById("player-edit-sets").value, 10) || 1);
      player.exercise.reps = Math.max(1, parseInt(document.getElementById("player-edit-reps").value, 10) || 1);
      refreshPlayerHeaderMeta();
    });
  });

  document.getElementById("player-pause-btn").addEventListener("click", () => {
    player.paused = !player.paused;
    if (player.paused) audio.cancelSpeech();
    player.lastTickStamp = performance.now();
    document.getElementById("player-pause-btn").textContent = player.paused ? "Resume" : "Pause";
  });
  document.getElementById("player-skip-btn").addEventListener("click", () => {
    audio.cancelSpeech();
    advancePlayerPhase();
  });
  document.getElementById("player-add-rest-btn").addEventListener("click", () => {
    if (player.phase === "rest") {
      player.phaseDurationMs += 15000;
      showToast("+15s added to rest");
    }
  });
  document.getElementById("player-finish-early-btn").addEventListener("click", () => finishPlayerAndOpenLog(false));

  const audioBtn = document.getElementById("audio-toggle-btn");
  audioBtn.addEventListener("click", () => {
    audio.enabled = !audio.enabled;
    if (!audio.enabled) audio.cancelSpeech();
    audioBtn.textContent = audio.enabled ? "🔊 On" : "🔇 Muted";
    audioBtn.classList.toggle("active", audio.enabled);
  });

  function toggleGlobalCueMode() {
    state.settings.cueMode = state.settings.cueMode === "voice" ? "metronome" : "voice";
    saveSettings();
    updateCueModeBtnUI();
    syncSydneyCueUI();
    syncFourByFourCueUI();
    syncMinWorkoutCueUI();
    audio.cancelSpeech();
    showToast(state.settings.cueMode === "voice" ? "Voice rep counting enabled" : "Metronome beeps enabled");
  }

  const cueModeBtn = document.getElementById("cue-mode-btn");
  cueModeBtn.addEventListener("click", toggleGlobalCueMode);

  // Bar Tracker toggle inside Main Exercise Player
  const trackBtn = document.getElementById("player-track-btn");
  if (trackBtn) {
    trackBtn.addEventListener("click", async () => {
      const nextOn = !state.settings.barTrackEnabled;
      if (nextOn) {
        const ok = await playerTracker.ensurePermission();
        if (!ok) return;
      }
      state.settings.barTrackEnabled = nextOn;
      saveSettings();
      updatePlayerTrackBtnUI();

      if (player.active && player.started && player.exercise && player.exercise.type !== "timed") {
        if (nextOn) {
          if (player.phase === "prep") {
            document.getElementById("phase-label").textContent = "CALIBRATING";
            playerTracker.startCalibration();
          } else if (player.phase === "work") {
            playerTracker.beginRecording();
          }
        } else {
          playerTracker.abort();
          if (player.phase === "prep") {
            document.getElementById("phase-label").textContent = "GET IN POSITION";
          }
        }
      }
      showToast(nextOn ? "Bar Tracker enabled for all lifts" : "Bar Tracker disabled");
    });
  }

  // Tripod Camera toggle inside Main Exercise Player
  const camBtn = document.getElementById("player-cam-btn");
  if (camBtn) {
    camBtn.addEventListener("click", async () => {
      if (liftCam.isEnabled()) {
        liftCam.disable();
        updatePlayerCamBtnUI();
        showToast("Tripod camera off");
      } else {
        const ok = await liftCam.enable();
        updatePlayerCamBtnUI();
        if (ok) {
          showToast("Tripod camera ready — auto-records during reps!");
        }
      }
    });
  }

  // Initialize Tripod Camera module
  liftCam.init({ showToast });

  // Front Menu navigation
  const openPlanCard = document.getElementById("menu-open-plan");
  openPlanCard.addEventListener("click", () => navigateToSection("plan"));
  openPlanCard.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); navigateToSection("plan"); }
  });

  const openFunCard = document.getElementById("menu-open-fun");
  openFunCard.addEventListener("click", () => navigateToSection("fun"));
  openFunCard.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); navigateToSection("fun"); }
  });

  document.getElementById("back-home-btn").addEventListener("click", () => navigateToSection("home"));

  // Fun Workouts tab switcher (The Sydney vs 4x4x4 vs Bar Tracker vs Min Workout)
  document.querySelectorAll("[data-fun-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.funTab;
      document.querySelectorAll("[data-fun-tab]").forEach((b) => {
        const active = b.dataset.funTab === target;
        b.classList.toggle("active", active);
        b.setAttribute("aria-selected", String(active));
      });
      document.getElementById("fun-panel-sydney").classList.toggle("active", target === "sydney");
      document.getElementById("fun-panel-fourbyfour").classList.toggle("active", target === "fourbyfour");
      document.getElementById("fun-panel-bartracker").classList.toggle("active", target === "bartracker");
      document.getElementById("fun-panel-min").classList.toggle("active", target === "min");
    });
  });

  // Initialize Sydney Fun Workout module
  initSydney({
    getSettings: () => state.settings,
    onToggleCueMode: toggleGlobalCueMode,
    showToast,
    getFirebase: () => state.firebase,
    onLogsChanged: renderHomeCards
  });

  // Initialize 4x4x4 Assault Bike Fun Workout module
  initFourByFour({
    getSettings: () => state.settings,
    onToggleCueMode: toggleGlobalCueMode,
    showToast,
    getFirebase: () => state.firebase,
    onLogsChanged: renderHomeCards
  });

  // Initialize Bar & Rep ECG Tracker (Beta) module
  initBarTracker({
    getSettings: () => state.settings,
    onToggleCueMode: toggleGlobalCueMode,
    showToast,
    getFirebase: () => state.firebase,
    onLogsChanged: renderHomeCards
  });

  // Initialize Min Workout (2 Chairs) module
  initMinWorkout({
    getSettings: () => state.settings,
    onToggleCueMode: toggleGlobalCueMode,
    showToast,
    getFirebase: () => state.firebase,
    onLogsChanged: renderHomeCards
  });

  document.getElementById("tempo-minus").addEventListener("click", () => {
    player.secPerRep = Math.max(1.5, Math.round((player.secPerRep - 0.5) * 10) / 10);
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
      periodId: state.periodState.currentPeriodId,
      dateStr: new Date().toISOString().slice(0, 10),
      timestamp: Date.now(),
      sets: parseInt(document.getElementById("log-sets").value, 10),
      reps: parseInt(document.getElementById("log-reps").value, 10),
      weight: parseFloat(document.getElementById("log-weight").value),
      rpe: parseFloat(document.getElementById("log-rpe").value),
      durationSec: parseInt(document.getElementById("log-duration").value, 10) || 0,
      notes: document.getElementById("log-notes").value.trim()
    };

    if (activeLogTrackedSets.length > 0) {
      const lastSet = activeLogTrackedSets[activeLogTrackedSets.length - 1];
      entry.barTracking = {
        setsTracked: activeLogTrackedSets.length,
        velocityLossPct: lastSet.velocityLossPct,
        avgWobble: lastSet.avgWobble,
        worstWobbleRep: lastSet.worstWobbleRep,
        trace: lastSet.trace
      };
    }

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
