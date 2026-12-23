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

const WHITE = rgb(254, 250, 252);
const LILY_PINK = rgb(236, 72, 144);
const LILY_DEEP_PINK = rgb(206, 40, 114);
const LILY_SPOT = rgb(138, 18, 76);
const LILY_THROAT = rgb(184, 212, 114);
const CREAM = rgb(248, 242, 210);
const ORANGE = rgb(242, 128, 42);
const ORANGE_DARK = rgb(194, 78, 22);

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

  add(pos, normal, color, ao = 1.0, jitter = 0.0, grainAmp = 0.12) {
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

    // Swirling nebula/cloud dispersion matching the bottom-up assembly in the reference video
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

      // Lower bow & cone gather first; upper flowers disperse into a wide misty cloud
      const spreadXZ = 0.46 + Math.pow(h, 1.35) * 3.15;
      const spreadY = 0.24 + Math.pow(h, 1.10) * 1.15;

      const angle = rng() * TAU;
      const rad = Math.pow(rng(), 0.64) * spreadXZ;
      const lift = (rng() - 0.30) * spreadY + h * 0.42;

      sx[i] = tx[i] * (1.06 + h * 0.56) + Math.cos(angle) * rad;
      sy[i] = ty[i] + lift;
      sz[i] = tz[i] * (1.06 + h * 0.56) + Math.sin(angle) * rad;

      swirl[i] = (0.85 + rng() * 1.45) * (0.30 + h * 0.96);

      // Staggered bottom-up timing matching frames 00:00 -> 00:03
      tStart[i] = Math.pow(h, 1.04) * 0.92 + rng() * 0.26;
      dur[i] = 1.00 + h * 0.44 + rng() * 0.28;
    }

    return { count, tx, ty, tz, nx, ny, nz, r, g, b, ao, sx, sy, sz, swirl, tStart, dur };
  }
}

// ============================================================
// Stargazer Lily — Sleek Pointed 6-Petal Star Silhouette
// ============================================================
function lilyPetalPoint(u, v, size, scale, k, archVar) {
  // Sleeker lanceolate width so all 6 petals have clear crisp star-shaped gaps between them!
  const widthEnv = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.90) * (1 - 0.14 * u);
  const lat = v * widthEnv * size * 0.30 * scale;
  const rad = u * size * 1.08 * scale;

  // Graceful open trumpet arch + recurved pointed tip + subtle organic ruffle
  const arch = size * ((0.30 + archVar) * Math.sin(u * 2.08) - 0.27 * Math.pow(u, 2.35));
  const cup = size * (0.055 * v * v - 0.025) * Math.sin(Math.PI * u);
  const ruffle = size * 0.016 * Math.sin(u * 14.0 + k * 2.1) * v * v * u;
  const layerLift = (k % 2 === 0 ? -0.022 : 0.028) * size * u;

  return [rad, lat, arch + cup + ruffle + layerLift];
}

