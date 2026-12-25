import {
  TAU,
  clamp,
  lerp,
  smoothstep,
  createRng,
  noise2D,
  fbm2D,
  normalize3,
  flowerFrame,
  toWorld,
  dirToWorld,
  rgb,
  mixColor,
} from './math.js';

const WHITE = rgb(252, 250, 255);
const GOLD_HEART = rgb(246, 198, 72);
const GOLD_DEEP = rgb(198, 128, 28);

class CloudBuilder {
  constructor(rng) {
    this.rng = rng;
    this.tx = [];
    this.ty = [];
    this.tz = [];
    this.nx = [];
    this.ny = [];
    this.nz = [];
    this.r = [];
    this.g = [];
    this.b = [];
    this.ao = [];
  }

  add(pos, normal, color, ao = 1.0, jitter = 0.0, grainAmp = 0.11) {
    const rng = this.rng;
    const jx = jitter > 0 ? (rng() - 0.5) * jitter : 0;
    const jy = jitter > 0 ? (rng() - 0.5) * jitter : 0;
    const jz = jitter > 0 ? (rng() - 0.5) * jitter : 0;

    const grain = 1.0 - grainAmp * 0.5 + rng() * grainAmp;
    this.tx.push(pos[0] + jx);
    this.ty.push(pos[1] + jy);
    this.tz.push(pos[2] + jz);
    this.nx.push(normal[0]);
    this.ny.push(normal[1]);
    this.nz.push(normal[2]);
    this.r.push(clamp(Math.round(color[0] * grain), 0, 255));
    this.g.push(clamp(Math.round(color[1] * grain), 0, 255));
    this.b.push(clamp(Math.round(color[2] * grain), 0, 255));
    this.ao.push(ao);
  }

  build() {
    const count = this.tx.length;
    const rng = this.rng;

    const tx = new Float32Array(this.tx);
    const ty = new Float32Array(this.ty);
    const tz = new Float32Array(this.tz);
    const nx = new Float32Array(this.nx);
    const ny = new Float32Array(this.ny);
    const nz = new Float32Array(this.nz);
    const r = new Uint8Array(this.r);
    const g = new Uint8Array(this.g);
    const b = new Uint8Array(this.b);
    const ao = new Float32Array(this.ao);

    const sx = new Float32Array(count);
    const sy = new Float32Array(count);
    const sz = new Float32Array(count);
    const swirl = new Float32Array(count);
    const tStart = new Float32Array(count);
    const dur = new Float32Array(count);

    let yMin = Infinity;
    let yMax = -Infinity;
    for (let i = 0; i < count; i++) {
      if (ty[i] < yMin) yMin = ty[i];
      if (ty[i] > yMax) yMax = ty[i];
    }
    const ySpan = yMax - yMin || 1;

    for (let i = 0; i < count; i++) {
      const h = clamp((ty[i] - yMin) / ySpan, 0, 1);

      const spreadXZ = 0.46 + Math.pow(h, 1.35) * 3.15;
      const spreadY = 0.24 + Math.pow(h, 1.10) * 1.15;

      const angle = rng() * TAU;
      const rad = Math.pow(rng(), 0.64) * spreadXZ;
      const lift = (rng() - 0.30) * spreadY + h * 0.42;

      sx[i] = tx[i] * (1.06 + h * 0.56) + Math.cos(angle) * rad;
      sy[i] = ty[i] + lift;
      sz[i] = tz[i] * (1.06 + h * 0.56) + Math.sin(angle) * rad;

      swirl[i] = (0.85 + rng() * 1.45) * (0.30 + h * 0.96);

      tStart[i] = Math.pow(h, 1.04) * 0.92 + rng() * 0.26;
      dur[i] = 1.00 + h * 0.44 + rng() * 0.28;
    }

    return { count, tx, ty, tz, nx, ny, nz, r, g, b, ao, sx, sy, sz, swirl, tStart, dur };
  }
}

