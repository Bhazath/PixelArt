const canvas = document.getElementById("pixelCanvas");
const ctx = canvas.getContext("2d");

const W = 680;
const H = 840;
canvas.width = W;
canvas.height = H;

// Deterministic noise for botanical veining, raised papillae & organic curl
function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function noise2(x, y) {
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
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

// 3D Vector Math
function rot3D(x, y, z, rx, ry, rz) {
  // Rotate X (pitch)
  let y1 = y * Math.cos(rx) - z * Math.sin(rx);
  let z1 = y * Math.sin(rx) + z * Math.cos(rx);
  // Rotate Y (yaw)
  let x2 = x * Math.cos(ry) + z1 * Math.sin(ry);
  let z2 = -x * Math.sin(ry) + z1 * Math.cos(ry);
  // Rotate Z (roll)
  let x3 = x2 * Math.cos(rz) - y1 * Math.sin(rz);
  let y3 = x2 * Math.sin(rz) + y1 * Math.cos(rz);
  return [x3, y3, z2];
}

// Perspective camera projection
const FOV = 620;
function project(x, y, z) {
  const scale = FOV / (FOV + z);
  return {
    sx: W * 0.5 + (x - W * 0.5) * scale,
    sy: H * 0.5 + (y - H * 0.5) * scale,
    scale
  };
}

const particles = [];
const ciliaHairs = [];
const horizontalStrands = [];

// Light direction (top-front-left studio key light)
const LIGHT = (() => {
  const lx = -0.35, ly = -0.55, lz = -0.75;
  const len = Math.hypot(lx, ly, lz);
  return [lx / len, ly / len, lz / len];
})();

// Mouse 3D wind interaction
const mouse = { x: -9999, y: -9999, active: false };
canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = ((e.clientX - rect.left) / rect.width) * W;
  mouse.y = ((e.clientY - rect.top) / rect.height) * H;
  mouse.active = true;
});
canvas.addEventListener("mouseleave", () => {
  mouse.active = false;
});

function addPoint3D(x, y, z, r, g, b, flex, phase, size = 1.75) {
  const p = {
    hx: x,
    hy: y,
    hz: z,
    x,
    y,
    z,
    sx: x,
    sy: y,
    vx: 0,
    vy: 0,
    vz: 0,
    r: Math.min(255, Math.max(0, Math.round(r))),
    g: Math.min(255, Math.max(0, Math.round(g))),
    b: Math.min(255, Math.max(0, Math.round(b))),
    flex,
    phase: phase + hash2(x, y) * 1.1,
    size
  };
  particles.push(p);
  return p;
}

function addCilia3D(anchorPoint, dx, dy, dz, len, alpha) {
  const d = Math.hypot(dx, dy, dz) || 1;
  ciliaHairs.push({
    p: anchorPoint,
    dx: dx / d,
    dy: dy / d,
    dz: dz / d,
    len,
    alpha
  });
}

// 1. Build 3D Cylindrical Stems & Curved Leaves
function buildStem3D(p0, p1, p2, radius, phase) {
  const steps = 260;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    const cx = inv * inv * p0[0] + 2 * inv * t * p1[0] + t * t * p2[0];
    const cy = inv * inv * p0[1] + 2 * inv * t * p1[1] + t * t * p2[1];
    const cz = inv * inv * p0[2] + 2 * inv * t * p1[2] + t * t * p2[2];

    const r = radius * (1 - t * 0.28);
    const ringPts = Math.ceil(r * 4.5);
    for (let k = 0; k < ringPts; k++) {
      const a = (k / ringPts) * Math.PI * 2 + hash2(i, k) * 0.5;
      const nx = Math.cos(a);
      const nz = Math.sin(a);
      const ndotl = Math.max(0.22, nx * LIGHT[0] + nz * LIGHT[2]);
      const grain = 0.8 + hash2(i * 3, k) * 0.35;

      addPoint3D(
        cx + nx * r,
        cy + (hash2(k, i) - 0.5) * 1.5,
        cz + nz * r,
        24 * ndotl * grain,
        92 * ndotl * grain,
        20 * ndotl * grain,
        t * 0.45,
        phase,
        1.8
      );
    }
  }
}

