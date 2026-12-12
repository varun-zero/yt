#!/usr/bin/env node
/**
 * Offline glTF 2.0 Character Asset Compiler
 * Compiles public/assets/characters/doc_human_master.glb from the real 67-bone
 * anatomical skinned base mesh (public/assets/models/rpm_human.glb).
 *
 * Produces a single clean, Mixamo-compatible rigged GLB (1.76m standing height,
 * soles grounded at Y = 0.000m, Y-up, +Z forward) with modular skinned meshes:
 *   - body_faceless_head     (Taubin-smoothed faceless anatomical head + jawline/neck)
 *   - body_hands_neck        (Sculpted anatomical 5-finger hands, wrists & neck base)
 *   - outfit_hoodie_casual   (Tailored dark cotton hoodie + surface-conformed resting hood)
 *   - outfit_shirt_casual    (Tailored untucked casual Indian collared shirt)
 *   - outfit_trousers_jeans  (Sculpted dark tapered denim trousers with knee/hip folds)
 *   - outfit_shoes_sneakers  (Grounded low-top casual sneakers, minY = 0.000m)
 *   - acc_baseball_cap       (Cranium-conformed 6-panel low-profile cap skinned to Head)
 *   - acc_backpack_fitted    (Back-contoured commuter daypack + shoulder-conformed skinned straps)
 */

import fs from 'node:fs';
import path from 'node:path';

const INPUT_GLB = path.resolve('public/assets/models/rpm_human.glb');
const OUTPUT_GLB = path.resolve('public/assets/characters/doc_human_master.glb');
const TARGET_HEIGHT = 1.76;

// ---------------- Binary glTF 2.0 Reader ----------------

function loadGlb(filePath) {
  const buf = fs.readFileSync(filePath);
  const magic = buf.toString('utf8', 0, 4);
  if (magic !== 'glTF') throw new Error(`Invalid GLB magic: ${magic}`);
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
  const binChunkStart = 20 + jsonLen;
  const binLen = buf.readUInt32LE(binChunkStart);
  const bin = buf.slice(binChunkStart + 8, binChunkStart + 8 + binLen);
  return { gltf, bin };
}

const COMP_COUNT = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const COMP_SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

function readAccessor(gltf, bin, accIdx) {
  const acc = gltf.accessors[accIdx];
  const bv = gltf.bufferViews[acc.bufferView];
  const numComp = COMP_COUNT[acc.type];
  const compSize = COMP_SIZE[acc.componentType];
  const elemBytes = numComp * compSize;
  const stride = bv.byteStride || elemBytes;
  const baseOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);

  let out;
  if (acc.componentType === 5126) out = new Float32Array(acc.count * numComp);
  else if (acc.componentType === 5123) out = new Uint16Array(acc.count * numComp);
  else if (acc.componentType === 5125) out = new Uint32Array(acc.count * numComp);
  else if (acc.componentType === 5121) out = new Uint8Array(acc.count * numComp);
  else throw new Error(`Unsupported componentType ${acc.componentType}`);

  for (let i = 0; i < acc.count; i++) {
    const rowOff = baseOffset + i * stride;
    for (let c = 0; c < numComp; c++) {
      const o = rowOff + c * compSize;
      if (acc.componentType === 5126) out[i * numComp + c] = bin.readFloatLE(o);
      else if (acc.componentType === 5123) out[i * numComp + c] = bin.readUInt16LE(o);
      else if (acc.componentType === 5125) out[i * numComp + c] = bin.readUInt32LE(o);
      else if (acc.componentType === 5121) out[i * numComp + c] = bin.readUInt8(o);
    }
  }
  return out;
}

function extractMeshPrimitive(gltf, bin, meshName) {
  const mesh = gltf.meshes.find((m) => m.name === meshName);
  if (!mesh) throw new Error(`Mesh ${meshName} not found in source GLB`);
  const prim = mesh.primitives[0];
  const pos = readAccessor(gltf, bin, prim.attributes.POSITION);
  const uv = prim.attributes.TEXCOORD_0 !== undefined
    ? readAccessor(gltf, bin, prim.attributes.TEXCOORD_0)
    : new Float32Array((pos.length / 3) * 2);
  const jointsRaw = readAccessor(gltf, bin, prim.attributes.JOINTS_0);
  const joints = new Uint16Array(jointsRaw.length);
  for (let i = 0; i < jointsRaw.length; i++) joints[i] = jointsRaw[i];
  const weights = readAccessor(gltf, bin, prim.attributes.WEIGHTS_0);
  const idxRaw = readAccessor(gltf, bin, prim.indices);
  const indices = new Uint32Array(idxRaw.length);
  for (let i = 0; i < idxRaw.length; i++) indices[i] = idxRaw[i];
  const normals = computeVertexNormals(pos, indices);
  return { name: meshName, pos, normals, uv, joints, weights, indices };
}

// ---------------- Math & Geometry Helpers ----------------

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function computeVertexNormals(pos, indices) {
  const count = pos.length / 3;
  const normals = new Float32Array(pos.length);
  // Weld coincident UV seam vertices when averaging normals so lighting has zero seam creases
  const seamMap = new Map();
  const canonical = new Int32Array(count);
  for (let i = 0; i < count; i++) {
    const key = `${Math.round(pos[i * 3] * 10000)},${Math.round(pos[i * 3 + 1] * 10000)},${Math.round(pos[i * 3 + 2] * 10000)}`;
    if (!seamMap.has(key)) seamMap.set(key, i);
    canonical[i] = seamMap.get(key);
  }
  const accum = new Float32Array(pos.length);
  for (let t = 0; t < indices.length; t += 3) {
    const i0 = indices[t];
    const i1 = indices[t + 1];
    const i2 = indices[t + 2];
    const ax = pos[i0 * 3], ay = pos[i0 * 3 + 1], az = pos[i0 * 3 + 2];
    const bx = pos[i1 * 3], by = pos[i1 * 3 + 1], bz = pos[i1 * 3 + 2];
    const cx = pos[i2 * 3], cy = pos[i2 * 3 + 1], cz = pos[i2 * 3 + 2];
    const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    for (const vi of [i0, i1, i2]) {
      const ci = canonical[vi] * 3;
      accum[ci] += nx;
      accum[ci + 1] += ny;
      accum[ci + 2] += nz;
    }
  }
  for (let i = 0; i < count; i++) {
    const ci = canonical[i] * 3;
    const nx = accum[ci], ny = accum[ci + 1], nz = accum[ci + 2];
    const len = Math.hypot(nx, ny, nz) || 1;
    normals[i * 3] = nx / len;
    normals[i * 3 + 1] = ny / len;
    normals[i * 3 + 2] = nz / len;
  }
  return normals;
}

/**
 * Spatial-seam-welded Taubin smoothing (volume-preserving Laplacian fairing).
 * Uses spatial welding so UV seams never split open during smoothing.
 */
function taubinSmoothMasked(pos, indices, weightFn, iterations = 18, lambda = 0.52, mu = -0.50) {
  const count = pos.length / 3;
  const seamMap = new Map();
  const canonical = new Int32Array(count);
  const groups = [];
  for (let i = 0; i < count; i++) {
    const key = `${Math.round(pos[i * 3] * 10000)},${Math.round(pos[i * 3 + 1] * 10000)},${Math.round(pos[i * 3 + 2] * 10000)}`;
    let cid = seamMap.get(key);
    if (cid === undefined) {
      cid = groups.length;
      seamMap.set(key, cid);
      groups.push([]);
    }
    canonical[i] = cid;
    groups[cid].push(i);
  }

  const numUnique = groups.length;
  const adj = Array.from({ length: numUnique }, () => new Set());
  for (let t = 0; t < indices.length; t += 3) {
    const a = canonical[indices[t]];
    const b = canonical[indices[t + 1]];
    const c = canonical[indices[t + 2]];
    if (a !== b) { adj[a].add(b); adj[b].add(a); }
    if (b !== c) { adj[b].add(c); adj[c].add(b); }
    if (c !== a) { adj[c].add(a); adj[a].add(c); }
  }
  const adjArr = adj.map((s) => Array.from(s));

  const uPos = new Float32Array(numUnique * 3);
  const uW = new Float32Array(numUnique);
  for (let u = 0; u < numUnique; u++) {
    const vi = groups[u][0];
    const x = pos[vi * 3], y = pos[vi * 3 + 1], z = pos[vi * 3 + 2];
    uPos[u * 3] = x;
    uPos[u * 3 + 1] = y;
    uPos[u * 3 + 2] = z;
    uW[u] = weightFn(x, y, z, vi);
  }

  const next = new Float32Array(numUnique * 3);
  const step = (factor) => {
    for (let u = 0; u < numUnique; u++) {
      const w = uW[u];
      const nbrs = adjArr[u];
      const x = uPos[u * 3], y = uPos[u * 3 + 1], z = uPos[u * 3 + 2];
      if (w <= 1e-4 || nbrs.length === 0) {
        next[u * 3] = x; next[u * 3 + 1] = y; next[u * 3 + 2] = z;
        continue;
      }
      let ax = 0, ay = 0, az = 0;
      for (let k = 0; k < nbrs.length; k++) {
        const n = nbrs[k] * 3;
        ax += uPos[n]; ay += uPos[n + 1]; az += uPos[n + 2];
      }
      const inv = 1 / nbrs.length;
      const f = factor * w;
      next[u * 3] = x + (ax * inv - x) * f;
      next[u * 3 + 1] = y + (ay * inv - y) * f;
      next[u * 3 + 2] = z + (az * inv - z) * f;
    }
    uPos.set(next);
  };

  for (let it = 0; it < iterations; it++) {
    step(lambda);
    step(mu);
  }

  for (let u = 0; u < numUnique; u++) {
    const x = uPos[u * 3], y = uPos[u * 3 + 1], z = uPos[u * 3 + 2];
    for (const vi of groups[u]) {
      pos[vi * 3] = x;
      pos[vi * 3 + 1] = y;
      pos[vi * 3 + 2] = z;
    }
  }
}