function buildLily(builder, center, axis, size, spin, rng) {
  const frame = flowerFrame(axis, spin);
  const nu = 50;
  const nv = 22;

  for (let k = 0; k < 6; k++) {
    // Natural slight botanical asymmetry per petal
    const a = (k * TAU) / 6 + 0.05 * k + (rng() - 0.5) * 0.09;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const scale = (1.0 - 0.13 * (k % 2)) * (0.94 + rng() * 0.12);
    const archVar = (rng() - 0.5) * 0.06;
    const eps = 0.02;

    for (let iu = 0; iu < nu; iu++) {
      const u = lerp(0.02, 1.0, iu / (nu - 1));
      for (let iv = 0; iv < nv; iv++) {
        const v = lerp(-1.0, 1.0, iv / (nv - 1));

        const p = lilyPetalPoint(u, v, size, scale, k, archVar);
        const pu = lilyPetalPoint(Math.min(1, u + eps), v, size, scale, k, archVar);
        const pv = lilyPetalPoint(u, clamp(v + eps, -1, 1), size, scale, k, archVar);

        const du = [pu[0] - p[0], pu[1] - p[1], pu[2] - p[2]];
        const dv = [pv[0] - p[0], pv[1] - p[1], pv[2] - p[2]];
        const ln = normalize3([
          du[1] * dv[2] - du[2] * dv[1],
          du[2] * dv[0] - du[0] * dv[2],
          du[0] * dv[1] - du[1] * dv[0],
        ]);

        const rx = p[0] * ca - p[1] * sa;
        const ry = p[0] * sa + p[1] * ca;
        const rz = p[2];

        const rnx = ln[0] * ca - ln[1] * sa;
        const rny = ln[0] * sa + ln[1] * ca;
        const rnz = ln[2];

        const pos = toWorld(frame, rx, ry, rz, center);
        const normal = dirToWorld(frame, rnx, rny, rnz);

        // High-contrast crisp white petal borders so each petal silhouette reads unmistakably!
        const edge = Math.pow(Math.abs(v), 1.38);
        const tipWhite = smoothstep(0.74, 1.0, u) * 0.78;
        let color = mixColor(LILY_PINK, WHITE, clamp(edge + tipWhite * (0.45 + 0.55 * edge), 0, 1));

        // Crisp rose midrib vein down the center of each petal
        const vein = Math.exp(-v * v * 30) * (1 - u * 0.60);
        color = mixColor(color, LILY_DEEP_PINK, vein * 0.48);

        // Luminous yellow-green throat right at the heart
        if (u < 0.25) {
          const throat = Math.pow(1 - u / 0.25, 1.7) * (1 - 0.45 * Math.abs(v));
          color = mixColor(color, LILY_THROAT, throat * 0.90);
        }

        // Characteristic stargazer raspberry speckles
        if (u > 0.14 && u < 0.70 && Math.abs(v) < 0.64) {
          const spotN = noise2D(u * 29 + k * 7.13 + center[0] * 11, v * 19 + k * 3.71);
          if (spotN > 0.36) {
            color = mixColor(LILY_SPOT, rgb(98, 12, 52), clamp((spotN - 0.36) * 2.4, 0, 1));
          }
        }

        const ao = 0.68 + 0.38 * smoothstep(0.0, 0.38, u);
        builder.add(pos, normal, color, ao, size * 0.005, 0.09);
      }
    }
  }

  // 6 Graceful Curved Stamens + Refined Cinnamon-Orange Anthers
  for (let k = 0; k < 6; k++) {
    const a = (k * TAU) / 6 + 0.32 + (rng() - 0.5) * 0.12;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const steps = 16;
    let tipLocal = [0, 0, 0];

    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const rad = size * (0.025 + 0.24 * Math.pow(t, 0.88));
      const z = size * (0.04 + 0.32 * Math.sin(t * 1.48) + 0.06 * t * t);
      const lx = rad * ca;
      const ly = rad * sa;
      tipLocal = [lx, ly, z];

      const filCol = mixColor(LILY_THROAT, CREAM, smoothstep(0.0, 0.55, t));
      const pos = toWorld(frame, lx, ly, z, center);
      const normal = dirToWorld(frame, ca * 0.5, sa * 0.5, 0.86);

      builder.add(pos, normal, filCol, 1.06, size * 0.007, 0.06);
      if (i % 2 === 0) {
        builder.add(pos, normal, filCol, 1.0, size * 0.012, 0.06);
      }
    }

    // Crisp warm orange pollen anther capsule
    const antherCount = 28;
    const antherLen = size * 0.062;
    const antherRad = size * 0.021;
    const tangX = -sa;
    const tangY = ca;
    for (let j = 0; j < antherCount; j++) {
      const s = (j / (antherCount - 1)) * 2 - 1;
      const phi = j * 2.39996;
      const rr = Math.sqrt(Math.max(0, 1 - s * s)) * antherRad;
      const ax = tipLocal[0] + tangX * s * antherLen + ca * Math.cos(phi) * rr;
      const ay = tipLocal[1] + tangY * s * antherLen + sa * Math.cos(phi) * rr;
      const az = tipLocal[2] + Math.sin(phi) * rr;

      const pos = toWorld(frame, ax, ay, az, center);
      const normal = dirToWorld(frame, ca * Math.cos(phi), sa * Math.cos(phi), Math.sin(phi) + 0.45);
      const col = mixColor(ORANGE_DARK, ORANGE, 0.45 + 0.55 * (Math.sin(phi) * 0.5 + 0.5));
      builder.add(pos, normal, col, 1.14, size * 0.004, 0.08);
    }
  }

  // Central Pistil
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    const lx = size * 0.025 * Math.sin(t * 2.1);
    const ly = size * 0.018 * t;
    const lz = size * (0.04 + 0.35 * t);
    const pos = toWorld(frame, lx, ly, lz, center);
    const normal = dirToWorld(frame, 0, 0, 1);
    const col = mixColor(LILY_THROAT, CREAM, t * 0.65);
    builder.add(pos, normal, col, 1.06, size * 0.008, 0.06);
  }
}

