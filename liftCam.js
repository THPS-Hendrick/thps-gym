// Self-contained Tripod Camera, Auto-Recorder, MediaPipe Pose Skeleton & Line-Drawing module
// Plugs directly into the main Exercise Player (#player-modal)

const POSE_CONNECTIONS = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]
];

const camState = {
  enabled: false,
  facingMode: "environment", // "environment" | "user"
  stream: null,
  mode: "idle", // "idle" | "live" | "recording" | "replay"
  mediaRecorder: null,
  chunks: [],
  recordedBlob: null,
  recordedUrl: null,
  replaySpeed: 0.5,
  showSkeleton: true,
  poseLandmarker: null,
  aiLoading: false,
  aiReady: false,
  lastVideoTime: -1,
  latestLandmarks: null,
  rafId: null,
  // User-drawn straight reference line (normalized 0..1 coordinates)
  drawnLine: null, // { x1, y1, x2, y2 }
  isDrawing: false,
  showToast: () => {}
};

function getEls() {
  return {
    wrap: document.getElementById("player-cam-wrap"),
    stage: document.getElementById("player-cam-stage"),
    video: document.getElementById("player-cam-video"),
    canvas: document.getElementById("player-cam-canvas"),
    badge: document.getElementById("player-cam-badge"),
    flipBtn: document.getElementById("player-cam-flip-btn"),
    skelBtn: document.getElementById("player-cam-skel-btn"),
    clearLineBtn: document.getElementById("player-cam-clear-line-btn"),
    replayBar: document.getElementById("player-cam-replay-bar"),
    playPauseBtn: document.getElementById("player-cam-playpause-btn"),
    saveBtn: document.getElementById("player-cam-save-btn")
  };
}

// ============================================================
// 1. LAZY-LOAD MEDIAPIPE POSE AI
// ============================================================
async function ensurePoseAI() {
  if (camState.aiReady || camState.aiLoading) return;
  camState.aiLoading = true;
  const { skelBtn } = getEls();
  if (skelBtn) skelBtn.textContent = "🦴 AI…";

  try {
    const mod = await import(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs"
    );
    const vision = await mod.FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
    );
    camState.poseLandmarker = await mod.PoseLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath:
          "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
        delegate: "GPU"
      },
      runningMode: "VIDEO",
      numPoses: 1
    });
    camState.aiReady = true;
  } catch (err) {
    console.warn("MediaPipe Pose load skipped:", err);
  } finally {
    camState.aiLoading = false;
    updateSkeletonBtnUI();
  }
}

function updateSkeletonBtnUI() {
  const { skelBtn } = getEls();
  if (!skelBtn) return;
  if (!camState.aiReady) {
    skelBtn.textContent = "🦴 AI Off";
    skelBtn.classList.remove("active");
    return;
  }
  skelBtn.textContent = camState.showSkeleton ? "🦴 Limbs: ON" : "🦴 Limbs: OFF";
  skelBtn.classList.toggle("active", camState.showSkeleton);
}

// ============================================================
// 2. CAMERA STREAM & REPLAY LIFECYCLE
// ============================================================
function resizeOverlay() {
  const { stage, canvas } = getEls();
  if (!stage || !canvas) return;
  const dpr = window.devicePixelRatio || 1;
  const rect = stage.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) {
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
  }
}

function stopStreamOnly() {
  if (camState.stream) {
    camState.stream.getTracks().forEach((t) => t.stop());
    camState.stream = null;
  }
}

function clearReplayOnly() {
  const { replayBar, video } = getEls();
  if (camState.recordedUrl) {
    URL.revokeObjectURL(camState.recordedUrl);
    camState.recordedUrl = null;
  }
  camState.recordedBlob = null;
  camState.latestLandmarks = null;
  if (replayBar) replayBar.classList.add("hidden");
  if (video) video.removeAttribute("src");
}

async function startLivePreview() {
  const { wrap, video, badge, flipBtn } = getEls();
  if (!wrap || !video) return false;

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    camState.showToast("Camera not available in this browser.");
    return false;
  }

  clearReplayOnly();
  stopStreamOnly();

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: camState.facingMode },
        width: { ideal: 1280 },
        height: { ideal: 720 }
      },
      audio: false
    });

    camState.stream = stream;
    camState.enabled = true;
    camState.mode = "live";
    camState.lastVideoTime = -1;

    wrap.classList.remove("hidden");
    video.srcObject = stream;
    video.loop = false;
    video.muted = true;
    video.playbackRate = 1.0;
    video.classList.toggle("mirrored", camState.facingMode === "user");
    await video.play();

    if (badge) {
      badge.textContent = camState.facingMode === "user" ? "LIVE • FRONT" : "LIVE • REAR";
      badge.className = "player-cam-badge live";
    }
    if (flipBtn) {
      flipBtn.textContent = camState.facingMode === "user" ? "🔄 Front" : "🔄 Rear";
    }

    resizeOverlay();
    startRenderLoop();
    ensurePoseAI();
    return true;
  } catch (err) {
    camState.showToast("Camera permission denied or unavailable.");
    return false;
  }
}