/**
 * Transfer JOINTS_0 / WEIGHTS_0 from a reference skinned mesh to a target vertex
 * via inverse-distance weighted k-NN, optionally filtering out excluded joint IDs.
 */
function transferSkinWeights(px, py, pz, refMesh, excludedJoints = null, k = 6) {
  const refPos = refMesh.pos;
  const refJoints = refMesh.joints;
  const refWeights = refMesh.weights;
  const refCount = refPos.length / 3;

  const bestD2 = new Float64Array(k).fill(Infinity);
  const bestIdx = new Int32Array(k).fill(0);

  for (let i = 0; i < refCount; i++) {
    const dx = refPos[i * 3] - px;
    const dy = refPos[i * 3 + 1] - py;
    const dz = refPos[i * 3 + 2] - pz;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < bestD2[k - 1]) {
      let slot = k - 1;
      while (slot > 0 && d2 < bestD2[slot - 1]) {
        bestD2[slot] = bestD2[slot - 1];
        bestIdx[slot] = bestIdx[slot - 1];
        slot--;
      }
      bestD2[slot] = d2;
      bestIdx[slot] = i;
    }
  }

  const jointAccum = new Map();
  for (let m = 0; m < k; m++) {
    const vi = bestIdx[m];
    const invW = 1 / (Math.sqrt(bestD2[m]) + 0.004);
    for (let c = 0; c < 4; c++) {
      const j = refJoints[vi * 4 + c];
      const w = refWeights[vi * 4 + c];
      if (w <= 1e-5) continue;
      if (excludedJoints && excludedJoints.has(j)) continue;
      jointAccum.set(j, (jointAccum.get(j) || 0) + w * invW);
    }
  }

  const sorted = Array.from(jointAccum.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4);
  if (sorted.length === 0) {
    return { joints: [3, 0, 0, 0], weights: [1, 0, 0, 0] }; // Spine2 fallback
  }
  let sum = 0;
  for (const [, w] of sorted) sum += w;
  const joints = [0, 0, 0, 0];
  const weights = [0, 0, 0, 0];
  for (let c = 0; c < sorted.length; c++) {
    joints[c] = sorted[c][0];
    weights[c] = sorted[c][1] / sum;
  }
  return { joints, weights };
}

function mergeMeshParts(name, parts) {
  let totalVerts = 0;
  let totalIndices = 0;
  for (const p of parts) {
    totalVerts += p.pos.length / 3;
    totalIndices += p.indices.length;
  }
  const pos = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const joints = new Uint16Array(totalVerts * 4);
  const weights = new Float32Array(totalVerts * 4);
  const indices = new Uint32Array(totalIndices);

  let vOff = 0;
  let iOff = 0;
  for (const p of parts) {
    const vc = p.pos.length / 3;
    pos.set(p.pos, vOff * 3);
    uv.set(p.uv, vOff * 2);
    joints.set(p.joints, vOff * 4);
    weights.set(p.weights, vOff * 4);
    for (let i = 0; i < p.indices.length; i++) {
      indices[iOff + i] = p.indices[i] + vOff;
    }
    vOff += vc;
    iOff += p.indices.length;
  }
  const normals = computeVertexNormals(pos, indices);
  return { name, pos, normals, uv, joints, weights, indices };
}

// ---------------- 4x4 Matrix Math for Exact Skeleton Scaling ----------------

