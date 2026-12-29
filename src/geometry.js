import * as THREE from "three/webgpu";

/**
 * Scott Kim's 18-Segment SGI Cube (1982) — Exact Analytical 3D Geometry
 *
 * Topology:
 *   A single unknotted closed 3D orthogonal space polygon with 18 straight segments
 *   and 18 90-degree elbows (6 cube faces × 3 segments per U-turn motif), possessing
 *   D_3d (S_6) threefold rotoinversion symmetry around the (1, 1, 1) cube diagonal.
 *
 * Clearance invariant:
 *   With outer centerline half-extent B and inner inset extent A (classic ratio A/B = 2/3):
 *   - Shortest straight segment length = 2A
 *   - Closest non-adjacent centerline separation in 3D = (B - A) * sqrt(2).
 *   - In the (1,1,1) orthographic projection the side-by-side parallel pipes that flank
 *     the six visible channels keep that same spacing. Other pipes do overlap there:
 *     the rear ones pass behind the front ones.
 *   For B = 1.0, A = 2/3, (B - A) * sqrt(2) ≈ 0.4714 > 2 * r (2 * 1/6 = 0.3333),
 *   producing both non-self-intersecting 3D geometry and the signature negative-space
 *   channels of the flat hexagonal flower / Necker cube illusion.
 */

export const FACE_LABELS = [
  "+X Face",
  "-Y Face",
  "+Z Face",
  "-X Face",
  "+Y Face",
  "-Z Face",
];

/**
 * Returns the 18 ordered orthogonal corner vertices of the SGI cube loop.
 * @param {number} B Outer cube centerline half-extent (default 1.0)
 * @param {number} A Inner inset coordinate (classic SGI ratio = 2/3 * B)
 * @returns {THREE.Vector3[]}
 */
export function getSGICorners18(B = 1.0, A = (2 / 3) * B) {
  const raw = [
    // Motif 0: +X face -> +X/-Y edge
    [ B,  A, -B],
    [ B,  A,  A],
    [ B, -B,  A],
    // Motif 1: -Y face -> -Y/+Z edge
    [ B, -B, -A],
    [-A, -B, -A],
    [-A, -B,  B],
    // Motif 2: +Z face -> +Z/-X edge
    [ A, -B,  B],
    [ A,  A,  B],
    [-B,  A,  B],
    // Motif 3: -X face -> -X/+Y edge
    [-B, -A,  B],
    [-B, -A, -A],
    [-B,  B, -A],
    // Motif 4: +Y face -> +Y/-Z edge
    [-B,  B,  A],
    [ A,  B,  A],
    [ A,  B, -B],
    // Motif 5: -Z face -> -Z/+X edge
    [-A,  B, -B],
    [-A, -A, -B],
    [ B, -A, -B],
  ];
  return raw.map(([x, y, z]) => new THREE.Vector3(x, y, z));
}

/**
 * Builds an analytical C¹ centerline with zero-holonomy parallel-transported Bishop frames.
 * Because the 18-turn loop has S_6 rotoinversion symmetry, parallel transport of [1, 0, 0]
 * around all 18 orthogonal 90° turns returns identically to [1, 0, 0] (0° holonomy twist).
 */