function enterReplay(blob) {
  const { video, badge, replayBar, playPauseBtn } = getEls();
  if (!video || !blob) return;

  stopStreamOnly();
  video.srcObject = null;
  video.classList.remove("mirrored");

  if (camState.recordedUrl) URL.revokeObjectURL(camState.recordedUrl);
  camState.recordedBlob = blob;
  camState.recordedUrl = URL.createObjectURL(blob);
  camState.mode = "replay";
  camState.lastVideoTime = -1;

  video.src = camState.recordedUrl;
  video.loop = true;
  video.muted = true;
  try {
    video.playbackRate = camState.replaySpeed;
  } catch {
    // Ignore
  }
  video.play().catch(() => {});

  if (badge) {
    badge.textContent = `REPLAY • ${camState.replaySpeed}x (Drag to draw line)`;
    badge.className = "player-cam-badge replay";
  }
  if (replayBar) replayBar.classList.remove("hidden");
  if (playPauseBtn) playPauseBtn.textContent = "Pause";
  resizeOverlay();
}

// ============================================================
// 3. OVERLAY RENDER LOOP (SKELETON + USER-DRAWN LINE)
// ============================================================
function startRenderLoop() {
  if (camState.rafId) cancelAnimationFrame(camState.rafId);

  const tick = (now) => {
    if (!camState.enabled) {
      camState.rafId = null;
      return;
    }

    const { video, canvas } = getEls();
    if (
      camState.aiReady &&
      camState.showSkeleton &&
      camState.poseLandmarker &&
      video &&
      video.readyState >= 2 &&
      (camState.mode === "replay" || camState.mode === "live")
    ) {
      if (video.currentTime !== camState.lastVideoTime) {
        camState.lastVideoTime = video.currentTime;
        try {
          const res = camState.poseLandmarker.detectForVideo(video, now);
          camState.latestLandmarks = res.landmarks && res.landmarks[0] ? res.landmarks[0] : null;
        } catch {
          // Skip transient frame error
        }
      }
    }

    if (canvas) drawOverlay(canvas);
    camState.rafId = requestAnimationFrame(tick);
  };

  camState.rafId = requestAnimationFrame(tick);
}

