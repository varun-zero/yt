import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/**
 * Shared photoreal look-dev pass for Episode 01 scenes (sc01–sc04).
 *
 * Runs once after a scene graph is built. Everything is deterministic (no Math.random, no clock):
 *  1. Bevels:   razor-sharp BoxGeometry on untextured hardware -> RoundedBoxGeometry with a
 *               1–8mm chamfer so raking light draws a real specular edge catch.
 *  2. Breakup:  world-space value-noise FBM injected into roughness + albedo of every opaque
 *               MeshStandard/Physical material (finger oil, dust, powder-coat grain), so no
 *               large surface reads as uniform CG plastic. Glass gets smudge/dust roughness only.
 *  3. Brushed:  metallic MeshPhysicalMaterial in the satin range gets mild anisotropy.
 *  4. Grounding: opaque meshes receive shadows.
 *
 * Opt-out per object/material: `userData.photoreal = false`.
 */

export interface PhotorealPassOptions {
  /** Max chamfer radius in metres (default 0.006). */
  maxBevel?: number;
  /** Roughness variation amplitude (0..1, default 0.22). */
  roughnessBreakup?: number;
  /** Albedo variation amplitude (0..1, default 0.07). */
  albedoBreakup?: number;
  /** World-space frequency multiplier (use >1 for macro-scale scenes like the war table). */
  frequency?: number;
  /** Apply anisotropy to satin metals (default false; opt in per scene). */
  brushedMetals?: boolean;
}

export interface PhotorealPassReport {
  beveledMeshes: number;
  patchedMaterials: number;
  brushedMaterials: number;
}

const BREAKUP_GLSL_HEAD = /* glsl */ `
varying vec3 vPrWorldPos;
uniform float uPrRough;
uniform float uPrAlbedo;
uniform float uPrFreq;
uniform float uPrGlass;
float prHash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float prNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(prHash(i), prHash(i + vec3(1,0,0)), f.x), mix(prHash(i + vec3(0,1,0)), prHash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(prHash(i + vec3(0,0,1)), prHash(i + vec3(1,0,1)), f.x), mix(prHash(i + vec3(0,1,1)), prHash(i + vec3(1,1,1)), f.x), f.y),
    f.z);
}
float prFbm(vec3 p) {
  float a = 0.5, s = 0.0;
  for (int k = 0; k < 4; k++) { s += a * prNoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}
`;