function mat4Identity() {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

function mat4FromTRS(t = [0, 0, 0], q = [0, 0, 0, 1], s = [1, 1, 1]) {
  const [x, y, z, w] = q;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  const [sx, sy, sz] = s;
  return [
    (1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0,
    (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0,
    (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0,
    t[0], t[1], t[2], 1,
  ];
}

function mat4Mul(a, b) {
  const out = new Array(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      out[col * 4 + row] =
        a[0 * 4 + row] * b[col * 4 + 0] +
        a[1 * 4 + row] * b[col * 4 + 1] +
        a[2 * 4 + row] * b[col * 4 + 2] +
        a[3 * 4 + row] * b[col * 4 + 3];
    }
  }
  return out;
}

function mat4Invert(m) {
  const inv = new Array(16);
  inv[0] = m[5]*m[10]*m[15] - m[5]*m[11]*m[14] - m[9]*m[6]*m[15] + m[9]*m[7]*m[14] + m[13]*m[6]*m[11] - m[13]*m[7]*m[10];
  inv[4] = -m[4]*m[10]*m[15] + m[4]*m[11]*m[14] + m[8]*m[6]*m[15] - m[8]*m[7]*m[14] - m[12]*m[6]*m[11] + m[12]*m[7]*m[10];
  inv[8] = m[4]*m[9]*m[15] - m[4]*m[11]*m[13] - m[8]*m[5]*m[15] + m[8]*m[7]*m[13] + m[12]*m[5]*m[11] - m[12]*m[7]*m[9];
  inv[12] = -m[4]*m[9]*m[14] + m[4]*m[10]*m[13] + m[8]*m[5]*m[14] - m[8]*m[6]*m[13] - m[12]*m[5]*m[10] + m[12]*m[6]*m[9];
  inv[1] = -m[1]*m[10]*m[15] + m[1]*m[11]*m[14] + m[9]*m[2]*m[15] - m[9]*m[3]*m[14] - m[13]*m[2]*m[11] + m[13]*m[3]*m[10];
  inv[5] = m[0]*m[10]*m[15] - m[0]*m[11]*m[14] - m[8]*m[2]*m[15] + m[8]*m[3]*m[14] + m[12]*m[2]*m[11] - m[12]*m[3]*m[10];
  inv[9] = -m[0]*m[9]*m[15] + m[0]*m[11]*m[13] + m[8]*m[1]*m[15] - m[8]*m[3]*m[13] - m[12]*m[1]*m[11] + m[12]*m[3]*m[9];
  inv[13] = m[0]*m[9]*m[14] - m[0]*m[10]*m[13] - m[8]*m[1]*m[14] + m[8]*m[2]*m[13] + m[12]*m[1]*m[10] - m[12]*m[2]*m[9];
  inv[2] = m[1]*m[6]*m[15] - m[1]*m[7]*m[14] - m[5]*m[2]*m[15] + m[5]*m[3]*m[14] + m[13]*m[2]*m[7] - m[13]*m[3]*m[6];
  inv[6] = -m[0]*m[6]*m[15] + m[0]*m[7]*m[14] + m[4]*m[2]*m[15] - m[4]*m[3]*m[14] - m[12]*m[2]*m[7] + m[12]*m[3]*m[6];
  inv[10] = m[0]*m[5]*m[15] - m[0]*m[7]*m[13] - m[4]*m[1]*m[15] + m[4]*m[3]*m[13] + m[12]*m[1]*m[7] - m[12]*m[3]*m[5];
  inv[14] = -m[0]*m[5]*m[14] + m[0]*m[6]*m[13] + m[4]*m[1]*m[14] - m[4]*m[2]*m[13] - m[12]*m[1]*m[6] + m[12]*m[2]*m[5];
  inv[3] = -m[1]*m[6]*m[11] + m[1]*m[7]*m[10] + m[5]*m[2]*m[11] - m[5]*m[3]*m[10] - m[9]*m[2]*m[7] + m[9]*m[3]*m[6];
  inv[7] = m[0]*m[6]*m[11] - m[0]*m[7]*m[10] - m[4]*m[2]*m[11] + m[4]*m[3]*m[10] + m[8]*m[2]*m[7] - m[8]*m[3]*m[6];
  inv[11] = -m[0]*m[5]*m[11] + m[0]*m[7]*m[9] + m[4]*m[1]*m[11] - m[4]*m[3]*m[9] - m[8]*m[1]*m[7] + m[8]*m[3]*m[5];
  inv[15] = m[0]*m[5]*m[10] - m[0]*m[6]*m[9] - m[4]*m[1]*m[10] + m[4]*m[2]*m[9] + m[8]*m[1]*m[6] - m[8]*m[2]*m[5];
  const det = m[0]*inv[0] + m[1]*inv[4] + m[2]*inv[8] + m[3]*inv[12];
  if (Math.abs(det) < 1e-12) throw new Error('Singular bind matrix');
  const invDet = 1 / det;
  for (let i = 0; i < 16; i++) inv[i] *= invDet;
  return inv;
}

// ---------------- Sculptors & Conformers ----------------

/**
 * 1. Sculpt Wolf3D_Head into a museum-grade faceless anatomical dark sculpture:
 *    - Erases eye cavities, eyelids, nostrils, and mouth inner bags
 *    - Preserves jawline, chin plane, zygomatic arch, ears, cranium dome, and neck taper
 */
function sculptFacelessHead(headMesh) {
  const pos = headMesh.pos;
  const count = pos.length / 3;

  // Step A: Collapse deep inner eye-socket & mouth-bag cavities smoothly forward onto the face plane
  for (let i = 0; i < count; i++) {
    let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];

    // Inner mouth cavity (deep negative Z behind lips around y = 1.625..1.665)
    if (y > 1.612 && y < 1.670 && Math.abs(x) < 0.044 && z > 0.045 && z < 0.118) {
      const targetZ = 0.120 - (x * x) * 5.2 - Math.abs(y - 1.642) * 0.15;
      if (z < targetZ) {
        z = lerp(z, targetZ, 0.92);
      }
    }
    // Eye socket indentations (y = 1.695..1.745, |x| = 0.012..0.056)
    if (y > 1.690 && y < 1.748 && Math.abs(x) > 0.008 && Math.abs(x) < 0.058 && z > 0.068 && z < 0.122) {
      const targetZ = 0.118 - (x * x) * 6.5 - Math.pow((y - 1.720) * 6.0, 2) * 0.006;
      if (z < targetZ) {
        z = lerp(z, targetZ, 0.88);
      }
    }
    // Gently soften nose bridge/tip protrusion into a restrained sculpted nose ridge (like Fern clay dolls)
    if (y > 1.655 && y < 1.728 && Math.abs(x) < 0.026 && z > 0.122) {
      const maxNoseZ = 0.126 + Math.exp(-Math.pow((y - 1.686) / 0.018, 2)) * 0.008 * Math.exp(-Math.pow(x / 0.014, 2));
      if (z > maxNoseZ) {
        z = lerp(z, maxNoseZ, 0.82);
      }
    }
    // Soften lip ridges into clean continuous lower face plane
    if (y > 1.624 && y < 1.662 && Math.abs(x) < 0.036 && z > 0.120) {
      const smoothLipZ = 0.122 - (x * x) * 5.0;
      z = lerp(z, smoothLipZ, 0.78);
    }

    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
  }

  // Step B: Multi-pass volume-preserving Taubin smoothing strictly on the facial plane
  // Preserves sharp jawline (y < 1.60), ears (|x| > 0.072), and neck taper!
  taubinSmoothMasked(
    pos,
    headMesh.indices,
    (x, y, z) => {
      if (z < 0.055) return 0; // preserve back of skull & occipital ridge
      const yMask = smoothstep(1.608, 1.635, y) * (1 - smoothstep(1.750, 1.785, y));
      const xMask = 1 - smoothstep(0.054, 0.074, Math.abs(x));
      const zMask = smoothstep(0.058, 0.095, z);
      return yMask * xMask * zMask;
    },
    26,
    0.52,
    -0.50,
  );

  // One very gentle global ceramic-clay smoothing pass over the upper brow & cheeks
  taubinSmoothMasked(
    pos,
    headMesh.indices,
    (x, y, z) => {
      const yMask = smoothstep(1.59, 1.63, y) * (1 - smoothstep(1.79, 1.82, y));
      const xMask = 1 - smoothstep(0.068, 0.082, Math.abs(x));
      const zMask = smoothstep(0.05, 0.09, z);
      return 0.45 * yMask * xMask * zMask;
    },
    8,
    0.45,
    -0.43,
  );

  headMesh.normals = computeVertexNormals(pos, headMesh.indices);
  return headMesh;
}

/**
 * 2. Build a cranium-conformed 6-panel baseball cap skinned 100% to Head (joint 5).
 *    Every crown vertex ray-samples the ACTUAL sculpted Wolf3D_Head skull vertices
 *    so the cap fits like stitched cotton twill — zero helmet gap, zero floating rim.
 */
function buildConformedBaseballCap(headMesh, headJointIdx) {
  // Cranial center inside Wolf3D_Head (before height normalization)
  const cx = 0.0, cy = 1.716, cz = 0.018;

  // Build dense angular lookup table of actual skull radii from (cx, cy, cz)
  const headPos = headMesh.pos;
  const nAz = 72;
  const nEl = 36;
  const skullR = new Float32Array(nAz * nEl);

  // Sample exact skull radius per (az, el) bin from head vertices
  const binMax = new Float32Array(nAz * nEl).fill(0);
  for (let i = 0; i < headPos.length; i += 3) {
    const dx = headPos[i] - cx;
    const dy = headPos[i + 1] - cy;
    const dz = headPos[i + 2] - cz;
    const r = Math.hypot(dx, dy, dz);
    if (r < 0.04 || dy < -0.09) continue;
    // Skip protruding ear tips so cap rim passes smoothly above/around ears
    if (Math.abs(dx) > 0.078 && dy < 0.025 && dz < 0.02) continue;
    const az = Math.atan2(dx, dz); // 0 = +Z front, +-PI = back
    const el = Math.asin(clamp(dy / r, -1, 1)); // -PI/2 .. +PI/2
    const ia = ((Math.floor(((az + Math.PI) / (2 * Math.PI)) * nAz) % nAz) + nAz) % nAz;
    const ie = clamp(Math.floor(((el + Math.PI * 0.25) / (Math.PI * 0.75)) * nEl), 0, nEl - 1);
    const idx = ie * nAz + ia;
    if (r > binMax[idx]) binMax[idx] = r;
  }

  // Fill empty bins from nearest populated neighbors & gently smooth the skull envelope
  for (let ie = 0; ie < nEl; ie++) {
    for (let ia = 0; ia < nAz; ia++) {
      let best = binMax[ie * nAz + ia];
      if (best <= 0) {
        let sum = 0, wsum = 0;
        for (let de = -3; de <= 3; de++) {
          const e2 = clamp(ie + de, 0, nEl - 1);
          for (let da = -4; da <= 4; da++) {
            const a2 = (ia + da + nAz) % nAz;
            const val = binMax[e2 * nAz + a2];
            if (val > 0) {
              const w = 1 / (Math.hypot(de, da) + 0.5);
              sum += val * w;
              wsum += w;
            }
          }
        }
        best = wsum > 0 ? sum / wsum : 0.104;
      }
      skullR[ie * nAz + ia] = best;
    }
  }
  // 3 smoothing passes on the radial field for crisp tailored cotton drape (no bumps)
  const tmpR = new Float32Array(skullR.length);
  for (let pass = 0; pass < 3; pass++) {
    for (let ie = 0; ie < nEl; ie++) {
      for (let ia = 0; ia < nAz; ia++) {
        let s = 0, c = 0;
        for (let de = -1; de <= 1; de++) {
          const e2 = clamp(ie + de, 0, nEl - 1);
          for (let da = -1; da <= 1; da++) {
            const a2 = (ia + da + nAz) % nAz;
            s += skullR[e2 * nAz + a2];
            c++;
          }
        }
        tmpR[ie * nAz + ia] = s / c;
      }
    }
    skullR.set(tmpR);
  }

  const sampleSkullRadius = (az, el) => {
    const u = (((az + Math.PI) / (2 * Math.PI)) * nAz % nAz + nAz) % nAz;
    const v = clamp(((el + Math.PI * 0.25) / (Math.PI * 0.75)) * (nEl - 1), 0, nEl - 1);
    const i0 = Math.floor(u) % nAz, i1 = (i0 + 1) % nAz;
    const j0 = Math.floor(v), j1 = Math.min(j0 + 1, nEl - 1);
    const fu = u - Math.floor(u), fv = v - j0;
    const r00 = skullR[j0 * nAz + i0], r10 = skullR[j0 * nAz + i1];
    const r01 = skullR[j1 * nAz + i0], r11 = skullR[j1 * nAz + i1];
    return lerp(lerp(r00, r10, fu), lerp(r01, r11, fu), fv);
  };

  // ---- Part A: 6-Panel Crown Shell (outer + subtle turned-in sweatband hem) ----
  const segAz = 48;
  const segEl = 16;
  const verts = [];
  const uvs = [];
  const tris = [];

  // Rim elevation profile around the head:
  // Front forehead sits cleanly above brow (el ≈ 0.06 rad), dips gently over temples & occipital back (el ≈ -0.18 rad)
  // while curving slightly up over the ears (|az| ≈ PI/2) so ears are never clipped!
  const rimElAt = (az) => {
    const front = Math.cos(az); // +1 front, -1 back
    const earNotch = Math.exp(-Math.pow((Math.abs(az) - 1.58) / 0.34, 2)) * 0.14;
    return lerp(-0.20, 0.075, (front + 1) * 0.5) + earNotch;
  };

  // Rings 0..segEl go from rim (j=0) up to apex (j=segEl), plus 1 inner tucked hem ring (j=-1 -> index 0)
  const totalRings = segEl + 2; // ring 0 = inner hem lip, ring 1 = outer rim, ring segEl+1 = apex
  for (let r = 0; r < totalRings; r++) {
    const isInnerHem = r === 0;
    const t = isInnerHem ? 0.04 : (r - 1) / segEl; // 0 at rim, 1 at top button
    for (let i = 0; i <= segAz; i++) {
      const az = (i / segAz) * Math.PI * 2 - Math.PI; // -PI..+PI (0 = front +Z)
      const rimEl = rimElAt(az);
      const el = lerp(rimEl, Math.PI * 0.495, Math.pow(t, 0.92));

      const baseR = sampleSkullRadius(az, el);
      // 6-panel stitched seam indentations (every 60 deg)
      const seamAngle = ((az + Math.PI) % (Math.PI / 3)) / (Math.PI / 3);
      const seamDist = Math.min(seamAngle, 1 - seamAngle);
      const panelCrease = (1 - smoothstep(0.0, 0.08, seamDist)) * 0.0012 * Math.sin(t * Math.PI);

      // Authentic baseball cap profile: snug at rim (+3.5mm), slightly structured front crown (+9mm)
      const frontCrownLift = Math.pow(Math.max(0, Math.cos(az)), 1.6) * Math.sin(t * Math.PI) * 0.011;
      const offset = isInnerHem
        ? 0.0012
        : 0.0042 + frontCrownLift + Math.sin(t * Math.PI) * 0.0035 - panelCrease;
      // Subtle top squatchee button bump right at t = 1
      const buttonBump = t > 0.94 ? smoothstep(0.94, 1.0, t) * 0.004 : 0;

      const rad = baseR + offset + buttonBump;
      const cosEl = Math.cos(el);
      const x = cx + Math.sin(az) * cosEl * rad;
      const y = cy + Math.sin(el) * rad;
      const z = cz + Math.cos(az) * cosEl * rad;

      verts.push(x, y, z);
      uvs.push((i / segAz) * 2.0, t * 1.4);
    }
  }

  const ringStride = segAz + 1;
  for (let r = 0; r < totalRings - 1; r++) {
    for (let i = 0; i < segAz; i++) {
      const a = r * ringStride + i;
      const b = a + 1;
      const c = (r + 1) * ringStride + i;
      const d = c + 1;
      // Outward winding (reversed for inner hem ring 0->1 so rim lip faces cleanly downward)
      if (r === 0) {
        tris.push(a, c, b, b, c, d);
      } else {
        tris.push(a, b, c, b, d, c);
      }
    }
  }

  // ---- Part B: Curved Beveled Cloth Visor Brim seamlessly welded to the front brow rim ----
  const brimU = 28; // across width (-62 deg to +62 deg)
  const brimV = 12; // from brow root (0) to visor tip (1)
  const brimBaseVert = verts.length / 3;
  const brimMaxAz = 1.08;
  const brimLenCenter = 0.080; // 8.0 cm authentic low-pulled cotton-twill visor peak
  const brimThick = 0.0064;

  const evalBrimPoint = (uNorm, vNorm, side) => {
    const az = uNorm * brimMaxAz;
    const rimEl = rimElAt(az) - 0.015;
    const rootR = sampleSkullRadius(az, rimEl) + 0.0042;
    const rootX = cx + Math.sin(az) * Math.cos(rimEl) * rootR;
    const rootY = cy + Math.sin(rimEl) * rootR;
    const rootZ = cz + Math.cos(az) * Math.cos(rimEl) * rootR;

    const reach = brimLenCenter * Math.pow(Math.max(0, Math.cos(uNorm * Math.PI * 0.5)), 0.68);
    const proj = reach * vNorm;

    const dirX = Math.sin(az * 0.36);
    const dirZ = Math.cos(az * 0.36);
    // Natural street-cap downward pitch (~16 deg) + realistic transverse curved brim camber
    const droopY = -proj * 0.27 - (uNorm * uNorm) * 0.017 * Math.pow(vNorm, 0.85);

    const halfT = brimThick * 0.5 * (1 - 0.22 * vNorm);
    const x = rootX + dirX * proj;
    const y = rootY + droopY + side * halfT;
    const z = rootZ + dirZ * proj;
    return [x, y, z];
  };

  const topStart = brimBaseVert;
  for (let j = 0; j <= brimV; j++) {
    const vNorm = j / brimV;
    for (let i = 0; i <= brimU; i++) {
      const uNorm = (i / brimU) * 2 - 1;
      const [x, y, z] = evalBrimPoint(uNorm, vNorm, 1);
      verts.push(x, y, z);
      uvs.push(i / brimU, vNorm);
    }
  }
  const botStart = verts.length / 3;
  for (let j = 0; j <= brimV; j++) {
    const vNorm = j / brimV;
    for (let i = 0; i <= brimU; i++) {
      const uNorm = (i / brimU) * 2 - 1;
      const [x, y, z] = evalBrimPoint(uNorm, vNorm, -1);
      verts.push(x, y, z);
      uvs.push(i / brimU, vNorm);
    }
  }

  const bStride = brimU + 1;
  for (let j = 0; j < brimV; j++) {
    for (let i = 0; i < brimU; i++) {
      const ta = topStart + j * bStride + i;
      const tb = ta + 1;
      const tc = ta + bStride;
      const td = tc + 1;
      tris.push(ta, tc, tb, tb, tc, td);

      const ba = botStart + j * bStride + i;
      const bb = ba + 1;
      const bc = ba + bStride;
      const bd = bc + 1;
      tris.push(ba, bb, bc, bb, bd, bc);
    }
  }
  for (let i = 0; i < brimU; i++) {
    const t0 = topStart + brimV * bStride + i;
    const t1 = t0 + 1;
    const b0 = botStart + brimV * bStride + i;
    const b1 = b0 + 1;
    tris.push(t0, b0, t1, t1, b0, b1);
  }

  const vCount = verts.length / 3;
  const pos = new Float32Array(verts);
  const uv = new Float32Array(uvs);
  const indices = new Uint32Array(tris);
  const joints = new Uint16Array(vCount * 4);
  const weights = new Float32Array(vCount * 4);
  for (let i = 0; i < vCount; i++) {
    joints[i * 4] = headJointIdx;
    weights[i * 4] = 1.0;
  }
  const normals = computeVertexNormals(pos, indices);
  return { name: 'acc_baseball_cap', pos, normals, uv, joints, weights, indices };
}

/**
 * Splits a mesh into spatially-welded connected components and filters out unwanted sub-islands
 * (e.g., tuxedo bow-tie, lapel rose, vest buttons, sleeve buttons, stiff French cuffs, belt buckle).
 */
function stripUnwantedIslands(mesh, keepIslandFn) {
  const pos = mesh.pos;
  const idx = mesh.indices;
  const n = pos.length / 3;

  const parent = new Int32Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;
  const find = (x) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a, b) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  // Spatial weld so UV seam splits stay in same component
  const smap = new Map();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos[i * 3] * 5000)},${Math.round(pos[i * 3 + 1] * 5000)},${Math.round(pos[i * 3 + 2] * 5000)}`;
    const prev = smap.get(k);
    if (prev !== undefined) union(i, prev);
    else smap.set(k, i);
  }
  for (let t = 0; t < idx.length; t += 3) {
    union(idx[t], idx[t + 1]);
    union(idx[t + 1], idx[t + 2]);
  }

  const comps = new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    let c = comps.get(r);
    if (!c) {
      c = { count: 0, minX: 9, maxX: -9, minY: 9, maxY: -9, minZ: 9, maxZ: -9 };
      comps.set(r, c);
    }
    c.count++;
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    if (x < c.minX) c.minX = x; if (x > c.maxX) c.maxX = x;
    if (y < c.minY) c.minY = y; if (y > c.maxY) c.maxY = y;
    if (z < c.minZ) c.minZ = z; if (z > c.maxZ) c.maxZ = z;
  }

  // Rank islands by vertex count descending (0 = main garment body+sleeves)
  const ranked = Array.from(comps.entries()).sort((a, b) => b[1].count - a[1].count);
  const keepRoots = new Set();
  ranked.forEach(([root, stats], rank) => {
    if (keepIslandFn(rank, stats)) keepRoots.add(root);
  });

  // Compact remaining triangles & vertices cleanly
  const oldToNew = new Int32Array(n).fill(-1);
  const keptTris = [];
  let newCount = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (!keepRoots.has(find(a))) continue;
    for (const v of [a, b, c]) {
      if (oldToNew[v] === -1) oldToNew[v] = newCount++;
    }
    keptTris.push(oldToNew[a], oldToNew[b], oldToNew[c]);
  }

  const outPos = new Float32Array(newCount * 3);
  const outUv = new Float32Array(newCount * 2);
  const outJoints = new Uint16Array(newCount * 4);
  const outWeights = new Float32Array(newCount * 4);
  for (let i = 0; i < n; i++) {
    const ni = oldToNew[i];
    if (ni === -1) continue;
    outPos[ni * 3] = pos[i * 3];
    outPos[ni * 3 + 1] = pos[i * 3 + 1];
    outPos[ni * 3 + 2] = pos[i * 3 + 2];
    outUv[ni * 2] = mesh.uv[i * 2];
    outUv[ni * 2 + 1] = mesh.uv[i * 2 + 1];
    for (let k = 0; k < 4; k++) {
      outJoints[ni * 4 + k] = mesh.joints[i * 4 + k];
      outWeights[ni * 4 + k] = mesh.weights[i * 4 + k];
    }
  }
  const outIdx = new Uint32Array(keptTris);
  return {
    name: mesh.name,
    pos: outPos,
    normals: computeVertexNormals(outPos, outIdx),
    uv: outUv,
    joints: outJoints,
    weights: outWeights,
    indices: outIdx,
  };
}

/**
 * Builds a continuous closed organic torso cloth shell (front + sides + back) conformed directly
 * over the stripped torso anatomy — eliminating open tuxedo jacket lapels, vest gaps, and coat vents
 * completely for both the casual street hoodie and casual Indian collared shirt!
 */
function buildSeamlessTorsoOverShell(refTorsoMesh, mode) {
  const isHoodie = mode === 'hoodie';
  const excludeArmsHead = new Set([5, 6, 7, 8, 10, 11, 12, 34, 35, 36]);

  // Pre-collect clean torso-only reference points (exclude sleeves |x| > 0.23 and coat tails)
  const refPts = [];
  for (let i = 0; i < refTorsoMesh.pos.length; i += 3) {
    const x = refTorsoMesh.pos[i], y = refTorsoMesh.pos[i + 1], z = refTorsoMesh.pos[i + 2];
    if (y < 0.84 || y > 1.56 || Math.abs(x) > 0.225) continue;
    refPts.push([x, y, z]);
  }

  // Smooth radial cross-section lookup around spine centerline (cx=0, cz=0.015) per height ring
  const segY = 26;
  const segAng = 44;
  const yBot = isHoodie ? 0.875 : 0.885;
  const yTop = isHoodie ? 1.505 : 1.510;

  // Measure outer torso radius at each (y, angle) bin
  const gridR = new Float32Array((segY + 1) * segAng);
  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;
    const y = lerp(yBot, yTop, v);
    const cz = lerp(0.018, -0.004, v);
    for (let ia = 0; ia < segAng; ia++) {
      const ang = (ia / segAng) * Math.PI * 2; // 0 = +Z front, PI/2 = +X left, PI = -Z back
      const dirX = Math.sin(ang);
      const dirZ = Math.cos(ang);
      let maxProj = 0;
      let count = 0;
      for (let p = 0; p < refPts.length; p++) {
        const pt = refPts[p];
        if (Math.abs(pt[1] - y) > 0.048) continue;
        const dx = pt[0], dz = pt[2] - cz;
        const r = Math.hypot(dx, dz);
        if (r < 0.03) continue;
        const cosDiff = (dx * dirX + dz * dirZ) / r;
        if (cosDiff > 0.90) {
          if (r > maxProj) maxProj = r;
          count++;
        }
      }
      // Fallback smooth anatomical ellipse if sparse near armpit/neck
      const fallbackRx = lerp(0.175, 0.165, v);
      const fallbackRz = lerp(0.128, 0.115, v);
      const fallbackR = 1 / Math.hypot(dirX / fallbackRx, dirZ / fallbackRz);
      gridR[iy * segAng + ia] = count > 0 ? maxProj : fallbackR;
    }
  }

  // Smooth radial field along both angle and height so the cloth drapes smoothly over lapels/vest ridges!
  const tmpR = new Float32Array(gridR.length);
  for (let pass = 0; pass < 6; pass++) {
    for (let iy = 0; iy <= segY; iy++) {
      for (let ia = 0; ia < segAng; ia++) {
        let sum = 0, wsum = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const y2 = clamp(iy + dy, 0, segY);
          for (let da = -2; da <= 2; da++) {
            const a2 = (ia + da + segAng) % segAng;
            const w = dy === 0 && da === 0 ? 2.5 : 1.0;
            sum += gridR[y2 * segAng + a2] * w;
            wsum += w;
          }
        }
        tmpR[iy * segAng + ia] = sum / wsum;
      }
    }
    gridR.set(tmpR);
  }

  const verts = [];
  const uvs = [];
  const tris = [];
  const jArr = [];
  const wArr = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;
    const baseY = lerp(yBot, yTop, v);
    const cz = lerp(0.018, -0.004, v);
    // Hoodie has a snug inward-curved elastic ribbed waist band at bottom; shirt has a soft curved shirt-tail
    const ribIn = isHoodie ? smoothstep(0.14, 0.0, v) * 0.014 : 0;
    const neckTuck = smoothstep(0.86, 1.0, v);

    for (let ia = 0; ia <= segAng; ia++) {
      const iWrap = ia % segAng;
      const ang = (iWrap / segAng) * Math.PI * 2;
      const sinA = Math.sin(ang);
      const cosA = Math.cos(ang);

      let r = gridR[iy * segAng + iWrap];
      // Taper top ring snugly into neck/shoulder base so collar transitions seamlessly
      const neckTargetR = lerp(0.072, 0.088, Math.abs(sinA));
      r = lerp(r, neckTargetR, neckTuck * 0.68);

      // Subtle organic cloth thickness + hoodie kangaroo pocket & natural weight folds
      const waistLoft = isHoodie ? Math.sin(v * Math.PI) * 0.014 : Math.sin(v * Math.PI) * 0.006;
      const frontPocket =
        isHoodie && v > 0.14 && v < 0.44 && cosA > 0.45
          ? Math.sin(((v - 0.14) / 0.30) * Math.PI) * smoothstep(0.45, 0.78, cosA) * 0.009
          : 0;
      const shirtPlacket =
        !isHoodie && cosA > 0.96 && v > 0.05 && v < 0.92
          ? smoothstep(0.96, 0.995, cosA) * 0.0035
          : 0;
      const organicFold =
        (Math.sin(ang * 5.0 + v * 9.5) * 0.0024 +
          Math.cos(ang * 3.0 - v * 12.0) * 0.0018 +
          Math.sin(v * 24.0) * 0.0014 * Math.exp(-Math.pow((v - 0.18) / 0.12, 2))) *
        (1 - neckTuck * 0.75);

      const finalR = r + (isHoodie ? 0.011 : 0.007) + waistLoft - ribIn + frontPocket + shirtPlacket + organicFold;

      // Subtle shirt-tail side arch on casual Indian shirt
      const sideArchY = !isHoodie ? smoothstep(0.18, 0.0, v) * Math.abs(sinA) * 0.022 : 0;
      const px = sinA * finalR;
      const py = baseY + sideArchY;
      const pz = cz + cosA * finalR;

      verts.push(px, py, pz);
      uvs.push((ia / segAng) * 2.0, v * 2.0);
      const sw = transferSkinWeights(px, py, pz, refTorsoMesh, excludeArmsHead, 8);
      jArr.push(...sw.joints);
      wArr.push(...sw.weights);
    }
  }

  const stride = segAng + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ia = 0; ia < segAng; ia++) {
      const a = iy * stride + ia;
      const b = a + 1;
      const c = (iy + 1) * stride + ia;
      const d = c + 1;
      // Verified outward-facing winding (angle increases +Z -> +X -> -Z -> -X, so (b-a) x (c-a) points radially OUTWARD!)
      tris.push(a, b, c, b, d, c);
    }
  }

  const pos = new Float32Array(verts);
  const indices = new Uint32Array(tris);
  return {
    name: 'torso_overshell',
    pos,
    normals: computeVertexNormals(pos, indices),
    uv: new Float32Array(uvs),
    joints: new Uint16Array(jArr),
    weights: new Float32Array(wArr),
    indices,
  };
}

/**
 * 3. Tailor Wolf3D_Outfit_Top into either:
 *    - 'outfit_hoodie_casual' (clean stripped sleeves + seamless pullover hoodie torso + conformed resting hood)
 *    - 'outfit_shirt_casual'  (clean stripped sleeves + folded Indian collar + seamless casual button-down shirt torso)
 */
function buildTailoredTop(rawTopMesh, headMesh, mode) {
  const isHoodie = mode === 'hoodie';

  // Step 1: Strip ALL tuxedo clutter islands!
  // Rank 0 = main torso+sleeves (943 verts), Rank 1 = collar (289 verts), Rank 3 = inner chest (124 verts).
  // Ranks 2 (bow-tie), 4 (lapel rose), 5-6 (French cuffs), 7 (bow-tie knot), 8-14 (vest & sleeve buttons),
  // 15 (belt buckle), 16-17 (rose leaves) are ALL stripped cleanly!
  const cleanBase = stripUnwantedIslands(rawTopMesh, (rank) => {
    if (isHoodie) return rank === 0 || rank === 3;
    return rank === 0 || rank === 1 || rank === 3; // keep collar (rank 1) for casual Indian shirt!
  });

  const pos = new Float32Array(cleanBase.pos);
  const uv = new Float32Array(cleanBase.uv);
  const joints = new Uint16Array(cleanBase.joints);
  const weights = new Float32Array(cleanBase.weights);
  const indices = new Uint32Array(cleanBase.indices);
  const count = pos.length / 3;

  // Forearm segment endpoints (bind pose of RPM skeleton)
  const leftStart = [0.275, 1.320, -0.010], leftEnd = [0.490, 1.045, 0.045];
  const rightStart = [-0.275, 1.320, -0.010], rightEnd = [-0.490, 1.045, 0.045];

  const slimSleeve = (x, y, z, s, e, fw) => {
    const sx = e[0] - s[0], sy = e[1] - s[1], sz = e[2] - s[2];
    const segLen = Math.hypot(sx, sy, sz) || 1e-4;
    const t = clamp(((x - s[0]) * sx + (y - s[1]) * sy + (z - s[2]) * sz) / (segLen * segLen), 0, 1.12);
    const px = s[0] + sx * t, py = s[1] + sy * t, pz = s[2] + sz * t;
    let rx = x - px, ry = y - py, rz = z - pz;
    const r = Math.hypot(rx, ry, rz);

    // Retract cuff cleanly ~2.4cm behind wrist so anatomical hand & wrist silhouette reads crisp
    const retract = t > 0.65 ? ((t - 0.65) / 0.39) * (isHoodie ? 0.025 : 0.022) * fw : 0;
    const elbowR = isHoodie ? 0.056 : 0.051;
    const wristR = isHoodie ? 0.036 : 0.037;
    const maxR = lerp(elbowR, wristR, clamp(t, 0, 1));
    let targetR = r;
    if (r > maxR) targetR = maxR + (r - maxR) * 0.05;
    else if (t > 0.55) targetR = r * lerp(1.0, isHoodie ? 0.86 : 0.88, (t - 0.55) / 0.45);

    const crease =
      (Math.sin(t * Math.PI * 5.0) * 0.0018 * (1 - t * 0.4) +
        (isHoodie ? Math.sin(t * Math.PI * 10.0) * 0.0011 * Math.max(0, t - 0.56) : 0)) * fw;

    if (r > 1e-5) {
      const sc = (targetR + crease) / r;
      rx *= sc; ry *= sc; rz *= sc;
    }
    return [
      px + rx - (sx / segLen) * retract,
      py + ry - (sy / segLen) * retract,
      pz + rz - (sz / segLen) * retract,
    ];
  };

  const hemY = isHoodie ? 0.885 : 0.895;
  for (let i = 0; i < count; i++) {
    let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];

    let leftForeW = 0, rightForeW = 0;
    for (let k = 0; k < 4; k++) {
      const j = joints[i * 4 + k];
      const w = weights[i * 4 + k];
      if (j === 11 || j === 12) leftForeW += w;
      if (j === 35 || j === 36) rightForeW += w;
    }

    if (leftForeW > 0.25) {
      [x, y, z] = slimSleeve(x, y, z, leftStart, leftEnd, leftForeW);
    } else if (rightForeW > 0.25) {
      [x, y, z] = slimSleeve(x, y, z, rightStart, rightEnd, rightForeW);
    } else if (Math.abs(x) < 0.235) {
      // Pull underlying coat tails & torso slightly inward by 6mm so our seamless outer torso shell
      // cleanly replaces the open tuxedo lapels & coat tails without any poke-through!
      if (y < hemY) {
        y = hemY + 0.005;
        x *= 0.88;
        z *= 0.88;
      } else if (y < 1.50) {
        x *= 0.94;
        z = (z - 0.01) * 0.93 + 0.01;
      } else if (!isHoodie) {
        // Keep crisp folded Indian shirt collar cleanly above the overshell neckline
        y = 1.50 + (y - 1.50) * 0.72;
      }
    }

    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
  }

  const baseTop = {
    name: isHoodie ? 'outfit_hoodie_casual' : 'outfit_shirt_casual',
    pos,
    normals: computeVertexNormals(pos, indices),
    uv,
    joints,
    weights,
    indices,
  };

  // Seamless closed pullover hoodie / casual Indian shirt torso overshell (zero blazer lapels!)
  const torsoShell = buildSeamlessTorsoOverShell(cleanBase, mode);

  if (!isHoodie) {
    return mergeMeshParts('outfit_shirt_casual', [baseTop, torsoShell]);
  }

  // Integrate surface-conformed resting hood onto the clean hoodie overshell
  const hoodPart = buildConformedRestingHood(torsoShell);
  return mergeMeshParts('outfit_hoodie_casual', [baseTop, torsoShell, hoodPart]);
}

/**
 * Helper: build a surface-projection lookup on the upper torso (back/top/front of hoodie)
 * so resting hood and backpack straps conform millimeter-accurately onto the garment mesh.
 */
function findNearestSurfacePoint(px, py, pz, mesh, filterFn = null) {
  const pos = mesh.pos;
  const nrm = mesh.normals;
  const count = pos.length / 3;
  let bestD2 = Infinity;
  let bestI = 0;
  for (let i = 0; i < count; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    if (filterFn && !filterFn(x, y, z)) continue;
    const dx = x - px, dy = y - py, dz = z - pz;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestI = i;
    }
  }
  return {
    x: pos[bestI * 3],
    y: pos[bestI * 3 + 1],
    z: pos[bestI * 3 + 2],
    nx: nrm[bestI * 3],
    ny: nrm[bestI * 3 + 1],
    nz: nrm[bestI * 3 + 2],
  };
}

/**
 * Draped resting hood conformed to the hoodie neckline & upper back, skinned via weight transfer
 * from torso/shoulder vertices (excluding arms/head so it moves organically with Spine2 & clavicles).
 */
function buildConformedRestingHood(hoodieMesh) {
  const segU = 32;
  const segV = 12;
  const verts = [];
  const uvs = [];
  const tris = [];
  const jArr = [];
  const wArr = [];
  const excludeArmsHead = new Set([5, 6, 7, 8, 10, 11, 12, 34, 35, 36]);

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const angle = lerp(0.45, Math.PI * 2 - 0.45, u);
      const backWeight = Math.pow((1 - Math.cos(angle)) * 0.5, 1.15);

      const neckR = lerp(0.070, 0.084, backWeight);
      const neckX = Math.sin(angle) * neckR;
      const neckZ = Math.cos(angle) * neckR - 0.008;
      const neckY = lerp(1.505, 1.545, backWeight);

      const drapeLen = lerp(0.016, 0.135, backWeight);
      const foldProfile = Math.sin(v * Math.PI);
      const reach = v <= 0.65 ? (v / 0.65) : lerp(1.0, 0.88, (v - 0.65) / 0.35);

      const rawX = neckX + Math.sin(angle) * drapeLen * reach * 0.65;
      const rawZ = neckZ + Math.cos(angle) * drapeLen * reach * 0.90;
      const rawY = neckY - drapeLen * reach * (0.28 + 0.42 * backWeight) + foldProfile * (0.014 + 0.016 * backWeight);

      const surf = findNearestSurfacePoint(rawX, rawY, rawZ, hoodieMesh, (sx, sy) => Math.abs(sx) < 0.21 && sy > 1.32 && sy < 1.56);
      const clothLoft =
        0.004 +
        foldProfile * (0.013 + 0.020 * backWeight) +
        Math.sin(angle * 5.0 + v * 4.5) * 0.0025 * foldProfile * backWeight;

      const conformBlend = v < 0.15 ? 0.95 : v > 0.85 ? 0.92 : 0.60;
      const px = lerp(rawX, surf.x + surf.nx * clothLoft, conformBlend);
      const py = lerp(rawY, surf.y + Math.max(0.15, surf.ny) * clothLoft + 0.005 * foldProfile, conformBlend);
      const pz = lerp(rawZ, surf.z + surf.nz * clothLoft - 0.008 * backWeight * foldProfile, conformBlend);

      verts.push(px, py, pz);
      uvs.push(u * 2.0, v * 1.2);
      const sw = transferSkinWeights(px, py, pz, hoodieMesh, excludeArmsHead, 6);
      jArr.push(...sw.joints);
      wArr.push(...sw.weights);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu;
      const d = c + 1;
      tris.push(a, c, b, b, c, d);
    }
  }

  const pos = new Float32Array(verts);
  const indices = new Uint32Array(tris);
  return {
    name: 'hood_part',
    pos,
    normals: computeVertexNormals(pos, indices),
    uv: new Float32Array(uvs),
    joints: new Uint16Array(jArr),
    weights: new Float32Array(wArr),
    indices,
  };
}

/**
 * 4. Anatomically contoured commuter backpack + surface-conformed shoulder straps
 *    skinned directly to torso & shoulders via weight transfer from outfit_hoodie_casual.
 *    Uses an analytically fitted smooth spine back-contour curve so the nylon shell is
 *    taut, sleek, and zero-ripple while hugging the lumbar/thoracic curve flush!
 */
function buildConformedBackpack(hoodieMesh) {
  const parts = [];
  const packExclude = new Set([4, 5, 6, 7, 8, 10, 11, 12, 34, 35, 36]);
  const strapExclude = new Set([5, 6, 7, 8, 11, 12, 35, 36]);

  // Fit a clean smooth back-spine curve strictly from center-back hoodie vertices (|x| < 0.09, z < -0.04)
  const yBot = 1.035;
  const yTop = 1.445;
  const spineBins = 12;
  const spineZ = new Float32Array(spineBins + 1);
  for (let b = 0; b <= spineBins; b++) {
    const qy = lerp(yBot, yTop, b / spineBins);
    let minZ = 0, sumZ = 0, cnt = 0;
    for (let i = 0; i < hoodieMesh.pos.length; i += 3) {
      const x = hoodieMesh.pos[i], y = hoodieMesh.pos[i + 1], z = hoodieMesh.pos[i + 2];
      if (Math.abs(x) < 0.085 && z < -0.05 && Math.abs(y - qy) < 0.032) {
        if (z < minZ) minZ = z;
        sumZ += z;
        cnt++;
      }
    }
    spineZ[b] = cnt > 0 ? lerp(sumZ / cnt, minZ, 0.5) : -0.132;
  }
  // 3 smoothing passes on the 1D spine profile -> guaranteed butter-smooth lumbar curve!
  for (let pass = 0; pass < 3; pass++) {
    const copy = new Float32Array(spineZ);
    for (let b = 1; b < spineBins; b++) {
      spineZ[b] = copy[b] * 0.5 + (copy[b - 1] + copy[b + 1]) * 0.25;
    }
  }
  const smoothBackZ = (x, y) => {
    const t = clamp((y - yBot) / (yTop - yBot), 0, 1) * spineBins;
    const i0 = Math.floor(t);
    const i1 = Math.min(spineBins, i0 + 1);
    const baseZ = lerp(spineZ[i0], spineZ[i1], t - i0);
    // Gentle anatomical ribcage wrap-forward as |x| moves toward the sides
    return baseZ + (x * x) * 1.45;
  };

  // ---- Part A: Sleek Taut Ballistic-Nylon Commuter Daypack Shell ----
  const segH = 20;
  const segR = 32;
  const packVerts = [];
  const packUvs = [];
  const packTris = [];
  const packJoints = [];
  const packWeights = [];

  for (let ih = 0; ih <= segH; ih++) {
    const v = ih / segH;
    const y = lerp(yBot, yTop, v);
    const capTaper = Math.sin(clamp(v, 0.015, 0.985) * Math.PI);
    const domeW = Math.pow(capTaper, 0.30);
    const domeD = Math.pow(capTaper, 0.36);
    // Commuter teardrop: 27.6cm wide at base tapering smoothly to 21.6cm at shoulders, 11.8cm deep at base
    const halfW = lerp(0.138, 0.106, Math.pow(v, 1.3)) * domeW;
    const depth = lerp(0.116, 0.064, Math.pow(v, 1.1)) * domeD;

    for (let ir = 0; ir <= segR; ir++) {
      const u = ir / segR;
      const theta = u * Math.PI * 2; // 0 = +Z against back, PI = -Z outer rear face
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Structured rounded-rectangle commuter pack cross-section
      const sx = Math.sign(sinT) * Math.pow(Math.abs(sinT), 0.72);
      const x = (ih === 0 || ih === segH) ? 0 : sx * halfW;
      const backZ = smoothBackZ(x, y);

      let z;
      if (ih === 0 || ih === segH) {
        z = smoothBackZ(0, y) - depth * 0.42;
      } else if (cosT >= 0) {
        // Cushioned lumbar back panel seated flush onto hoodie back surface
        z = backZ + 0.004 - (1 - Math.pow(cosT, 0.65)) * depth * 0.24;
      } else {
        // Taut outer face with subtle structured lower front zip pocket & clean top seam
        const rearAmt = Math.pow(-cosT, 0.76);
        const lowerPocket = v > 0.08 && v < 0.54 ? Math.sin(((v - 0.08) / 0.46) * Math.PI) * 0.014 : 0;
        const zipSeam = Math.exp(-Math.pow((v - 0.54) / 0.018, 2)) * 0.0045 * (1 - Math.abs(sx) * 0.55);
        z = backZ - 0.008 - (depth + lowerPocket - zipSeam) * rearAmt;
      }

      packVerts.push(x, y, z);
      packUvs.push(u * 2.0, v * 2.0);
      const sw = transferSkinWeights(x * 0.6, y, backZ, hoodieMesh, packExclude, 8);
      packJoints.push(...sw.joints);
      packWeights.push(...sw.weights);
    }
  }

  const pStride = segR + 1;
  for (let ih = 0; ih < segH; ih++) {
    for (let ir = 0; ir < segR; ir++) {
      const a = ih * pStride + ir;
      const b = a + 1;
      const c = (ih + 1) * pStride + ir;
      const d = c + 1;
      // Outward-facing normals (verified!)
      packTris.push(a, b, c, b, d, c);
    }
  }
  parts.push({
    pos: new Float32Array(packVerts),
    uv: new Float32Array(packUvs),
    joints: new Uint16Array(packJoints),
    weights: new Float32Array(packWeights),
    indices: new Uint32Array(packTris),
  });

  // ---- Part B: Left & Right Surface-Conformed Padded Shoulder Straps ----
  for (const side of [-1, 1]) {
    const stations = [];
    const nLen = 22;
    for (let s = 0; s <= nLen; s++) {
      const t = s / nLen;
      let gx, gy, gz, width, thick;
      if (t < 0.25) {
        const u = t / 0.25;
        gx = side * lerp(0.068, 0.130, u);
        gy = lerp(1.415, 1.500, Math.sin(u * Math.PI * 0.5));
        gz = lerp(smoothBackZ(side * 0.068, 1.415) - 0.010, 0.020, u);
        width = lerp(0.044, 0.048, u);
        thick = 0.008;
      } else if (t < 0.68) {
        const u = (t - 0.25) / 0.43;
        gx = side * lerp(0.130, 0.165, Math.sin(u * Math.PI * 0.85));
        gy = lerp(1.500, 1.135, u);
        gz = lerp(0.048, 0.144, Math.sin(u * Math.PI * 0.65));
        width = lerp(0.048, 0.040, u);
        thick = lerp(0.0085, 0.006, u);
      } else {
        const u = (t - 0.68) / 0.32;
        gx = side * lerp(0.165, 0.125, u);
        gy = lerp(1.135, 1.060, u);
        gz = lerp(0.105, smoothBackZ(side * 0.125, 1.060) - 0.016, u);
        width = lerp(0.034, 0.026, u);
        thick = 0.005;
      }

      const surf = findNearestSurfacePoint(gx, gy, gz, hoodieMesh, (sx, sy) => {
        return sx * side > 0.03 && Math.abs(sx) < 0.225 && sy > 0.98 && sy < 1.54;
      });
      const clearance = t < 0.08 || t > 0.92 ? 0.001 : 0.004;
      stations.push({
        x: surf.x + surf.nx * clearance,
        y: surf.y + surf.ny * clearance,
        z: surf.z + surf.nz * clearance,
        nx: surf.nx,
        ny: surf.ny,
        nz: surf.nz,
        width,
        thick,
      });
    }

    for (let pass = 0; pass < 3; pass++) {
      for (let i = 1; i < stations.length - 1; i++) {
        stations[i].x = stations[i].x * 0.5 + (stations[i - 1].x + stations[i + 1].x) * 0.25;
        stations[i].y = stations[i].y * 0.5 + (stations[i - 1].y + stations[i + 1].y) * 0.25;
        stations[i].z = stations[i].z * 0.5 + (stations[i - 1].z + stations[i + 1].z) * 0.25;
      }
    }

    const crossN = 8;
    const sVerts = [];
    const sUvs = [];
    const sTris = [];
    const sJoints = [];
    const sWeights = [];

    for (let i = 0; i < stations.length; i++) {
      const st = stations[i];
      const prev = stations[Math.max(0, i - 1)];
      const next = stations[Math.min(stations.length - 1, i + 1)];
      let tx = next.x - prev.x, ty = next.y - prev.y, tz = next.z - prev.z;
      const tLen = Math.hypot(tx, ty, tz) || 1;
      tx /= tLen; ty /= tLen; tz /= tLen;

      const dot = st.nx * tx + st.ny * ty + st.nz * tz;
      let nx = st.nx - tx * dot, ny = st.ny - ty * dot, nz = st.nz - tz * dot;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      nx /= nLen; ny /= nLen; nz /= nLen;

      let bx = ty * nz - tz * ny;
      let by = tz * nx - tx * nz;
      let bz = tx * ny - ty * nx;
      const bLen = Math.hypot(bx, by, bz) || 1;
      bx /= bLen; by /= bLen; bz /= bLen;

      const hw = st.width * 0.5;
      const ht = st.thick * 0.5;
      const sw = transferSkinWeights(st.x, st.y, st.z, hoodieMesh, strapExclude, 6);

      for (let c = 0; c <= crossN; c++) {
        const ang = (c / crossN) * Math.PI * 2;
        const cu = Math.sign(Math.cos(ang)) * Math.pow(Math.abs(Math.cos(ang)), 0.65);
        const cv = Math.sign(Math.sin(ang)) * Math.pow(Math.abs(Math.sin(ang)), 0.75);
        const px = st.x + bx * (cu * hw) + nx * (cv * ht + ht * 0.5);
        const py = st.y + by * (cu * hw) + ny * (cv * ht + ht * 0.5);
        const pz = st.z + bz * (cu * hw) + nz * (cv * ht + ht * 0.5);
        sVerts.push(px, py, pz);
        sUvs.push(c / crossN, (i / nLen) * 4.0);
        sJoints.push(...sw.joints);
        sWeights.push(...sw.weights);
      }
    }

    const rStride = crossN + 1;
    for (let i = 0; i < stations.length - 1; i++) {
      for (let c = 0; c < crossN; c++) {
        const a = i * rStride + c;
        const b = a + 1;
        const d = (i + 1) * rStride + c;
        const e = d + 1;
        sTris.push(a, d, b, b, d, e);
      }
    }

    parts.push({
      pos: new Float32Array(sVerts),
      uv: new Float32Array(sUvs),
      joints: new Uint16Array(sJoints),
      weights: new Float32Array(sWeights),
      indices: new Uint32Array(sTris),
    });
  }

  return mergeMeshParts('acc_backpack_fitted', parts);
}

/**
 * 5. Subtle denim knee/ankle refinement on Wolf3D_Outfit_Bottom
 */
function refineTrousers(trousersMesh) {
  const pos = trousersMesh.pos;
  const count = pos.length / 3;
  for (let i = 0; i < count; i++) {
    let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    // Subtle natural back-of-knee & ankle break creases so denim catches directional rim light
    const legCenterX = x >= 0 ? 0.095 : -0.095;
    const dx = x - legCenterX;
    const ang = Math.atan2(z, dx);
    const kneeCrease = Math.exp(-Math.pow((y - 0.50) / 0.075, 2)) * Math.sin(y * 42.0 + ang * 2.0) * 0.0022;
    const ankleStack = Math.exp(-Math.pow((y - 0.14) / 0.055, 2)) * Math.sin(y * 55.0) * 0.0018;
    const r = Math.hypot(dx, z) || 1;
    x += (dx / r) * (kneeCrease + ankleStack);
    z += (z / r) * (kneeCrease + ankleStack);
    pos[i * 3] = x;
    pos[i * 3 + 2] = z;
  }
  trousersMesh.normals = computeVertexNormals(pos, trousersMesh.indices);
  return trousersMesh;
}

// ---------------- Binary glTF 2.0 Writer ----------------

function pad4(buf) {
  const rem = buf.length % 4;
  return rem === 0 ? buf : Buffer.concat([buf, Buffer.alloc(4 - rem)]);
}

function writeGlb(outPath, nodes, rootNodeIndices, skinJointNodes, invBindMatrices, meshes, materials) {
  const chunks = [];
  let byteOffset = 0;
  const bufferViews = [];
  const accessors = [];

  function pushData(typedArray, target, type, componentType, computeMinMax = false) {
    const raw = Buffer.from(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
    const padded = pad4(raw);
    const bvIdx = bufferViews.length;
    const bv = { buffer: 0, byteOffset, byteLength: raw.length };
    if (target) bv.target = target;
    bufferViews.push(bv);
    chunks.push(padded);
    byteOffset += padded.length;

    const compCount = COMP_COUNT[type];
    const count = typedArray.length / compCount;
    const acc = { bufferView: bvIdx, componentType, count, type };
    if (computeMinMax) {
      const min = new Array(compCount).fill(Infinity);
      const max = new Array(compCount).fill(-Infinity);
      for (let i = 0; i < count; i++) {
        for (let c = 0; c < compCount; c++) {
          const val = typedArray[i * compCount + c];
          if (val < min[c]) min[c] = val;
          if (val > max[c]) max[c] = val;
        }
      }
      acc.min = min;
      acc.max = max;
    }
    const accIdx = accessors.length;
    accessors.push(acc);
    return accIdx;
  }

  const ibmAccIdx = pushData(invBindMatrices, null, 'MAT4', 5126, false);

  const gltfMeshes = meshes.map((m, idx) => {
    const posAcc = pushData(m.pos, 34962, 'VEC3', 5126, true);
    const nrmAcc = pushData(m.normals, 34962, 'VEC3', 5126, false);
    const uvAcc = pushData(m.uv, 34962, 'VEC2', 5126, false);
    const jntAcc = pushData(m.joints, 34962, 'VEC4', 5123, false);
    const wgtAcc = pushData(m.weights, 34962, 'VEC4', 5126, false);
    const idxAcc = pushData(m.indices, 34963, 'SCALAR', 5125, false);

    return {
      name: m.name,
      primitives: [
        {
          attributes: {
            POSITION: posAcc,
            NORMAL: nrmAcc,
            TEXCOORD_0: uvAcc,
            JOINTS_0: jntAcc,
            WEIGHTS_0: wgtAcc,
          },
          indices: idxAcc,
          material: m.materialIndex ?? idx,
          mode: 4,
        },
      ],
    };
  });

  const binBuf = Buffer.concat(chunks);
  const gltfJson = {
    asset: {
      version: '2.0',
      generator: 'doc_human_asset_compiler_v1',
    },
    scene: 0,
    scenes: [{ name: 'DocHumanMaster', nodes: rootNodeIndices }],
    nodes,
    skins: [
      {
        name: 'ArmatureSkin',
        inverseBindMatrices: ibmAccIdx,
        joints: skinJointNodes,
      },
    ],
    materials,
    meshes: gltfMeshes,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binBuf.length }],
  };

  let jsonStr = JSON.stringify(gltfJson);
  while (Buffer.byteLength(jsonStr, 'utf8') % 4 !== 0) jsonStr += ' ';
  const jsonBuf = Buffer.from(jsonStr, 'utf8');

  const totalLen = 12 + 8 + jsonBuf.length + 8 + binBuf.length;
  const header = Buffer.alloc(12);
  header.write('glTF', 0, 4, 'ascii');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLen, 8);

  const jsonHdr = Buffer.alloc(8);
  jsonHdr.writeUInt32LE(jsonBuf.length, 0);
  jsonHdr.writeUInt32LE(0x4e4f534a, 4); // JSON

  const binHdr = Buffer.alloc(8);
  binHdr.writeUInt32LE(binBuf.length, 0);
  binHdr.writeUInt32LE(0x004e4942, 4); // BIN

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, Buffer.concat([header, jsonHdr, jsonBuf, binHdr, binBuf]));
  return totalLen;
}

// ---------------- Main Build Pipeline ----------------

function main() {
  const { gltf, bin } = loadGlb(INPUT_GLB);

  // Extract base sculpted anatomical & garment meshes
  const rawHead = extractMeshPrimitive(gltf, bin, 'Wolf3D_Head');
  const rawBody = extractMeshPrimitive(gltf, bin, 'Wolf3D_Body');
  const rawTop = extractMeshPrimitive(gltf, bin, 'Wolf3D_Outfit_Top');
  const rawBottom = extractMeshPrimitive(gltf, bin, 'Wolf3D_Outfit_Bottom');
  const rawFootwear = extractMeshPrimitive(gltf, bin, 'Wolf3D_Outfit_Footwear');

  // Sculpt & conform modular garments in native RPM bind space first
  const headMesh = sculptFacelessHead(rawHead);
  headMesh.name = 'body_faceless_head';
  headMesh.materialIndex = 0;

  const handsNeckMesh = { ...rawBody, name: 'body_hands_neck', materialIndex: 0 };

  const hoodieMesh = buildTailoredTop(rawTop, headMesh, 'hoodie');
  hoodieMesh.materialIndex = 1;

  const shirtMesh = buildTailoredTop(rawTop, headMesh, 'shirt');
  shirtMesh.materialIndex = 2;

  const trousersMesh = refineTrousers(rawBottom);
  trousersMesh.name = 'outfit_trousers_jeans';
  trousersMesh.materialIndex = 3;

  const shoesMesh = { ...rawFootwear, name: 'outfit_shoes_sneakers', materialIndex: 4 };

  const headJointIdx = gltf.skins[0].joints.findIndex((ni) => gltf.nodes[ni].name === 'Head');
  const capMesh = buildConformedBaseballCap(headMesh, headJointIdx);
  capMesh.materialIndex = 5;

  const backpackMesh = buildConformedBackpack(hoodieMesh);
  backpackMesh.materialIndex = 6;

  const allMeshes = [
    headMesh,
    handsNeckMesh,
    hoodieMesh,
    shirtMesh,
    trousersMesh,
    shoesMesh,
    capMesh,
    backpackMesh,
  ];

  // Measure raw standing height (feet minY -> head crown maxY) for exact 1.760m normalization
  let rawMinY = Infinity;
  let rawMaxY = -Infinity;
  for (let i = 1; i < shoesMesh.pos.length; i += 3) {
    if (shoesMesh.pos[i] < rawMinY) rawMinY = shoesMesh.pos[i];
  }
  for (let i = 1; i < headMesh.pos.length; i += 3) {
    if (headMesh.pos[i] > rawMaxY) rawMaxY = headMesh.pos[i];
  }
  const rawHeight = rawMaxY - rawMinY;
  const scale = TARGET_HEIGHT / rawHeight;
  const shiftY = -rawMinY * scale;

  // Apply uniform height normalization + exact Y=0 grounding to all mesh vertices
  for (const m of allMeshes) {
    for (let i = 0; i < m.pos.length; i += 3) {
      m.pos[i] *= scale;
      m.pos[i + 1] = m.pos[i + 1] * scale + shiftY;
      m.pos[i + 2] *= scale;
    }
    m.normals = computeVertexNormals(m.pos, m.indices);
  }

  // Clone bone nodes 0..66 from source GLB (joints in Skin 0), preserving exact Mixamo hierarchy
  const srcJoints = gltf.skins[0].joints;
  const oldToNewNode = new Map();
  const outNodes = [];

  for (let ji = 0; ji < srcJoints.length; ji++) {
    const oldIdx = srcJoints[ji];
    oldToNewNode.set(oldIdx, ji);
  }

  const rootJointNewIndices = [];
  for (let ji = 0; ji < srcJoints.length; ji++) {
    const oldIdx = srcJoints[ji];
    const srcNode = gltf.nodes[oldIdx];
    const isHips = srcNode.name === 'Hips';
    const node = { name: srcNode.name };
    if (srcNode.translation) {
      node.translation = [
        srcNode.translation[0] * scale,
        srcNode.translation[1] * scale + (isHips ? shiftY : 0),
        srcNode.translation[2] * scale,
      ];
    }
    if (srcNode.rotation) node.rotation = [...srcNode.rotation];
    if (srcNode.scale) node.scale = [...srcNode.scale];
    if (srcNode.children) {
      const mapped = srcNode.children
        .filter((c) => oldToNewNode.has(c))
        .map((c) => oldToNewNode.get(c));
      if (mapped.length > 0) node.children = mapped;
    }
    outNodes.push(node);
    if (isHips) rootJointNewIndices.push(ji);
  }

  // Compute exact world bind matrices for every joint and invert them for inverseBindMatrices
  const worldMats = new Array(outNodes.length);
  const computeWorld = (ni, parentMat) => {
    const n = outNodes[ni];
    const local = mat4FromTRS(n.translation, n.rotation, n.scale);
    const world = mat4Mul(parentMat, local);
    worldMats[ni] = world;
    if (n.children) {
      for (const c of n.children) computeWorld(c, world);
    }
  };
  for (const rj of rootJointNewIndices) {
    computeWorld(rj, mat4Identity());
  }

  const invBindMatrices = new Float32Array(srcJoints.length * 16);
  for (let ji = 0; ji < srcJoints.length; ji++) {
    const inv = mat4Invert(worldMats[ji]);
    invBindMatrices.set(inv, ji * 16);
  }

  // Add skinned mesh nodes as children of Armature root
  const armatureChildren = [...rootJointNewIndices];
  for (let mi = 0; mi < allMeshes.length; mi++) {
    const nodeIdx = outNodes.length;
    outNodes.push({
      name: allMeshes[mi].name,
      mesh: mi,
      skin: 0,
    });
    armatureChildren.push(nodeIdx);
  }

  const armatureIdx = outNodes.length;
  outNodes.push({
    name: 'Armature',
    children: armatureChildren,
  });

  // Clean Archival Forensic Noir default PBR materials baked into GLB
  const materials = [
    { name: 'mat_charcoal_skin', pbrMetallicRoughness: { baseColorFactor: [0.022, 0.028, 0.042, 1], metallicFactor: 0.04, roughnessFactor: 0.62 } },
    { name: 'mat_hoodie_fleece', pbrMetallicRoughness: { baseColorFactor: [0.026, 0.032, 0.048, 1], metallicFactor: 0.02, roughnessFactor: 0.89 } },
    { name: 'mat_shirt_chambray', pbrMetallicRoughness: { baseColorFactor: [0.055, 0.070, 0.095, 1], metallicFactor: 0.02, roughnessFactor: 0.86 } },
    { name: 'mat_trousers_denim', pbrMetallicRoughness: { baseColorFactor: [0.018, 0.024, 0.040, 1], metallicFactor: 0.03, roughnessFactor: 0.88 } },
    { name: 'mat_shoes_sneakers', pbrMetallicRoughness: { baseColorFactor: [0.020, 0.024, 0.030, 1], metallicFactor: 0.05, roughnessFactor: 0.72 } },
    { name: 'mat_cap_twill', pbrMetallicRoughness: { baseColorFactor: [0.016, 0.022, 0.034, 1], metallicFactor: 0.02, roughnessFactor: 0.90 } },
    { name: 'mat_backpack_nylon', pbrMetallicRoughness: { baseColorFactor: [0.024, 0.030, 0.042, 1], metallicFactor: 0.06, roughnessFactor: 0.84 } },
  ];

  const skinJointNodes = srcJoints.map((_, i) => i);
  const bytes = writeGlb(OUTPUT_GLB, outNodes, [armatureIdx], skinJointNodes, invBindMatrices, allMeshes, materials);

  // Print clean verification stats
  console.log(`Built ${OUTPUT_GLB} (${(bytes / 1024).toFixed(1)} KB)`);
  console.log(`Height normalized: ${rawHeight.toFixed(4)}m -> ${TARGET_HEIGHT.toFixed(3)}m (scale=${scale.toFixed(4)}, shiftY=${shiftY.toFixed(4)})`);
  for (const m of allMeshes) {
    let minY = Infinity, maxY = -Infinity;
    for (let i = 1; i < m.pos.length; i += 3) {
      if (m.pos[i] < minY) minY = m.pos[i];
      if (m.pos[i] > maxY) maxY = m.pos[i];
    }
    console.log(`  - ${m.name.padEnd(22)} verts=${String(m.pos.length / 3).padStart(4)} tris=${String(m.indices.length / 3).padStart(4)} y=[${minY.toFixed(3)}, ${maxY.toFixed(3)}]`);
  }
}

main();
