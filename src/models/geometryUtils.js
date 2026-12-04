import * as THREE from 'three';

/**
 * Polynomial smooth minimum for organic rounded fillets.
 */
export function smoothMin(a, b, k = 0.08) {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/**
 * Signed distance to a 2D rounded rectangle centered at origin.
 */
export function sdRoundedRect(x, z, halfW, halfD, r) {
  const rx = Math.min(r, halfW);
  const rz = Math.min(r, halfD);
  const qx = Math.abs(x) - (halfW - rx);
  const qz = Math.abs(z) - (halfD - rz);
  const outX = Math.max(qx, 0);
  const outZ = Math.max(qz, 0);
  return Math.hypot(outX, outZ) + Math.min(Math.max(qx, qz), 0) - Math.min(rx, rz);
}

/**
 * Signed distance to a 2D ellipse centered at (cx, cz) with radii (rx, rz) and optional rotation.
 */
export function sdRotatedEllipse(x, z, cx, cz, rx, rz, angle = 0) {
  const dx = x - cx;
  const dz = z - cz;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const lx = dx * c + dz * s;
  const lz = -dx * s + dz * c;
  // Normalized approximate radial distance scaled to world units
  const k0 = Math.hypot(lx / rx, lz / rz);
  if (k0 < 1e-6) return -Math.min(rx, rz);
  const k1 = Math.hypot(lx / (rx * rx), lz / (rz * rz));
  return (k0 * (k0 - 1)) / k1;
}

/**
 * Samples a rounded rectangle (stadium when r === halfD) perimeter uniformly by arc length.
 * Returns an array of { x, z, nx, nz } points ordered counter-clockwise in XZ.
 */
export function sampleRoundedRectPerimeter(halfW, halfD, radius, totalSamples = 128) {
  const r = Math.max(0.001, Math.min(radius, halfW - 0.001, halfD - 0.001));
  const straightX = Math.max(0, (halfW - r) * 2);
  const straightZ = Math.max(0, (halfD - r) * 2);
  const cornerLen = (Math.PI * 0.5) * r;
  const totalLen = 2 * straightX + 2 * straightZ + 4 * cornerLen;

  const cx = halfW - r;
  const cz = halfD - r;

  // Segments:
  // 0: Right straight (+cx, -cz -> +cz)
  // 1: Front-right corner (+cx, +cz), angle 0 -> pi/2
  // 2: Front straight (+cx -> -cx, +halfD)
  // 3: Front-left corner (-cx, +cz), angle pi/2 -> pi
  // 4: Left straight (-halfW, +cz -> -cz)
  // 5: Back-left corner (-cx, -cz), angle pi -> 3pi/2
  // 6: Back straight (-cx -> +cx, -halfD)
  // 7: Back-right corner (+cx, -cz), angle 3pi/2 -> 2pi
  const segLengths = [
    straightZ,
    cornerLen,
    straightX,
    cornerLen,
    straightZ,
    cornerLen,
    straightX,
    cornerLen,
  ];

  const points = [];
  for (let i = 0; i < totalSamples; i++) {
    let dist = (i / totalSamples) * totalLen;
    let seg = 0;
    while (seg < 7 && dist > segLengths[seg]) {
      dist -= segLengths[seg];
      seg++;
    }
    const t = segLengths[seg] > 1e-6 ? dist / segLengths[seg] : 0;

    let x = 0;
    let z = 0;
    let nx = 0;
    let nz = 0;

    switch (seg) {
      case 0:
        x = halfW;
        z = -cz + t * straightZ;
        nx = 1;
        nz = 0;
        break;
      case 1: {
        const a = t * Math.PI * 0.5;
        nx = Math.cos(a);
        nz = Math.sin(a);
        x = cx + r * nx;
        z = cz + r * nz;
        break;
      }
      case 2:
        x = cx - t * straightX;
        z = halfD;
        nx = 0;
        nz = 1;
        break;
      case 3: {
        const a = Math.PI * 0.5 + t * Math.PI * 0.5;
        nx = Math.cos(a);
        nz = Math.sin(a);
        x = -cx + r * nx;
        z = cz + r * nz;
        break;
      }
      case 4:
        x = -halfW;
        z = cz - t * straightZ;
        nx = -1;
        nz = 0;
        break;
      case 5: {
        const a = Math.PI + t * Math.PI * 0.5;
        nx = Math.cos(a);
        nz = Math.sin(a);
        x = -cx + r * nx;
        z = -cz + r * nz;
        break;
      }
      case 6:
        x = -cx + t * straightX;
        z = -halfD;
        nx = 0;
        nz = -1;
        break;
      case 7:
      default: {
        const a = Math.PI * 1.5 + t * Math.PI * 0.5;
        nx = Math.cos(a);
        nz = Math.sin(a);
        x = cx + r * nx;
        z = -cz + r * nz;
        break;
      }
    }

    points.push({ x, z, nx, nz });
  }

  return points;
}

/**
 * Builds a smooth lofted shell from rings ordered bottom-to-top (or top-to-bottom).
 * Each ring: { y, halfW, halfD, radius }.
 * Optional capBottomY / capTopY adds a smooth center pole at (0, capY, 0).
 */
export function buildLoftedPebbleShell(rings, radialSegments = 128, { capBottomY = null, capTopY = null, inward = false } = {}) {
  const positions = [];
  const uvs = [];
  const indices = [];

  const ringCount = rings.length;
  for (let rIdx = 0; rIdx < ringCount; rIdx++) {
    const ring = rings[rIdx];
    const pts = sampleRoundedRectPerimeter(ring.halfW, ring.halfD, ring.radius, radialSegments);
    const v = rIdx / Math.max(1, ringCount - 1);

    for (let s = 0; s <= radialSegments; s++) {
      const p = pts[s % radialSegments];
      positions.push(p.x, ring.y, p.z);
      uvs.push(s / radialSegments, v);
    }
  }

  const stride = radialSegments + 1;
  for (let rIdx = 0; rIdx < ringCount - 1; rIdx++) {
    for (let s = 0; s < radialSegments; s++) {
      const a = rIdx * stride + s;
      const b = a + stride;
      const c = a + stride + 1;
      const d = a + 1;
      if (inward) {
        indices.push(a, d, b);
        indices.push(b, d, c);
      } else {
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }
  }

  if (capBottomY !== null) {
    const centerIdx = positions.length / 3;
    positions.push(0, capBottomY, 0);
    uvs.push(0.5, 0);
    for (let s = 0; s < radialSegments; s++) {
      if (inward) {
        indices.push(centerIdx, s, s + 1);
      } else {
        indices.push(centerIdx, s + 1, s);
      }
    }
  }

  if (capTopY !== null) {
    const centerIdx = positions.length / 3;
    positions.push(0, capTopY, 0);
    uvs.push(0.5, 1);
    const topStart = (ringCount - 1) * stride;
    for (let s = 0; s < radialSegments; s++) {
      if (inward) {
        indices.push(centerIdx, topStart + s + 1, topStart + s);
      } else {
        indices.push(centerIdx, topStart + s, topStart + s + 1);
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a high-resolution rounded-rectangle surface mesh whose perimeter sits cleanly at y = baseY,
 * and whose interior height is computed by heightFn(x, z).
 * Uses polar-squircle mapping from center to perimeter so the outer boundary matches the shell exactly!
 */
export function buildSculptedRoundedDeck({
  halfW,
  halfD,
  radius,
  radialSegments = 128,
  ringSegments = 48,
  baseY = 0,
  heightFn,
  flipWinding = false,
}) {
  const perimeter = sampleRoundedRectPerimeter(halfW, halfD, radius, radialSegments);
  const positions = [];
  const uvs = [];
  const indices = [];

  // Ring 0 is center point, rings 1..ringSegments expand smoothly to the rounded-rect perimeter
  positions.push(0, heightFn(0, 0), 0);
  uvs.push(0.5, 0.5);

  for (let r = 1; r <= ringSegments; r++) {
    // Non-linear radial distribution: denser near pockets & outer rim
    const t = r / ringSegments;
    const frac = t;
    for (let s = 0; s <= radialSegments; s++) {
      const p = perimeter[s % radialSegments];
      const x = p.x * frac;
      const z = p.z * frac;
      const y = r === ringSegments ? baseY : heightFn(x, z);
      positions.push(x, y, z);
      uvs.push(0.5 + (x / (halfW * 2)), 0.5 + (z / (halfD * 2)));
    }
  }

  const stride = radialSegments + 1;

  // Inner fan around center vertex (index 0)
  for (let s = 0; s < radialSegments; s++) {
    const a = 0;
    const b = 1 + s;
    const c = 1 + s + 1;
    if (flipWinding) {
      indices.push(a, b, c);
    } else {
      indices.push(a, c, b);
    }
  }

  // Concentric quad rings
  for (let r = 0; r < ringSegments - 1; r++) {
    const rowStart = 1 + r * stride;
    const nextStart = rowStart + stride;
    for (let s = 0; s < radialSegments; s++) {
      const a = rowStart + s;
      const b = nextStart + s;
      const c = nextStart + s + 1;
      const d = rowStart + s + 1;
      if (flipWinding) {
        indices.push(a, b, d);
        indices.push(b, c, d);
      } else {
        indices.push(a, d, b);
        indices.push(b, d, c);
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Creates a 2D stadium / pill THREE.Shape centered at (0, 0).
 */
export function createStadiumShape(width, height, radius = height * 0.5) {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const r = Math.min(radius, hw, hh);
  const shape = new THREE.Shape();

  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.absarc(hw - r, -hh + r, r, -Math.PI * 0.5, 0, false);
  shape.lineTo(hw, hh - r);
  shape.absarc(hw - r, hh - r, r, 0, Math.PI * 0.5, false);
  shape.lineTo(-hw + r, hh);
  shape.absarc(-hw + r, hh - r, r, Math.PI * 0.5, Math.PI, false);
  shape.lineTo(-hw, -hh + r);
  shape.absarc(-hw + r, -hh + r, r, Math.PI, Math.PI * 1.5, false);

  return shape;
}