function drawOverlay(canvas) {
  const ctx = canvas.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.width / dpr;
  const h = canvas.height / dpr;
  if (w <= 0 || h <= 0) return;

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  // 1. MediaPipe Skeleton
  if (camState.showSkeleton && camState.latestLandmarks && camState.latestLandmarks.length > 0) {
    const lms = camState.latestLandmarks;
    const mirrored = camState.mode === "live" && camState.facingMode === "user";
    const toPx = (lm) => ({
      x: (mirrored ? 1 - lm.x : lm.x) * w,
      y: lm.y * h
    });

    ctx.strokeStyle = "rgba(52, 211, 153, 0.85)";
    ctx.lineWidth = 2.4;
    POSE_CONNECTIONS.forEach(([i, j]) => {
      if (lms[i] && lms[j]) {
        const a = toPx(lms[i]);
        const b = toPx(lms[j]);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    });

    // Joint dots
    ctx.fillStyle = "#34d399";
    [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28].forEach((idx) => {
      if (lms[idx]) {
        const p = toPx(lms[idx]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  // 2. User-drawn straight reference line
  if (camState.drawnLine) {
    const { x1, y1, x2, y2 } = camState.drawnLine;
    ctx.beginPath();
    ctx.moveTo(x1 * w, y1 * h);
    ctx.lineTo(x2 * w, y2 * h);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.95)";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.stroke();

    // End handles
    ctx.fillStyle = "#ffffff";
    [
      [x1 * w, y1 * h],
      [x2 * w, y2 * h]
    ].forEach(([px, py]) => {
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  ctx.restore();
}

// ============================================================
// 4. TOUCH / POINTER LINE DRAWING ON CANVAS
// ============================================================
function getNormCoords(e, canvas) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
  return { x, y };
}

function wireCanvasDrawing() {
  const { canvas } = getEls();
  if (!canvas || canvas.dataset.drawWired) return;
  canvas.dataset.drawWired = "1";

  canvas.addEventListener("pointerdown", (e) => {
    if (!camState.enabled) return;
    canvas.setPointerCapture(e.pointerId);
    const pt = getNormCoords(e, canvas);
    camState.isDrawing = true;
    camState.drawnLine = { x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y };
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!camState.isDrawing || !camState.drawnLine) return;
    const pt = getNormCoords(e, canvas);
    camState.drawnLine.x2 = pt.x;
    camState.drawnLine.y2 = pt.y;
  });

  const endDraw = () => {
    camState.isDrawing = false;
  };
  canvas.addEventListener("pointerup", endDraw);
  canvas.addEventListener("pointercancel", endDraw);
}

// ============================================================
// 5. PUBLIC API FOR APP.JS
// ============================================================
export const liftCam = {
  init({ showToast }) {
    camState.showToast = showToast || (() => {});
    wireCanvasDrawing();

    const { flipBtn, skelBtn, clearLineBtn, playPauseBtn, saveBtn } = getEls();

    flipBtn?.addEventListener("click", () => {
      camState.facingMode = camState.facingMode === "environment" ? "user" : "environment";
      if (camState.enabled && camState.mode !== "recording") {
        startLivePreview();
      }
    });

    skelBtn?.addEventListener("click", () => {
      if (!camState.aiReady) {
        ensurePoseAI();
        return;
      }
      camState.showSkeleton = !camState.showSkeleton;
      updateSkeletonBtnUI();
    });

    clearLineBtn?.addEventListener("click", () => {
      camState.drawnLine = null;
    });

    playPauseBtn?.addEventListener("click", () => {
      const { video } = getEls();
      if (!video || camState.mode !== "replay") return;
      if (video.paused) {
        video.play().catch(() => {});
        playPauseBtn.textContent = "Pause";
      } else {
        video.pause();
        playPauseBtn.textContent = "Play";
      }
    });

    document.querySelectorAll("[data-cam-speed]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-cam-speed]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        camState.replaySpeed = parseFloat(btn.dataset.camSpeed);
        const { video, badge } = getEls();
        if (camState.mode === "replay" && video) {
          try {
            video.playbackRate = camState.replaySpeed;
          } catch {
            // Ignore
          }
          if (badge) badge.textContent = `REPLAY • ${camState.replaySpeed}x (Drag to draw line)`;
        }
      });
    });

    saveBtn?.addEventListener("click", () => {
      if (!camState.recordedBlob) return;
      const ext = camState.recordedBlob.type.includes("mp4") ? "mp4" : "webm";
      const url = URL.createObjectURL(camState.recordedBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `lift-set-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      camState.showToast("Video saved to device!");
    });

    window.addEventListener("resize", resizeOverlay);
  },

  isEnabled() {
    return camState.enabled;
  },

  async enable() {
    return startLivePreview();
  },

  disable() {
    this.stopRecording(false);
    stopStreamOnly();
    clearReplayOnly();
    camState.enabled = false;
    camState.mode = "idle";
    camState.drawnLine = null;
    if (camState.rafId) {
      cancelAnimationFrame(camState.rafId);
      camState.rafId = null;
    }
    const { wrap, video } = getEls();
    if (video) video.srcObject = null;
    if (wrap) wrap.classList.add("hidden");
  },

  async prepareLiveForNextSet() {
    if (!camState.enabled) return;
    if (camState.mode !== "live") {
      await startLivePreview();
    }
  },

  startRecording() {
    if (!camState.enabled || !camState.stream || camState.mode === "recording") return;
    if (typeof MediaRecorder === "undefined") {
      camState.showToast("Video recording not supported in this browser.");
      return;
    }

    const mimeCandidates = [
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm",
      "video/mp4"
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";

    try {
      camState.chunks = [];
      const rec = mimeType
        ? new MediaRecorder(camState.stream, { mimeType, videoBitsPerSecond: 3500000 })
        : new MediaRecorder(camState.stream);

      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) camState.chunks.push(e.data);
      };

      rec.onstop = () => {
        const blobType = mimeType || "video/webm";
        const blob = new Blob(camState.chunks, { type: blobType });
        camState.chunks = [];
        if (blob.size > 0 && camState.enabled) {
          enterReplay(blob);
        }
      };

      camState.mediaRecorder = rec;
      camState.mode = "recording";
      rec.start(100);

      const { badge } = getEls();
      if (badge) {
        badge.textContent = "● REC";
        badge.className = "player-cam-badge rec";
      }
    } catch (err) {
      console.warn("MediaRecorder start failed:", err);
    }
  },

  stopRecording(shouldReplay = true) {
    if (camState.mediaRecorder && camState.mediaRecorder.state !== "inactive") {
      if (!shouldReplay) {
        camState.mediaRecorder.onstop = null;
      }
      try {
        camState.mediaRecorder.stop();
      } catch {
        // Ignore
      }
    }
    camState.mediaRecorder = null;
  }
};
