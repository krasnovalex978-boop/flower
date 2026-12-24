import { clamp, lerp } from './math.js';

// Exact 1:1 synced lyrics & per-word onset timestamps (seconds) for assets/lovesong.mp3
// Adele — Lovesong (The Cure cover), chorus excerpt (00:00 – 00:34.06)
export const SONG_DURATION = 34.06;

export const LOVESONG_LYRICS = [
  {
    time: 2.05,
    duration: 3.95,
    text: 'HOWEVER FAR AWAY',
    ru: '(как бы далеко я ни был)',
    wordTimes: [2.05, 3.05, 3.85],
    shiftX: 0.04,
    tilt: -1.6,
    tuck: 0.28,
  },
  {
    time: 6.60,
    duration: 3.25,
    text: 'I WILL ALWAYS LOVE YOU',
    ru: '(я всегда буду любить тебя)',
    wordTimes: [6.60, 7.08, 7.50, 8.55, 9.15],
    shiftX: 0.22,
    tilt: 1.1,
    tuck: 0.46,
  },
  {
    time: 10.70,
    duration: 3.65,
    text: 'HOWEVER LONG I STAY',
    ru: '(сколько бы я ни оставался)',
    wordTimes: [10.70, 11.75, 12.55, 13.05],
    shiftX: 0.00,
    tilt: -1.2,
    tuck: 0.24,
  },
  {
    time: 14.85,
    duration: 3.15,
    text: 'I WILL ALWAYS LOVE YOU',
    ru: '(я всегда буду любить тебя)',
    wordTimes: [14.85, 15.32, 15.78, 16.80, 17.35],
    shiftX: 0.26,
    tilt: 1.4,
    tuck: 0.50,
  },
  {
    time: 18.90,
    duration: 3.55,
    text: 'WHATEVER WORDS I SAY',
    ru: '(какие бы слова я ни сказал)',
    wordTimes: [18.90, 20.15, 20.85, 21.20],
    shiftX: 0.06,
    tilt: -1.8,
    tuck: 0.30,
  },
  {
    time: 23.00,
    duration: 3.15,
    text: 'I WILL ALWAYS LOVE YOU',
    ru: '(я всегда буду любить тебя)',
    wordTimes: [23.00, 23.52, 24.05, 25.00, 25.55],
    shiftX: 0.20,
    tilt: 0.9,
    tuck: 0.44,
  },
  {
    time: 27.15,
    duration: 5.05,
    text: 'I WILL ALWAYS LOVE YOU',
    ru: '(я всегда буду любить тебя)',
    wordTimes: [27.15, 27.65, 28.10, 29.05, 30.65],
    shiftX: 0.12,
    tilt: -0.9,
    tuck: 0.40,
  },
];

export class LivingLyricsController {
  constructor(container) {
    this.container = container;
    this.audioEl = null;
    this.audioOffset = 0;
    this.audioSynced = false;

    this.lines = LOVESONG_LYRICS.map((item, idx) => {
      const el = document.createElement('div');
      el.className = 'lyric-line';

      const enEl = document.createElement('div');
      enEl.className = 'lyric-en';

      const parts = item.text.split(' ');
      const words = parts.map((wordText, wi) => {
        const span = document.createElement('span');
        span.className = 'lyric-word';
        span.textContent = wordText;
        enEl.appendChild(span);
        if (wi < parts.length - 1) {
          enEl.appendChild(document.createTextNode(' '));
        }
        return span;
      });
      el.appendChild(enEl);

      if (item.ru) {
        const ruEl = document.createElement('div');
        ruEl.className = 'lyric-ru';
        ruEl.textContent = item.ru;
        el.appendChild(ruEl);
      }

      this.container.appendChild(el);
      return {
        ...item,
        idx,
        el,
        words,
        phase: idx * 1.37 + 0.4,
      };
    });

    this.smoothScrollIdx = -0.35;
    this.lastActiveIdx = -1;
    this.measure();
  }

