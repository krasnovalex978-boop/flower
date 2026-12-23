import { TAU, clamp, lerp, smoothstep, normalize3, cross3 } from './math.js';

export class PixelBouquetRenderer {
  constructor(canvas, scene, butterflyTemplate) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });
    this.scene = scene;
    this.butterflyTemplate = butterflyTemplate;

    this.width = 160;
    this.height = 160;
    this.imageData = null;
    this.pixels32 = null;
    this.zbuf = null;

    // Detect endianness once for fast Uint32Array ABGR pixel writes
    const testBuf = new ArrayBuffer(4);
    new Uint32Array(testBuf)[0] = 0x0a0b0c0d;
    this.isLittleEndian = new Uint8Array(testBuf)[0] === 0x0d;

    this.resize();
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const cssW = Math.max(1, rect.width);
    const cssH = Math.max(1, rect.height);

    // Match the iconic chunky pixel density from the reference:
    // ~118-124px across portrait phone width, ~165-175px along desktop height
    const isPortrait = cssW < cssH;
    const pixelScale = isPortrait ? cssW / 122 : cssH / 168;
    const clampedScale = clamp(pixelScale, 2.8, 6.2);

    this.width = Math.max(96, Math.round(cssW / clampedScale));
    this.height = Math.max(96, Math.round(cssH / clampedScale));

    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.ctx.imageSmoothingEnabled = false;

    this.imageData = this.ctx.createImageData(this.width, this.height);
    this.pixels32 = new Uint32Array(this.imageData.data.buffer);
    this.zbuf = new Float32Array(this.width * this.height);
  }

  packColor(r, g, b) {
    const rr = r < 0 ? 0 : r > 255 ? 255 : r | 0;
    const gg = g < 0 ? 0 : g > 255 ? 255 : g | 0;
    const bb = b < 0 ? 0 : b > 255 ? 255 : b | 0;
    if (this.isLittleEndian) {
      return (255 << 24) | (bb << 16) | (gg << 8) | rr;
    }
    return (rr << 24) | (gg << 16) | (bb << 8) | 255;
  }

  render(t, camera) {
    const W = this.width;
    const H = this.height;
    const pixels32 = this.pixels32;
    const zbuf = this.zbuf;

    // Clear framebuffer to transparent so living lyrics behind the bouquet show through
    // and get naturally occluded by the 3D petals, leaves, and wrapping paper!
    pixels32.fill(0);
    zbuf.fill(1e9);

    // Camera basis from spherical orbit (yaw, pitch, dist) around (targetX, targetY, targetZ)
    const cyaw = Math.cos(camera.yaw);
    const syaw = Math.sin(camera.yaw);
    const cpitch = Math.cos(camera.pitch);
    const spitch = Math.sin(camera.pitch);

    const camX = camera.targetX + camera.dist * cpitch * syaw;
    const camY = camera.targetY + camera.dist * spitch;
    const camZ = camera.targetZ + camera.dist * cpitch * cyaw;

    const fwd = normalize3([camera.targetX - camX, camera.targetY - camY, camera.targetZ - camZ]);
    const right = normalize3(cross3(fwd, [0, 1, 0]));
    const up = cross3(right, fwd);

    const rx = right[0], ry = right[1], rz = right[2];
    const ux = up[0], uy = up[1], uz = up[2];
    const fx = fwd[0], fy = fwd[1], fz = fwd[2];

    // Focal length & composition:
    // Portrait (iPhone): center bouquet elegantly in the lower two-thirds so lyrics glow cleanly above it.
    // Landscape (desktop): position bouquet slightly right of the left-hand lyrics with poetic petal tuck.
    const isPortrait = W < H;
    const focal = isPortrait ? W * 1.40 : H * 1.16;
    const halfW = W * (isPortrait ? 0.50 : 0.60);
    const halfH = H * (isPortrait ? 0.60 : 0.50);

    // Key & fill lights anchored relative to camera so viewed side is always richly sculpted
    const keyL = normalize3([
      rx * 0.42 + ux * 0.68 - fx * 0.60,
      ry * 0.42 + uy * 0.68 - fy * 0.60,
      rz * 0.42 + uz * 0.68 - fz * 0.60,
    ]);
    const fillL = normalize3([
      -rx * 0.62 - ux * 0.15 - fx * 0.48,
      -ry * 0.62 - uy * 0.15 - fy * 0.48,
      -rz * 0.62 - uz * 0.15 - fz * 0.48,
    ]);
    const klx = keyL[0], kly = keyL[1], klz = keyL[2];
    const flx = fillL[0], fly = fillL[1], flz = fillL[2];

    const {
      count,
      tx, ty, tz,
      nx, ny, nz,
      r, g, b,
      ao,
      sx, sy, sz,
      swirl,
      tStart,
      dur,
    } = this.scene;

    // Gentle living breeze sway once assembled
    const breezePhase = t * 1.15;
    const breezeAmt = smoothstep(2.2, 3.6, t) * 0.016;
    const littleEndian = this.isLittleEndian;

    // Fill neighbor gap threshold when zoomed in tightly on the lilies & roses
    const allowCloseFill = camera.dist < 3.6;

    for (let i = 0; i < count; i++) {
      const start = tStart[i];
      let px, py, pz;
      let assembled = true;

      if (t < start + dur[i]) {
        assembled = false;
        const rawP = (t - start) / dur[i];
        const p = rawP <= 0 ? 0 : rawP >= 1 ? 1 : rawP;
        const inv = 1 - p;
        // Smooth cubic ease-out convergence
        const e = 1 - inv * inv * inv;

        let x = sx[i] + (tx[i] - sx[i]) * e;
        let y = sy[i] + (ty[i] - sy[i]) * e;
        let z = sz[i] + (tz[i] - sz[i]) * e;

        // Swirling vortex motion while particles gather
        const ang = inv * inv * swirl[i];
        if (ang > 0.001) {
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);
          const nxPos = x * ca - z * sa;
          const nzPos = x * sa + z * ca;
          x = nxPos;
          z = nzPos;
        }

        // Subtle airy drift while still dispersed in cloud
        if (p < 0.05) {
          const drift = (1 - p * 20) * 0.06;
          y += Math.sin(t * 2.1 + i * 0.013) * drift;
        }

        px = x;
        py = y;
        pz = z;
      } else {
        px = tx[i];
        py = ty[i];
        pz = tz[i];

        // Subtle organic breath/sway on upper blooms
        if (breezeAmt > 0 && py > 0.0) {
          const hFactor = py * breezeAmt;
          px += Math.sin(breezePhase + py * 1.4 + pz) * hFactor;
          pz += Math.cos(breezePhase * 0.85 + px * 1.3) * hFactor * 0.7;
        }
      }

      // Transform to camera space
      const dx = px - camX;
      const dy = py - camY;
      const dz = pz - camZ;

      const cz = dx * fx + dy * fy + dz * fz;
      if (cz <= 0.18) continue;

      const cx = dx * rx + dy * ry + dz * rz;
      const cy = dx * ux + dy * uy + dz * uz;

      const invZ = focal / cz;
      const sxPix = (halfW + cx * invZ) | 0;
      const syPix = (halfH - cy * invZ) | 0;

      if (sxPix < 0 || sxPix >= W || syPix < 0 || syPix >= H) continue;

      const idx = syPix * W + sxPix;
      if (cz >= zbuf[idx]) continue;

      // Dynamic botanical shading (key light + soft translucent backlight + fill light + AO)
      const nDotK = nx[i] * klx + ny[i] * kly + nz[i] * klz;
      const key = nDotK > 0 ? nDotK : 0;
      const back = nDotK < 0 ? -nDotK * 0.24 : 0;
      const nDotF = nx[i] * flx + ny[i] * fly + nz[i] * flz;
      const fill = nDotF > 0 ? nDotF * 0.24 : 0;

      // Slight warm glow boost while floating as sparkling dust particles
      const cloudBoost = assembled ? 1.0 : 1.08;
      const shade = (0.34 + 0.78 * key + back + fill) * ao[i] * cloudBoost;

      let cr = (r[i] * shade) | 0;
      let cg = (g[i] * shade) | 0;
      let cb = (b[i] * shade) | 0;
      if (cr > 255) cr = 255;
      if (cg > 255) cg = 255;
      if (cb > 255) cb = 255;

      const packed = littleEndian
        ? (255 << 24) | (cb << 16) | (cg << 8) | cr
        : (cr << 24) | (cg << 16) | (cb << 8) | 255;

      zbuf[idx] = cz;
      pixels32[idx] = packed;

      // Gentle depth-biased 2x2 micro-fill ONLY when zoomed in very close so petals stay velvety solid
      if (assembled && allowCloseFill && cz < 2.95) {
        const zFill = cz + 0.024;
        if (sxPix + 1 < W) {
          const i1 = idx + 1;
          if (zFill < zbuf[i1]) {
            zbuf[i1] = zFill;
            pixels32[i1] = packed;
          }
        }
        if (syPix + 1 < H) {
          const i2 = idx + W;
          if (zFill < zbuf[i2]) {
            zbuf[i2] = zFill;
            pixels32[i2] = packed;
          }
        }
      }
    }

    // Render animated iridescent Blue Morpho butterfly once assembly nears completion
    if (t > 1.85) {
      this.renderButterfly(t, camX, camY, camZ, rx, ry, rz, ux, uy, uz, fx, fy, fz, focal, halfW, halfH);
    }

    this.ctx.putImageData(this.imageData, 0, 0);
  }

  renderButterfly(t, camX, camY, camZ, rx, ry, rz, ux, uy, uz, fx, fy, fz, focal, halfW, halfH) {
    const W = this.width;
    const H = this.height;
    const pixels32 = this.pixels32;
    const zbuf = this.zbuf;

    // Graceful 3D orbital figure-8 path weaving around the bouquet & sweeping past front lilies
    const bt = t - 2.1;
    const fadeIn = smoothstep(1.85, 2.75, t);

    // At t ~ 3.0s (frame 00:03), butterfly is prominently on the front-left of the bouquet,
    // then flutters gracefully right across the front lilies (frames 00:04 - 00:05)!
    const orbitAngle = -0.82 + bt * 0.56;
    const rad = 1.08 + 0.16 * Math.sin(bt * 1.7) + (1 - fadeIn) * 0.8;
    const bx = Math.sin(orbitAngle) * rad;
    const bz = Math.cos(orbitAngle) * rad + 0.16;
    const by = 0.58 + 0.30 * Math.sin(bt * 1.15 - 0.5) + 0.08 * Math.cos(bt * 2.9);

    // Velocity tangent for natural heading
    const dt = 0.04;
    const nextA = orbitAngle + dt * 0.56;
    const nextR = 1.08 + 0.16 * Math.sin((bt + dt) * 1.7);
    const nbx = Math.sin(nextA) * nextR;
    const nbz = Math.cos(nextA) * nextR + 0.16;
    const nby = 0.58 + 0.30 * Math.sin((bt + dt) * 1.15 - 0.5) + 0.08 * Math.cos((bt + dt) * 2.9);

    const bFwd = normalize3([nbx - bx, nby - by, nbz - bz]);
    const bRight = normalize3(cross3(bFwd, [0, 1, 0]));
    const bUp = cross3(bRight, bFwd);

    // Expressive wing flapping with slight natural beat variation
    const flap = Math.sin(t * 14.5) * 0.85 + 0.22;
    const cFlap = Math.cos(flap);
    const sFlap = Math.sin(flap);
    // Iridescent blue shimmer changes brightness as wings tilt!
    const shimmer = 0.82 + 0.36 * Math.max(0, Math.sin(flap + 0.5));

    const pts = this.butterflyTemplate;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const sides = p.isBody ? [1] : [-1, 1];

      for (let sIdx = 0; sIdx < sides.length; sIdx++) {
        const side = sides[sIdx];
        const lx = p.isBody ? 0 : side * p.x * cFlap;
        const ly = p.y;
        const lz = p.isBody ? 0 : p.x * sFlap;

        const wx = bx + bRight[0] * lx + bFwd[0] * ly + bUp[0] * lz;
        const wy = by + bRight[1] * lx + bFwd[1] * ly + bUp[1] * lz;
        const wz = bz + bRight[2] * lx + bFwd[2] * ly + bUp[2] * lz;

        const dx = wx - camX;
        const dy = wy - camY;
        const dz = wz - camZ;

        const cz = dx * fx + dy * fy + dz * fz;
        if (cz <= 0.18) continue;

        const cx = dx * rx + dy * ry + dz * rz;
        const cy = dx * ux + dy * uy + dz * uz;

        const invZ = focal / cz;
        const sxPix = (halfW + cx * invZ) | 0;
        const syPix = (halfH - cy * invZ) | 0;

        if (sxPix < 0 || sxPix >= W || syPix < 0 || syPix >= H) continue;

        const idx = syPix * W + sxPix;
        if (cz >= zbuf[idx]) continue;

        const lit = (p.isBody ? 1.0 : shimmer) * fadeIn;
        const packed = this.packColor(p.col[0] * lit, p.col[1] * lit, p.col[2] * lit);
        zbuf[idx] = cz;
        pixels32[idx] = packed;
      }
    }
  }
}