function buildLeaf3D(origin, rot, length, width, phase) {
  const steps = 90;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const w = Math.sin(Math.pow(t, 0.65) * Math.PI) * width;
    const archZ = -Math.sin(t * Math.PI) * 18;
    const droopY = Math.pow(t, 1.9) * 24;

    const cols = Math.max(1, Math.ceil(w * 2.2));
    for (let c = -cols; c <= cols; c++) {
      const u = c / cols;
      const cupZ = Math.abs(u) * 4;
      const [lx, ly, lz] = rot3D(
        t * length,
        droopY + u * w * 0.3,
        archZ + u * w + cupZ,
        rot[0],
        rot[1],
        rot[2]
      );
      const shade = 0.55 + (1 - Math.abs(u)) * 0.45 + (hash2(i, c) - 0.5) * 0.2;
      addPoint3D(
        origin[0] + lx,
        origin[1] + ly,
        origin[2] + lz,
        26 * shade,
        96 * shade,
        22 * shade,
        0.25 + t * 0.75,
        phase,
        1.7
      );
    }
  }
}

// 2. Build Top Upright 3D Lime-Green Lily Bud
function buildTopBud3D(origin, rot, length, radius, phase) {
  const steps = 105;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const profile = Math.sin(Math.pow(t, 0.68) * Math.PI);
    const r = profile * radius;
    const ring = Math.max(4, Math.ceil(r * 3.8));

    for (let k = 0; k < ring; k++) {
      const a = (k / ring) * Math.PI * 2 + hash2(i, k) * 0.25;
      // 3-ribbed botanical bud cross-section
      const rib = 1 + 0.14 * Math.cos(a * 3);
      const pxLocal = Math.cos(a) * r * rib;
      const pzLocal = Math.sin(a) * r * rib;
      const pyLocal = -t * length;

      const [wx, wy, wz] = rot3D(pxLocal, pyLocal, pzLocal, rot[0], rot[1], rot[2]);
      const [nx, ny, nz] = rot3D(Math.cos(a), 0.2, Math.sin(a), rot[0], rot[1], rot[2]);
      const light = Math.max(0.32, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2] + 0.35);

      const pt = addPoint3D(
        origin[0] + wx,
        origin[1] + wy,
        origin[2] + wz,
        158 * light,
        182 * light,
        36 * light,
        0.45 + t * 0.55,
        phase,
        1.7
      );

      if (noise2(wx * 0.16, wy * 0.16) > 0.77) {
        pt.r *= 0.35;
        pt.g *= 0.32;
        pt.b *= 0.25;
      }

      if (Math.abs(nz) < 0.35 && i % 3 === 0) {
        addCilia3D(pt, nx, ny, nz, 7 + hash2(i, k) * 6, 0.32);
      }
    }
  }
}