// ============================================================
// Crisp Sculptural Spiral Rose — Unmistakable Rosette Form
// ============================================================
function buildRose(builder, center, axis, size, coreTint, midTint, rimTint) {
  const frame = flowerFrame(axis, 0.0);
  const rings = 17;

  // Solid velvet cup base so the rose reads as a crisp opaque sphere with zero pinholes
  for (let iu = 0; iu < 15; iu++) {
    const phi = lerp(-0.42, Math.PI * 0.46, iu / 14);
    for (let iv = 0; iv < 28; iv++) {
      const th = (iv / 28) * TAU;
      const rCore = size * 0.68;
      const lx = Math.cos(phi) * Math.cos(th) * rCore;
      const ly = Math.cos(phi) * Math.sin(th) * rCore;
      const lz = Math.sin(phi) * rCore * 0.68 + size * 0.04;
      const pos = toWorld(frame, lx, ly, lz, center);
      const normal = dirToWorld(frame, Math.cos(phi) * Math.cos(th), Math.cos(phi) * Math.sin(th), Math.sin(phi) + 0.25);
      builder.add(pos, normal, coreTint, 0.52, size * 0.004, 0.08);
    }
  }

  for (let k = 0; k < rings; k++) {
    const q = k / (rings - 1);
    // Compact globular rose profile with crisp outer contour
    const reach = size * (0.14 + 0.78 * Math.pow(q, 0.78));
    const nTheta = Math.round(32 + q * 40);
    const nHeight = 6;
    const petalLobes = 3 + Math.floor(q * 2.8);
    const phase = k * 2.39996;

    for (let it = 0; it < nTheta; it++) {
      const theta = (it / nTheta) * TAU;
      const scallop = Math.sin(petalLobes * theta + phase);
      const petalEnv = 0.91 + 0.11 * scallop;

      for (let ih = 0; ih < nHeight; ih++) {
        const h = ih / (nHeight - 1);

        // Tighter outer petal curl so the rose silhouette stays razor-crisp and distinct!
        const curlOut = Math.pow(h, 2.2) * (0.05 + 0.14 * q) * size;
        const r = reach * petalEnv * (0.58 + 0.42 * Math.pow(h, 0.50)) + curlOut;

        const cupHeight = size * (0.64 * h * (1.05 - 0.34 * q) - 0.28 * q * q + 0.05 * scallop * h);
        const lx = Math.cos(theta) * r;
        const ly = Math.sin(theta) * r;
        const lz = cupHeight;

        const pos = toWorld(frame, lx, ly, lz, center);
        const normal = dirToWorld(
          frame,
          Math.cos(theta) * (0.50 + 0.42 * q),
          Math.sin(theta) * (0.50 + 0.42 * q),
          0.74 - 0.28 * q + 0.26 * h
        );

        // Strong dark-to-bright spiral contrast makes every curled petal ring readable!
        let col = mixColor(coreTint, midTint, Math.pow(q, 0.68));
        const lipHighlight = smoothstep(0.62, 1.0, h) * (0.45 + 0.55 * (0.5 + 0.5 * scallop));
        col = mixColor(col, rimTint, lipHighlight * (0.46 + 0.46 * q));

        // Crisp bright pixel highlight specks on curled upper petal edges (iconic in frames 00:07-00:08)
        if (h > 0.84 && q > 0.28 && noise2D(theta * 10 + k * 3.7, q * 19) > 0.54) {
          col = mixColor(col, WHITE, 0.48);
        }

        const ao = (0.38 + 0.68 * Math.pow(q, 0.58)) * (0.54 + 0.56 * h);
        builder.add(pos, normal, col, ao, size * 0.005, 0.09);
      }
    }
  }
}

// ============================================================
// Delicate Airy Spray Florets & Stems (Top Sunset Crown — NOT a solid dome!)
// ============================================================
function buildSprayFloret(builder, stemStart, center, axis, size, coreTint, rimTint) {
  // Slender dark-green stem rising organically to the floret
  const stemColor = rgb(36, 78, 38);
  const stemSteps = 14;
  for (let i = 0; i < stemSteps; i++) {
    const t = i / (stemSteps - 1);
    const sx = lerp(stemStart[0], center[0], t) + Math.sin(t * Math.PI) * 0.03;
    const sy = lerp(stemStart[1], center[1], t);
    const sz = lerp(stemStart[2], center[2], t) + Math.sin(t * Math.PI) * 0.02;
    builder.add([sx, sy, sz], [0, 0.4, 0.9], stemColor, 0.72 + 0.2 * t, 0.007, 0.08);
  }

  // Distinct 5-petaled delicate spray blossom
  const frame = flowerFrame(axis, center[0] * 4.3);
  for (let p = 0; p < 5; p++) {
    const a = (p * TAU) / 5;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    for (let iu = 0; iu < 11; iu++) {
      const u = lerp(0.06, 1.0, iu / 10);
      const wEnv = Math.sin(Math.PI * Math.pow(u, 0.75));
      for (let iv = 0; iv < 7; iv++) {
        const v = lerp(-1, 1, iv / 6);
        const rad = u * size;
        const lat = v * wEnv * size * 0.46;
        const lift = size * (0.38 * Math.sin(u * 2.1) - 0.14 * u * u);
        const lx = rad * ca - lat * sa;
        const ly = rad * sa + lat * ca;
        const pos = toWorld(frame, lx, ly, lift, center);
        const normal = dirToWorld(frame, ca * 0.35, sa * 0.35, 0.92);
        const col = mixColor(coreTint, rimTint, clamp(u * 0.72 + Math.abs(v) * 0.35, 0, 1));
        builder.add(pos, normal, col, 0.85 + 0.25 * u, size * 0.015, 0.10);
      }
    }
  }

  // Golden center eye
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    const r = size * 0.18 * (i % 2 === 0 ? 1 : 0.45);
    const pos = toWorld(frame, Math.cos(a) * r, Math.sin(a) * r, size * 0.14, center);
    builder.add(pos, dirToWorld(frame, 0, 0, 1), rgb(255, 224, 128), 1.15, size * 0.01, 0.06);
  }
}