  attachAudio(audioEl, offsetSeconds = 0) {
    this.audioEl = audioEl;
    this.audioOffset = offsetSeconds;
  }

  measure() {
    this.vw = window.innerWidth;
    this.vh = window.innerHeight;
    this.isPortrait = this.vw <= 680 || this.vw < this.vh;
    this.isMobile = this.isPortrait;
    if (this.isPortrait) {
      // Portrait iPhone: lyrical spotlight cleanly in the upper third above the centered bouquet
      this.lineStep = clamp(this.vh * 0.106, 68, 94);
      this.anchorY = clamp(this.vh * 0.165, 82, 150);
      this.maxShiftPx = this.vw * 0.018;
    } else {
      this.lineStep = clamp(this.vh * 0.175, 118, 174);
      this.anchorY = this.vh * 0.45;
      this.maxShiftPx = Math.min(96, this.vw * 0.075);
    }
  }

  reset() {
    this.smoothScrollIdx = -0.45;
    this.lastActiveIdx = -1;
  }

  hideAll() {
    for (let i = 0; i < this.lines.length; i++) {
      this.lines[i].el.style.opacity = '0';
      this.lines[i].el.style.visibility = 'hidden';
    }
  }

  getSongTime(elapsed) {
    if (this.audioEl && Number.isFinite(this.audioEl.currentTime)) {
      if (!this.audioEl.paused || this.audioSynced) {
        if (!this.audioEl.paused && this.audioEl.currentTime > 0) {
          this.audioSynced = true;
        }
        return Math.max(0, this.audioEl.currentTime - this.audioOffset);
      }
    }
    return elapsed % SONG_DURATION;
  }