// 3. Build Lower-Right Drooping 3D Wilted Bud
function buildDroopingBud3D(origin, phase) {
  // Arching pedicel hook
  for (let i = 0; i <= 45; i++) {
    const t = i / 45;
    const sx = origin[0] - 34 + t * 34;
    const sy = origin[1] + 20 - Math.sin(t * Math.PI) * 28;
    const sz = origin[2] - 8 + t * 8;
    for (let k = -2; k <= 2; k++) {
      addPoint3D(sx, sy + k, sz, 45, 112, 28, 0.3 + t * 0.25, phase, 1.7);
    }
  }

  // 5 drooping 3D fluted yellow-gold tepals
  const tepalAngles = [-0.85, -0.35, 0.12, 0.62, 1.15];
  tepalAngles.forEach((yaw, idx) => {
    const len = 98 - Math.abs(idx - 2) * 7;
    const maxW = 16;
    const steps = 82;

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const flareOut = Math.sin(t * Math.PI * 0.85) * 32;
      const recurve = Math.pow(t, 2.5) * (idx % 2 === 0 ? -16 : 14);
      const halfW = Math.sin(Math.pow(t, 0.7) * Math.PI) * maxW;

      const cols = Math.max(2, Math.ceil(halfW * 2.3));
      for (let c = -cols; c <= cols; c++) {
        const u = c / cols;
        // Local 3D coordinates before yaw rotation
        const lx = u * halfW;
        const ly = Math.pow(t, 0.9) * len;
        const lz = -(flareOut + recurve) + Math.cos(u * Math.PI * 1.4) * 4;

        const [wx, wy, wz] = rot3D(lx, ly, lz, 0.12, yaw, (idx - 2) * 0.24);
        const [nx, ny, nz] = rot3D(u * 0.6, 0.25, -0.8, 0.12, yaw, (idx - 2) * 0.24);
        const light = Math.max(0.35, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2] + 0.35);

        const n = noise2(wx * 0.11, wy * 0.11);
        const rim = Math.pow(Math.abs(u), 2.1);

        let r = ((216 + (n - 0.5) * 36) * (1 - rim * 0.32) + 152 * rim * 0.32) * light;
        let g = ((184 + (n - 0.5) * 36) * (1 - rim * 0.58) + 64 * rim * 0.58) * light;
        let b = (40 + n * 24) * light;

        if (Math.abs(u) < 0.12 || (n > 0.76 && t > 0.25)) {
          r *= 0.52;
          g *= 0.42;
          b *= 0.42;
        }

        const pt = addPoint3D(
          origin[0] + wx,
          origin[1] + wy,
          origin[2] + wz,
          r,
          g,
          b,
          0.25 + Math.pow(t, 1.2) * 0.95,
          phase + idx * 0.45,
          1.7
        );

        if (Math.abs(u) > 0.86 && i % 3 === 0) {
          addCilia3D(pt, nx, ny, nz, 8 + hash2(i, c) * 9, 0.4);
        }
      }
    }
  });
}