function patchMaterial(mat: THREE.MeshStandardMaterial, rough: number, albedo: number, freq: number): void {
  const isGlass =
    mat.transparent ||
    (mat as THREE.MeshPhysicalMaterial).transmission > 0 ||
    mat.opacity < 1;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    shader.uniforms.uPrRough = { value: rough };
    shader.uniforms.uPrAlbedo = { value: isGlass ? 0 : albedo };
    shader.uniforms.uPrFreq = { value: freq };
    shader.uniforms.uPrGlass = { value: isGlass ? 1 : 0 };
    // Clear cover glass (LCD/anti-glare, roughness < 0.35) stays untouched so text never veils milky;
    // only already-frosted glass gets the dust/condensation smudge.
    if (isGlass && mat.roughness < 0.35) shader.uniforms.uPrRough.value = 0;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPrWorldPos;')
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvPrWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + BREAKUP_GLSL_HEAD)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float prBlot = prFbm(vPrWorldPos * 3.1 * uPrFreq);
          diffuseColor.rgb *= 1.0 - uPrAlbedo * (prBlot - 0.5) * 2.0;
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        {
          float prSmudge = smoothstep(0.42, 0.78, prFbm(vPrWorldPos * 4.3 * uPrFreq + 3.7));
          float prGrain = prNoise(vPrWorldPos * 260.0 * uPrFreq) - 0.5;
          float prMid = prFbm(vPrWorldPos * 21.0 * uPrFreq) - 0.5;
          if (uPrGlass > 0.5) {
            roughnessFactor = clamp(roughnessFactor + uPrRough * (0.35 * prSmudge + 0.14 * prMid), 0.0, 1.0);
          } else {
            roughnessFactor *= 1.0 + uPrRough * (prMid * 1.4 + prGrain * 0.35) - uPrRough * 0.55 * prSmudge;
            roughnessFactor = clamp(roughnessFactor, 0.04, 1.0);
          }
        }`,
      );
  };
  mat.customProgramCacheKey = () => (prevKey ? prevKey() : '') + `|pr${isGlass ? 'g' : 'o'}`;
  mat.needsUpdate = true;
}

function materialsOf(mesh: THREE.Mesh): THREE.Material[] {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}

function hasScreenTexture(mats: THREE.Material[]): boolean {
  return mats.some((m) => {
    const s = m as THREE.MeshStandardMaterial;
    return Boolean(s.emissiveMap || (s.map && (s.map as THREE.CanvasTexture).isCanvasTexture));
  });
}

export function applyPhotorealPass(root: THREE.Object3D, options: PhotorealPassOptions = {}): PhotorealPassReport {
  const maxBevel = options.maxBevel ?? 0.006;
  const rough = options.roughnessBreakup ?? 0.22;
  const albedo = options.albedoBreakup ?? 0.07;
  const freq = options.frequency ?? 1;
  // Off by default: auto anisotropy on large metallic panels smears point-light speculars into streaks.
  const brushed = options.brushedMetals ?? false;

  const geoCache = new Map<THREE.BufferGeometry, THREE.BufferGeometry | null>();
  const seenMats = new Set<THREE.Material>();
  const report: PhotorealPassReport = { beveledMeshes: 0, patchedMaterials: 0, brushedMaterials: 0 };

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.photoreal === false) return;
    if ((mesh as unknown as THREE.InstancedMesh).isInstancedMesh) return;
    const mats = materialsOf(mesh);

    // ---- 1. Bevel untextured boxes ----
    const g = mesh.geometry as THREE.BoxGeometry;
    if (g.type === 'BoxGeometry' && g.parameters && !hasScreenTexture(mats)) {
      if (!geoCache.has(g)) {
        const { width, height, depth } = g.parameters;
        const minDim = Math.min(width, height, depth);
        let replacement: THREE.BufferGeometry | null = null;
        if (minDim >= 0.004 && !g.morphAttributes.position) {
          const radius = Math.min(maxBevel, minDim * 0.14);
          if (radius >= 0.0008) {
            replacement = new RoundedBoxGeometry(width, height, depth, 2, radius);
            replacement.userData = { ...g.userData };
          }
        }
        geoCache.set(g, replacement);
      }
      const rep = geoCache.get(g);
      if (rep) {
        mesh.geometry = rep;
        report.beveledMeshes++;
      }
    }

    // ---- 4. Grounding: every opaque surface receives contact shadows ----
    if (mats.every((m) => !m.transparent)) mesh.receiveShadow = true;

    // ---- 2./3. Material breakup + brushed metals ----
    for (const m of mats) {
      if (seenMats.has(m) || m.userData.photoreal === false || m.userData.prPatched) continue;
      seenMats.add(m);
      m.userData.prPatched = true;
      const s = m as THREE.MeshStandardMaterial;
      if (!s.isMeshStandardMaterial) continue;
      // LCD physics: a powered panel's polarizer absorbs room light, so its diffuse albedo is near
      // black; the image comes from emission alone, under a matte anti-glare surface (rough ~0.26).
      // Screens authored as map === emissiveMap with a white base colour read milky in a lit room.
      if (s.map && s.map === s.emissiveMap && s.color.getHSL({ h: 0, s: 0, l: 0 }).l > 0.5) {
        s.color.set('#0e0f11');
        // Anti-glare film: wide, weak scatter (no lamp hotspot) + AR-coated low specular.
        s.roughness = 0.5;
        if ((s as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) {
          const ph = s as THREE.MeshPhysicalMaterial;
          ph.specularIntensity = 0.35;
          ph.clearcoat = Math.min(ph.clearcoat, 0.04);
        }
        s.emissiveIntensity *= 1.12;
        report.patchedMaterials++;
        continue;
      }
      // Self-lit LCD/LED materials stay crisp: no breakup on emissive-dominant surfaces.
      if (s.emissiveMap || s.emissiveIntensity * Math.max(s.emissive.r, s.emissive.g, s.emissive.b) > 0.35) continue;
      patchMaterial(s, rough, albedo, freq);
      report.patchedMaterials++;
      // PBR rule: dielectrics (plastic, paint, paper, stone, rubber) are metalness 0. Small fractional
      // metalness values (0.02–0.18) are the classic "grey CG plastic" tell, so snap them to 0.
      if (!s.metalnessMap && s.metalness > 0 && s.metalness < 0.2) s.metalness = 0;
      const p = s as THREE.MeshPhysicalMaterial;
      if (brushed && p.isMeshPhysicalMaterial && p.metalness > 0.7 && p.roughness >= 0.18 && p.roughness <= 0.6 && !p.anisotropy) {
        p.anisotropy = 0.32;
        report.brushedMaterials++;
      }
    }
  });

  // Dispose replaced box geometries no longer referenced.
  geoCache.forEach((rep, orig) => {
    if (rep) orig.dispose();
  });
  return report;
}