// ============================================================
// Crisp Sculpted Dark-Emerald Botanical Leaves
// ============================================================
function buildLeaf(builder, center, axis, length, width, spin) {
  const frame = flowerFrame(axis, spin);
  const nu = 28;
  const nv = 15;

  const darkGreen = rgb(16, 48, 24);
  const midGreen = rgb(38, 92, 44);
  const lightGreen = rgb(78, 136, 70);

  for (let iu = 0; iu < nu; iu++) {
    const u = lerp(0.03, 1.0, iu / (nu - 1));
    const wEnv = Math.sin(Math.PI * Math.pow(u, 0.74));
    for (let iv = 0; iv < nv; iv++) {
      const v = lerp(-1.0, 1.0, iv / (nv - 1));

      const lx = u * length;
      const ly = v * wEnv * width * 0.5;
      const lz = length * (0.16 * Math.sin(u * Math.PI * 0.85) - 0.18 * u * u) + width * 0.09 * Math.abs(v);

      const pos = toWorld(frame, lx, ly, lz, center);
      const normal = dirToWorld(frame, -0.14 * u, -0.24 * Math.sign(v), 0.94);

      const vein = Math.exp(-v * v * 20);
      let col = mixColor(darkGreen, midGreen, smoothstep(0.0, 0.82, u));
      col = mixColor(col, lightGreen, vein * 0.56 + Math.pow(Math.abs(v), 2) * 0.12);

      const ao = 0.52 + 0.52 * smoothstep(0.0, 0.60, u);
      builder.add(pos, normal, col, ao, 0.004, 0.09);
    }
  }
}

// ============================================================
// Deep Inner Shadow Cushion (keeps bouquet solid inside without blurring outer flowers)
// ============================================================
function buildFoliageCushion(builder, rng) {
  const darkLeaf = rgb(12, 34, 18);
  const midLeaf = rgb(26, 62, 32);
  const count = 2200;
  for (let i = 0; i < count; i++) {
    const u = rng();
    const v = rng();
    const theta = u * TAU;
    const phi = Math.acos(2 * v - 1) * 0.62;
    const rad = 0.48 + (rng() - 0.5) * 0.12;
    const x = Math.sin(phi) * Math.cos(theta) * rad;
    const y = 0.24 + Math.cos(phi) * 0.44;
    const z = Math.sin(phi) * Math.sin(theta) * rad;
    const normal = normalize3([x, y - 0.1, z]);
    const col = mixColor(darkLeaf, midLeaf, rng() * 0.65);
    builder.add([x, y, z], normal, col, 0.46 + 0.30 * rng(), 0.015, 0.10);
  }
}

// ============================================================
// Delicate Baby's Breath Sprigs
// ============================================================
function buildBabysBreath(builder, center, spread, count, rng) {
  const budColor = rgb(252, 248, 244);
  for (let i = 0; i < count; i++) {
    const a = rng() * TAU;
    const el = (rng() - 0.35) * 1.3;
    const r = (0.3 + 0.7 * rng()) * spread;
    const bx = center[0] + Math.cos(a) * Math.cos(el) * r;
    const by = center[1] + Math.sin(el) * r * 0.7;
    const bz = center[2] + Math.sin(a) * Math.cos(el) * r;

    for (let p = 0; p < 10; p++) {
      const pa = rng() * TAU;
      const pr = rng() * 0.022;
      const pos = [bx + Math.cos(pa) * pr, by + (rng() - 0.5) * 0.022, bz + Math.sin(pa) * pr];
      const normal = normalize3([Math.cos(pa), 0.6, Math.sin(pa)]);
      builder.add(pos, normal, budColor, 1.08, 0.004, 0.06);
    }
  }
}