// 4. Build True 3D Sculpted Stargazer Lily (Trumpet Cup + Recurved Petals + 3D Normal Shading)
function buildLily3D(center, flowerRot, scale, petalOverrides, phase) {
  const [cx, cy, cz] = center;
  const [frx, fry, frz] = flowerRot;

  for (let pIdx = 0; pIdx < 6; pIdx++) {
    const isInner = pIdx % 2 === 1;
    const ov = petalOverrides[pIdx] || {};
    const azim = (pIdx * Math.PI * 2) / 6 + (ov.azimOffset || 0);
    const pLen = (ov.len || (isInner ? 136 : 146)) * scale;
    const pMaxW = (ov.width || (isInner ? 35 : 32)) * scale;
    const cupAngle = ov.cupAngle ?? (isInner ? 0.62 : 0.72); // Forward trumpet flare
    const recurveAmt = ov.recurve ?? (isInner ? 0.95 : 1.18); // Backward tip curl
    const twistAmt = ov.twist ?? 0.25;
    const wavePhase = ov.wavePhase ?? pIdx * 1.4;
    const pPhase = phase + pIdx * 0.75;

    const stepsLen = 112;
    const maxStepsW = 34;

    for (let i = 2; i <= stepsLen; i++) {
      const t = i / stepsLen; // 0 = throat, 1 = recurved tip

      // 3D Parametric Spine of a real Stargazer Lily Petal:
      // Starts pointing forward toward viewer (-Z) out of the trumpet throat,
      // then arches outward and curls strongly backward (+Z) at the tip!
      const theta = cupAngle - Math.pow(t, 1.65) * recurveAmt;
      const ds = pLen / stepsLen;

      // Integrate radial & depth position along the curved 3D spine
      const rSpine = pLen * (t * Math.cos(cupAngle * 0.45) + 0.16 * Math.sin(t * Math.PI));
      const zSpine =
        -pLen * 0.42 * Math.sin(t * Math.PI * 0.82) + // Trumpet cup coming forward toward camera
        pLen * 0.58 * Math.pow(t, 2.35) * recurveAmt; // Outer half curling dramatically backward!

      // Tangent vector along spine for accurate 3D surface normals
      const tangentR = Math.cos(theta);
      const tangentZ = -Math.sin(theta);

      // Ruffled Stargazer petal width profile
      const baseSilhouette = Math.pow(Math.sin(Math.pow(t, 0.66) * Math.PI), 0.76);
      const marginWave = Math.sin(t * 15 + wavePhase) * 0.15 * Math.sin(t * Math.PI);
      const halfW = pMaxW * (baseSilhouette + marginWave);

      const wCount = Math.max(1, Math.round((halfW / pMaxW) * maxStepsW));

      for (let j = -wCount; j <= wCount; j++) {
        const u = j / wCount; // -1 to +1 across petal width

        // Transverse V-fold (keeled midrib) + ruffled edge curl in 3D
        const keelZ = Math.abs(u) * 7.5 * scale * (1 - t * 0.4);
        const edgeRuffleZ = Math.pow(Math.abs(u), 2.3) * Math.sin(t * 13 + wavePhase) * 7.5 * scale;
        const twistAngle = u * twistAmt * t;

        // Local 3D coordinates before azimuth & flower orientation
        const lr = rSpine - tangentZ * (keelZ + edgeRuffleZ) * 0.25;
        const lw = u * halfW;
        const lz = zSpine + tangentR * (keelZ + edgeRuffleZ) + Math.sin(twistAngle) * lw * 0.35;

        // Rotate petal around flower axis (azimuth)
        const pxAz = lr * Math.cos(azim) - lw * Math.sin(azim);
        const pyAz = lr * Math.sin(azim) + lw * Math.cos(azim);
        const pzAz = lz;

        // Rotate whole flower head in 3D space
        const [wx, wy, wz] = rot3D(pxAz, pyAz, pzAz, frx, fry, frz);

        // Compute true 3D surface normal for realistic lighting & fold shadows
        const nLocalR = -tangentZ + u * 0.25;
        const nLocalW = u * 0.48 + Math.cos(t * 13 + wavePhase) * u * u * 0.35;
        const nLocalZ = -tangentR; // Points toward camera (-Z) when facing forward, flips away when recurved!

        const nxAz = nLocalR * Math.cos(azim) - nLocalW * Math.sin(azim);
        const nyAz = nLocalR * Math.sin(azim) + nLocalW * Math.cos(azim);
        const [nx, ny, nz] = rot3D(nxAz, nyAz, nLocalZ, frx, fry, frz);
        const nLen = Math.hypot(nx, ny, nz) || 1;
        const unx = nx / nLen, uny = ny / nLen, unz = nz / nLen;

        // Directional + ambient + rim lighting
        const dotL = unx * LIGHT[0] + uny * LIGHT[1] + unz * LIGHT[2];
        const shade = Math.max(0.26, Math.min(1.22, 0.56 + dotL * 0.62));

        // Stargazer Lily Color Anatomy:
        const throat = Math.max(0, 1 - t * 3.1) * (1 - Math.abs(u) * 0.6);
        const nectarRay = Math.max(0, 1 - Math.abs(u) * 3.8) * Math.max(0, 1 - t * 1.45);
        const nVal = noise2(wx * 0.07, wy * 0.07);

        let r = (224 * (1 - throat) + 178 * throat) * shade;
        let g = (26 * (1 - throat) + 205 * throat) * shade;
        let b = (68 * (1 - throat) + 32 * throat) * shade;

        // Chartreuse-yellow nectar groove
        r += nectarRay * 56 * shade;
        g += nectarRay * 116 * shade;

        // Pale frosted pink-white ruffled edge
        const edgeGlow = Math.pow(Math.abs(u), 3.2) * (0.45 + 0.55 * t);
        r = r * (1 - edgeGlow * 0.68) + 245 * (edgeGlow * 0.68);
        g = g * (1 - edgeGlow * 0.68) + 208 * (edgeGlow * 0.68);
        b = b * (1 - edgeGlow * 0.68) + 220 * (edgeGlow * 0.68);

        // Raised dark burgundy papillae speckles
        const spotField = noise2(t * 25 + pIdx * 17.3, u * 17 + wavePhase);
        const spotDetail = hash2(Math.round(t * 65), Math.round(u * 35 + pIdx * 11));
        if (t > 0.14 && t < 0.82 && Math.abs(u) < 0.82 && spotField > 0.71 && spotDetail > 0.35) {
          r = (44 + nVal * 18) * (0.6 + shade * 0.4);
          g = (5 + nVal * 8) * (0.6 + shade * 0.4);
          b = (16 + nVal * 10) * (0.6 + shade * 0.4);
        }

        const jx = (hash2(i * 7 + pIdx, j * 13) - 0.5) * 1.2;
        const jy = (hash2(j * 11, i * 5 + pIdx) - 0.5) * 1.2;

        const pt = addPoint3D(
          cx + wx + jx,
          cy + wy + jy,
          cz + wz,
          r,
          g,
          b,
          0.16 + Math.pow(t, 1.2) * 1.25,
          pPhase,
          1.75
        );

        // Fuzzy white cilia hairs radiating along outer petal rim in 3D
        if (Math.abs(j) >= wCount - 1 && i % 2 === 0 && t > 0.14) {
          const outAz = azim + (u > 0 ? 1.45 : -1.45);
          const [hx, hy, hz] = rot3D(Math.cos(outAz), Math.sin(outAz), -0.25, frx, fry, frz);
          addCilia3D(pt, hx, hy, hz, 7 + hash2(i, j + pIdx) * 11, 0.38);
        }
      }
    }
  }

  // 5. 3D Curved Stamens + Rust-Orange Pollen Anthers + Olive Stigma Pistil
  for (let s = 0; s < 6; s++) {
    const sAzim = (s * Math.PI * 2) / 6 + 0.35;
    const sLen = (86 + (s % 2) * 12) * scale;
    const steps = 34;

    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      // Stamens emerge forward (-Z) out of the trumpet throat and arch gracefully
      const sr = Math.pow(t, 1.35) * sLen * 0.68;
      const sz = -t * sLen * 0.78 + Math.pow(t, 2.2) * 26 * scale;
      const sxAz = sr * Math.cos(sAzim);
      const syAz = sr * Math.sin(sAzim);
      const [wx, wy, wz] = rot3D(sxAz, syAz, sz, frx, fry, frz);

      addPoint3D(
        cx + wx,
        cy + wy,
        cz + wz,
        165 + t * 32,
        202 - t * 25,
        38,
        0.2 + t * 1.2,
        phase + s * 0.4,
        1.65
      );
    }

    // Anther capsule at stamen tip
    const srTip = sLen * 0.68;
    const szTip = -sLen * 0.78 + 26 * scale;
    const [tx, ty, tz] = rot3D(srTip * Math.cos(sAzim), srTip * Math.sin(sAzim), szTip, frx, fry, frz);

    for (let u = -7; u <= 7; u += 0.85) {
      for (let v = -2.6; v <= 2.6; v += 0.85) {
        if ((u * u) / 49 + (v * v) / 6.8 <= 1.0) {
          const [ax, ay, az] = rot3D(u * scale, v * scale, 0, frx + 0.4, fry + sAzim, 0.6);
          const sh = 0.75 + hash2(Math.round(u * 3), Math.round(v * 3)) * 0.38;
          addPoint3D(
            cx + tx + ax,
            cy + ty + ay,
            cz + tz + az,
            195 * sh,
            74 * sh,
            14 * sh,
            1.4,
            phase + s * 0.4,
            1.8
          );
        }
      }
    }
  }

  // Central green pistil
  const pLen = 96 * scale;
  for (let k = 0; k <= 30; k++) {
    const t = k / 30;
    const pr = Math.pow(t, 1.4) * pLen * 0.55;
    const pz = -t * pLen * 0.85 + Math.pow(t, 2.1) * 20 * scale;
    const [wx, wy, wz] = rot3D(pr * 0.7, pr * 0.7, pz, frx, fry, frz);
    addPoint3D(cx + wx, cy + wy, cz + wz, 130, 182, 46, 0.2 + t * 1.2, phase + 2.1, 1.7);
  }
  const [stx, sty, stz] = rot3D(pLen * 0.38, pLen * 0.38, -pLen * 0.85 + 20 * scale, frx, fry, frz);
  for (let y = -4; y <= 4; y++) {
    for (let x = -4; x <= 4; x++) {
      if (x * x + y * y <= 14) {
        const sh = 0.75 + hash2(x, y) * 0.35;
        addPoint3D(cx + stx + x, cy + sty + y, cz + stz, 80 * sh, 122 * sh, 34 * sh, 1.4, phase + 2.1, 1.8);
      }
    }
  }
}