// ============================================================
// Sculpted Cup-Shaped Tulip (6 Overlapping Velvety Petals)
// ============================================================
function buildTulip(builder, stemStart, center, axis, size, spin, baseCol, midCol, tipCol, rng) {
  // Slender curved sage-green stem
  const stemDark = rgb(44, 82, 62);
  const stemLight = rgb(88, 134, 108);
  const stemSteps = 22;
  for (let i = 0; i < stemSteps; i++) {
    const t = i / (stemSteps - 1);
    const sx = lerp(stemStart[0], center[0], t) + Math.sin(t * Math.PI) * 0.03 * Math.sign(center[0] || 1);
    const sy = lerp(stemStart[1], center[1], t);
    const sz = lerp(stemStart[2], center[2], t) + Math.sin(t * Math.PI) * 0.02;
    const n = normalize3([sx - stemStart[0], 0.3, sz - stemStart[2] + 0.5]);
    builder.add([sx, sy, sz], n, mixColor(stemDark, stemLight, t), 0.72 + 0.26 * t, 0.010, 0.08);
    if (i % 2 === 0) {
      builder.add([sx + 0.012, sy, sz], n, stemDark, 0.65 + 0.25 * t, 0.008, 0.08);
    }
  }

  const frame = flowerFrame(axis, spin);
  const nu = 36;
  const nv = 18;

  for (let k = 0; k < 6; k++) {
    const isOuter = k % 2 === 0;
    const a = (k * TAU) / 6 + (rng() - 0.5) * 0.05;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const rScale = isOuter ? 1.0 : 0.88;
    const flare = isOuter ? 0.14 : 0.04;

    for (let iu = 0; iu < nu; iu++) {
      const u = lerp(0.02, 1.0, iu / (nu - 1));
      // Classic goblet tulip curve: swells wide in the middle, gently cups inward at the rim
      const cupR = size * rScale * (0.11 + 0.44 * Math.sin(Math.pow(u, 0.74) * Math.PI * 0.88) + flare * Math.pow(u, 2.2));
      const petalH = size * (0.98 * u - 0.08 * u * u);
      const halfSpan = (0.58 + 0.12 * Math.sin(u * Math.PI)) * Math.sin(Math.PI * Math.pow(u, 0.56));

      for (let iv = 0; iv < nv; iv++) {
        const v = lerp(-1, 1, iv / (nv - 1));
        const ang = a + v * halfSpan;
        const rr = cupR * (1 - 0.06 * v * v);
        const lx = Math.cos(ang) * rr;
        const ly = Math.sin(ang) * rr;
        const lz = petalH - 0.04 * size * v * v * (1 - u * 0.5);

        const pos = toWorld(frame, lx, ly, lz, center);
        const normal = dirToWorld(frame, Math.cos(ang) * 0.88, Math.sin(ang) * 0.88, 0.46 * (1 - 0.4 * u));

        // Rich jewel-like gradient from deep base -> velvety body -> luminous feathered edge
        let col = mixColor(baseCol, midCol, smoothstep(0.05, 0.55, u));
        col = mixColor(col, tipCol, smoothstep(0.55, 1.0, u) * (0.62 + 0.38 * Math.abs(v)));
        // Subtle silk vertical striations along tulip petals
        const rib = 0.06 * Math.sin(v * 14.0);
        if (rib > 0) col = mixColor(col, WHITE, rib);

        const ao = (0.58 + 0.48 * Math.pow(u, 0.6)) * (isOuter ? 1.02 : 0.90);
        builder.add(pos, normal, col, ao, size * 0.005, 0.08);
      }
    }
  }

  // Soft glowing golden stamen heart nestled inside the tulip cup
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU;
    const r = size * 0.14 * (0.4 + 0.6 * rng());
    const pos = toWorld(frame, Math.cos(a) * r, Math.sin(a) * r, size * (0.28 + 0.16 * rng()), center);
    builder.add(pos, dirToWorld(frame, 0, 0, 1), mixColor(GOLD_DEEP, GOLD_HEART, rng()), 1.12, size * 0.008, 0.08);
  }
}