export function buildCenterlineFrames({
  outerSize = 1.0,
  insetRatio = 2 / 3,
  bendRadius = 1 / 6,
  straightSubdivs = 6,
  elbowSubdivs = 12,
} = {}) {
  const B = outerSize;
  const A = THREE.MathUtils.clamp(insetRatio, 0.25, 0.86) * B;
  const corners = getSGICorners18(B, A);
  const N = corners.length; // 18

  // Unit direction u[i] runs from corners[i] -> corners[(i + 1) % 18]
  const dirs = [];
  const segLengths = [];
  let minSegLen = Infinity;
  for (let i = 0; i < N; i++) {
    const delta = new THREE.Vector3().subVectors(corners[(i + 1) % N], corners[i]);
    const len = delta.length();
    segLengths.push(len);
    if (len < minSegLen) minSegLen = len;
    dirs.push(delta.divideScalar(len));
  }

  // Clamp elbow fillet radius so adjacent 90° turns never overlap
  const R = THREE.MathUtils.clamp(bendRadius, 0.015 * B, 0.46 * minSegLen);

  // Initial frame on segment 0 (direction = +Z = [0, 0, 1]): n = [1, 0, 0], b = [0, 1, 0]
  let nCurr = new THREE.Vector3(1, 0, 0);
  if (Math.abs(nCurr.dot(dirs[0])) > 0.9) {
    nCurr.set(0, 1, 0);
  }
  nCurr.addScaledVector(dirs[0], -nCurr.dot(dirs[0])).normalize();

  const frames = [];
  let totalArc = 0;

  // Arc length at each segment boundary (the middle of an elbow). bounds[i] starts segment i.
  const bounds = [0];

  const pushFrame = (pos, tangent, normal, segIndex, isElbow) => {
    const t = tangent.clone().normalize();
    const n = normal.clone().addScaledVector(t, -normal.dot(t)).normalize();
    const b = new THREE.Vector3().crossVectors(t, n).normalize();
    if (frames.length > 0) {
      totalArc += pos.distanceTo(frames[frames.length - 1].pos);
    }
    frames.push({
      pos: pos.clone(),
      t,
      n,
      b,
      arc: totalArc,
      segIndex, // 0..17
      motifIndex: Math.floor(segIndex / 3), // 0..5 (one per cube face)
      isElbow,
    });
  };

  for (let i = 0; i < N; i++) {
    const pStart = corners[i];
    const pCorner = corners[(i + 1) % N];
    const uIn = dirs[i];
    const uOut = dirs[(i + 1) % N];

    // Straight portion of segment i: from (pStart + R * uIn) to (pCorner - R * uIn)
    const straightStart = pStart.clone().addScaledVector(uIn, R);
    const straightEnd = pCorner.clone().addScaledVector(uIn, -R);

    const sSteps = Math.max(1, straightSubdivs);
    for (let s = 0; s < sSteps; s++) {
      // Skip s === 0 after segment 0 because previous elbow ended at straightStart
      if (i > 0 && s === 0) continue;
      const alpha = s / sSteps;
      const pos = new THREE.Vector3().lerpVectors(straightStart, straightEnd, alpha);
      pushFrame(pos, uIn, nCurr, i, false);
    }
    pushFrame(straightEnd, uIn, nCurr, i, false);

    // 90° circular fillet elbow around pCorner turning from uIn to uOut
    // Center C = pCorner - R * uIn + R * uOut
    const center = pCorner
      .clone()
      .addScaledVector(uIn, -R)
      .addScaledVector(uOut, R);

    // Decompose entering normal nCurr relative to bend plane span(uIn, uOut)
    // (nCurr · uIn === 0 already)
    const outProj = nCurr.dot(uOut);
    const nPerp = nCurr.clone().addScaledVector(uOut, -outProj);

    const elbowStartArc = totalArc;
    const eSteps = Math.max(2, elbowSubdivs);
    for (let e = 1; e <= eSteps; e++) {
      const theta = (e / eSteps) * (Math.PI * 0.5);
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      const pos = center
        .clone()
        .addScaledVector(uIn, R * sinT)
        .addScaledVector(uOut, -R * cosT);

      const tangent = new THREE.Vector3()
        .addScaledVector(uIn, cosT)
        .addScaledVector(uOut, sinT);

      const normal = nPerp
        .clone()
        .addScaledVector(uIn, -outProj * sinT)
        .addScaledVector(uOut, outProj * cosT);

      // Don't duplicate the very last closed-loop vertex; we handle seam closure cleanly
      const segTag = e > eSteps * 0.5 ? (i + 1) % N : i;
      pushFrame(pos, tangent, normal, segTag, true);
    }

    bounds.push((elbowStartArc + totalArc) * 0.5);

    // Update nCurr exiting elbow into segment (i + 1)
    nCurr = nPerp.clone().addScaledVector(uIn, -outProj).normalize();
  }

  // The loop starts just after the 18 -> 1 elbow, so segment 0 began half an elbow earlier
  // and the last half elbow already belongs to segment 0 again.
  const loopLen = Math.max(totalArc, 1e-6);
  bounds[0] = bounds[N] - loopLen;
  bounds.push(bounds[1] + loopLen);

  const data = { frames, corners, bounds, totalLength: loopLen, actualBendRadius: R, A, B };
  for (const f of frames) locateOnLoop(f, data);
  return data;
}