// ============================================================================
// BUILD THE 3D BOUQUET COMPOSITION
// ============================================================================
buildStem3D([345, 830, 30], [325, 560, 15], [275, 255, 5], 4.4, 0.0);
buildStem3D([348, 830, 30], [375, 580, 12], [445, 365, -5], 4.6, 1.1);
buildStem3D([345, 830, 30], [320, 700, 18], [285, 605, 0], 4.2, 2.1);
buildStem3D([346, 830, 30], [368, 430, 22], [398, 155, 18], 3.8, 0.7);

buildLeaf3D([340, 485, 18], [0.2, 0.3, -2.55], 95, 14, 0.5);
buildLeaf3D([358, 420, 18], [0.15, -0.3, -0.62], 88, 13, 1.3);
buildLeaf3D([332, 600, 18], [0.2, 0.25, -2.65], 90, 13, 2.2);

buildTopBud3D([398, 155, 18], [0.05, -0.1, 0.12], 116, 20, 0.7);
buildDroopingBud3D([472, 540, -5], 2.4);

// LILY 1: Upper-Left (tilted forward-left in 3D with strongly recurved petals)
buildLily3D(
  [262, 245, -10],
  [0.32, -0.48, -0.25],
  0.96,
  [
    { len: 148, recurve: 1.25, cupAngle: 0.65 },
    { len: 132, recurve: 1.05, cupAngle: 0.58 },
    { len: 142, recurve: 1.28, cupAngle: 0.72 },
    { len: 136, recurve: 1.12, cupAngle: 0.62 },
    { len: 146, recurve: 1.32, cupAngle: 0.75 },
    { len: 128, recurve: 0.95, cupAngle: 0.55 }
  ],
  0.2
);