// ============================================================
// Soft Luminous Blush-Pink Florist Wrapping Paper Cone + Skirt
// ============================================================
function buildWrapper(builder) {
  const paperLight = rgb(254, 214, 228);
  const paperMid = rgb(232, 150, 182);
  const paperDeep = rgb(168, 86, 122);

  const waistY = -1.00;
  const bottomY = -1.56;
  const topY = 0.18;

  const ny = 140;
  const nt = 196;

  for (let iy = 0; iy < ny; iy++) {
    const tyNorm = iy / (ny - 1);
    const yBase = lerp(bottomY, topY, tyNorm);

    for (let it = 0; it < nt; it++) {
      // Stagger alternate rows by half a step to eliminate any vertical moire in close-up
      const theta = ((it + (iy & 1) * 0.5) / nt) * TAU;

      // Subtle hand-wrapped asymmetrical florist collar: gentle V-dip in front below roses, taller corners on sides/back
      const frontFactor = Math.sin(theta);
      const rimWave =
        0.048 * Math.sin(5 * theta + 0.7) +
        0.032 * Math.cos(8 * theta - 0.3) -
        0.075 * Math.max(0, frontFactor) +
        0.11 * Math.max(0, -frontFactor);

      const y = yBase + rimWave * smoothstep(0.50, 1.0, tyNorm);

      let baseR;
      if (y < waistY) {
        const k = clamp((waistY - y) / (waistY - bottomY), 0, 1);
        baseR = 0.21 + 0.25 * Math.pow(k, 1.15);
      } else {
        const k = clamp((y - waistY) / (topY - waistY + 0.14), 0, 1);
        baseR = 0.21 + 0.73 * Math.pow(k, 0.78);
      }

      const distFromWaist = Math.abs(y - waistY);
      const pleatAmp = 0.016 + 0.046 * smoothstep(0.06, 0.85, distFromWaist);
      const pleat =
        Math.sin(7 * theta + y * 1.15) * 0.56 +
        Math.sin(13 * theta - y * 0.72) * 0.24 +
        fbm2D(Math.cos(theta) * 2.4, y * 2.2) * 0.34;

      // Diagonal front wrap overlap fold
      const wrapOverlap = 0.032 * smoothstep(0.45, 1.0, Math.sin(theta - 0.45 + y * 0.45)) * smoothstep(0.2, 0.9, tyNorm);
      const r = baseR + pleat * pleatAmp + wrapOverlap;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;

      const dPleat = 7 * Math.cos(7 * theta + y * 1.15) * 0.56 * pleatAmp;
      const slopeY = y < waistY ? 0.30 : -0.35;
      const normal = normalize3([
        Math.cos(theta) + Math.sin(theta) * (dPleat / (r || 1)) * 0.5,
        slopeY,
        Math.sin(theta) - Math.cos(theta) * (dPleat / (r || 1)) * 0.5,
      ]);

      const ridge = clamp(0.5 + pleat * 0.48, 0, 1);
      const topGlow = smoothstep(0.76, 1.0, tyNorm) * 0.30;
      const speckle = noise2D(theta * 16, y * 20) * 0.10;

      let col = mixColor(paperDeep, paperMid, clamp(0.36 + ridge * 0.56 + speckle, 0, 1));
      col = mixColor(col, paperLight, clamp(ridge * 0.46 + topGlow, 0, 1));

      const waistShadow = 1.0 - 0.22 * Math.exp(-Math.pow((y - waistY) / 0.14, 2));
      const ao = waistShadow * (0.86 + 0.22 * ridge);

      builder.add([x, y, z], normal, col, ao, 0.007, 0.12);
    }
  }
}