/**
 * Fills in where a frame sits on the loop, from its arc length:
 *  - u: arc fraction 0..1
 *  - strokeIndex: 0..17, the segment being drawn (stays 17 until the loop closes)
 *  - segCoord: continuous segment coordinate; integers fall exactly on segment boundaries
 */
function locateOnLoop(frame, { bounds, totalLength }) {
  let k = 0;
  while (k < bounds.length - 2 && frame.arc > bounds[k + 1] + 1e-9) k++;
  frame.u = frame.arc / totalLength;
  frame.strokeIndex = Math.min(k, bounds.length - 3);
  frame.segCoord = k + (frame.arc - bounds[k]) / (bounds[k + 1] - bounds[k]);
  return frame;
}

/**
 * Returns the rings to draw up to `progress` of the loop's real length, ending in an
 * interpolated frame so the tip moves at constant speed through straights and elbows alike.
 */
function framesUpTo(data, progress) {
  const { frames, totalLength } = data;
  const targetArc = progress * totalLength;
  let last = 0;
  while (last < frames.length - 2 && frames[last + 1].arc <= targetArc) last++;

  const a = frames[last];
  const b = frames[last + 1];
  const alpha = THREE.MathUtils.clamp((targetArc - a.arc) / (b.arc - a.arc), 0, 1);
  const rings = frames.slice(0, last + 1);
  if (last > 0 && alpha < 1e-4) return rings;

  const nearest = alpha > 0.5 ? b : a;
  rings.push(
    locateOnLoop(
      {
        ...nearest,
        pos: a.pos.clone().lerp(b.pos, alpha),
        t: a.t.clone().lerp(b.t, alpha).normalize(),
        n: a.n.clone().lerp(b.n, alpha).normalize(),
        b: a.b.clone().lerp(b.b, alpha).normalize(),
        arc: targetArc,
      },
      data
    )
  );
  return rings;
}

/**
 * Computes 2D cross-section ring offsets and outward normals.
 * @param {"round" | "chamfer"} profile
 * @param {number} radius
 * @param {number} radialSegments
 */
function buildProfileTable(profile, radius, radialSegments) {
  const table = [];
  const isChamfer = profile === "chamfer";
  const p = 5.5; // Superellipse exponent: flat cube-aligned faces + smooth specular bevels
  const expPos = 2 / p;
  const expNorm = 2 - expPos;

  for (let j = 0; j <= radialSegments; j++) {
    const v = j / radialSegments;
    const phi = v * Math.PI * 2;
    const c = Math.cos(phi);
    const s = Math.sin(phi);

    if (!isChamfer) {
      table.push({
        x: radius * c,
        y: radius * s,
        nx: c,
        ny: s,
        v,
      });
    } else {
      const sx = Math.sign(c);
      const sy = Math.sign(s);
      const ac = Math.abs(c);
      const as = Math.abs(s);

      const x = radius * sx * Math.pow(ac, expPos);
      const y = radius * sy * Math.pow(as, expPos);

      let nx = sx * Math.pow(ac, expNorm);
      let ny = sy * Math.pow(as, expNorm);
      const nLen = Math.hypot(nx, ny) || 1;
      nx /= nLen;
      ny /= nLen;

      table.push({ x, y, nx, ny, v });
    }
  }
  return table;
}