// LILY 2: Mid-Right (tilted forward-right in 3D)
buildLily3D(
  [448, 365, -18],
  [0.28, 0.52, 0.22],
  1.02,
  [
    { len: 158, recurve: 1.3, cupAngle: 0.68 },
    { len: 138, recurve: 1.05, cupAngle: 0.6 },
    { len: 148, recurve: 1.24, cupAngle: 0.72 },
    { len: 142, recurve: 1.15, cupAngle: 0.62 },
    { len: 152, recurve: 1.35, cupAngle: 0.75 },
    { len: 136, recurve: 1.02, cupAngle: 0.58 }
  ],
  1.5
);

// LILY 3: Lower-Left (tilted upward-left with dramatic curling wing petals)
buildLily3D(
  [275, 595, -14],
  [-0.35, -0.42, -0.18],
  0.98,
  [
    { len: 142, recurve: 1.22, cupAngle: 0.66 },
    { len: 136, recurve: 1.18, cupAngle: 0.62 },
    { len: 154, recurve: 1.38, cupAngle: 0.76 },
    { len: 132, recurve: 1.08, cupAngle: 0.58 },
    { len: 144, recurve: 1.26, cupAngle: 0.7 },
    { len: 148, recurve: 1.32, cupAngle: 0.72 }
  ],
  2.8
);