  update(elapsed, dt, camera) {
    const songT = this.getSongTime(elapsed);

    // Find current active lyric index (first line starts at 2.05s)
    let activeIdx = -1;
    for (let i = 0; i < this.lines.length; i++) {
      if (songT >= this.lines[i].time) {
        activeIdx = i;
      } else {
        break;
      }
    }

    // Smooth Spotify-like spring scroll toward active line
    const targetScroll = activeIdx < 0 ? 0 : activeIdx;
    const scrollBlend = 1 - Math.exp(-dt * 4.6);
    this.smoothScrollIdx = lerp(this.smoothScrollIdx, targetScroll, scrollBlend);

    // Gentle fade-in of the entire lyric field during the opening guitar intro
    const introFade = clamp((elapsed - 0.35) / 1.15, 0, 1);

    // Subtle 3D camera parallax so lyrics & 3D flowers feel woven into the same space
    const camParX = Math.sin(camera.yaw) * (this.isMobile ? -10 : -18);
    const camParY = (camera.pitch - 0.12) * (this.isMobile ? 16 : 26);
    // Slightly pull lyrics gently outward during extreme close-up so active words remain readable
    const closeFactor = clamp((3.6 - camera.dist) / 1.4, 0, 1);
    const closeNudgeX = -closeFactor * (this.isMobile ? 10 : 18);

    for (let i = 0; i < this.lines.length; i++) {
      const line = this.lines[i];
      const rel = i - this.smoothScrollIdx; // 0 = centered active line, <0 past, >0 upcoming
      const absRel = Math.abs(rel);

      // Cull far-offscreen lines for crisp mobile performance
      if (absRel > 4.2) {
        line.el.style.opacity = '0';
        line.el.style.visibility = 'hidden';
        continue;
      }

      line.el.style.visibility = 'visible';

      // Organic non-linear vertical rhythm + gentle living silk-in-breeze float
      const floatY = Math.sin(elapsed * 0.85 + line.phase) * (this.isPortrait ? 2.6 : 5.5);
      const floatX = Math.cos(elapsed * 0.62 + line.phase * 1.3) * (this.isPortrait ? 2.2 : 5.0);
      const floatRot = Math.sin(elapsed * 0.54 + line.phase * 0.9) * (this.isPortrait ? 0.25 : 0.45);

      let x;
      if (this.isPortrait) {
        // Centered poetic stack above the bouquet on iPhone — never clipped by screen edges
        x = (line.shiftX - 0.12) * this.maxShiftPx + floatX + camParX * 0.35;
      } else {
        // Subtle S-curve hugging the bouquet silhouette on wide screens
        const curveTuck = Math.sin(clamp(rel * 0.72, -1.5, 1.5)) * 18;
        const upperTuck = rel < 0 ? Math.min(20, -rel * 13) : 0;
        x =
          line.shiftX * this.maxShiftPx +
          curveTuck +
          upperTuck +
          floatX +
          camParX * (0.55 + line.tuck * 0.65) +
          closeNudgeX;
      }

      const y = this.anchorY + rel * this.lineStep + floatY + camParY * (this.isPortrait ? 0.45 : 1.0);

      // Active line scales up slightly & straightens subtly for crisp readability
      const focusWeight = Math.exp(-rel * rel * 1.85);
      const scale = lerp(this.isPortrait ? 0.82 : 0.84, this.isPortrait ? 1.02 : 1.04, focusWeight);
      const rot = (this.isPortrait ? line.tilt * 0.28 : line.tilt) * lerp(1.0, 0.35, focusWeight) + floatRot;

      // Spotify-inspired contrast curve: radiant active line, soft ghostly upcoming & past lines
      let opacity;
      if (activeIdx < 0) {
        // Pre-chorus guitar intro (0.00s – 2.05s): softly preview opening lines
        opacity = Math.max(0, 0.38 - absRel * (this.isPortrait ? 0.16 : 0.12));
      } else if (i === activeIdx) {
        opacity = 0.99;
      } else if (rel > 0) {
        // Upcoming lines softly visible below
        opacity = clamp(0.32 * Math.exp(-rel * (this.isPortrait ? 0.68 : 0.52)), 0, 0.32);
      } else {
        // Past lines gently dissolving upward
        opacity = clamp(0.26 * Math.exp(rel * (this.isPortrait ? 0.95 : 0.72)), 0, 0.26);
      }

      opacity *= introFade;

      const blur = i === activeIdx ? 0 : clamp((absRel - 0.35) * (rel < 0 ? 1.15 : 0.65), 0, 2.8);

      line.el.style.opacity = opacity.toFixed(3);
      line.el.style.filter = blur > 0.1 ? `blur(${blur.toFixed(2)}px)` : 'none';
      line.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
      line.el.classList.toggle('active', i === activeIdx);

      // Exact per-word kinetic glow sweep locked to Adele's vocal timing
      const wordCount = line.words.length;
      const lineEnd = line.time + line.duration;
      if (i === activeIdx) {
        for (let wi = 0; wi < wordCount; wi++) {
          const wStart = line.wordTimes
            ? line.wordTimes[wi]
            : line.time + (wi / wordCount) * line.duration;
          const nextStart =
            line.wordTimes && wi + 1 < wordCount ? line.wordTimes[wi + 1] : lineEnd;
          const wDur = clamp((nextStart - wStart) * 0.72, 0.18, 0.48);
          const wProg = clamp((songT - wStart) / wDur, 0, 1);
          const wOpacity = 0.36 + 0.64 * wProg;
          const wLift = -2.4 * wProg;
          line.words[wi].style.opacity = wOpacity.toFixed(3);
          line.words[wi].style.transform = `translate3d(0, ${wLift.toFixed(1)}px, 0)`;
        }
      } else if (i < activeIdx) {
        for (let wi = 0; wi < wordCount; wi++) {
          line.words[wi].style.opacity = '1';
          line.words[wi].style.transform = 'translate3d(0, 0, 0)';
        }
      } else {
        for (let wi = 0; wi < wordCount; wi++) {
          line.words[wi].style.opacity = '0.86';
          line.words[wi].style.transform = 'translate3d(0, 0, 0)';
        }
      }
    }

    this.lastActiveIdx = activeIdx;
  }
}