// ============================================================
// Lush Peony / Garden Ranunculus Focal Bloom
// ============================================================
function buildPeony(builder, center, axis, size, coreTint, midTint, outerTint, rng) {
  const frame = flowerFrame(axis, rng() * TAU);
  const layers = 11;

  // Solid deep cushion so the peony never has see-through gaps
  for (let iu = 0; iu < 10; iu++) {
    const phi = lerp(-0.35, Math.PI * 0.48, iu / 9);
    for (let iv = 0; iv < 22; iv++) {
      const th = (iv / 22) * TAU;
      const rc = size * 0.66;
      const pos = toWorld(frame, Math.cos(phi) * Math.cos(th) * rc, Math.cos(phi) * Math.sin(th) * rc, Math.sin(phi) * rc * 0.62, center);
      builder.add(pos, dirToWorld(frame, Math.cos(phi) * Math.cos(th), Math.cos(phi) * Math.sin(th), Math.sin(phi) + 0.3), coreTint, 0.56, size * 0.005, 0.08);
    }
  }

  // Fluffy overlapping ruffled petals in Fibonacci spiral
  for (let l = 0; l < layers; l++) {
    const q = l / (layers - 1);
    const numPetals = Math.round(5 + q * 7);
    const phase = l * 2.39996;
    const tilt = lerp(0.18, 1.05, Math.pow(q, 0.85));
    const pLen = size * lerp(0.32, 0.94, Math.pow(q, 0.72));
    const pWid = pLen * 0.78;

    for (let p = 0; p < numPetals; p++) {
      const a = phase + (p / numPetals) * TAU + (rng() - 0.5) * 0.14;
      const ca = Math.cos(a);
      const sa = Math.sin(a);

      for (let iu = 0; iu < 12; iu++) {
        const u = lerp(0.08, 1.0, iu / 11);
        const wEnv = Math.sin(Math.PI * Math.pow(u, 0.65));
        for (let iv = 0; iv < 9; iv++) {
          const v = lerp(-1, 1, iv / 8);
          const ruffle = 0.05 * size * Math.sin(v * 5.0 + p * 1.7 + l) * u;
          const r = u * pLen * Math.sin(tilt);
          const z = u * pLen * Math.cos(tilt) * 0.58 + (1 - q) * size * 0.24 - 0.12 * q * size * u * u + ruffle;
          const lat = v * wEnv * pWid * 0.5;
          const lx = ca * r - sa * lat;
          const ly = sa * r + ca * lat;
          const pos = toWorld(frame, lx, ly, z, center);
          const normal = dirToWorld(frame, ca * Math.sin(tilt), sa * Math.sin(tilt), Math.cos(tilt) + 0.35);

          let col = mixColor(coreTint, midTint, Math.pow(q, 0.65));
          col = mixColor(col, outerTint, smoothstep(0.45, 1.0, u) * (0.45 + 0.55 * q));
          if (u > 0.82 && Math.abs(v) < 0.7 && noise2D(a * 6, u * 14) > 0.45) {
            col = mixColor(col, WHITE, 0.38);
          }

          const ao = (0.46 + 0.58 * Math.pow(q, 0.55)) * (0.68 + 0.38 * u);
          builder.add(pos, normal, col, ao, size * 0.008, 0.09);
        }
      }
    }
  }

  // Golden luminous center button
  for (let i = 0; i < 42; i++) {
    const a = i * 2.39996;
    const r = Math.sqrt(i / 42) * size * 0.19;
    const pos = toWorld(frame, Math.cos(a) * r, Math.sin(a) * r, size * 0.32 + (1 - i / 42) * size * 0.06, center);
    builder.add(pos, dirToWorld(frame, 0, 0, 1), mixColor(GOLD_DEEP, GOLD_HEART, 0.45 + 0.55 * rng()), 1.16, size * 0.005, 0.08);
  }
}

// ============================================================
// Billowing Hydrangea Cluster (Cloud of 4-Petal Star Florets)
// ============================================================
function buildHydrangeaCluster(builder, center, radius, colDeep, colMid, colLight, floretCount, rng) {
  // Subtle dark-blue shadow core inside the cluster
  for (let i = 0; i < 240; i++) {
    const a = rng() * TAU;
    const phi = Math.acos(2 * rng() - 1);
    const r = radius * 0.72;
    const dx = Math.sin(phi) * Math.cos(a);
    const dy = Math.cos(phi);
    const dz = Math.sin(phi) * Math.sin(a);
    builder.add([center[0] + dx * r, center[1] + dy * r, center[2] + dz * r], [dx, dy, dz], colDeep, 0.48 + 0.18 * rng(), 0.015, 0.09);
  }

  for (let f = 0; f < floretCount; f++) {
    // Fibonacci sphere distribution for lush, evenly packed domed hydrangea
    const y = 1 - (f / (floretCount - 1)) * 1.45; // top 72% dome
    if (y < -0.45) continue;
    const radAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = f * 2.39996 + rng() * 0.18;
    const dx = Math.cos(theta) * radAtY;
    const dy = y;
    const dz = Math.sin(theta) * radAtY;

    const rr = radius * (0.90 + 0.18 * rng());
    const fx = center[0] + dx * rr;
    const fy = center[1] + dy * rr;
    const fz = center[2] + dz * rr;

    const axis = normalize3([dx, dy, dz]);
    const frame = flowerFrame(axis, rng() * TAU);
    const fSize = 0.088 + 0.032 * rng();
    const shadeK = clamp(0.2 + 0.8 * (dy * 0.5 + 0.5) + (rng() - 0.5) * 0.25, 0, 1);
    const baseC = mixColor(colDeep, colMid, shadeK);
    const rimC = mixColor(colMid, colLight, clamp(shadeK + 0.22, 0, 1));

    // 4 rounded hydrangea petals
    for (let p = 0; p < 4; p++) {
      const pa = (p * TAU) / 4;
      const ca = Math.cos(pa);
      const sa = Math.sin(pa);
      for (let iu = 0; iu < 6; iu++) {
        const u = lerp(0.16, 1.0, iu / 5);
        const wEnv = Math.sin(Math.PI * Math.pow(u, 0.72));
        for (let iv = 0; iv < 5; iv++) {
          const v = lerp(-1, 1, iv / 4);
          const lx = ca * u * fSize - sa * v * wEnv * fSize * 0.56;
          const ly = sa * u * fSize + ca * v * wEnv * fSize * 0.56;
          const lz = fSize * (0.18 * u - 0.12 * u * u);
          const pos = toWorld(frame, lx, ly, lz, [fx, fy, fz]);
          const col = mixColor(baseC, rimC, clamp(u * 0.75 + Math.abs(v) * 0.25, 0, 1));
          builder.add(pos, axis, col, 0.78 + 0.30 * u, 0.004, 0.09);
        }
      }
    }

    // Tiny pearly eye at the center of each hydrangea floret
    builder.add([fx, fy, fz], axis, WHITE, 1.15, 0.004, 0.05);
  }
}

