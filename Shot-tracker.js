import { firebaseConfig, isFirebaseConfigured } from "./firebase-config.js";

// Grange Golf Club (Seaton, South Australia)
const GRANGE_COORDS = [-34.8920, 138.5085];
const LOCAL_SHOTS_KEY = "strength_journal_golf_shots_v1";

const CLUBS = [
  "DR", "3W", "5W", "4H",
  "4i", "5i", "6i", "7i", "8i", "9i",
  "PW", "GW", "SW", "LW"
];

const stState = {
  map: null,
  selectedClub: "7i",
  step: "start", // "start" | "aim" | "finish"
  startPt: null, // { lat, lng }
  aimPt: null,
  finishPt: null,
  gpsPos: null, // { lat, lng, accuracy }
  gpsWatchId: null,
  shots: loadLocalShots(),
  filterClub: "ALL",
  scatterChart: null,
  layers: {
    gpsDot: null,
    gpsAcc: null,
    startMarker: null,
    aimMarker: null,
    finishMarker: null,
    aimLine: null,
    shotLine: null,
    dispCircle: null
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
// 2. GEODESIC & DISPERSION TRIGONOMETRY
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

function computeShotMetrics(start, aim, finish) {
  const t = toLocalMeters(start, aim);
  const f = toLocalMeters(start, finish);

  const attemptedM = Math.hypot(t.x, t.y);
  const actualM = Math.hypot(f.x, f.y);

  if (attemptedM < 1) return null;

  // Unit vector along aim line (Start -> Aim)
  const ux = t.x / attemptedM;
  const uy = t.y / attemptedM;

  // Unit vector 90° clockwise (Right of aim line)
  const rx = uy;
  const ry = -ux;

  // Project Finish onto aim frame
  const alongM = f.x * ux + f.y * uy;
  const longShortM = alongM - attemptedM; // + = Long, - = Short
  const leftRightM = f.x * rx + f.y * ry; // + = Right, - = Left
  const missDistM = Math.hypot(f.x - t.x, f.y - t.y);

  const tolerance10M = attemptedM * 0.1;
  const within10Pct = missDistM <= tolerance10M;

  return {
    attemptedM: Math.round(attemptedM),
    actualM: Math.round(actualM),
    longShortM: Math.round(longShortM * 10) / 10,
    leftRightM: Math.round(leftRightM * 10) / 10,
    missDistM: Math.round(missDistM * 10) / 10,
    tolerance10M: Math.round(tolerance10M * 10) / 10,
    within10Pct
  };
}

// ============================================================
// 3. LEAFLET SATELLITE MAP & LIVE GPS
// ============================================================
function initMap() {
  const map = L.map("st-map", {
    center: GRANGE_COORDS,
    zoom: 17,
    maxZoom: 20,
    zoomControl: true
  });

  // Zero-API-key Esri World Imagery satellite tiles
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
    handleMapSelection(pt);
  });

  stState.map = map;
  startGpsWatch();
}