// ============================================================
// Plump Hand-Tied White Satin Ribbon Bow
// ============================================================
function buildRibbonBow(builder) {
  const satinWhite = rgb(254, 251, 255);
  const satinMid = rgb(224, 220, 234);
  const satinShadow = rgb(168, 164, 182);
  const waistY = -1.00;

  // Satin waist band
  for (let iy = 0; iy < 16; iy++) {
    const v = (iy / 15) * 2 - 1;
    const y = waistY + v * 0.072;
    for (let it = 0; it < 80; it++) {
      const theta = (it / 80) * TAU;
      const r = 0.232 + 0.014 * (1 - v * v);
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      const normal = normalize3([Math.cos(theta), v * 0.35, Math.sin(theta)]);
      const col = mixColor(satinShadow, satinWhite, 0.56 + 0.44 * (1 - v * v));
      builder.add([x, y, z], normal, col, 0.98, 0.004, 0.06);
    }
  }

  // Central knot
  for (let iu = 0; iu < 16; iu++) {
    const phi = lerp(-Math.PI * 0.48, Math.PI * 0.48, iu / 15);
    for (let iv = 0; iv < 24; iv++) {
      const theta = (iv / 24) * TAU;
      const nx = Math.cos(phi) * Math.cos(theta);
      const ny = Math.sin(phi);
      const nz = Math.cos(phi) * Math.sin(theta);
      const x = nx * 0.094;
      const y = waistY + ny * 0.084;
      const z = 0.262 + nz * 0.072;
      const col = mixColor(satinMid, satinWhite, clamp(0.45 + nz * 0.45 + ny * 0.25, 0, 1));
      builder.add([x, y, z], [nx, ny, nz], col, 1.05, 0.004, 0.06);
    }
  }

  // Left & Right Plump Satin Bow Ears (subtle organic hand-tied tilt)
  for (const side of [-1, 1]) {
    const nu = 38;
    const nv = 22;
    const earTilt = side === -1 ? 0.04 : -0.02;
    for (let iu = 0; iu < nu; iu++) {
      const u = iu / (nu - 1);
      const env = Math.sin(Math.PI * Math.pow(u, 0.62));
      for (let iv = 0; iv < nv; iv++) {
        const theta = (iv / nv) * TAU;
        const x = side * (0.05 + u * (side === -1 ? 0.34 : 0.32));
        const yOff = Math.sin(theta) * (0.045 + 0.112 * env);
        const zOff = Math.cos(theta) * (0.032 + 0.068 * env);
        const y = waistY + (0.025 + earTilt) * u + yOff;
        const z = 0.265 + 0.065 * env + zOff;

        const dimple = Math.exp(-Math.pow((u - 0.55) / 0.22, 2)) * Math.exp(-Math.pow(Math.sin(theta) / 0.35, 2));
        const normal = normalize3([side * 0.25, Math.sin(theta) * 0.72, Math.cos(theta) * 0.85 + 0.2]);
        const col = mixColor(satinShadow, satinWhite, clamp(0.56 + 0.44 * Math.cos(theta) - dimple * 0.28, 0.22, 1));
        builder.add([x, y, z], normal, col, 0.96 + 0.10 * Math.max(0, Math.cos(theta)), 0.004, 0.06);
      }
    }
  }

  // Two Flowing Satin Ribbon Tails (gently asymmetrical)
  for (const side of [-1, 1]) {
    const nu = 44;
    const nv = 12;
    const tailLen = side === -1 ? 0.54 : 0.60;
    for (let iu = 0; iu < nu; iu++) {
      const u = iu / (nu - 1);
      const cx = side * (0.04 + (side === -1 ? 0.19 : 0.23) * Math.pow(u, 1.12) + 0.028 * Math.sin(u * 4.5));
      const cy = waistY - 0.04 - u * tailLen;
      const cz = 0.278 + 0.155 * Math.pow(u, 0.92) + 0.028 * Math.sin(u * 5.0 + side);
      const halfW = 0.042 + 0.030 * u;

      for (let iv = 0; iv < nv; iv++) {
        const w = (iv / (nv - 1)) * 2 - 1;
        if (u > 0.92 && Math.abs(w) < (u - 0.92) * 8.5) continue;

        const x = cx + w * halfW * 0.92;
        const y = cy;
        const z = cz - Math.abs(w) * 0.015 + w * side * 0.02;

        const normal = normalize3([side * 0.20 + w * 0.2, 0.25, 0.92]);
        const waveSheen = 0.62 + 0.35 * Math.cos(u * 5.0 + side);
        const col = mixColor(satinShadow, satinWhite, clamp(waveSheen, 0.35, 1));
        builder.add([x, y, z], normal, col, 0.96, 0.004, 0.06);
      }
    }
  }
}

