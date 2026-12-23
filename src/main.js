import { TAU, clamp, lerp, smoothstep } from './math.js';
import { createBouquetScene, createButterflyTemplate } from './bouquet.js';
import { PixelBouquetRenderer } from './renderer.js';
import { LivingLyricsController } from './lyrics.js';

const canvas = document.getElementById('canvas');
const lyricsLayer = document.getElementById('lyricsLayer');
const entryOverlay = document.getElementById('entryOverlay');
const btnSound = document.getElementById('btnSound');
const btnReplay = document.getElementById('btnReplay');
const bgMusic = document.getElementById('bgMusic');

// Build procedural 3D bouquet, butterfly, and living Spotify-style lyrics controller
const scene = createBouquetScene();
const butterflyTemplate = createButterflyTemplate();
const renderer = new PixelBouquetRenderer(canvas, scene, butterflyTemplate);
const lyrics = new LivingLyricsController(lyricsLayer);
lyrics.attachAudio(bgMusic, 0);
lyrics.hideAll();

// Duration of the full opening choreography (assembly -> showcase -> close-up -> full turn -> free orbit)
const INTRO_DURATION = 16.2;

const camera = {
  yaw: -0.34,
  pitch: 0.08,
  dist: 5.38,
  targetX: 0,
  targetY: -0.04,
  targetZ: 0,
};

const userCam = {
  yaw: 0,
  pitch: 0.12,
  dist: 5.25,
  targetY: -0.04,
  targetYaw: 0,
  targetPitch: 0.12,
  targetDist: 5.25,
  targetFocusY: -0.04,
};

let experienceStarted = false;
let introActive = true;
let elapsed = 0;
let idleClock = 0;
let lastTs = performance.now();
let userMuted = false;

function updateSoundButtonUI() {
  const isMuted = userMuted || bgMusic.muted || bgMusic.paused;
  btnSound.classList.toggle('muted', isMuted);
  btnSound.setAttribute('aria-pressed', String(!isMuted));
}

// Synchronous audio starter required by iOS Safari autoplay policy
function startAudioFromGesture(restart = false) {
  if (restart) {
    try {
      if (bgMusic.readyState >= 1 && bgMusic.currentTime > 0.05) {
        bgMusic.currentTime = 0;
      }
    } catch {
      // Ignore InvalidStateError on iOS Safari before metadata is ready
    }
  }
  try {
    bgMusic.muted = userMuted;
    const playPromise = bgMusic.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          updateSoundButtonUI();
        })
        .catch(() => {
          updateSoundButtonUI();
        });
    }
  } catch {
    updateSoundButtonUI();
  }
}

// Belt-and-suspenders loop guard for iOS in-app browsers
bgMusic.addEventListener('ended', () => {
  if (!userMuted && experienceStarted) {
    try {
      bgMusic.currentTime = 0;
      bgMusic.play().catch(() => {});
    } catch {
      // ignore
    }
  }
});

function startExperience() {
  if (experienceStarted) return;
  experienceStarted = true;
  elapsed = 0;
  introActive = true;
  userMuted = false;

  // Must invoke play() synchronously inside the user tap gesture for iPhone Safari
  startAudioFromGesture(true);

  entryOverlay.classList.add('hidden');
  btnSound.classList.add('ready');
  lyrics.reset();

  const start = evalIntroCamera(0);
  camera.yaw = start.yaw;
  camera.pitch = start.pitch;
  camera.dist = start.dist;
  camera.targetY = start.targetY;
  updateSoundButtonUI();
}

entryOverlay.addEventListener('click', startExperience);
entryOverlay.addEventListener('keydown', (e) => {
  if (e.code === 'Enter' || e.code === 'Space') {
    e.preventDefault();
    startExperience();
  }
});

btnSound.addEventListener('click', () => {
  if (!experienceStarted) {
    startExperience();
    return;
  }
  if (bgMusic.paused) {
    userMuted = false;
    startAudioFromGesture(false);
  } else {
    userMuted = !userMuted;
    bgMusic.muted = userMuted;
  }
  updateSoundButtonUI();
});

bgMusic.addEventListener('play', updateSoundButtonUI);
bgMusic.addEventListener('pause', updateSoundButtonUI);