// ============================================================
// Tall Airy Lavender Spikes (Iconic Vertical Crown Silhouette)
// ============================================================
function buildLavenderSpike(builder, base, tip, rng) {
  const stemCol = rgb(66, 98, 78);
  const lavDark = rgb(92, 54, 152);
  const lavMid = rgb(146, 102, 214);
  const lavLight = rgb(214, 186, 252);

  const steps = 28;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const sx = lerp(base[0], tip[0], t) + Math.sin(t * Math.PI) * 0.04 * (base[0] >= 0 ? 1 : -1);
    const sy = lerp(base[1], tip[1], t);
    const sz = lerp(base[2], tip[2], t) + Math.sin(t * Math.PI) * 0.025;
    builder.add([sx, sy, sz], [0, 0.4, 0.9], stemCol, 0.72 + 0.22 * t, 0.006, 0.08);

    // Whorls of tiny lavender buds along the upper 52% of the stalk
    if (t > 0.46 && i % 2 === 0) {
      const k = (t - 0.46) / 0.54;
      const budCount = Math.round(lerp(7, 4, k));
      const budSpread = lerp(0.058, 0.026, k);
      for (let b = 0; b < budCount; b++) {
        const a = (b / budCount) * TAU + i * 0.7;
        const bx = sx + Math.cos(a) * budSpread;
        const by = sy + (rng() - 0.4) * 0.022;
        const bz = sz + Math.sin(a) * budSpread;
        const col = mixColor(lavDark, mixColor(lavMid, lavLight, k), 0.3 + 0.7 * rng());
        const n = normalize3([Math.cos(a), 0.35, Math.sin(a)]);
        builder.add([bx, by, bz], n, col, 0.88 + 0.28 * k, 0.008, 0.09);
        builder.add([bx + Math.cos(a) * 0.015, by + 0.012, bz + Math.sin(a) * 0.015], n, mixColor(col, lavLight, 0.35), 1.0, 0.007, 0.08);
      }
    }
  }
}

// ============================================================
// Silvery Sage-Eucalyptus Foliage & Sprigs
// ============================================================
function buildEucalyptusLeaf(builder, center, axis, length, width, spin) {
  const frame = flowerFrame(axis, spin);
  const nu = 22;
  const nv = 14;

  const sageDark = rgb(36, 68, 62);
  const sageMid = rgb(88, 128, 118);
  const sageSilver = rgb(156, 188, 178);

  for (let iu = 0; iu < nu; iu++) {
    const u = lerp(0.04, 1.0, iu / (nu - 1));
    // Rounded coin-like eucalyptus silhouette
    const wEnv = Math.sin(Math.PI * Math.pow(u, 0.62));
    for (let iv = 0; iv < nv; iv++) {
      const v = lerp(-1.0, 1.0, iv / (nv - 1));
      const lx = u * length;
      const ly = v * wEnv * width * 0.56;
      const lz = length * (0.11 * Math.sin(u * Math.PI) - 0.08 * u * u) + width * 0.08 * v * v;

      const pos = toWorld(frame, lx, ly, lz, center);
      const normal = dirToWorld(frame, -0.1 * u, -0.2 * Math.sign(v), 0.96);

      const vein = Math.exp(-v * v * 24);
      let col = mixColor(sageDark, sageMid, smoothstep(0.0, 0.78, u));
      col = mixColor(col, sageSilver, vein * 0.42 + smoothstep(0.55, 1.0, u) * 0.38);

      builder.add(pos, normal, col, 0.58 + 0.46 * smoothstep(0.0, 0.58, u), 0.004, 0.08);
    }
  }
}