function startGpsWatch() {
  if (!("geolocation" in navigator)) {
    updateGpsBadge("GPS unavailable", false);
    return;
  }

  stState.gpsWatchId = navigator.geolocation.watchPosition(
    (pos) => {
      const { latitude, longitude, accuracy } = pos.coords;
      stState.gpsPos = { lat: latitude, lng: longitude, accuracy: Math.round(accuracy) };
      updateGpsBadge(`GPS ±${Math.round(accuracy)}m`, accuracy <= 15);
      drawGpsDot();
    },
    () => {
      updateGpsBadge("GPS off / denied", false);
    },
    { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
  );
}

function updateGpsBadge(text, good) {
  const el = document.getElementById("st-gps-badge");
  if (!el) return;
  el.textContent = text;
  el.classList.toggle("cloud", good);
}

function drawGpsDot() {
  if (!stState.map || !stState.gpsPos) return;
  const { lat, lng, accuracy } = stState.gpsPos;

  if (!stState.layers.gpsDot) {
    stState.layers.gpsAcc = L.circle([lat, lng], {
      radius: accuracy,
      color: "#38bdf8",
      weight: 1,
      fillColor: "#38bdf8",
      fillOpacity: 0.12
    }).addTo(stState.map);

    stState.layers.gpsDot = L.circleMarker([lat, lng], {
      radius: 7,
      color: "#ffffff",
      weight: 2,
      fillColor: "#38bdf8",
      fillOpacity: 1
    }).addTo(stState.map);
  } else {
    stState.layers.gpsDot.setLatLng([lat, lng]);
    stState.layers.gpsAcc.setLatLng([lat, lng]).setRadius(accuracy);
  }
}

function clearShotOverlays() {
  const l = stState.layers;
  ["startMarker", "aimMarker", "finishMarker", "aimLine", "shotLine", "dispCircle"].forEach((k) => {
    if (l[k]) {
      stState.map.removeLayer(l[k]);
      l[k] = null;
    }
  });
}

function redrawShotOverlays() {
  clearShotOverlays();
  const map = stState.map;
  const l = stState.layers;

  if (stState.startPt) {
    l.startMarker = L.circleMarker([stState.startPt.lat, stState.startPt.lng], {
      radius: 7,
      color: "#06121f",
      weight: 2,
      fillColor: "#38bdf8",
      fillOpacity: 1
    }).addTo(map);
  }

  if (stState.startPt && stState.aimPt) {
    const dist = calcDistanceMeters(stState.startPt, stState.aimPt);
    l.aimLine = L.polyline(
      [
        [stState.startPt.lat, stState.startPt.lng],
        [stState.aimPt.lat, stState.aimPt.lng]
      ],
      { color: "#f59e0b", weight: 2.5, dashArray: "6, 6" }
    ).addTo(map);

    // 10% dispersion target circle
    l.dispCircle = L.circle([stState.aimPt.lat, stState.aimPt.lng], {
      radius: dist * 0.1,
      color: "#22c55e",
      weight: 2,
      fillColor: "#22c55e",
      fillOpacity: 0.16
    }).addTo(map);

    l.aimMarker = L.circleMarker([stState.aimPt.lat, stState.aimPt.lng], {
      radius: 6,
      color: "#06121f",
      weight: 2,
      fillColor: "#f59e0b",
      fillOpacity: 1
    }).addTo(map);
  }

  if (stState.startPt && stState.finishPt) {
    const metrics = stState.aimPt
      ? computeShotMetrics(stState.startPt, stState.aimPt, stState.finishPt)
      : null;
    const hitColor = metrics && metrics.within10Pct ? "#22c55e" : "#ef4444";

    l.shotLine = L.polyline(
      [
        [stState.startPt.lat, stState.startPt.lng],
        [stState.finishPt.lat, stState.finishPt.lng]
      ],
      { color: hitColor, weight: 3 }
    ).addTo(map);

    l.finishMarker = L.circleMarker([stState.finishPt.lat, stState.finishPt.lng], {
      radius: 7,
      color: "#ffffff",
      weight: 2,
      fillColor: hitColor,
      fillOpacity: 1
    }).addTo(map);
  }
}

// ============================================================
// 4. 3-STEP SHOT WORKFLOW (START -> AIM -> FINISH)
// ============================================================
function handleMapSelection(pt) {
  if (stState.step === "start") {
    stState.startPt = pt;
    stState.aimPt = null;
    stState.finishPt = null;
    stState.step = "aim";
  } else if (stState.step === "aim") {
    stState.aimPt = pt;
    stState.finishPt = null;
    stState.step = "finish";
  } else if (stState.step === "finish") {
    stState.finishPt = pt;
  }
  redrawShotOverlays();
  updateWorkflowUI();
}

function resetCurrentShot(keepFinishAsStart = false) {
  const nextStart = keepFinishAsStart && stState.finishPt ? { ...stState.finishPt } : null;
  stState.startPt = nextStart;
  stState.aimPt = null;
  stState.finishPt = null;
  stState.step = nextStart ? "aim" : "start";
  redrawShotOverlays();
  updateWorkflowUI();
}

function updateWorkflowUI() {
  const promptEl = document.getElementById("st-step-prompt");
  const gpsActionBtn = document.getElementById("st-use-gps-btn");
  const saveRow = document.getElementById("st-save-row");
  const previewEl = document.getElementById("st-live-preview");

  if (stState.step === "start") {
    promptEl.textContent = "1. Set Start — Tap 📍 Use My GPS or tap map";
    gpsActionBtn.textContent = "📍 Start Here (GPS)";
    gpsActionBtn.classList.remove("hidden");
    saveRow.classList.add("hidden");
    previewEl.textContent = `Club: ${stState.selectedClub} • Waiting for start point`;
  } else if (stState.step === "aim") {
    promptEl.textContent = "2. Tap where you are AIMING on the map";
    gpsActionBtn.classList.add("hidden");
    saveRow.classList.add("hidden");
    previewEl.textContent = `Club: ${stState.selectedClub} • Start locked — tap target`;
  } else if (stState.step === "finish") {
    const targetM = Math.round(calcDistanceMeters(stState.startPt, stState.aimPt));
    const tolM = Math.round(targetM * 0.1);

    if (!stState.finishPt) {
      promptEl.textContent = "3. Walk to ball & tap 📍 Finish Here (or tap map)";
      gpsActionBtn.textContent = "📍 Finish Here (GPS)";
      gpsActionBtn.classList.remove("hidden");
      saveRow.classList.add("hidden");
      previewEl.textContent = `${stState.selectedClub} • Target: ${targetM}m (10% ring = ±${tolM}m)`;
    } else {
      const m = computeShotMetrics(stState.startPt, stState.aimPt, stState.finishPt);
      promptEl.textContent = m.within10Pct
        ? "✓ Inside 10% Dispersion! Review & Save"
        : "✕ Outside 10% Dispersion — Review & Save";
      gpsActionBtn.classList.add("hidden");
      saveRow.classList.remove("hidden");

      const lrLabel = m.leftRightM === 0 ? "Online" : m.leftRightM > 0 ? `${m.leftRightM}m R` : `${Math.abs(m.leftRightM)}m L`;
      const lsLabel = m.longShortM === 0 ? "Pin High" : m.longShortM > 0 ? `${m.longShortM}m Long` : `${Math.abs(m.longShortM)}m Short`;
      previewEl.textContent = `${stState.selectedClub}: ${m.actualM}m (Aim ${m.attemptedM}m) • ${lrLabel}, ${lsLabel}`;
    }
  }
}

async function saveCurrentShot(chainNext = false) {
  if (!stState.startPt || !stState.aimPt || !stState.finishPt) return;
  const metrics = computeShotMetrics(stState.startPt, stState.aimPt, stState.finishPt);
  if (!metrics) return;

  const entry = {
    dateStr: new Date().toISOString().slice(0, 10),
    timestamp: Date.now(),
    course: "Grange GC",
    club: stState.selectedClub,
    start: stState.startPt,
    aim: stState.aimPt,
    finish: stState.finishPt,
    ...metrics
  };

  await persistShot(entry);
  showToast(
    `${entry.club} ${entry.actualM}m saved (${entry.within10Pct ? "✓ Inside 10%" : "Outside 10%"})`
  );
  resetCurrentShot(chainNext);
}

// ============================================================
// 5. STATS, 2D DISPERSION SCATTER PLOT & HISTORY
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
      updateWorkflowUI();
    });
    wrap.appendChild(btn);
  });

  // Also populate filter dropdown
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
  const filtered =
    stState.filterClub === "ALL"
      ? stState.shots
      : stState.shots.filter((s) => s.club === stState.filterClub);

  document.getElementById("st-stat-count").textContent = filtered.length;

  if (filtered.length === 0) {
    document.getElementById("st-stat-avg-dist").textContent = "—";
    document.getElementById("st-stat-pct10").textContent = "—";
    document.getElementById("st-stat-bias").textContent = "—";
  } else {
    const avgDist = Math.round(filtered.reduce((a, s) => a + s.actualM, 0) / filtered.length);
    const in10 = filtered.filter((s) => s.within10Pct).length;
    const pct10 = Math.round((in10 / filtered.length) * 100);
    const avgLR = Math.round((filtered.reduce((a, s) => a + s.leftRightM, 0) / filtered.length) * 10) / 10;
    const avgLS = Math.round((filtered.reduce((a, s) => a + s.longShortM, 0) / filtered.length) * 10) / 10;

    document.getElementById("st-stat-avg-dist").textContent = `${avgDist}m`;
    document.getElementById("st-stat-pct10").textContent = `${pct10}%`;
    const lrStr = avgLR >= 0 ? `${avgLR}m R` : `${Math.abs(avgLR)}m L`;
    const lsStr = avgLS >= 0 ? `${avgLS}m Lng` : `${Math.abs(avgLS)}m Sht`;
    document.getElementById("st-stat-bias").textContent = `${lrStr} / ${lsStr}`;
  }

  renderDispersionChart(filtered);

  const histEl = document.getElementById("st-history-list");
  histEl.innerHTML = "";
  if (filtered.length === 0) {
    histEl.innerHTML = `<p class="muted small">No shots logged yet. Tap the map to record your first shot at Grange GC!</p>`;
    return;
  }

  [...filtered].reverse().forEach((s) => {
    const lr = s.leftRightM >= 0 ? `${s.leftRightM}m R` : `${Math.abs(s.leftRightM)}m L`;
    const ls = s.longShortM >= 0 ? `${s.longShortM}m Long` : `${Math.abs(s.longShortM)}m Short`;
    const row = document.createElement("div");
    row.className = "history-item";
    row.innerHTML = `
      <div class="history-item-main">
        <strong>${s.club} — ${s.actualM}m (Aim ${s.attemptedM}m) ${s.within10Pct ? "✅" : "❌"}</strong>
        <span>${s.dateStr} • ${lr}, ${ls} • Miss ${s.missDistM}m (10% = ${s.tolerance10M}m)</span>
      </div>
      <button class="del-btn" title="Delete shot" aria-label="Delete shot">✕</button>
    `;
    row.querySelector(".del-btn").addEventListener("click", () => {
      if (confirm("Delete this shot?")) deleteShot(s.id);
    });
    histEl.appendChild(row);
  });
}