// Pause cleanly when the iPhone screen locks or user switches tabs; restore on return
document.addEventListener('visibilitychange', () => {
  if (!experienceStarted) return;
  if (document.hidden) {
    if (!bgMusic.paused) {
      bgMusic.pause();
    }
  } else {
    lastTs = performance.now();
    if (!userMuted) {
      startAudioFromGesture(false);
    }
  }
});

// ============================================================
// Exact Opening Choreography -> Finishes Full Turn -> Free Spin
// ============================================================
function evalIntroCamera(t) {
  // Phase 1 (0.0 -> 2.9s): Swirling nebula particle cloud gathering from bottom up
  if (t < 2.9) {
    const k = t / 2.9;
    return {
      yaw: -0.34 + 0.24 * k,
      pitch: 0.08 + 0.04 * smoothstep(0.0, 1.0, k),
      dist: 5.38 - 0.16 * smoothstep(0.2, 1.0, k),
      targetY: -0.04,
    };
  }

  // Phase 2 (2.9 -> 5.1s): Full bouquet showcase while blue butterfly glides across
  if (t < 5.1) {
    const k = (t - 2.9) / 2.2;
    return {
      yaw: -0.10 + 0.22 * k,
      pitch: 0.12 + 0.02 * k,
      dist: 5.22 - 0.18 * smoothstep(0.0, 1.0, k),
      targetY: -0.04 + 0.04 * k,
    };
  }

  // Phase 3 (5.1 -> 7.9s): Smooth zoom-in glide onto the lilies & crimson/champagne roses
  if (t < 7.9) {
    const k = smoothstep(0.0, 1.0, (t - 5.1) / 2.8);
    return {
      yaw: 0.12 - 0.20 * k,
      pitch: lerp(0.14, 0.13, k),
      dist: lerp(5.04, 2.38, k),
      targetY: lerp(0.0, 0.56, k),
    };
  }

  // Phase 4 (7.9 -> 11.1s): Intimate close-up sway across speckled lilies & spiral roses
  if (t < 11.1) {
    const k = (t - 7.9) / 3.2;
    return {
      yaw: -0.08 + 0.30 * Math.sin(k * Math.PI),
      pitch: 0.13 - 0.03 * Math.sin(k * Math.PI),
      dist: 2.38 - 0.12 * Math.sin(k * Math.PI),
      targetY: 0.56 + 0.04 * Math.sin(k * Math.PI),
    };
  }

  // Phase 5 (11.1 -> 16.2s): Graceful pull-back + full 360° scenic turn back to hero front, then stop!
  const k = clamp((t - 11.1) / (INTRO_DURATION - 11.1), 0, 1);
  const pullK = smoothstep(0.0, 0.55, k);
  const turnK = smoothstep(0.0, 1.0, k);
  return {
    yaw: -0.08 + TAU * turnK,
    pitch: lerp(0.13, 0.12, pullK),
    dist: lerp(2.38, 5.25, pullK),
    targetY: lerp(0.56, -0.04, pullK),
  };
}

function enterInteractiveMode() {
  if (!introActive) return;
  introActive = false;
  btnReplay.classList.add('ready');
  userCam.yaw = userCam.targetYaw = camera.yaw;
  userCam.pitch = userCam.targetPitch = camera.pitch;
  userCam.dist = userCam.targetDist = camera.dist;
  userCam.targetY = userCam.targetFocusY = camera.targetY;
}

// ============================================================
// Touch & Mouse 360° Orbit + Pinch / Wheel Zoom
// ============================================================
const activePointers = new Map();
let lastPinchDist = 0;

canvas.addEventListener('pointerdown', (e) => {
  if (!experienceStarted) return;
  // If iOS Safari paused audio on tab switch / lock screen, gently resume on next touch
  if (!userMuted && bgMusic.paused) {
    startAudioFromGesture(false);
  }
  canvas.setPointerCapture(e.pointerId);
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (activePointers.size === 2) {
    const pts = [...activePointers.values()];
    lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }
});

// Prevent iOS Safari native page pinch-zoom so 2-finger pinch zooms the 3D bouquet smoothly
for (const evtName of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(evtName, (e) => e.preventDefault(), { passive: false });
}