function buildFoliageCushion(builder, rng) {
  const darkSage = rgb(20, 44, 42);
  const midSage = rgb(44, 78, 72);
  const count = 1900;
  for (let i = 0; i < count; i++) {
    const theta = rng() * TAU;
    const phi = Math.acos(2 * rng() - 1) * 0.62;
    const rad = 0.48 + (rng() - 0.5) * 0.12;
    const x = Math.sin(phi) * Math.cos(theta) * rad;
    const y = 0.24 + Math.cos(phi) * 0.42;
    const z = Math.sin(phi) * Math.sin(theta) * rad;
    builder.add([x, y, z], normalize3([x, y - 0.1, z]), mixColor(darkSage, midSage, rng() * 0.68), 0.44 + 0.30 * rng(), 0.015, 0.10);
  }
}

// ============================================================
// Warm Champagne-Kraft Linen Florist Wrapping Cone + Skirt
// ============================================================
function buildWrapper(builder) {
  const paperLight = rgb(246, 228, 202);
  const paperMid = rgb(206, 174, 138);
  const paperDeep = rgb(138, 108, 78);

  const waistY = -1.00;
  const bottomY = -1.56;
  const topY = 0.18;

  const ny = 140;
  const nt = 196;

  for (let iy = 0; iy < ny; iy++) {
    const tyNorm = iy / (ny - 1);
    const yBase = lerp(bottomY, topY, tyNorm);

    for (let it = 0; it < nt; it++) {
      const theta = ((it + (iy & 1) * 0.5) / nt) * TAU;
      const frontFactor = Math.sin(theta);
      const rimWave =
        0.056 * Math.sin(4 * theta + 0.4) +
        0.036 * Math.cos(7 * theta - 0.5) -
        0.068 * Math.max(0, frontFactor) +
        0.13 * Math.max(0, -frontFactor);

      const y = yBase + rimWave * smoothstep(0.48, 1.0, tyNorm);

      let baseR;
      if (y < waistY) {
        const k = clamp((waistY - y) / (waistY - bottomY), 0, 1);
        baseR = 0.21 + 0.25 * Math.pow(k, 1.15);
      } else {
        const k = clamp((y - waistY) / (topY - waistY + 0.14), 0, 1);
        baseR = 0.21 + 0.74 * Math.pow(k, 0.78);
      }

      const distFromWaist = Math.abs(y - waistY);
      const pleatAmp = 0.016 + 0.048 * smoothstep(0.06, 0.85, distFromWaist);
      const pleat =
        Math.sin(6 * theta + y * 1.1) * 0.56 +
        Math.sin(12 * theta - y * 0.7) * 0.24 +
        fbm2D(Math.cos(theta) * 2.4, y * 2.2) * 0.34;

      const wrapOverlap = 0.034 * smoothstep(0.45, 1.0, Math.sin(theta - 0.45 + y * 0.45)) * smoothstep(0.2, 0.9, tyNorm);
      const r = baseR + pleat * pleatAmp + wrapOverlap;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;

      const dPleat = 6 * Math.cos(6 * theta + y * 1.1) * 0.56 * pleatAmp;
      const slopeY = y < waistY ? 0.30 : -0.35;
      const normal = normalize3([
        Math.cos(theta) + Math.sin(theta) * (dPleat / (r || 1)) * 0.5,
        slopeY,
        Math.sin(theta) - Math.cos(theta) * (dPleat / (r || 1)) * 0.5,
      ]);

      const ridge = clamp(0.5 + pleat * 0.48, 0, 1);
      const topGlow = smoothstep(0.76, 1.0, tyNorm) * 0.28;
      const speckle = noise2D(theta * 16, y * 20) * 0.10;

      let col = mixColor(paperDeep, paperMid, clamp(0.36 + ridge * 0.56 + speckle, 0, 1));
      col = mixColor(col, paperLight, clamp(ridge * 0.46 + topGlow, 0, 1));

      const waistShadow = 1.0 - 0.22 * Math.exp(-Math.pow((y - waistY) / 0.14, 2));
      builder.add([x, y, z], normal, col, waistShadow * (0.86 + 0.22 * ridge), 0.007, 0.11);
    }
  }
}

