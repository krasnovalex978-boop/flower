export const TAU = Math.PI * 2;

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Deterministic seeded PRNG (Mulberry32)
export function createRng(seed = 1337) {
  let s = seed >>> 0;
  return function rng() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Deterministic 2D hash -> [-1, 1]
function hash2(ix, iy) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return (((n ^ (n >>> 16)) >>> 0) / 2147483648) - 1;
}

// Smooth 2D value noise in [-1, 1]
export function noise2D(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);

  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

// 2-octave fBM in [-1, 1]
export function fbm2D(x, y) {
  return noise2D(x, y) * 0.68 + noise2D(x * 2.03 + 17.1, y * 2.07 - 9.4) * 0.32;
}

export function normalize3(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

export function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

// Builds an orthonormal basis { right, fwd, up } aligned to `axis` with local `spin`
export function flowerFrame(axis, spin = 0) {
  const up = normalize3(axis);
  const ref = Math.abs(up[1]) < 0.92 ? [0, 1, 0] : [1, 0, 0];
  const r0 = normalize3(cross3(ref, up));
  const f0 = normalize3(cross3(up, r0));
  const cs = Math.cos(spin);
  const sn = Math.sin(spin);
  const right = [
    r0[0] * cs + f0[0] * sn,
    r0[1] * cs + f0[1] * sn,
    r0[2] * cs + f0[2] * sn,
  ];
  const fwd = [
    -r0[0] * sn + f0[0] * cs,
    -r0[1] * sn + f0[1] * cs,
    -r0[2] * sn + f0[2] * cs,
  ];
  return { right, fwd, up };
}

export function toWorld(frame, lx, ly, lz, center) {
  return [
    frame.right[0] * lx + frame.fwd[0] * ly + frame.up[0] * lz + center[0],
    frame.right[1] * lx + frame.fwd[1] * ly + frame.up[1] * lz + center[1],
    frame.right[2] * lx + frame.fwd[2] * ly + frame.up[2] * lz + center[2],
  ];
}

export function dirToWorld(frame, lx, ly, lz) {
  return normalize3([
    frame.right[0] * lx + frame.fwd[0] * ly + frame.up[0] * lz,
    frame.right[1] * lx + frame.fwd[1] * ly + frame.up[1] * lz,
    frame.right[2] * lx + frame.fwd[2] * ly + frame.up[2] * lz,
  ]);
}

export function rgb(r, g, b) {
  return [r, g, b];
}

export function mixColor(c1, c2, t) {
  const k = clamp(t, 0, 1);
  return [
    c1[0] + (c2[0] - c1[0]) * k,
    c1[1] + (c2[1] - c1[1]) * k,
    c1[2] + (c2[2] - c1[2]) * k,
  ];
}