// Build horizontal wispy point-lines across the bouquet
function buildHorizontalThreads() {
  const bands = 95;
  const buckets = Array.from({ length: bands }, () => []);

  for (let i = 0; i < particles.length; i += 4) {
    const p = particles[i];
    if (p.hy > 65 && p.hy < 735) {
      const b = Math.min(bands - 1, Math.floor((p.hy / H) * bands));
      buckets[b].push(p);
    }
  }

  for (let b = 0; b < bands; b++) {
    const bucket = buckets[b];
    if (bucket.length < 2) continue;
    bucket.sort((a, b) => a.hx - b.hx);

    for (let t = 0; t < 6; t++) {
      const idxA = Math.floor(hash2(b, t * 3) * (bucket.length - 1));
      const idxB = Math.min(
        bucket.length - 1,
        idxA + 1 + Math.floor(hash2(t * 7, b) * (bucket.length - idxA - 1))
      );
      const a = bucket[idxA];
      const c = bucket[idxB];
      const dx = Math.abs(c.hx - a.hx);
      const dy = Math.abs(c.hy - a.hy);

      if (dx > 28 && dx < 280 && dy < 16) {
        horizontalStrands.push({
          a,
          b: c,
          alpha: 0.06 + hash2(b + t, t) * 0.13
        });
      }
    }
  }
}

buildHorizontalThreads();

// ============================================================================
// ANIMATION LOOP WITH DEPTH (Z) SORTING & 3D WIND TURBULENCE
// ============================================================================
let time = 0;

function animate() {
  time += 0.026;

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, W, H);

  // 1. Update 3D positions & perspective projection for every pixel particle
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];

    const swayX = Math.sin(time * 1.25 + p.phase + p.hy * 0.011) * 5.8;
    const rippleZ = Math.cos(time * 2.1 + p.hx * 0.03 + p.phase) * 6.5;
    const liftY = Math.sin(time * 1.7 + p.hx * 0.03 + p.phase) * 2.2;

    let tx = p.hx + swayX * p.flex;
    let ty = p.hy + liftY * p.flex;
    let tz = p.hz + rippleZ * p.flex;

    if (mouse.active) {
      const dx = p.sx - mouse.x;
      const dy = p.sy - mouse.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 9000 && d2 > 1) {
        const d = Math.sqrt(d2);
        const force = (1 - d / 95) * 28 * p.flex;
        tx += (dx / d) * force;
        ty += (dy / d) * force;
        tz += force * 0.7;
      }
    }

    p.vx = (p.vx + (tx - p.x) * 0.11) * 0.79;
    p.vy = (p.vy + (ty - p.y) * 0.11) * 0.79;
    p.vz = (p.vz + (tz - p.z) * 0.11) * 0.79;

    p.x += p.vx;
    p.y += p.vy;
    p.z += p.vz;

    const proj = project(p.x, p.y, p.z);
    p.sx = proj.sx;
    p.sy = proj.sy;
    p.psize = p.size * proj.scale;
  }

  // 2. Depth-sort back-to-front so overlapping 3D petals & stamens occlude properly
  particles.sort((a, b) => b.z - a.z);

  // 3. Draw horizontal point-line strands
  ctx.lineWidth = 0.75;
  for (let i = 0; i < horizontalStrands.length; i++) {
    const s = horizontalStrands[i];
    ctx.strokeStyle = `rgba(225, 222, 224, ${s.alpha})`;
    ctx.beginPath();
    ctx.moveTo(s.a.sx, s.a.sy);
    ctx.lineTo(s.b.sx, s.b.sy);
    ctx.stroke();
  }

  // 4. Draw 3D-projected white cilia hairs along petal edges
  ctx.lineWidth = 0.65;
  for (let i = 0; i < ciliaHairs.length; i++) {
    const h = ciliaHairs[i];
    const flutter = Math.sin(time * 3.1 + h.p.phase) * 0.25;
    const tip = project(
      h.p.x + (h.dx + flutter * 0.3) * h.len,
      h.p.y + h.dy * h.len,
      h.p.z + h.dz * h.len
    );
    ctx.strokeStyle = `rgba(245, 238, 240, ${h.alpha})`;
    ctx.beginPath();
    ctx.moveTo(h.p.sx, h.p.sy);
    ctx.lineTo(tip.sx, tip.sy);
    ctx.stroke();
  }

  // 5. Render depth-sorted 3D pixel particles
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    ctx.fillStyle = `rgb(${p.r},${p.g},${p.b})`;
    ctx.fillRect(Math.round(p.sx), Math.round(p.sy), p.psize, p.psize);
  }

  requestAnimationFrame(animate);
}

animate();