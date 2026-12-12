import { firebaseConfig, isFirebaseConfigured } from "./firebase-config.js";

// Grange Golf Club (Seaton, South Australia)
const GRANGE_COORDS = [-34.8920, 138.5085];
const LOCAL_SHOTS_KEY = "strength_journal_golf_shots_v1";

const CLUBS = [
  "DR", "3W", "5W", "4H",
  "4i", "5i", "6i", "7i", "8i", "9i",
  "PW", "GW", "SW", "LW"
];

const GRADES = {
  great: { key: "great", label: "Great Shot!", shortLabel: "Great", color: "#15803d" },
  good:  { key: "good",  label: "Good Shot",   shortLabel: "Good",  color: "#4ade80" },
  ok:    { key: "ok",    label: "OK Shot",     shortLabel: "OK",    color: "#f59e0b" },
  miss:  { key: "miss",  label: "Miss",        shortLabel: "Miss",  color: "#ef4444" }
};

const stState = {
  screen: "menu", // "menu" | "round" | "result" | "stats"
  map: null,
  selectedClub: "7i",
  shotNumber: 1,
  startPt: null,  // { lat, lng }
  targetPt: null, // { lat, lng }
  hitPt: null,    // { lat, lng }
  pendingShot: null,
  pendingSaved: false,
  shots: loadLocalShots(),
  filterClub: "ALL",
  scatterChart: null,
  layers: {
    startMarker: null,
    targetMarker: null,
    hitMarker: null,
    aimLine: null,
    shotLine: null,
    ring5: null,
    ring10: null,
    ring15: null
  },
  firebase: {
    enabled: false,
    auth: null,
    db: null,
    user: null,
    fsModule: null
  }
};