canvas.addEventListener('pointermove', (e) => {
  if (!experienceStarted || !activePointers.has(e.pointerId)) return;
  const prev = activePointers.get(e.pointerId);
  const dx = e.clientX - prev.x;
  const dy = e.clientY - prev.y;
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (introActive) {
    if (elapsed < 2.8) return;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
      enterInteractiveMode();
    } else {
      return;
    }
  }

  if (activePointers.size === 1) {
    userCam.targetYaw -= dx * 0.009;
    userCam.targetPitch = clamp(userCam.targetPitch + dy * 0.0068, -0.58, 0.95);
  } else if (activePointers.size === 2) {
    const pts = [...activePointers.values()];
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (lastPinchDist > 0) {
      const delta = (lastPinchDist - dist) * 0.016;
      userCam.targetDist = clamp(userCam.targetDist + delta, 1.9, 7.2);
      const zoomK = clamp((5.2 - userCam.targetDist) / 2.8, 0, 1);
      userCam.targetFocusY = lerp(-0.04, 0.54, zoomK);
    }
    lastPinchDist = dist;
  }
});

function releasePointer(e) {
  activePointers.delete(e.pointerId);
  if (activePointers.size < 2) lastPinchDist = 0;
}
canvas.addEventListener('pointerup', releasePointer);
canvas.addEventListener('pointercancel', releasePointer);

canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    if (!experienceStarted || (introActive && elapsed < 2.8)) return;
    enterInteractiveMode();
    userCam.targetDist = clamp(userCam.targetDist + e.deltaY * 0.0035, 1.9, 7.2);
    const zoomK = clamp((5.2 - userCam.targetDist) / 2.8, 0, 1);
    userCam.targetFocusY = lerp(-0.04, 0.54, zoomK);
  },
  { passive: false }
);

// Replay intro animation + audio + lyrics from the exact beginning
function replay() {
  if (!experienceStarted) {
    startExperience();
    return;
  }
  elapsed = 0;
  introActive = true;
  btnReplay.classList.remove('ready');
  lyrics.reset();
  startAudioFromGesture(true);

  const start = evalIntroCamera(0);
  camera.yaw = start.yaw;
  camera.pitch = start.pitch;
  camera.dist = start.dist;
  camera.targetY = start.targetY;
}

btnReplay.addEventListener('click', replay);
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyR') replay();
});

function handleViewportResize() {
  renderer.resize();
  lyrics.measure();
}

window.addEventListener('resize', handleViewportResize);
window.addEventListener('orientationchange', () => {
  setTimeout(handleViewportResize, 120);
});
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', handleViewportResize);
}

// ============================================================
// Main Animation Loop
// ============================================================
function frame(now) {
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;

  if (!experienceStarted) {
    // Gentle floating stardust nebula behind the tap-to-open screen
    idleClock += dt;
    camera.yaw = -0.34 + Math.sin(idleClock * 0.25) * 0.16;
    camera.pitch = 0.08 + Math.cos(idleClock * 0.2) * 0.03;
    camera.dist = 5.42;
    camera.targetY = -0.04;
    renderer.render(0.08 + Math.sin(idleClock * 0.6) * 0.04, camera);
    requestAnimationFrame(frame);
    return;
  }

  elapsed += dt;

  if (introActive) {
    const target = evalIntroCamera(elapsed);
    camera.yaw = target.yaw;
    camera.pitch = target.pitch;
    camera.dist = target.dist;
    camera.targetY = target.targetY;

    if (elapsed >= INTRO_DURATION) {
      enterInteractiveMode();
    }
  } else {
    const damp = 1 - Math.exp(-dt * 9.5);
    userCam.yaw = lerp(userCam.yaw, userCam.targetYaw, damp);
    userCam.pitch = lerp(userCam.pitch, userCam.targetPitch, damp);
    userCam.dist = lerp(userCam.dist, userCam.targetDist, damp);
    userCam.targetY = lerp(userCam.targetY, userCam.targetFocusY, damp);

    camera.yaw = userCam.yaw;
    camera.pitch = userCam.pitch;
    camera.dist = userCam.dist;
    camera.targetY = userCam.targetY;
  }

  renderer.render(elapsed, camera);
  lyrics.update(elapsed, dt, camera);

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