// ============================================================
// Deep Velvet Burgundy / Wine Satin Ribbon Bow
// ============================================================
function buildRibbonBow(builder) {
  const satinLight = rgb(212, 92, 128);
  const satinMid = rgb(146, 36, 70);
  const satinShadow = rgb(78, 14, 36);
  const waistY = -1.00;

  for (let iy = 0; iy < 16; iy++) {
    const v = (iy / 15) * 2 - 1;
    const y = waistY + v * 0.074;
    for (let it = 0; it < 80; it++) {
      const theta = (it / 80) * TAU;
      const r = 0.232 + 0.015 * (1 - v * v);
      const normal = normalize3([Math.cos(theta), v * 0.35, Math.sin(theta)]);
      const col = mixColor(satinShadow, satinLight, 0.48 + 0.52 * (1 - v * v));
      builder.add([Math.cos(theta) * r, y, Math.sin(theta) * r], normal, col, 0.98, 0.004, 0.06);
    }
  }

  for (let iu = 0; iu < 16; iu++) {
    const phi = lerp(-Math.PI * 0.48, Math.PI * 0.48, iu / 15);
    for (let iv = 0; iv < 24; iv++) {
      const theta = (iv / 24) * TAU;
      const nx = Math.cos(phi) * Math.cos(theta);
      const ny = Math.sin(phi);
      const nz = Math.cos(phi) * Math.sin(theta);
      const col = mixColor(satinMid, satinLight, clamp(0.45 + nz * 0.45 + ny * 0.25, 0, 1));
      builder.add([nx * 0.096, waistY + ny * 0.086, 0.262 + nz * 0.074], [nx, ny, nz], col, 1.06, 0.004, 0.06);
    }
  }

  for (const side of [-1, 1]) {
    const earTilt = side === -1 ? 0.04 : -0.02;
    for (let iu = 0; iu < 38; iu++) {
      const u = iu / 37;
      const env = Math.sin(Math.PI * Math.pow(u, 0.62));
      for (let iv = 0; iv < 22; iv++) {
        const theta = (iv / 22) * TAU;
        const x = side * (0.05 + u * (side === -1 ? 0.35 : 0.33));
        const y = waistY + (0.025 + earTilt) * u + Math.sin(theta) * (0.045 + 0.115 * env);
        const z = 0.265 + 0.065 * env + Math.cos(theta) * (0.032 + 0.068 * env);
        const dimple = Math.exp(-Math.pow((u - 0.55) / 0.22, 2)) * Math.exp(-Math.pow(Math.sin(theta) / 0.35, 2));
        const normal = normalize3([side * 0.25, Math.sin(theta) * 0.72, Math.cos(theta) * 0.85 + 0.2]);
        const col = mixColor(satinShadow, satinLight, clamp(0.54 + 0.46 * Math.cos(theta) - dimple * 0.28, 0.22, 1));
        builder.add([x, y, z], normal, col, 0.96 + 0.12 * Math.max(0, Math.cos(theta)), 0.004, 0.06);
      }
    }
  }

  for (const side of [-1, 1]) {
    const tailLen = side === -1 ? 0.54 : 0.60;
    for (let iu = 0; iu < 44; iu++) {
      const u = iu / 43;
      const cx = side * (0.04 + (side === -1 ? 0.19 : 0.23) * Math.pow(u, 1.12) + 0.028 * Math.sin(u * 4.5));
      const cy = waistY - 0.04 - u * tailLen;
      const cz = 0.278 + 0.155 * Math.pow(u, 0.92) + 0.028 * Math.sin(u * 5.0 + side);
      const halfW = 0.044 + 0.030 * u;

      for (let iv = 0; iv < 12; iv++) {
        const w = (iv / 11) * 2 - 1;
        if (u > 0.92 && Math.abs(w) < (u - 0.92) * 8.5) continue;
        const x = cx + w * halfW * 0.92;
        const z = cz - Math.abs(w) * 0.015 + w * side * 0.02;
        const normal = normalize3([side * 0.20 + w * 0.2, 0.25, 0.92]);
        const waveSheen = 0.58 + 0.40 * Math.cos(u * 5.0 + side);
        builder.add([x, cy, z], normal, mixColor(satinShadow, satinLight, clamp(waveSheen, 0.30, 1)), 0.96, 0.004, 0.06);
      }
    }
  }
}

