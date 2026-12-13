import * as THREE from 'three';
import type { Sc05CameraPose } from './timeline';
import type { Sc05Textures } from './textures';
import { buildCashCounterStage } from './stageCashCounter';
import { buildAgmHallStage } from './stageAgmHall';
import { buildCourtCorridorStage } from './stageCourt';
import { buildCctvGridStage } from './stageCctvGrid';

/** One off-desk set for a scene-05 shot. Everything must be a pure function of frameFloat. */
export interface Sc05Stage {
  group: THREE.Group;
  /** 'table' keeps the desk frustum/AO; 'room' switches to metre scale. */
  scale: 'table' | 'room';
  update: (frameFloat: number, camera: THREE.Camera) => void;
  /** Runs after the camera has moved this frame (camera-locked captions/overlays). */
  afterCamera?: (frameFloat: number, camera: THREE.Camera) => void;
  pose: (frameFloat: number) => Sc05CameraPose;
  fog?: THREE.Fog | THREE.FogExp2 | null;
  background?: THREE.Color;
  dispose: () => void;
}

export function buildExtraStages(
  renderer: THREE.WebGLRenderer,
  textures: Sc05Textures,
  maxAniso: number,
): Partial<Record<string, Sc05Stage>> {
  return {
    shot_05_atm_ledger: buildCashCounterStage(textures, maxAniso),
    shot_06_ar_macro: buildAgmHallStage(textures, maxAniso),
    shot_07_mules_dossier: buildCctvGridStage(renderer, textures),
    shot_10_verdict: buildCourtCorridorStage(textures, maxAniso),
  };
}

// ---------------------------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------------------------
export const hash = (n: number) => {
  const s = Math.sin(n * 91.345 + 47.123) * 43758.5453;
  return s - Math.floor(s);
};
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
};
export const lerp = THREE.MathUtils.lerp;

export class Bag {
  private items: { dispose: () => void }[] = [];
  t<T extends { dispose: () => void }>(x: T): T {
    this.items.push(x);
    return x;
  }
  dispose(): void {
    this.items.forEach((i) => i.dispose());
  }
}

export function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, srgb = true): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}

export function loadTex(url: string, srgb: boolean, rx = 1, ry = 1): THREE.Texture {
  const t = new THREE.TextureLoader().load(url);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  return t;
}

export function mesh(
  group: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  shadows = true,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadows;
  m.receiveShadow = true;
  group.add(m);
  return m;
}

export function poseOf(
  pos: [number, number, number],
  tgt: [number, number, number],
  fov: number,
  focusRange: number,
  bokehScale: number,
): Sc05CameraPose {
  return {
    position: pos,
    target: tgt,
    fov,
    focusDistance: Math.hypot(pos[0] - tgt[0], pos[1] - tgt[1], pos[2] - tgt[2]),
    focusRange,
    bokehScale,
    lampPos: [-0.22, 1.24, -0.14],
    lampTarget: [0, 0, 0],
    lampIntensityMul: 0,
  };
}

/**
 * Documentary lower-third caption rendered in-frame (so exports and AgX include it).
 * Lines: first is the headline (large), the rest are supporting text; last line is the source.
 */
export function makeCaption(bag: Bag, lines: string[], accent?: string) {
  const cv = document.createElement('canvas');
  cv.width = 2048;
  cv.height = 420;
  const c = cv.getContext('2d')!;
  const g = c.createLinearGradient(0, 0, 0, 420);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.3, 'rgba(0,0,0,0.5)');
  g.addColorStop(1, 'rgba(0,0,0,0.66)');
  c.fillStyle = g;
  c.fillRect(0, 0, 2048, 420);
  let y = 170;
  lines.forEach((ln, i) => {
    const last = i === lines.length - 1 && lines.length > 1;
    c.font = i === 0
      ? '600 92px "Barlow Condensed", "Arial Narrow", "Helvetica Neue", Arial, sans-serif'
      : last
        ? '500 32px "IBM Plex Sans", "Helvetica Neue", Arial, sans-serif'
        : '400 44px "IBM Plex Sans", "Helvetica Neue", Arial, sans-serif';
    c.fillStyle = i === 0 && accent ? accent : last ? 'rgba(190,184,172,0.9)' : 'rgba(236,232,223,0.95)';
    c.fillText(ln, 130, y);
    y += i === 0 ? 76 : last ? 50 : 60;
    if (i === 0) {
      c.fillStyle = 'rgba(232,36,24,0.95)';
      c.fillRect(130, y - 44, 120, 5);
      y += 10;
    }
  });
  const tex = bag.t(new THREE.CanvasTexture(cv));
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = bag.t(new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
  mat.color.setScalar(1.6);
  const plane = new THREE.Mesh(bag.t(new THREE.PlaneGeometry(1, 420 / 2048)), mat);
  plane.renderOrder = 60;
  plane.frustumCulled = false;
  const fwd = new THREE.Vector3();
  const place = (camera: THREE.Camera, opacity: number) => {
    const persp = camera as THREE.PerspectiveCamera;
    camera.getWorldDirection(fwd);
    const dd = Math.max(persp.near * 4, 0.3);
    const h = 2 * dd * Math.tan(THREE.MathUtils.degToRad(persp.fov || 30) / 2);
    const w = h * (persp.aspect || 16 / 9);
    plane.position.copy(camera.position).addScaledVector(fwd, dd);
    plane.quaternion.copy(camera.quaternion);
    plane.scale.setScalar(w);
    plane.translateY(-h * 0.36);
    plane.visible = opacity > 0.001;
    mat.opacity = opacity;
  };
  return { plane, place };
}