/**
 * Builds the closed (or partially grown single-stroke) 3D BufferGeometry for the SGI Cube.
 */
export function buildSGITubeGeometry({
  outerSize = 1.0,
  insetRatio = 2 / 3,
  tubeRadius = 1 / 6,
  bendRadius = 1 / 6,
  profile = "round",
  radialSegments = 28,
  straightSubdivs = 6,
  elbowSubdivs = 14,
  drawProgress = 1.0,
} = {}) {
  const data = buildCenterlineFrames({
    outerSize,
    insetRatio,
    bendRadius,
    straightSubdivs,
    elbowSubdivs,
  });

  const clampedProgress = THREE.MathUtils.clamp(drawProgress, 0.004, 1.0);
  const isClosed = clampedProgress >= 0.9995;

  // When closed, the first and last frames coincide at the seam
  const frames = isClosed ? data.frames : framesUpTo(data, clampedProgress);
  const activeRingCount = frames.length;

  const prof = buildProfileTable(profile, tubeRadius, radialSegments);
  const ringStride = radialSegments + 1;

  const positions = [];
  const normals = [];
  const uvs = [];
  const segAttrs = []; // vec2(segCoord, motifIndex / 6)
  const indices = [];

  for (let i = 0; i < activeRingCount; i++) {
    const f = frames[i];
    const motifNorm = f.motifIndex / 6;

    for (let j = 0; j < ringStride; j++) {
      const pt = prof[j];
      const px = f.pos.x + pt.x * f.n.x + pt.y * f.b.x;
      const py = f.pos.y + pt.x * f.n.y + pt.y * f.b.y;
      const pz = f.pos.z + pt.x * f.n.z + pt.y * f.b.z;

      const nx = pt.nx * f.n.x + pt.ny * f.b.x;
      const ny = pt.nx * f.n.y + pt.ny * f.b.y;
      const nz = pt.nx * f.n.z + pt.ny * f.b.z;

      positions.push(px, py, pz);
      normals.push(nx, ny, nz);
      uvs.push(f.u, pt.v);
      segAttrs.push(f.segCoord, motifNorm);
    }
  }

  for (let i = 0; i < activeRingCount - 1; i++) {
    const row0 = i * ringStride;
    const row1 = (i + 1) * ringStride;
    for (let j = 0; j < radialSegments; j++) {
      const i0 = row0 + j;
      const i1 = row0 + j + 1;
      const k0 = row1 + j;
      const k1 = row1 + j + 1;
      // Outward-facing CCW winding: (i1 - i0) x (k0 - i0) = +outward normal
      indices.push(i0, i1, k1);
      indices.push(i0, k1, k0);
    }
  }

  // Add clean flat end-caps when showing partial single-stroke growth (progress < 1)
  if (!isClosed) {
    const addCap = (frame, isStart) => {
      const centerIdx = positions.length / 3;
      const sign = isStart ? -1 : 1;
      const motifNorm = frame.motifIndex / 6;

      positions.push(frame.pos.x, frame.pos.y, frame.pos.z);
      normals.push(sign * frame.t.x, sign * frame.t.y, sign * frame.t.z);
      uvs.push(frame.u, 0.5);
      segAttrs.push(frame.segCoord, motifNorm);

      const rimStart = positions.length / 3;
      for (let j = 0; j < ringStride; j++) {
        const pt = prof[j];
        positions.push(
          frame.pos.x + pt.x * frame.n.x + pt.y * frame.b.x,
          frame.pos.y + pt.x * frame.n.y + pt.y * frame.b.y,
          frame.pos.z + pt.x * frame.n.z + pt.y * frame.b.z
        );
        normals.push(sign * frame.t.x, sign * frame.t.y, sign * frame.t.z);
        uvs.push(frame.u, pt.v);
        segAttrs.push(frame.segCoord, motifNorm);
      }

      for (let j = 0; j < radialSegments; j++) {
        if (isStart) {
          indices.push(centerIdx, rimStart + j + 1, rimStart + j);
        } else {
          indices.push(centerIdx, rimStart + j, rimStart + j + 1);
        }
      }
    };

    addCap(frames[0], true);
    addCap(frames[activeRingCount - 1], false);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("aSegment", new THREE.Float32BufferAttribute(segAttrs, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();

  const tipFrame = frames[activeRingCount - 1];

  return {
    geometry,
    tipFrame,
    isClosed,
    activeSegment: isClosed ? 18 : tipFrame.strokeIndex + 1,
    meta: data,
  };
}

/**
 * Builds the toggleable structural anatomy overlay:
 * - Outer bounding cube [-B, B]³ wireframe
 * - The (1, 1, 1) isometric optical illusion axis & untouched apex markers
 * - The 18 corner nodes + single-stroke centerline polyline
 */
export function buildStructuralGuides({ outerSize = 1.0, insetRatio = 2 / 3 } = {}) {
  const group = new THREE.Group();
  group.name = "SGIStructuralGuides";

  const B = outerSize;
  const A = insetRatio * B;
  const corners = getSGICorners18(B, A);

  // 1. Ghost Cube [-B, B]^3
  const boxGeo = new THREE.BoxGeometry(B * 2, B * 2, B * 2);
  const edgesGeo = new THREE.EdgesGeometry(boxGeo);
  const boxMat = new THREE.LineBasicNodeMaterial({
    color: 0x6f8ba4,
    transparent: true,
    opacity: 0.28,
  });
  const ghostCube = new THREE.LineSegments(edgesGeo, boxMat);
  group.add(ghostCube);

  // 2. The (1, 1, 1) Isometric Optical Axis through (-B,-B,-B) and (+B,+B,+B)
  const axisExt = B * 1.55;
  const axisGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-axisExt, -axisExt, -axisExt),
    new THREE.Vector3(axisExt, axisExt, axisExt),
  ]);
  const axisMat = new THREE.LineBasicNodeMaterial({
    color: 0x5ef2d6,
    transparent: true,
    opacity: 0.8,
  });
  group.add(new THREE.Line(axisGeo, axisMat));

  // Two apex markers at (+B,+B,+B) and (-B,-B,-B) (the 2 untouched cube corners!)
  const apexGeo = new THREE.SphereGeometry(B * 0.045, 16, 12);
  const apexMat = new THREE.MeshBasicNodeMaterial({ color: 0x5ef2d6 });
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(apexGeo, apexMat);
    m.position.set(s * B, s * B, s * B);
    group.add(m);
  }

  // 3. 18-corner orthogonal polyline + corner spheres colored along the loop
  const loopPts = [...corners, corners[0].clone()];
  const loopColors = [];
  const tmpCol = new THREE.Color();
  for (let i = 0; i < loopPts.length; i++) {
    tmpCol.setHSL((i % 18) / 18, 0.85, 0.65);
    loopColors.push(tmpCol.r, tmpCol.g, tmpCol.b);
  }
  const loopGeo = new THREE.BufferGeometry().setFromPoints(loopPts);
  loopGeo.setAttribute("color", new THREE.Float32BufferAttribute(loopColors, 3));
  const loopMat = new THREE.LineBasicNodeMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
  });
  group.add(new THREE.Line(loopGeo, loopMat));

  const cornerSphereGeo = new THREE.SphereGeometry(B * 0.036, 14, 10);
  corners.forEach((pt, idx) => {
    const c = new THREE.Color().setHSL(idx / 18, 0.85, 0.62);
    const mat = new THREE.MeshBasicNodeMaterial({ color: c });
    const mesh = new THREE.Mesh(cornerSphereGeo, mat);
    mesh.position.copy(pt);
    group.add(mesh);
  });

  return group;
}