// ============================================================
// Complete New Bouquet: Blue Hydrangea, Tulips, Ivory Peonies & Lavender
// ============================================================
export function createBouquetScene() {
  const rng = createRng(20261225);
  const builder = new CloudBuilder(rng);

  // 1) Warm champagne-kraft linen wrap + deep velvet burgundy satin bow
  buildWrapper(builder);
  buildRibbonBow(builder);

  // 2) Silvery sage-eucalyptus cushion & collar leaves
  buildFoliageCushion(builder, rng);

  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU + (rng() - 0.5) * 0.18;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const isFront = sa > 0.35 && Math.abs(ca) < 0.78;
    const r = (isFront ? 0.56 : 0.62) + rng() * 0.14;
    const y = (isFront ? 0.14 : 0.19) + rng() * 0.18;
    const lift = isFront ? 0.04 + rng() * 0.14 : 0.22 + rng() * 0.42;
    buildEucalyptusLeaf(builder, [ca * r, y, sa * r], [ca * 0.92, lift, sa * 0.92], 0.42 + rng() * 0.18, 0.28 + rng() * 0.08, (rng() - 0.5) * 0.65);
  }

  // Tall eucalyptus accents framing the sides
  const sideLeaves = [
    { pos: [-0.74, 0.42, 0.24], axis: [-0.90, 0.32, 0.30], len: 0.46, wid: 0.30, spin: 0.22 },
    { pos: [0.72, 0.44, 0.22], axis: [0.90, 0.36, 0.28], len: 0.44, wid: 0.29, spin: -0.24 },
    { pos: [-0.78, 0.76, -0.06], axis: [-0.88, 0.46, -0.10], len: 0.48, wid: 0.30, spin: 0.34 },
    { pos: [0.78, 0.74, -0.08], axis: [0.88, 0.44, -0.12], len: 0.46, wid: 0.29, spin: -0.30 },
    { pos: [-0.26, 0.20, 0.64], axis: [-0.24, -0.16, 0.95], len: 0.34, wid: 0.24, spin: 0.15 },
    { pos: [0.24, 0.20, 0.64], axis: [0.26, -0.16, 0.95], len: 0.34, wid: 0.24, spin: -0.15 },
  ];
  for (const sl of sideLeaves) {
    buildEucalyptusLeaf(builder, sl.pos, sl.axis, sl.len, sl.wid, sl.spin);
  }

  // 3) Billowing Periwinkle & Sky-Blue Hydrangea Clouds (the lush backdrop!)
  buildHydrangeaCluster(
    builder,
    [-0.38, 0.56, 0.18],
    0.42,
    rgb(44, 72, 168),
    rgb(98, 146, 236),
    rgb(188, 218, 255),
    42,
    rng
  );
  buildHydrangeaCluster(
    builder,
    [0.40, 0.54, 0.12],
    0.40,
    rgb(62, 66, 172),
    rgb(128, 134, 240),
    rgb(208, 212, 255),
    40,
    rng
  );
  buildHydrangeaCluster(
    builder,
    [0.02, 0.64, -0.28],
    0.46,
    rgb(46, 78, 172),
    rgb(104, 156, 240),
    rgb(194, 224, 255),
    44,
    rng
  );

  // 4) Lush Cream-Ivory & Soft Butter-Gold Peony Focal Blooms
  const IVORY_CORE = rgb(214, 180, 128);
  const IVORY_MID = rgb(246, 232, 206);
  const IVORY_OUT = rgb(255, 252, 246);

  const PEACH_CORE = rgb(214, 108, 78);
  const PEACH_MID = rgb(248, 176, 142);
  const PEACH_OUT = rgb(255, 226, 206);

  buildPeony(builder, [0.02, 0.42, 0.56], [0.02, 0.24, 0.97], 0.34, IVORY_CORE, IVORY_MID, IVORY_OUT, rng);
  buildPeony(builder, [-0.46, 0.34, 0.52], [-0.48, 0.22, 0.85], 0.29, PEACH_CORE, PEACH_MID, PEACH_OUT, rng);
  buildPeony(builder, [0.48, 0.34, 0.50], [0.50, 0.20, 0.84], 0.30, IVORY_CORE, IVORY_MID, IVORY_OUT, rng);
  // Back peonies so 360° orbit looks equally luxurious
  buildPeony(builder, [-0.36, 0.44, -0.52], [-0.42, 0.32, -0.85], 0.32, IVORY_CORE, IVORY_MID, IVORY_OUT, rng);
  buildPeony(builder, [0.38, 0.42, -0.50], [0.44, 0.30, -0.84], 0.31, PEACH_CORE, PEACH_MID, PEACH_OUT, rng);

  // 5) Graceful Sculpted Tulips rising above the hydrangea clouds!
  const VIOLET_T = [rgb(78, 28, 134), rgb(148, 78, 212), rgb(224, 186, 255)];
  const PLUM_T = [rgb(112, 22, 74), rgb(188, 56, 126), rgb(248, 174, 214)];
  const SUN_T = [rgb(218, 96, 36), rgb(248, 168, 62), rgb(255, 234, 152)];

  const tulips = [
    { base: [0.04, 0.44, 0.10], center: [0.06, 0.88, 0.26], axis: [0.08, 0.86, 0.50], size: 0.38, spin: 0.2, pal: VIOLET_T },
    { base: [-0.22, 0.42, 0.14], center: [-0.36, 0.94, 0.22], axis: [-0.34, 0.84, 0.42], size: 0.35, spin: -0.3, pal: PLUM_T },
    { base: [0.22, 0.44, 0.08], center: [0.36, 0.92, 0.20], axis: [0.36, 0.86, 0.36], size: 0.36, spin: 0.4, pal: SUN_T },
    { base: [-0.08, 0.46, -0.06], center: [-0.14, 1.06, -0.04], axis: [-0.14, 0.96, 0.24], size: 0.37, spin: 0.1, pal: SUN_T },
    { base: [0.16, 0.44, -0.10], center: [0.24, 1.02, -0.14], axis: [0.24, 0.94, -0.24], size: 0.34, spin: -0.2, pal: VIOLET_T },
    { base: [-0.42, 0.40, 0.06], center: [-0.62, 0.78, 0.14], axis: [-0.56, 0.78, 0.28], size: 0.32, spin: 0.5, pal: VIOLET_T },
    { base: [0.42, 0.40, 0.04], center: [0.62, 0.76, 0.10], axis: [0.58, 0.76, 0.28], size: 0.32, spin: -0.4, pal: PLUM_T },
    { base: [0.0, 0.42, -0.24], center: [0.0, 0.86, -0.48], axis: [0.0, 0.74, -0.66], size: 0.35, spin: 0.0, pal: PLUM_T },
  ];

  for (const t of tulips) {
    buildTulip(builder, t.base, t.center, t.axis, t.size, t.spin, t.pal[0], t.pal[1], t.pal[2], rng);
  }

  // 6) Tall Airy Lavender Spikes forming a dreamy crown above the bouquet!
  const spikes = [
    { base: [-0.12, 0.78, 0.02], tip: [-0.26, 1.56, 0.04] },
    { base: [0.08, 0.80, -0.02], tip: [0.18, 1.62, -0.04] },
    { base: [-0.32, 0.72, 0.08], tip: [-0.54, 1.44, 0.14] },
    { base: [0.30, 0.72, 0.04], tip: [0.52, 1.42, 0.10] },
    { base: [-0.02, 0.78, -0.16], tip: [-0.04, 1.54, -0.28] },
    { base: [0.20, 0.74, -0.18], tip: [0.38, 1.40, -0.34] },
    { base: [-0.24, 0.72, -0.18], tip: [-0.46, 1.36, -0.32] },
    { base: [0.02, 0.82, 0.12], tip: [0.04, 1.48, 0.24] },
  ];
  for (const sp of spikes) {
    buildLavenderSpike(builder, sp.base, sp.tip, rng);
  }

  return builder.build();
}