// ============================================================
// Complete Organic Hand-Tied Bouquet Composition
// ============================================================
export function createBouquetScene() {
  const rng = createRng(20261224);
  const builder = new CloudBuilder(rng);

  // 1) Blush-pink wrapping cone & hand-tied white satin bow
  buildWrapper(builder);
  buildRibbonBow(builder);

  // 2) Deep botanical inner shadow core + crisp organic dark-emerald leaves
  buildFoliageCushion(builder, rng);

  // Outer wild collar leaves spilling over the pink wrap rim at slightly chaotic angles
  const rimLeaves = 22;
  for (let i = 0; i < rimLeaves; i++) {
    const a = (i / rimLeaves) * TAU + (rng() - 0.5) * 0.20;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const isFront = sa > 0.35 && Math.abs(ca) < 0.78;
    const r = (isFront ? 0.54 : 0.60) + rng() * 0.14;
    const y = (isFront ? 0.14 : 0.18) + rng() * 0.18;
    const lift = isFront ? 0.04 + rng() * 0.16 : 0.18 + rng() * 0.42;
    const axis = [ca * 0.92, lift, sa * 0.92];
    buildLeaf(builder, [ca * r, y, sa * r], axis, 0.44 + rng() * 0.22, 0.21 + rng() * 0.07, (rng() - 0.5) * 0.75);
  }

  // Distinct sculptural dark-green leaves nestled in the valleys BETWEEN roses & lilies
  // (This high-contrast dark green separation is what makes every rose & lily pop clearly!)
  const valleyLeaves = [
    { pos: [-0.25, 0.22, 0.62], axis: [-0.24, -0.22, 0.94], len: 0.36, wid: 0.21, spin: 0.18 },
    { pos: [0.22, 0.21, 0.62], axis: [0.26, -0.20, 0.94], len: 0.36, wid: 0.21, spin: -0.20 },
    { pos: [-0.70, 0.30, 0.38], axis: [-0.88, 0.04, 0.48], len: 0.52, wid: 0.23, spin: 0.30 },
    { pos: [0.68, 0.32, 0.38], axis: [0.88, 0.16, 0.45], len: 0.48, wid: 0.22, spin: -0.26 },
    { pos: [-0.26, 0.58, 0.46], axis: [-0.30, 0.22, 0.92], len: 0.34, wid: 0.19, spin: 0.15 },
    { pos: [0.28, 0.56, 0.46], axis: [0.34, 0.18, 0.92], len: 0.34, wid: 0.19, spin: -0.16 },
    { pos: [-0.74, 0.74, 0.08], axis: [-0.92, 0.44, 0.10], len: 0.48, wid: 0.20, spin: 0.38 },
    { pos: [0.76, 0.72, 0.04], axis: [0.92, 0.38, 0.08], len: 0.46, wid: 0.20, spin: -0.32 },
    { pos: [-0.14, 0.96, 0.14], axis: [-0.24, 0.88, 0.40], len: 0.40, wid: 0.18, spin: 0.25 },
    { pos: [0.34, 0.98, 0.06], axis: [0.46, 0.84, 0.26], len: 0.42, wid: 0.18, spin: -0.24 },
  ];
  for (const vl of valleyLeaves) {
    buildLeaf(builder, vl.pos, vl.axis, vl.len, vl.wid, vl.spin);
  }

  // Upper back/side foliage accents
  for (let i = 0; i < 8; i++) {
    const a = Math.PI + (i / 8) * Math.PI * 1.4 - 0.2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    buildLeaf(
      builder,
      [ca * 0.52, 0.64 + rng() * 0.32, sa * 0.52],
      [ca * 0.78, 0.52 + rng() * 0.38, sa * 0.78],
      0.38 + rng() * 0.14,
      0.19 + rng() * 0.05,
      (rng() - 0.5) * 0.6
    );
  }

  // 3) Distinct Crisp Spiral Roses — Spaced with Organic Asymmetry & Clear Silhouettes!
  const CRIMSON_CORE = rgb(88, 10, 32);
  const CRIMSON_MID = rgb(168, 28, 64);
  const CRIMSON_RIM = rgb(236, 118, 148);

  const CHAMP_CORE = rgb(134, 106, 74);
  const CHAMP_MID = rgb(202, 178, 144);
  const CHAMP_RIM = rgb(250, 238, 214);

  const BLUSH_CORE = rgb(148, 52, 82);
  const BLUSH_MID = rgb(218, 120, 150);
  const BLUSH_RIM = rgb(252, 210, 224);

  const roses = [
    // Iconic front roses matching frames 00:04 - 00:08 — clearly separated so every rosette reads crisply!
    { center: [-0.49, 0.44, 0.56], axis: [-0.48, 0.28, 0.83], size: 0.255, pal: [CRIMSON_CORE, CRIMSON_MID, CRIMSON_RIM] },
    { center: [-0.03, 0.30, 0.67], axis: [-0.05, 0.18, 0.98], size: 0.265, pal: [CRIMSON_CORE, CRIMSON_MID, CRIMSON_RIM] },
    { center: [0.44, 0.39, 0.57], axis: [0.46, 0.24, 0.85], size: 0.270, pal: [CHAMP_CORE, CHAMP_MID, CHAMP_RIM] },

    // Side & back roses at varied organic heights so 360° rotation feels natural & abundant
    { center: [-0.76, 0.42, 0.04], axis: [-0.92, 0.30, 0.14], size: 0.250, pal: [CHAMP_CORE, CHAMP_MID, CHAMP_RIM] },
    { center: [0.75, 0.37, -0.02], axis: [0.92, 0.26, 0.08], size: 0.255, pal: [CRIMSON_CORE, CRIMSON_MID, CRIMSON_RIM] },
    { center: [-0.46, 0.44, -0.52], axis: [-0.52, 0.34, -0.78], size: 0.260, pal: [BLUSH_CORE, BLUSH_MID, BLUSH_RIM] },
    { center: [0.04, 0.33, -0.64], axis: [0.06, 0.26, -0.96], size: 0.265, pal: [CRIMSON_CORE, CRIMSON_MID, CRIMSON_RIM] },
    { center: [0.50, 0.45, -0.48], axis: [0.56, 0.32, -0.76], size: 0.260, pal: [CHAMP_CORE, CHAMP_MID, CHAMP_RIM] },
  ];

  for (const r of roses) {
    buildRose(builder, r.center, r.axis, r.size, r.pal[0], r.pal[1], r.pal[2]);
  }

  // 4) Stargazer Pink Lilies — Open, Airy, Slightly Chaotic Angles with Clear 6-Petal Stars!
  const lilies = [
    // Centerpiece front-upper lily (open star face dominating frames 00:06 - 00:08!)
    { center: [0.10, 0.86, 0.40], axis: [0.12, 0.34, 0.93], size: 0.60, spin: 0.46 },
    // Prominent front-left lily leaning outward-left above the left crimson rose
    { center: [-0.54, 0.78, 0.34], axis: [-0.56, 0.32, 0.76], size: 0.57, spin: -0.22 },
    // Prominent front-right lily leaning outward-right above/beside the champagne rose
    { center: [0.66, 0.64, 0.22], axis: [0.76, 0.26, 0.59], size: 0.55, spin: 0.24 },
    // High slightly wild upper-left lily adding asymmetrical height & florist airiness
    { center: [-0.26, 1.04, -0.06], axis: [-0.30, 0.72, 0.62], size: 0.54, spin: 0.82 },
    // Back-left lily
    { center: [-0.50, 0.76, -0.44], axis: [-0.58, 0.42, -0.69], size: 0.56, spin: 0.14 },
    // Back-right lily
    { center: [0.42, 0.84, -0.46], axis: [0.48, 0.46, -0.74], size: 0.56, spin: -0.34 },
  ];

  for (const l of lilies) {
    buildLily(builder, l.center, l.axis, l.size, l.spin, rng);
  }

  // 5) Loose, Airy, Chaotic Spray of Warm Coral / Apricot / Golden Florets at the Top Crown!
  // (Replaces a heavy round dome with delicate branching individual blossoms just like frames 00:03 - 00:05!)
  const sprayPalettes = [
    [rgb(228, 96, 56), rgb(255, 186, 118)],
    [rgb(240, 142, 66), rgb(255, 220, 146)],
    [rgb(218, 78, 68), rgb(255, 166, 118)],
    [rgb(238, 168, 72), rgb(255, 232, 158)],
  ];
  const sprayFlorets = [
    { pos: [0.06, 1.40, 0.04], axis: [0.10, 0.90, 0.42], size: 0.125, pal: 1 },
    { pos: [-0.18, 1.48, -0.05], axis: [-0.26, 0.92, 0.26], size: 0.118, pal: 0 },
    { pos: [0.30, 1.36, 0.14], axis: [0.42, 0.80, 0.42], size: 0.122, pal: 3 },
    { pos: [-0.42, 1.30, 0.12], axis: [-0.56, 0.74, 0.36], size: 0.112, pal: 2 },
    { pos: [0.48, 1.22, -0.02], axis: [0.68, 0.70, 0.22], size: 0.115, pal: 0 },
    { pos: [-0.04, 1.24, 0.26], axis: [-0.06, 0.70, 0.71], size: 0.105, pal: 2 },
    { pos: [0.18, 1.38, -0.22], axis: [0.24, 0.86, -0.45], size: 0.115, pal: 1 },
    { pos: [-0.26, 1.34, -0.26], axis: [-0.36, 0.82, -0.42], size: 0.110, pal: 3 },
    { pos: [0.38, 1.28, -0.24], axis: [0.50, 0.76, -0.40], size: 0.105, pal: 2 },
    { pos: [-0.50, 1.16, -0.18], axis: [-0.68, 0.68, -0.26], size: 0.105, pal: 0 },
    { pos: [-0.02, 1.54, -0.12], axis: [0.04, 0.98, -0.16], size: 0.105, pal: 3 },
    { pos: [0.14, 1.20, 0.30], axis: [0.22, 0.66, 0.72], size: 0.095, pal: 1 },
  ];

  for (const fl of sprayFlorets) {
    const pal = sprayPalettes[fl.pal];
    const stemStart = [fl.pos[0] * 0.55, fl.pos[1] - 0.34, fl.pos[2] * 0.55];
    buildSprayFloret(builder, stemStart, fl.pos, fl.axis, fl.size, pal[0], pal[1]);
  }

  // 6) Tiny Airy Baby's Breath Accents peeking chaotically around the edges
  const breathSpots = [
    [-0.84, 0.58, 0.26],
    [0.82, 0.52, 0.24],
    [-0.28, 0.48, 0.66],
    [0.24, 0.48, 0.66],
    [-0.64, 0.96, 0.14],
    [0.62, 0.94, 0.10],
    [-0.58, 0.58, -0.58],
    [0.58, 0.56, -0.56],
  ];
  for (const spot of breathSpots) {
    buildBabysBreath(builder, spot, 0.11, 4, rng);
  }

  return builder.build();
}

// ============================================================
// Dynamic Animated Blue Morpho Butterfly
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
        col = rgb(215, 240, 255);
      } else if (isBorder) {
        col = rgb(14, 24, 52);
      } else {
        col = mixColor(rgb(28, 128, 255), rgb(96, 212, 255), clamp(u * 0.65 + (v + 1) * 0.2, 0, 1));
      }

      pts.push({ x, y, col, isBody: false });
    }
  }

  for (let i = 0; i < 12; i++) {
    const t = (i / 11) * 2 - 1;
    pts.push({ x: 0, y: t * 0.085, col: rgb(22, 28, 42), isBody: true });
  }

  return pts;
}