// ============================================================
// 1. LOCAL STORAGE & FIREBASE SYNC
// ============================================================
function loadLocalShots() {
  try {
    const raw = localStorage.getItem(LOCAL_SHOTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalShots() {
  localStorage.setItem(LOCAL_SHOTS_KEY, JSON.stringify(stState.shots));
}

async function initFirebase() {
  const badge = document.getElementById("st-sync-badge");
  if (!isFirebaseConfigured()) {
    if (badge) badge.textContent = "Local Mode";
    return;
  }
  try {
    const appMod = await import("https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js");
    const authMod = await import("https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js");
    const fsMod = await import("https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js");

    const fbApp = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(firebaseConfig);
    const auth = authMod.getAuth(fbApp);
    const db = fsMod.getFirestore(fbApp);

    stState.firebase = { enabled: true, auth, db, user: null, fsModule: fsMod };

    authMod.onAuthStateChanged(auth, async (user) => {
      stState.firebase.user = user;
      if (user) {
        if (badge) {
          badge.textContent = "Cloud Synced";
          badge.classList.add("cloud");
        }
        await fetchCloudShots();
      } else if (badge) {
        badge.textContent = "Local Mode";
        badge.classList.remove("cloud");
      }
    });
  } catch (err) {
    console.warn("Firebase init skipped in Shot Tracker:", err);
  }
}

async function fetchCloudShots() {
  const { db, user, fsModule } = stState.firebase;
  if (!db || !user) return;
  try {
    const colRef = fsModule.collection(db, "users", user.uid, "golfShots");
    const q = fsModule.query(colRef, fsModule.orderBy("timestamp", "asc"));
    const snap = await fsModule.getDocs(q);
    const cloud = [];
    snap.forEach((d) => cloud.push({ id: d.id, ...d.data() }));
    stState.shots = cloud;
    saveLocalShots();
    renderStatsAndHistory();
  } catch (err) {
    console.warn("Could not fetch cloud golf shots:", err);
  }
}

async function persistShot(entry) {
  const { db, user, fsModule } = stState.firebase;
  if (db && user) {
    try {
      const colRef = fsModule.collection(db, "users", user.uid, "golfShots");
      const docRef = await fsModule.addDoc(colRef, entry);
      entry.id = docRef.id;
    } catch (err) {
      console.warn("Cloud save failed, saving locally:", err);
      entry.id = "local_gs_" + Date.now();
    }
  } else {
    entry.id = "local_gs_" + Date.now();
  }

  stState.shots.push(entry);
  saveLocalShots();
  renderStatsAndHistory();
}

async function deleteShot(id) {
  const { db, user, fsModule } = stState.firebase;
  if (db && user && !String(id).startsWith("local_")) {
    try {
      const docRef = fsModule.doc(db, "users", user.uid, "golfShots", id);
      await fsModule.deleteDoc(docRef);
    } catch (err) {
      console.warn("Cloud delete failed:", err);
    }
  }
  stState.shots = stState.shots.filter((s) => s.id !== id);
  saveLocalShots();
  renderStatsAndHistory();
  showToast("Shot deleted");
}

// ============================================================
// 2. RIGHT-ANGLE DISPERSION MATH & 4-TIER GRADING
// ============================================================
function toLocalMeters(origin, pt) {
  const R = 6371000;
  const latRad = (origin.lat * Math.PI) / 180;
  const dx = ((pt.lng - origin.lng) * Math.PI) / 180 * R * Math.cos(latRad); // East (+)
  const dy = ((pt.lat - origin.lat) * Math.PI) / 180 * R; // North (+)
  return { x: dx, y: dy };
}

function calcDistanceMeters(a, b) {
  const v = toLocalMeters(a, b);
  return Math.hypot(v.x, v.y);
}

function getGradeForPct(missPct) {
  if (missPct < 5) return GRADES.great;
  if (missPct < 10) return GRADES.good;
  if (missPct < 15) return GRADES.ok;
  return GRADES.miss;
}

function getShotGrade(shot) {
  if (shot.grade && GRADES[shot.grade]) return GRADES[shot.grade];
  const pct = shot.attemptedM > 0 ? (shot.missDistM / shot.attemptedM) * 100 : 100;
  return getGradeForPct(pct);
}

function computeShotMetrics(start, target, hit) {
  const t = toLocalMeters(start, target);
  const f = toLocalMeters(start, hit);

  const attemptedM = Math.hypot(t.x, t.y);
  const actualM = Math.hypot(f.x, f.y);
  if (attemptedM < 1) return null;

  // Unit vector along Start -> Target line
  const ux = t.x / attemptedM;
  const uy = t.y / attemptedM;

  // Unit vector perpendicular right of Start -> Target line
  const rx = uy;
  const ry = -ux;

  // Right-angle decomposition
  const alongM = f.x * ux + f.y * uy;
  const longShortM = alongM - attemptedM; // + = Long, - = Short
  const leftRightM = f.x * rx + f.y * ry; // + = Right, - = Left
  const missDistM = Math.hypot(longShortM, leftRightM);

  const missPct = (missDistM / attemptedM) * 100;
  const gradeObj = getGradeForPct(missPct);
  const tolerance10M = attemptedM * 0.1;

  return {
    attemptedM: Math.round(attemptedM),
    actualM: Math.round(actualM),
    longShortM: Math.round(longShortM * 10) / 10,
    leftRightM: Math.round(leftRightM * 10) / 10,
    missDistM: Math.round(missDistM * 10) / 10,
    missPct: Math.round(missPct * 10) / 10,
    tolerance10M: Math.round(tolerance10M * 10) / 10,
    within10Pct: missPct < 10,
    grade: gradeObj.key
  };
}

function formatLongShort(val) {
  if (Math.abs(val) < 0.2) return "Pin High";
  return val > 0 ? `${val}m Long` : `${Math.abs(val)}m Short`;
}

function formatLeftRight(val) {
  if (Math.abs(val) < 0.2) return "Online";
  return val > 0 ? `${val}m Right` : `${Math.abs(val)}m Left`;
}

// ============================================================
// 3. SCREEN ROUTER (Menu | Round Map | Shot Result | Stats)
// ============================================================
function showScreen(screenName) {
  stState.screen = screenName;
  ["menu", "round", "result", "stats"].forEach((name) => {
    const el = document.getElementById(`st-screen-${name}`);
    if (el) el.classList.toggle("active", name === screenName);
  });

  if (screenName === "round") {
    initMapIfNeeded();
    setTimeout(() => {
      if (stState.map) stState.map.invalidateSize();
    }, 60);
    updateRoundUI();
  } else if (screenName === "stats") {
    renderStatsAndHistory();
  } else if (screenName === "menu") {
    renderMenuSummary();
  }
  window.scrollTo({ top: 0, behavior: "instant" });
}

function renderMenuSummary() {
  const el = document.getElementById("st-menu-stats-meta");
  if (!el) return;
  if (!stState.shots.length) {
    el.textContent = "No shots recorded yet";
    return;
  }
  const in10 = stState.shots.filter((s) => s.within10Pct).length;
  const pct = Math.round((in10 / stState.shots.length) * 100);
  el.textContent = `${stState.shots.length} shots logged • ${pct}% inside 10%`;
}

// ============================================================
// 4. LEAFLET SATELLITE MAP & DRAGGABLE 3-POINT PINS
// ============================================================
function initMapIfNeeded() {
  if (stState.map) return;

  const map = L.map("st-map", {
    center: GRANGE_COORDS,
    zoom: 17,
    maxZoom: 20,
    zoomControl: true
  });

  L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    {
      attribution: "Tiles &copy; Esri",
      maxNativeZoom: 19,
      maxZoom: 20
    }
  ).addTo(map);

  map.on("click", (e) => {
    const pt = { lat: e.latlng.lat, lng: e.latlng.lng };
    if (!stState.startPt) {
      stState.startPt = pt;
    } else if (!stState.targetPt) {
      stState.targetPt = pt;
    } else if (!stState.hitPt) {
      stState.hitPt = pt;
    } else {
      // If all 3 are placed, tapping moves the Hit point for quick adjustment
      stState.hitPt = pt;
    }
    redrawOverlays();
    updateRoundUI();
  });

  stState.map = map;
}

function makePinIcon(label, bgColor) {
  return L.divIcon({
    className: "st-pin-icon",
    html: `<div class="st-pin-dot" style="background:${bgColor};">${label}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13]
  });
}

function clearOverlays() {
  if (!stState.map) return;
  const l = stState.layers;
  Object.keys(l).forEach((k) => {
    if (l[k]) {
      stState.map.removeLayer(l[k]);
      l[k] = null;
    }
  });
}

function redrawOverlays() {
  if (!stState.map) return;
  clearOverlays();
  const map = stState.map;
  const l = stState.layers;

  // 1. Target Rings (<5% dark green, <10% light green, <15% orange) + Aim Line
  if (stState.startPt && stState.targetPt) {
    const dist = calcDistanceMeters(stState.startPt, stState.targetPt);

    l.ring15 = L.circle([stState.targetPt.lat, stState.targetPt.lng], {
      radius: dist * 0.15,
      color: GRADES.ok.color,
      weight: 1.5,
      dashArray: "5, 5",
      fillColor: GRADES.ok.color,
      fillOpacity: 0.08,
      interactive: false
    }).addTo(map);

    l.ring10 = L.circle([stState.targetPt.lat, stState.targetPt.lng], {
      radius: dist * 0.10,
      color: GRADES.good.color,
      weight: 2,
      fillColor: GRADES.good.color,
      fillOpacity: 0.12,
      interactive: false
    }).addTo(map);

    l.ring5 = L.circle([stState.targetPt.lat, stState.targetPt.lng], {
      radius: dist * 0.05,
      color: GRADES.great.color,
      weight: 2,
      fillColor: GRADES.great.color,
      fillOpacity: 0.22,
      interactive: false
    }).addTo(map);

    l.aimLine = L.polyline(
      [
        [stState.startPt.lat, stState.startPt.lng],
        [stState.targetPt.lat, stState.targetPt.lng]
      ],
      { color: "#f8fafc", weight: 2, dashArray: "6, 6", interactive: false }
    ).addTo(map);
  }

  // 2. Actual Shot Line
  if (stState.startPt && stState.hitPt) {
    const metrics = stState.targetPt
      ? computeShotMetrics(stState.startPt, stState.targetPt, stState.hitPt)
      : null;
    const lineColor = metrics ? GRADES[metrics.grade].color : "#38bdf8";

    l.shotLine = L.polyline(
      [
        [stState.startPt.lat, stState.startPt.lng],
        [stState.hitPt.lat, stState.hitPt.lng]
      ],
      { color: lineColor, weight: 3, interactive: false }
    ).addTo(map);
  }

  // 3. Draggable Markers
  if (stState.startPt) {
    l.startMarker = L.marker([stState.startPt.lat, stState.startPt.lng], {
      draggable: true,
      icon: makePinIcon("S", "#38bdf8")
    }).addTo(map);
    l.startMarker.on("dragend", (e) => {
      const pos = e.target.getLatLng();
      stState.startPt = { lat: pos.lat, lng: pos.lng };
      redrawOverlays();
      updateRoundUI();
    });
  }

  if (stState.targetPt) {
    l.targetMarker = L.marker([stState.targetPt.lat, stState.targetPt.lng], {
      draggable: true,
      icon: makePinIcon("T", "#f59e0b")
    }).addTo(map);
    l.targetMarker.on("dragend", (e) => {
      const pos = e.target.getLatLng();
      stState.targetPt = { lat: pos.lat, lng: pos.lng };
      redrawOverlays();
      updateRoundUI();
    });
  }

  if (stState.hitPt) {
    const metrics = (stState.startPt && stState.targetPt)
      ? computeShotMetrics(stState.startPt, stState.targetPt, stState.hitPt)
      : null;
    const hitBg = metrics ? GRADES[metrics.grade].color : "#ef4444";

    l.hitMarker = L.marker([stState.hitPt.lat, stState.hitPt.lng], {
      draggable: true,
      icon: makePinIcon("H", hitBg)
    }).addTo(map);
    l.hitMarker.on("dragend", (e) => {
      const pos = e.target.getLatLng();
      stState.hitPt = { lat: pos.lat, lng: pos.lng };
      redrawOverlays();
      updateRoundUI();
    });
  }
}

// ============================================================
// 5. ROUND WORKFLOW & SHOT RESULT SCREEN
// ============================================================
function updateRoundUI() {
  const shotBadge = document.getElementById("st-shot-badge");
  if (shotBadge) shotBadge.textContent = `Shot ${stState.shotNumber}`;

  const promptEl = document.getElementById("st-step-prompt");
  const previewEl = document.getElementById("st-live-preview");
  const confirmBtn = document.getElementById("st-confirm-shot-btn");
  const undoBtn = document.getElementById("st-undo-pin-btn");

  const hasAny = Boolean(stState.startPt || stState.targetPt || stState.hitPt);
  if (undoBtn) undoBtn.disabled = !hasAny;

  if (!stState.startPt) {
    promptEl.textContent = "1. Tap map to set START (S)";
    previewEl.textContent = `Club: ${stState.selectedClub} • Tap where you hit from`;
    confirmBtn.disabled = true;
  } else if (!stState.targetPt) {
    promptEl.textContent = "2. Tap map to set TARGET (T)";
    previewEl.textContent = `Club: ${stState.selectedClub} • Start set (drag pin S to adjust)`;
    confirmBtn.disabled = true;
  } else if (!stState.hitPt) {
    const targetM = Math.round(calcDistanceMeters(stState.startPt, stState.targetPt));
    promptEl.textContent = "3. Tap map to set HIT (H)";
    previewEl.textContent = `${stState.selectedClub} • Target: ${targetM}m (5%: ±${Math.round(targetM * 0.05)}m, 10%: ±${Math.round(targetM * 0.1)}m)`;
    confirmBtn.disabled = true;
  } else {
    const m = computeShotMetrics(stState.startPt, stState.targetPt, stState.hitPt);
    const g = GRADES[m.grade];
    promptEl.textContent = `All 3 points set — drag pins to fine-tune or Confirm`;
    previewEl.textContent = `${stState.selectedClub}: ${m.attemptedM}m target → ${m.missDistM}m away (${formatLongShort(m.longShortM)}, ${formatLeftRight(m.leftRightM)}) • ${g.shortLabel}`;
    confirmBtn.disabled = false;
  }
}

function undoLastPin() {
  if (stState.hitPt) stState.hitPt = null;
  else if (stState.targetPt) stState.targetPt = null;
  else if (stState.startPt) stState.startPt = null;
  redrawOverlays();
  updateRoundUI();
}

function clearAllPins() {
  stState.startPt = null;
  stState.targetPt = null;
  stState.hitPt = null;
  redrawOverlays();
  updateRoundUI();
}

function openShotResultScreen() {
  if (!stState.startPt || !stState.targetPt || !stState.hitPt) return;
  const metrics = computeShotMetrics(stState.startPt, stState.targetPt, stState.hitPt);
  if (!metrics) return;

  stState.pendingShot = {
    dateStr: new Date().toISOString().slice(0, 10),
    timestamp: Date.now(),
    course: "Grange GC",
    club: stState.selectedClub,
    start: { ...stState.startPt },
    target: { ...stState.targetPt },
    hit: { ...stState.hitPt },
    ...metrics
  };
  stState.pendingSaved = false;

  const g = GRADES[metrics.grade];
  const badge = document.getElementById("st-res-grade-badge");
  badge.textContent = `${g.label} (${metrics.missPct}%)`;
  badge.style.background = `${g.color}28`;
  badge.style.color = g.color;
  badge.style.border = `1px solid ${g.color}`;

  document.getElementById("st-res-title").textContent = `Shot ${stState.shotNumber} — ${stState.selectedClub}`;
  document.getElementById("st-res-summary").textContent =
    `${metrics.attemptedM}m target, hit ${metrics.missDistM}m away — ${formatLongShort(metrics.longShortM)} and ${formatLeftRight(metrics.leftRightM)}.`;

  document.getElementById("st-res-target-dist").textContent = `${metrics.attemptedM}m`;
  document.getElementById("st-res-actual-dist").textContent = `${metrics.actualM}m`;
  document.getElementById("st-res-long-short").textContent = formatLongShort(metrics.longShortM);
  document.getElementById("st-res-left-right").textContent = formatLeftRight(metrics.leftRightM);
  document.getElementById("st-res-total-err").textContent = `${metrics.missDistM}m (${metrics.missPct}%)`;

  const saveBtn = document.getElementById("st-res-save-btn");
  saveBtn.textContent = "💾 Save";
  saveBtn.disabled = false;

  showScreen("result");
}

async function savePendingShot() {
  if (!stState.pendingShot || stState.pendingSaved) return;
  await persistShot(stState.pendingShot);
  stState.pendingSaved = true;
  const saveBtn = document.getElementById("st-res-save-btn");
  saveBtn.textContent = "Saved ✓";
  saveBtn.disabled = true;
  showToast(`Shot ${stState.shotNumber} saved!`);
}

async function goToNextShot() {
  if (stState.pendingShot && !stState.pendingSaved) {
    await savePendingShot();
  }
  stState.shotNumber += 1;
  stState.pendingShot = null;
  stState.pendingSaved = false;
  clearAllPins();
  showScreen("round");
}

// ============================================================
// 6. CLUB PILLS, STATS, 2D DISPERSION PLOT & HISTORY
// ============================================================
function renderClubPills() {
  const wrap = document.getElementById("st-club-pills");
  if (!wrap) return;
  wrap.innerHTML = "";
  CLUBS.forEach((club) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `day-pill st-club-pill ${club === stState.selectedClub ? "active" : ""}`;
    btn.textContent = club;
    btn.addEventListener("click", () => {
      stState.selectedClub = club;
      renderClubPills();
      updateRoundUI();
    });
    wrap.appendChild(btn);
  });

  const filterSel = document.getElementById("st-filter-club");
  if (filterSel && filterSel.options.length <= 1) {
    CLUBS.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c;
      opt.textContent = c;
      filterSel.appendChild(opt);
    });
  }
}

function renderStatsAndHistory() {
  renderMenuSummary();

  const filtered =
    stState.filterClub === "ALL"
      ? stState.shots
      : stState.shots.filter((s) => s.club === stState.filterClub);

  document.getElementById("st-stat-count").textContent = filtered.length;

  let cGreat = 0, cGood = 0, cOk = 0, cMiss = 0;
  filtered.forEach((s) => {
    const g = getShotGrade(s).key;
    if (g === "great") cGreat++;
    else if (g === "good") cGood++;
    else if (g === "ok") cOk++;
    else cMiss++;
  });

  document.getElementById("st-tier-great").textContent = cGreat;
  document.getElementById("st-tier-good").textContent = cGood;
  document.getElementById("st-tier-ok").textContent = cOk;
  document.getElementById("st-tier-miss").textContent = cMiss;

  if (filtered.length === 0) {
    document.getElementById("st-stat-avg-dist").textContent = "—";
    document.getElementById("st-stat-pct10").textContent = "—";
    document.getElementById("st-stat-bias").textContent = "—";
  } else {
    const avgDist = Math.round(filtered.reduce((a, s) => a + s.actualM, 0) / filtered.length);
    const in10 = cGreat + cGood;
    const pct10 = Math.round((in10 / filtered.length) * 100);
    const avgLR = Math.round((filtered.reduce((a, s) => a + s.leftRightM, 0) / filtered.length) * 10) / 10;
    const avgLS = Math.round((filtered.reduce((a, s) => a + s.longShortM, 0) / filtered.length) * 10) / 10;

    document.getElementById("st-stat-avg-dist").textContent = `${avgDist}m`;
    document.getElementById("st-stat-pct10").textContent = `${pct10}%`;
    document.getElementById("st-stat-bias").textContent =
      `${avgLR >= 0 ? avgLR + "m R" : Math.abs(avgLR) + "m L"} / ${avgLS >= 0 ? avgLS + "m Lng" : Math.abs(avgLS) + "m Sht"}`;
  }

  renderDispersionChart(filtered);

  const histEl = document.getElementById("st-history-list");
  histEl.innerHTML = "";
  if (filtered.length === 0) {
    histEl.innerHTML = `<p class="muted small">No shots logged yet. Tap Start Round to record your tee &amp; approach shots at Grange GC!</p>`;
    return;
  }

  [...filtered].reverse().forEach((s) => {
    const g = getShotGrade(s);
    const row = document.createElement("div");
    row.className = "history-item";
    row.innerHTML = `
      <div class="history-item-main">
        <strong>
          <span class="st-grade-dot" style="background:${g.color};"></span>
          ${s.club} — ${s.attemptedM}m target • ${s.missDistM}m away (${g.shortLabel})
        </strong>
        <span>${s.dateStr} • ${formatLongShort(s.longShortM)}, ${formatLeftRight(s.leftRightM)}</span>
      </div>
      <button class="del-btn" title="Delete shot" aria-label="Delete shot">✕</button>
    `;
    row.querySelector(".del-btn").addEventListener("click", () => {
      if (confirm("Delete this shot?")) deleteShot(s.id);
    });
    histEl.appendChild(row);
  });
}

function makeCirclePts(radius) {
  const pts = [];
  for (let deg = 0; deg <= 360; deg += 10) {
    const rad = (deg * Math.PI) / 180;
    pts.push({ x: Math.cos(rad) * radius, y: Math.sin(rad) * radius });
  }
  return pts;
}

function renderDispersionChart(shots) {
  const canvas = document.getElementById("st-dispersion-chart");
  if (!canvas) return;

  if (stState.scatterChart) {
    stState.scatterChart.destroy();
    stState.scatterChart = null;
  }

  const avgTarget = shots.length
    ? shots.reduce((a, s) => a + s.attemptedM, 0) / shots.length
    : 150;

  const byGrade = { great: [], good: [], ok: [], miss: [] };
  shots.forEach((s) => {
    const k = getShotGrade(s).key;
    byGrade[k].push({ x: s.leftRightM, y: s.longShortM });
  });

  const maxSpan = Math.max(
    avgTarget * 0.18,
    ...shots.map((s) => Math.max(Math.abs(s.leftRightM), Math.abs(s.longShortM)) + 5),
    20
  );
  const bound = Math.ceil(maxSpan / 5) * 5;

  stState.scatterChart = new Chart(canvas, {
    type: "scatter",
    data: {
      datasets: [
        {
          label: "5% Great",
          data: makeCirclePts(avgTarget * 0.05),
          showLine: true,
          borderColor: GRADES.great.color,
          borderWidth: 1.5,
          pointRadius: 0
        },
        {
          label: "10% Good",
          data: makeCirclePts(avgTarget * 0.10),
          showLine: true,
          borderColor: GRADES.good.color,
          borderDash: [5, 5],
          borderWidth: 1.5,
          pointRadius: 0
        },
        {
          label: "15% OK",
          data: makeCirclePts(avgTarget * 0.15),
          showLine: true,
          borderColor: GRADES.ok.color,
          borderDash: [4, 4],
          borderWidth: 1.2,
          pointRadius: 0
        },
        { label: "Great", data: byGrade.great, backgroundColor: GRADES.great.color, pointRadius: 5.5 },
        { label: "Good",  data: byGrade.good,  backgroundColor: GRADES.good.color,  pointRadius: 5.5 },
        { label: "OK",    data: byGrade.ok,    backgroundColor: GRADES.ok.color,    pointRadius: 5.5 },
        { label: "Miss",  data: byGrade.miss,  backgroundColor: GRADES.miss.color,  pointRadius: 5.5 }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: {
          min: -bound,
          max: bound,
          title: { display: true, text: "← Left (m) | Right (m) →", color: "#94a3b8", font: { size: 11 } },
          ticks: { color: "#94a3b8" },
          grid: { color: "rgba(38, 53, 84, 0.5)" }
        },
        y: {
          min: -bound,
          max: bound,
          title: { display: true, text: "← Short (m) | Long (m) →", color: "#94a3b8", font: { size: 11 } },
          ticks: { color: "#94a3b8" },
          grid: { color: "rgba(38, 53, 84, 0.5)" }
        }
      }
    }
  });
}

// ============================================================
// 7. TOAST & EVENT WIRING
// ============================================================
let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById("st-toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 2600);
}

function wireEvents() {
  // Menu buttons
  document.getElementById("st-menu-start-btn").addEventListener("click", () => {
    stState.shotNumber = 1;
    clearAllPins();
    showScreen("round");
  });

  document.getElementById("st-menu-stats-btn").addEventListener("click", () => {
    showScreen("stats");
  });

  // Back to Menu buttons
  document.getElementById("st-round-menu-btn").addEventListener("click", () => showScreen("menu"));
  document.getElementById("st-stats-menu-btn").addEventListener("click", () => showScreen("menu"));

  // Round map toolbar
  document.getElementById("st-center-grange-btn").addEventListener("click", () => {
    if (stState.map) stState.map.setView(GRANGE_COORDS, 17);
  });
  document.getElementById("st-undo-pin-btn").addEventListener("click", undoLastPin);
  document.getElementById("st-clear-pins-btn").addEventListener("click", clearAllPins);
  document.getElementById("st-confirm-shot-btn").addEventListener("click", openShotResultScreen);

  // Shot Result screen buttons (Back | Save | Next)
  document.getElementById("st-res-back-btn").addEventListener("click", () => {
    showScreen("round");
  });
  document.getElementById("st-res-save-btn").addEventListener("click", savePendingShot);
  document.getElementById("st-res-next-btn").addEventListener("click", goToNextShot);

  // Stats club filter
  document.getElementById("st-filter-club").addEventListener("change", (e) => {
    stState.filterClub = e.target.value;
    renderStatsAndHistory();
  });
}

// Boot
renderClubPills();
wireEvents();
renderMenuSummary();
showScreen("menu");
initFirebase();