function renderDispersionChart(shots) {
  const canvas = document.getElementById("st-dispersion-chart");
  if (!canvas) return;

  if (stState.scatterChart) {
    stState.scatterChart.destroy();
    stState.scatterChart = null;
  }

  const hits = shots
    .filter((s) => s.within10Pct)
    .map((s) => ({ x: s.leftRightM, y: s.longShortM, club: s.club, dist: s.actualM }));
  const misses = shots
    .filter((s) => !s.within10Pct)
    .map((s) => ({ x: s.leftRightM, y: s.longShortM, club: s.club, dist: s.actualM }));

  // Build average 10% circle ring for visual reference
  const avgTol = shots.length
    ? shots.reduce((a, s) => a + s.tolerance10M, 0) / shots.length
    : 15;
  const ringPts = [];
  for (let deg = 0; deg <= 360; deg += 10) {
    const rad = (deg * Math.PI) / 180;
    ringPts.push({ x: Math.cos(rad) * avgTol, y: Math.sin(rad) * avgTol });
  }

  const maxSpan = Math.max(
    avgTol * 1.5,
    ...shots.map((s) => Math.max(Math.abs(s.leftRightM), Math.abs(s.longShortM)) + 5),
    20
  );
  const bound = Math.ceil(maxSpan / 5) * 5;

  stState.scatterChart = new Chart(canvas, {
    type: "scatter",
    data: {
      datasets: [
        {
          label: "10% Target Ring",
          data: ringPts,
          showLine: true,
          borderColor: "rgba(34, 197, 94, 0.65)",
          borderDash: [5, 5],
          borderWidth: 1.5,
          pointRadius: 0
        },
        {
          label: "Inside 10%",
          data: hits,
          backgroundColor: "#22c55e",
          pointRadius: 5
        },
        {
          label: "Outside 10%",
          data: misses,
          backgroundColor: "#ef4444",
          pointRadius: 5
        }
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
// 6. UI HELPERS & EVENT WIRING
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
  document.getElementById("st-use-gps-btn").addEventListener("click", () => {
    if (!stState.gpsPos) {
      showToast("Waiting for GPS lock — or tap the map manually");
      return;
    }
    const pt = { lat: stState.gpsPos.lat, lng: stState.gpsPos.lng };
    handleMapSelection(pt);
    stState.map.setView([pt.lat, pt.lng], 18);
  });

  document.getElementById("st-center-gps-btn").addEventListener("click", () => {
    if (stState.gpsPos) {
      stState.map.setView([stState.gpsPos.lat, stState.gpsPos.lng], 18);
    } else {
      showToast("No GPS lock yet");
    }
  });

  document.getElementById("st-center-grange-btn").addEventListener("click", () => {
    stState.map.setView(GRANGE_COORDS, 17);
  });

  document.getElementById("st-reset-shot-btn").addEventListener("click", () => resetCurrentShot(false));
  document.getElementById("st-save-shot-btn").addEventListener("click", () => saveCurrentShot(false));
  document.getElementById("st-save-chain-btn").addEventListener("click", () => saveCurrentShot(true));

  document.getElementById("st-filter-club").addEventListener("change", (e) => {
    stState.filterClub = e.target.value;
    renderStatsAndHistory();
  });
}

// Boot
renderClubPills();
initMap();
wireEvents();
updateWorkflowUI();
renderStatsAndHistory();
initFirebase();