// ============================================================
// Dynamic Animated Amber-Gold Butterfly (contrasts with blue & violet!)
// ============================================================
export function createButterflyTemplate() {
  const pts = [];
  const nx = 14;
  const ny = 14;

  for (let ix = 0; ix < nx; ix++) {
    const u = ix / (nx - 1);
    for (let iy = 0; iy < ny; iy++) {
      const v = (iy / (ny - 1)) * 2 - 1;

      let inside = false;
      let edgeDist = 1.0;

      if (v >= -0.08) {
        const fv = (v + 0.08) / 1.08;
        const maxU = 0.25 + 0.75 * Math.sin(Math.PI * Math.pow(fv, 0.72));
        if (u <= maxU) {
          inside = true;
          edgeDist = Math.min(maxU - u, fv, 1 - fv);
        }
      } else {
        const hv = (-v - 0.08) / 0.92;
        const maxU = 0.70 * Math.sin(Math.PI * Math.pow(hv, 0.65));
        if (u <= maxU) {
          inside = true;
          edgeDist = Math.min(maxU - u, 1 - hv);
        }
      }

      if (!inside) continue;

      const x = u * 0.22;
      const y = v * 0.155 + u * 0.045;

      const isBorder = edgeDist < 0.13 || u > 0.86;
      const isDot = isBorder && edgeDist < 0.08 && ((ix + iy) % 4 === 0);

      let col;
      if (isDot) {
        col = rgb(255, 246, 214);
      } else if (isBorder) {
        col = rgb(38, 22, 16);
      } else {
        col = mixColor(rgb(242, 142, 34), rgb(255, 222, 92), clamp(u * 0.65 + (v + 1) * 0.2, 0, 1));
      }

      pts.push({ x, y, col, isBody: false });
    }
  }

  for (let i = 0; i < 12; i++) {
    const t = (i / 11) * 2 - 1;
    pts.push({ x: 0, y: t * 0.085, col: rgb(32, 20, 16), isBody: true });
  }

  return pts;
}
