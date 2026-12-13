// ============================================================================
// Episode 1 — Scene 05 Shot 07 (shot_07_mules_dossier · Act 4: ATM Cash Mules)
// 16-Channel International ATM CCTV Multiview -> Full-Screen CH16 ATM MUMBAI
//
// Photorealistic 100% Zero-Human Upgrade:
//   - Reuses Scene 02's EXACT high-poly beveled NCR SelfServ 22 / SE Cash ATM
//     and tight Indian ATM vestibule (ACP kiosk surround, dual-layer tilted
//     15" optical display + 8 stainless softkeys, scratched brushed-steel MEEI
//     card throat + cloned magstripe card, hooded 16-key metallic EPP keypad,
//     motorized brushed-steel cash shutter + 20-sheet banknote stack,
//     36-segment dynamically curling thermal receipt, perforated stainless
//     dustbin with crumpled slips, Split AC with 24°C LED, 2kg fire
//     extinguisher, MCB box, granite dado skirting, vitrified 60cm tiles,
//     and frosted PUSH/PULL glass door).
//   - Real Astronomically Accurate Time-of-Day Lighting for Saturday,
//     August 11, 2018 at 15:14 IST (09:44 UTC) across all 16 time zones:
//       * Pre-Dawn Blue Hour (Toronto 05:44 EDT)
//       * Crisp European Morning / Midday Daylight (London, Madrid, Warsaw,
//         Frankfurt, Moscow, Istanbul 10:44-12:44)
//       * Harsh Desert Midday Sun (Riyadh 12:44, Dubai 13:44)
//       * Overcast August Monsoon Afternoon (Mumbai 15:14 IST)
//       * Golden Hour / Sunset (Bangkok, Jakarta, Hong Kong, Singapore, Manila)
//       * Twilight / Early Night (Tokyo 18:44 JST)
//   - Authentic 2018 Hikvision / CP Plus 720p HD-TVI display-referred CCTV
//     shader matching Scene 02's CAM_04 + Act 4 documentary lower-third.
// ============================================================================

import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import type { Sc05CameraPose } from './timeline';
import type { Sc05Textures } from './textures';
import { Bag, makeCaption, type Sc05Stage } from './stages';
import { applyPhotorealPass } from '../shared/photorealPass';
import {
  ATM_ANCHOR,
  evaluateSc02State,
  type Sc02FrameState,
} from '../scene02_atm_vestibule/timeline';
import { createSc02Textures } from '../scene02_atm_vestibule/textures';
import {
  loadSc02ExternalPbrAssets,
  type Sc02ExternalPbrAssets,
} from '../scene02_atm_vestibule/pbrAssets';
import {
  buildAtmVolumetricLightPool,
  buildClonedDebitCard,
  buildRecessedAtmTerminal,
  buildVestibuleSet,
  createSc02MaterialPalette,
} from '../scene02_atm_vestibule/builder';

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / Math.max(1e-6, b - a)));
  return t * t * (3 - 2 * t);
};

type DomeAngle = 'dome_left' | 'dome_right' | 'dome_tight';
type SolarPhase =
  | 'predawn'           // ~05:44 AM (Toronto): deep blue-hour dawn + streetlamps
  | 'morning_daylight'  // ~10:44-11:44 AM (London, Madrid, Warsaw, Frankfurt): crisp bright daylight
  | 'midday_daylight'   // ~12:44 PM (Moscow, Istanbul): bright high neutral daylight
  | 'desert_midday'     // ~12:44-13:44 PM (Riyadh, Dubai): blazing warm-white sun glare
  | 'monsoon_afternoon' // ~15:14 PM IST (Mumbai, Aug 11): bright cool overcast monsoon afternoon
  | 'golden_hour'       // ~16:44-17:44 PM (Bangkok, Jakarta, Hong Kong, Singapore): warm low amber sun
  | 'sunset_dusk'       // ~17:44 PM (Manila, near 18:22 sunset): deep orange sunset dusk
  | 'twilight_night';   // ~18:44 PM (Tokyo, past 18:35 sunset): indigo twilight + warm streetlamps

interface SolarLightingSpec {
  ambientCol: string;
  ambientInt: number;
  hemiSkyCol: string;
  hemiGroundCol: string;
  hemiInt: number;
  trofferInt: number;
  extKeyCol: string;
  extKeyInt: number;
  extKeyPos: [number, number, number];
  extKeyTarget: [number, number, number];
  doorBounceCol: string;
  doorBounceInt: number;
  giFloorCol: string;
  giFloorInt: number;
  doorGlassEmissive: string;
  doorGlassEmissiveInt: number;
  streetBackdropCol: string;
  streetBackdropEmissive: string;
  streetBackdropEmissiveInt: number;
  streetGroundCol: string;
  showNightLamps: boolean;
  headlightMul: number;
  fogCol: string;
  envIntensity: number;
}

const SOLAR_SPECS: Record<SolarPhase, SolarLightingSpec> = {
  predawn: {
    ambientCol: '#09101c',
    ambientInt: 0.06,
    hemiSkyCol: '#243a62',
    hemiGroundCol: '#0a0b0e',
    hemiInt: 0.14,
    trofferInt: 7.4,
    extKeyCol: '#6e8ec4',
    extKeyInt: 7.8,
    extKeyPos: [0.50, 1.95, -1.64],
    extKeyTarget: [-0.46, 0.45, 0.12],
    doorBounceCol: '#708eb8',
    doorBounceInt: 0.55,
    giFloorCol: '#788ca8',
    giFloorInt: 0.28,
    doorGlassEmissive: '#3e5c8e',
    doorGlassEmissiveInt: 0.52,
    streetBackdropCol: '#0d1628',
    streetBackdropEmissive: '#162440',
    streetBackdropEmissiveInt: 0.45,
    streetGroundCol: '#131924',
    showNightLamps: true,
    headlightMul: 1.0,
    fogCol: '#070a12',
    envIntensity: 0.24,
  },
  morning_daylight: {
    ambientCol: '#283444',
    ambientInt: 0.26,
    hemiSkyCol: '#b6d0ec',
    hemiGroundCol: '#40444a',
    hemiInt: 0.62,
    trofferInt: 6.2,
    extKeyCol: '#e4f0ff',
    extKeyInt: 24.0,
    extKeyPos: [0.58, 2.25, -1.58],
    extKeyTarget: [-0.42, 0.40, 0.18],
    doorBounceCol: '#cfe2f8',
    doorBounceInt: 1.55,
    giFloorCol: '#b8c8da',
    giFloorInt: 0.72,
    doorGlassEmissive: '#cde0f5',
    doorGlassEmissiveInt: 1.35,
    streetBackdropCol: '#9eb6ce',
    streetBackdropEmissive: '#b4cce4',
    streetBackdropEmissiveInt: 1.15,
    streetGroundCol: '#58606a',
    showNightLamps: false,
    headlightMul: 0.0,
    fogCol: '#18202a',
    envIntensity: 0.42,
  },
  midday_daylight: {
    ambientCol: '#303844',
    ambientInt: 0.30,
    hemiSkyCol: '#cde0f4',
    hemiGroundCol: '#484848',
    hemiInt: 0.72,
    trofferInt: 5.8,
    extKeyCol: '#f5f8ff',
    extKeyInt: 28.0,
    extKeyPos: [0.46, 2.42, -1.54],
    extKeyTarget: [-0.40, 0.34, 0.14],
    doorBounceCol: '#e4eef8',
    doorBounceInt: 1.75,
    giFloorCol: '#ccd6e0',
    giFloorInt: 0.82,
    doorGlassEmissive: '#e0ecfa',
    doorGlassEmissiveInt: 1.50,
    streetBackdropCol: '#b8cadc',
    streetBackdropEmissive: '#cce0f2',
    streetBackdropEmissiveInt: 1.30,
    streetGroundCol: '#666b72',
    showNightLamps: false,
    headlightMul: 0.0,
    fogCol: '#1c222a',
    envIntensity: 0.48,
  },
  desert_midday: {
    ambientCol: '#3c362c',
    ambientInt: 0.34,
    hemiSkyCol: '#fff0d4',
    hemiGroundCol: '#5c5042',
    hemiInt: 0.80,
    trofferInt: 5.4,
    extKeyCol: '#fff0d2',
    extKeyInt: 34.0,
    extKeyPos: [0.42, 2.45, -1.52],
    extKeyTarget: [-0.38, 0.30, 0.12],
    doorBounceCol: '#ffe6be',
    doorBounceInt: 2.05,
    giFloorCol: '#e0cfa8',
    giFloorInt: 0.92,
    doorGlassEmissive: '#fff0d4',
    doorGlassEmissiveInt: 1.65,
    streetBackdropCol: '#d6c8b0',
    streetBackdropEmissive: '#eee0c4',
    streetBackdropEmissiveInt: 1.45,
    streetGroundCol: '#7a7062',
    showNightLamps: false,
    headlightMul: 0.0,
    fogCol: '#24201a',
    envIntensity: 0.52,
  },
  monsoon_afternoon: {
    // Saturday 15:14 IST, August 11, 2018 — Mumbai/Pune overcast monsoon mid-afternoon daylight!
    // Soft cool-silver cloud deck outside the frosted glass door, wet street outside, interior 4400K LED troffer active.
    ambientCol: '#242d38',
    ambientInt: 0.24,
    hemiSkyCol: '#b4c8dc',
    hemiGroundCol: '#383d44',
    hemiInt: 0.58,
    trofferInt: 6.8,
    extKeyCol: '#d2e2f2',
    extKeyInt: 22.0,
    extKeyPos: [0.50, 2.15, -1.56],
    extKeyTarget: [-0.44, 0.44, 0.16],
    doorBounceCol: '#bfd2e6',
    doorBounceInt: 1.45,
    giFloorCol: '#aebdca',
    giFloorInt: 0.68,
    doorGlassEmissive: '#c0d4e8',
    doorGlassEmissiveInt: 1.25,
    streetBackdropCol: '#8fa4b8',
    streetBackdropEmissive: '#a2b8cc',
    streetBackdropEmissiveInt: 1.05,
    streetGroundCol: '#3d4652',
    showNightLamps: false,
    headlightMul: 0.18, // subtle daytime wet-monsoon passing vehicle reflection
    fogCol: '#141a22',
    envIntensity: 0.40,
  },
  golden_hour: {
    ambientCol: '#2c241c',
    ambientInt: 0.22,
    hemiSkyCol: '#f2c48c',
    hemiGroundCol: '#3d3024',
    hemiInt: 0.52,
    trofferInt: 6.4,
    extKeyCol: '#ffb868',
    extKeyInt: 24.0,
    extKeyPos: [0.68, 1.56, -1.62],
    extKeyTarget: [-0.52, 0.62, 0.22],
    doorBounceCol: '#ffc07a',
    doorBounceInt: 1.55,
    giFloorCol: '#d4a674',
    giFloorInt: 0.66,
    doorGlassEmissive: '#f6b872',
    doorGlassEmissiveInt: 1.18,
    streetBackdropCol: '#9a6e46',
    streetBackdropEmissive: '#be844c',
    streetBackdropEmissiveInt: 0.92,
    streetGroundCol: '#4c3e32',
    showNightLamps: false,
    headlightMul: 0.25,
    fogCol: '#1c1510',
    envIntensity: 0.36,
  },
  sunset_dusk: {
    ambientCol: '#221818',
    ambientInt: 0.16,
    hemiSkyCol: '#d4825c',
    hemiGroundCol: '#261d1a',
    hemiInt: 0.36,
    trofferInt: 7.0,
    extKeyCol: '#ff8e42',
    extKeyInt: 17.5,
    extKeyPos: [0.64, 1.42, -1.62],
    extKeyTarget: [-0.50, 0.58, 0.20],
    doorBounceCol: '#e88e54',
    doorBounceInt: 1.15,
    giFloorCol: '#b87c54',
    giFloorInt: 0.48,
    doorGlassEmissive: '#d87a42',
    doorGlassEmissiveInt: 0.88,
    streetBackdropCol: '#583428',
    streetBackdropEmissive: '#784430',
    streetBackdropEmissiveInt: 0.65,
    streetGroundCol: '#2a2220',
    showNightLamps: true,
    headlightMul: 0.65,
    fogCol: '#140e0e',
    envIntensity: 0.30,
  },
  twilight_night: {
    ambientCol: '#090c16',
    ambientInt: 0.055,
    hemiSkyCol: '#1d2e4c',
    hemiGroundCol: '#0a0908',
    hemiInt: 0.12,
    trofferInt: 7.6,
    extKeyCol: '#ff9838',
    extKeyInt: 10.6,
    extKeyPos: [0.46, 1.90, -1.62],
    extKeyTarget: [-0.46, 0.42, 0.14],
    doorBounceCol: '#ffa860',
    doorBounceInt: 0.65,
    giFloorCol: '#b08e6e',
    giFloorInt: 0.28,
    doorGlassEmissive: '#82644a',
    doorGlassEmissiveInt: 0.48,
    streetBackdropCol: '#0b101e',
    streetBackdropEmissive: '#10182c',
    streetBackdropEmissiveInt: 0.28,
    streetGroundCol: '#121620',
    showNightLamps: true,
    headlightMul: 1.0,
    fogCol: '#05070d',
    envIntensity: 0.22,
  },
};

interface CityFeed {
  ch: string;
  city: string;
  tzOffsetMin: number;
  solar: SolarPhase;
  dome: DomeAngle;
  kioskCol: string;
  wallCol: string;
  floorCol: string;
  marqueeCol: string;
  marqueeSubCol: string;
  marqueeText: string;
  marqueeSub: string;
  trofferTint: [number, number, number];
  frameOffset: number;
  fovDelta: number;
  seed: number;
  useCosmosTopper?: boolean;
}

// 16 cities hit at 15:14 IST (09:44 UTC), Saturday August 11, 2018 — exact local time & real daylight/night phase!
const CITIES: CityFeed[] = [
  { ch: 'CH01', city: 'TORONTO',   tzOffsetMin: -570, solar: 'predawn',           dome: 'dome_left',  kioskCol: '#241418', wallCol: '#4a5058', floorCol: '#7b8088', marqueeCol: '#8c2222', marqueeSubCol: '#200a0c', marqueeText: 'ATM 24H',     marqueeSub: 'INTERAC · VISA · PLUS',   trofferTint: [0.85, 0.92, 1.00], frameOffset: 185, fovDelta: -2, seed: 1 },
  { ch: 'CH02', city: 'LONDON',    tzOffsetMin: -270, solar: 'morning_daylight',  dome: 'dome_tight', kioskCol: '#132238', wallCol: '#565d68', floorCol: '#7e848e', marqueeCol: '#1d4f8a', marqueeSubCol: '#09182c', marqueeText: 'CASH ZONE',   marqueeSub: 'LINK · FREE WITHDRAWALS', trofferTint: [0.88, 0.94, 1.00], frameOffset: 222, fovDelta:  0, seed: 2 },
  { ch: 'CH03', city: 'MOSCOW',    tzOffsetMin: -150, solar: 'midday_daylight',   dome: 'dome_right', kioskCol: '#142620', wallCol: '#545b58', floorCol: '#828784', marqueeCol: '#1f6e43', marqueeSubCol: '#0a2216', marqueeText: 'BANKOMAT',    marqueeSub: 'БАНКОМАТ 24 ЧАСА',        trofferTint: [0.88, 0.96, 0.94], frameOffset: 120, fovDelta: -1, seed: 3 },
  { ch: 'CH04', city: 'HONG KONG', tzOffsetMin:  150, solar: 'golden_hour',       dome: 'dome_left',  kioskCol: '#2b161a', wallCol: '#525660', floorCol: '#848a92', marqueeCol: '#a61c24', marqueeSubCol: '#2a080b', marqueeText: 'ATM · 櫃員機', marqueeSub: 'JETCO · PLUS · CIRRUS',   trofferTint: [0.92, 0.93, 1.00], frameOffset: 204, fovDelta:  1, seed: 4 },
  { ch: 'CH05', city: 'DUBAI',     tzOffsetMin:  -90, solar: 'desert_midday',     dome: 'dome_tight', kioskCol: '#2c1e16', wallCol: '#605a52', floorCol: '#928c82', marqueeCol: '#8f2930', marqueeSubCol: '#240b0e', marqueeText: 'ATM 24 HRS',  marqueeSub: 'صراف آلي · 24 HOURS',     trofferTint: [0.98, 0.95, 0.88], frameOffset: 162, fovDelta: -1, seed: 5 },
  { ch: 'CH06', city: 'ISTANBUL',  tzOffsetMin: -150, solar: 'midday_daylight',   dome: 'dome_right', kioskCol: '#2b1f15', wallCol: '#5a5650', floorCol: '#8a867e', marqueeCol: '#b0481e', marqueeSubCol: '#2e1308', marqueeText: 'BANKAMATIK',  marqueeSub: '7/24 NAKİT ÇEKİM',        trofferTint: [0.96, 0.94, 0.88], frameOffset: 240, fovDelta:  2, seed: 6 },
  { ch: 'CH07', city: 'MADRID',    tzOffsetMin: -210, solar: 'morning_daylight',  dome: 'dome_left',  kioskCol: '#2a1516', wallCol: '#585b62', floorCol: '#888c94', marqueeCol: '#a32424', marqueeSubCol: '#280a0a', marqueeText: 'CAJERO 24H',  marqueeSub: 'SERVIRED · EURO 6000',    trofferTint: [0.96, 0.94, 0.90], frameOffset:  92, fovDelta:  0, seed: 7 },
  { ch: 'CH08', city: 'WARSAW',    tzOffsetMin: -210, solar: 'morning_daylight',  dome: 'dome_tight', kioskCol: '#152236', wallCol: '#525962', floorCol: '#828890', marqueeCol: '#1e4a7a', marqueeSubCol: '#0b1c30', marqueeText: 'BANKOMAT',    marqueeSub: 'WYPŁATA GOTÓWKI 24H',     trofferTint: [0.88, 0.93, 1.00], frameOffset: 176, fovDelta: -2, seed: 8 },
  { ch: 'CH09', city: 'BANGKOK',   tzOffsetMin:   90, solar: 'golden_hour',       dome: 'dome_right', kioskCol: '#211830', wallCol: '#54535f', floorCol: '#888690', marqueeCol: '#5c2d82', marqueeSubCol: '#1b0d28', marqueeText: 'ATM 24 HR',   marqueeSub: 'เอทีเอ็ม · 24 HOURS',     trofferTint: [0.94, 0.90, 0.96], frameOffset: 214, fovDelta:  1, seed: 9 },
  { ch: 'CH10', city: 'SINGAPORE', tzOffsetMin:  150, solar: 'golden_hour',       dome: 'dome_left',  kioskCol: '#2a1618', wallCol: '#545a62', floorCol: '#888e94', marqueeCol: '#b02424', marqueeSubCol: '#2a0909', marqueeText: 'ATM EXPRESS', marqueeSub: 'NETS · PLUS · VISA',      trofferTint: [0.92, 0.95, 0.98], frameOffset: 144, fovDelta: -1, seed: 10 },
  { ch: 'CH11', city: 'JAKARTA',   tzOffsetMin:   90, solar: 'golden_hour',       dome: 'dome_tight', kioskCol: '#12243b', wallCol: '#52585e', floorCol: '#84898e', marqueeCol: '#1a528a', marqueeSubCol: '#091d34', marqueeText: 'ATM TUNAI',   marqueeSub: 'ATM BERSAMA · PRIMA',     trofferTint: [0.92, 0.95, 0.96], frameOffset: 232, fovDelta:  2, seed: 11 },
  { ch: 'CH12', city: 'MANILA',    tzOffsetMin:  150, solar: 'sunset_dusk',       dome: 'dome_right', kioskCol: '#122638', wallCol: '#52565c', floorCol: '#82868c', marqueeCol: '#1e5c8f', marqueeSubCol: '#0a2034', marqueeText: '24/7 ATM',    marqueeSub: 'BANCNET · MEGALINK',      trofferTint: [0.94, 0.95, 0.92], frameOffset: 108, fovDelta:  0, seed: 12 },
  { ch: 'CH13', city: 'TOKYO',     tzOffsetMin:  210, solar: 'twilight_night',    dome: 'dome_left',  kioskCol: '#132826', wallCol: '#485050', floorCol: '#788080', marqueeCol: '#1a6e5c', marqueeSubCol: '#08241e', marqueeText: 'ATM 24H',     marqueeSub: '現金自動預け払い機',       trofferTint: [0.84, 0.96, 0.96], frameOffset: 196, fovDelta: -2, seed: 13 },
  { ch: 'CH14', city: 'RIYADH',    tzOffsetMin: -150, solar: 'desert_midday',     dome: 'dome_tight', kioskCol: '#16281c', wallCol: '#5e5b54', floorCol: '#908c84', marqueeCol: '#24663a', marqueeSubCol: '#0b2214', marqueeText: 'ATM 24H',     marqueeSub: 'مدى · MADA · 24 HOURS',   trofferTint: [0.98, 0.95, 0.88], frameOffset: 156, fovDelta:  1, seed: 14 },
  { ch: 'CH15', city: 'FRANKFURT', tzOffsetMin: -210, solar: 'morning_daylight',  dome: 'dome_right', kioskCol: '#14223a', wallCol: '#525862', floorCol: '#848a94', marqueeCol: '#1c4d8c', marqueeSubCol: '#0a1c36', marqueeText: 'GELDAUTOMAT', marqueeSub: 'GIROCARD · MAESTRO',      trofferTint: [0.88, 0.93, 1.00], frameOffset: 248, fovDelta: -1, seed: 15 },
  { ch: 'CH16', city: 'MUMBAI',    tzOffsetMin:    0, solar: 'monsoon_afternoon', dome: 'dome_left',  kioskCol: '#0e213e', wallCol: '#525a66', floorCol: '#868d96', marqueeCol: '#143264', marqueeSubCol: '#08152b', marqueeText: 'COSMOS BANK', marqueeSub: '24 HRS ATM · RUPAY',      trofferTint: [0.88, 0.93, 1.00], frameOffset: 174, fovDelta:  0, seed: 16, useCosmosTopper: true },
];

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Balanced neutral/daylight-ready PMREM environment for metallic stainless steel, brushed card
 * throat, and frosted glass reflections.
 */
function createCabinFallbackPmrem(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#141a24');

  const topPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(2.0, 1.4),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 2.65, 2.85) }),
  );
  topPanel.position.set(-0.4, 4.0, -0.05);
  topPanel.rotation.x = Math.PI / 2;
  envScene.add(topPanel);

  // Exterior daylight / sky bounce panel on the -Z frosted door side
  const doorBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 3.2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 3.0, 3.3) }),
  );
  doorBounce.position.set(0.9, 1.8, -4.1);
  doorBounce.lookAt(0, 1.1, 0);
  envScene.add(doorBounce);

  const fasciaPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 1.8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 1.95, 1.75) }),
  );
  fasciaPanel.position.set(-4.0, 1.5, -0.2);
  fasciaPanel.lookAt(0, 1.1, 0);
  envScene.add(fasciaPanel);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

/**
 * High-res backlit international ATM kiosk topper banner (94cm x 44cm) matching Scene 02's
 * Cosmos Bank header lightbox proportions for CH01..CH15.
 */
function makeInternationalTopperTex(
  city: CityFeed,
  aniso: number,
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const W = 1024;
  const H = 512;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;

  const grad = c.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, city.marqueeCol);
  grad.addColorStop(0.68, city.marqueeCol);
  grad.addColorStop(1, city.marqueeSubCol);
  c.fillStyle = grad;
  c.fillRect(0, 0, W, H);

  c.fillStyle = 'rgba(255,255,255,0.14)';
  c.fillRect(28, 28, W - 56, 18);
  c.strokeStyle = 'rgba(255,255,255,0.22)';
  c.lineWidth = 4;
  c.strokeRect(24, 24, W - 48, H - 48);

  c.fillStyle = 'rgba(6, 10, 18, 0.56)';
  c.fillRect(26, H - 122, W - 52, 96);

  c.fillStyle = '#f3f6fa';
  c.font = '800 108px "IBM Plex Sans", Arial, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(city.marqueeText, W / 2, H * 0.44);

  c.fillStyle = 'rgba(222, 232, 245, 0.84)';
  c.font = '600 34px "IBM Plex Sans", Arial, sans-serif';
  c.fillText(city.marqueeSub, W / 2, H - 74);

  const vig = c.createRadialGradient(W / 2, H * 0.46, W * 0.12, W / 2, H * 0.46, W * 0.62);
  vig.addColorStop(0, 'rgba(255,255,255,0.08)');
  vig.addColorStop(1, 'rgba(0,0,0,0.42)');
  c.fillStyle = vig;
  c.fillRect(0, 0, W, H);

  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(8, aniso);

  const emCv = document.createElement('canvas');
  emCv.width = W;
  emCv.height = H;
  const ec = emCv.getContext('2d')!;
  ec.drawImage(cv, 0, 0);
  ec.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ec.fillRect(0, 0, W, H);
  const emissiveMap = new THREE.CanvasTexture(emCv);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = Math.min(8, aniso);

  return { map, emissiveMap };
}

/**
 * Generic frosted glass PUSH entrance door texture for international cities (CH01..CH15),
 * matching Scene 02's frosted privacy bands without "Cosmos Co-op Bank" branding.
 */
function makeGenericFrostedDoorTex(aniso: number): THREE.CanvasTexture {
  const W = 512;
  const H = 1024;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;

  c.fillStyle = '#0c1016';
  c.fillRect(0, 0, W, H);

  // Subtle horizontal frosted architectural privacy bands
  c.fillStyle = 'rgba(215, 224, 236, 0.72)';
  c.fillRect(0, 0, W, H * 0.46);
  c.fillRect(0, H * 0.74, W, H * 0.26);

  // Center brushed-frosted safety band with generic "24 HR ATM" + "PUSH" decal
  c.fillStyle = 'rgba(42, 54, 70, 0.82)';
  c.fillRect(0, H * 0.48, W, H * 0.24);
  c.fillStyle = 'rgba(225, 234, 244, 0.88)';
  c.fillRect(0, H * 0.472, W, 6);
  c.fillRect(0, H * 0.722, W, 6);

  c.fillStyle = '#eef4fa';
  c.font = '700 40px "IBM Plex Sans", Arial, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('24 HOURS ATM', W / 2, H * 0.56);

  c.fillStyle = 'rgba(220, 230, 240, 0.80)';
  c.font = '600 22px "IBM Plex Sans", Arial, sans-serif';
  c.fillText('CCTV IN OPERATION', W / 2, H * 0.625);

  // Clean PUSH placard on handle side
  c.strokeStyle = 'rgba(235, 242, 250, 0.85)';
  c.lineWidth = 3;
  c.strokeRect(54, H * 0.665, 108, 42);
  c.fillStyle = '#eef4fa';
  c.font = '700 24px "IBM Plex Sans", Arial, sans-serif';
  c.fillText('PUSH', 108, H * 0.686);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, aniso);
  return tex;
}

export function buildCctvGridStage(renderer: THREE.WebGLRenderer, _textures: Sc05Textures): Sc05Stage {
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const isSoftwareGl = detectSoftwareWebGL();
  const group = new THREE.Group();
  group.name = 'SC05_Stage_CCTV_Grid';
  const bag = new Bag();
  const track = <T extends { dispose: () => void }>(x: T) => bag.t(x);
  const abortController = new AbortController();

  // =========================================================================
  // 1. EXACT SCENE 02 PHOTOREALISTIC ATM VESTIBULE & NCR SELFSERV 22 TERMINAL
  //    (Zero human figures; single-pass safe glass transmission for 16-tile DVR)
  // =========================================================================
  const booth = new THREE.Scene();
  booth.background = new THREE.Color('#04060a');
  const boothFog = new THREE.FogExp2('#0c1218', 0.032);
  booth.fog = boothFog;

  const fallbackEnv = createCabinFallbackPmrem(renderer);
  booth.environment = fallbackEnv;
  booth.environmentIntensity = 0.36;

  const sc02Textures = createSc02Textures(aniso, true);
  let currentFullScreenMode = false;
  let lastPhaseSig = '';
  const origUpdateScreen = sc02Textures.updateAtmScreen;
  const wrappedTextures = {
    ...sc02Textures,
    updateAtmScreen: (state: Sc02FrameState) => {
      if (currentFullScreenMode) {
        origUpdateScreen(state);
        return;
      }
      const sig = state.screenPhase;
      if (sig === lastPhaseSig) return;
      lastPhaseSig = sig;
      origUpdateScreen(state);
    },
  };

  const palette = createSc02MaterialPalette(wrappedTextures);
  const vestibuleSet = buildVestibuleSet(palette, wrappedTextures, true);
  booth.add(vestibuleSet.group);

  // Locate Scene 02's exterior street meshes & frosted glass door material so each city
  // gets genuine local solar time-of-day lighting (daylight / desert sun / monsoon / golden hour / night!)
  let doorGlassMat: THREE.MeshPhysicalMaterial | null = null;
  let streetBackdropMat: THREE.MeshStandardMaterial | null = null;
  let streetGroundMat: THREE.MeshStandardMaterial | null = null;
  let sodiumLampObj: THREE.Object3D | null = null;
  let wetSodiumStreakObj: THREE.Object3D | null = null;
  let passingCarObj: THREE.Object3D | null = null;

  const doorObj = vestibuleSet.group.getObjectByName('PROP_Indian_ATM_Glass_Door');
  if (doorObj && doorObj.children[4]) {
    const m = (doorObj.children[4] as THREE.Mesh).material;
    if (m instanceof THREE.MeshPhysicalMaterial) {
      doorGlassMat = m;
    }
  }
  const genericFrostedDoorTex = track(makeGenericFrostedDoorTex(aniso));
  const cosmosFrostedDoorTex = sc02Textures.frostedDoorTex;

  const extObj = vestibuleSet.group.getObjectByName('EXT_Pune_Night_Street_Depth');
  if (extObj) {
    const bgMesh = extObj.children[0] as THREE.Mesh | undefined;
    const grMesh = extObj.children[1] as THREE.Mesh | undefined;
    if (bgMesh?.material instanceof THREE.MeshStandardMaterial) streetBackdropMat = bgMesh.material;
    if (grMesh?.material instanceof THREE.MeshStandardMaterial) streetGroundMat = grMesh.material;
    sodiumLampObj = extObj.children[2] ?? null;
    wetSodiumStreakObj = extObj.children[3] ?? null;
    passingCarObj = extObj.children[4] ?? null;
  }

  const atmRig = buildRecessedAtmTerminal(wrappedTextures, palette, true);
  booth.add(atmRig.group);

  // Keep the 15" dual-layer ATM LCD crisp and glare-free under bright daytime solar/monsoon lighting
  const screenObj = atmRig.group.getObjectByName('ATM_DualLayer_Optical_Display');
  if (screenObj) {
    screenObj.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const mat = child.material;
      if (mat instanceof THREE.MeshStandardMaterial && mat.emissiveMap === sc02Textures.atmScreenTex) {
        mat.emissiveIntensity = 0.96;
        mat.roughness = 0.92;
      } else if (mat instanceof THREE.MeshPhysicalMaterial && mat.roughnessMap === sc02Textures.screenGlassRoughness) {
        mat.opacity = 0.022;
        mat.envMapIntensity = 0.06;
        mat.specularIntensity = 0.14;
      }
    });
  }

  const clonedCard = buildClonedDebitCard(wrappedTextures, palette);
  booth.add(clonedCard);

  const volumetricCone = buildAtmVolumetricLightPool();
  booth.add(volumetricCone);

  // Apply photoreal chamfer + roughness breakup on hardware GPUs (skipped only on CPU SwiftShader
  // where Scene 02's 1K/2K normal & roughness maps already deliver crisp specular response fast)
  if (!isSoftwareGl) {
    applyPhotorealPass(booth, { maxBevel: 0.005, roughnessBreakup: 0.24, albedoBreakup: 0.07 });
  }

  // Localized international backlit topper overlay for CH01..CH15 (hidden on CH16 MUMBAI so
  // Scene 02's authentic Cosmos Bank / 24 HRS ATM lightbox shines untouched!)
  const intlToppers = CITIES.map((city) => {
    if (city.useCosmosTopper) return null;
    const t = makeInternationalTopperTex(city, aniso);
    track(t.map);
    track(t.emissiveMap);
    return t;
  });
  const intlTopperMat = track(new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: new THREE.Color('#d2dff0'),
    emissiveIntensity: 0.68,
    roughness: 0.28,
    metalness: 0.06,
  }));
  const intlTopperMesh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.93, 0.43)),
    intlTopperMat,
  );
  intlTopperMesh.rotation.y = Math.PI / 2;
  intlTopperMesh.position.set(-0.774, 1.92, ATM_ANCHOR.centerZ);
  intlTopperMesh.visible = false;
  atmRig.group.add(intlTopperMesh);

  // =========================================================================
  // 2. TIME-OF-DAY DYNAMIC SCENE 02 LIGHTING RIG (DAYLIGHT / GOLDEN HOUR / NIGHT)
  // =========================================================================
  const ambientFloor = new THREE.AmbientLight('#1a222c', 0.20);
  booth.add(ambientFloor);

  const hemiLight = new THREE.HemisphereLight('#b4c8dc', '#383d44', 0.52);
  booth.add(hemiLight);

  const doorWallBounce = new THREE.PointLight('#bfd2e6', 1.2, 2.2, 1.8);
  doorWallBounce.position.set(-0.05, 0.72, -0.58);
  booth.add(doorWallBounce);

  // Primary 4400K recessed ceiling LED troffer SpotLight
  const ceilingTrofferKey = new THREE.SpotLight(
    '#d8e8ff',
    6.8,
    4.5,
    THREE.MathUtils.degToRad(56),
    0.78,
    1.36,
  );
  ceilingTrofferKey.position.set(-0.44, 2.54, -0.04);
  ceilingTrofferKey.target.position.set(-0.76, 0.84, -0.05);
  ceilingTrofferKey.castShadow = true;
  ceilingTrofferKey.shadow.mapSize.set(isSoftwareGl ? 1024 : 2048, isSoftwareGl ? 1024 : 2048);
  ceilingTrofferKey.shadow.bias = -0.00028;
  ceilingTrofferKey.shadow.normalBias = 0.012;
  ceilingTrofferKey.shadow.radius = 2.4;
  booth.add(ceilingTrofferKey, ceilingTrofferKey.target);

  // Warm 3200K under-header task lamp illuminating keypad, card throat & wrist ledge
  const atmFasciaTask = new THREE.SpotLight(
    '#ffdfb0',
    2.2,
    1.75,
    THREE.MathUtils.degToRad(50),
    0.86,
    1.46,
  );
  atmFasciaTask.position.set(-0.78, 1.62, ATM_ANCHOR.centerZ);
  atmFasciaTask.target.position.set(-0.88, 1.00, ATM_ANCHOR.slotZ + 0.08);
  booth.add(atmFasciaTask, atmFasciaTask.target);

  // Exterior solar / streetlamp key light pouring through the frosted PUSH/PULL glass door (-Z)
  const exteriorSolarKey = new THREE.SpotLight(
    '#d2e2f2',
    22.0,
    5.6,
    THREE.MathUtils.degToRad(58),
    0.76,
    1.22,
  );
  exteriorSolarKey.position.set(0.50, 2.15, -1.56);
  exteriorSolarKey.target.position.set(-0.44, 0.44, 0.16);
  booth.add(exteriorSolarKey, exteriorSolarKey.target);

  // Animated passing-traffic headlight & taillight (active at pre-dawn / dusk / twilight)
  const passingHeadlight = new THREE.SpotLight(
    '#ffe6c0',
    0.0,
    5.4,
    THREE.MathUtils.degToRad(38),
    0.72,
    1.32,
  );
  passingHeadlight.position.set(1.42, 1.04, -1.78);
  passingHeadlight.target.position.set(0.24, 0.48, 0.44);
  booth.add(passingHeadlight, passingHeadlight.target);

  const passingTaillight = new THREE.SpotLight(
    '#ff4a2e',
    0.0,
    4.4,
    THREE.MathUtils.degToRad(44),
    0.82,
    1.38,
  );
  passingTaillight.position.set(-0.35, 1.02, -1.76);
  passingTaillight.target.position.set(-0.78, 0.56, 0.32);
  booth.add(passingTaillight, passingTaillight.target);

  // Floor & kiosk surround natural GI bounce lights
  const giFloorBounce = new THREE.PointLight('#aebdca', 0.65, 2.2, 1.8);
  giFloorBounce.position.set(-0.38, 0.26, -0.06);
  booth.add(giFloorBounce);

  const giSurroundBounce = new THREE.PointLight('#5274a2', 0.22, 1.7, 1.85);
  giSurroundBounce.position.set(-0.62, 1.32, 0.28);
  booth.add(giSurroundBounce);

  // GPU RectAreaLights for smooth physical reflections on vitrified tiles & stainless steel
  let doorRectLight: THREE.RectAreaLight | null = null;
  if (!isSoftwareGl) {
    RectAreaLightUniformsLib.init();
    const trofferRect = new THREE.RectAreaLight('#e8f1fc', 2.2, 0.56, 0.56);
    trofferRect.position.set(-0.44, 2.55, -0.04);
    trofferRect.lookAt(-0.72, 0.84, -0.04);
    booth.add(trofferRect);

    doorRectLight = new THREE.RectAreaLight('#cde0f5', 2.4, 0.92, 1.96);
    doorRectLight.position.set(0.32, 1.06, -1.04);
    doorRectLight.lookAt(-0.50, 0.86, -0.06);
    booth.add(doorRectLight);
  }

  // Practical ATM Emitters (screen glow, MEEI card-slot LED spill, cash bay micro-LED)
  const screenGlowLight = new THREE.PointLight('#b6d2f0', 0.84, 1.28, 1.6);
  screenGlowLight.position.set(-0.78, 1.38, ATM_ANCHOR.centerZ + 0.06);
  booth.add(screenGlowLight);

  const slotLedLight = new THREE.PointLight('#24c868', 0.0, 0.26, 2.2);
  slotLedLight.position.set(ATM_ANCHOR.slotX + 0.024, ATM_ANCHOR.slotY + 0.016, ATM_ANCHOR.slotZ + 0.004);
  booth.add(slotLedLight);

  const cashBayLight = new THREE.PointLight('#ffe0b5', 0.0, 0.30, 1.9);
  cashBayLight.position.set(ATM_ANCHOR.cashBayX + 0.012, ATM_ANCHOR.cashBayY + 0.01, ATM_ANCHOR.cashBayZ);
  booth.add(cashBayLight);

  const atmGreenColor = new THREE.Color('#24c868');
  const vermilionColor = new THREE.Color('#e82418');
  const screenCoolColor = new THREE.Color('#b6d2f0');
  const screenOverrideColor = new THREE.Color('#d8a8a2');

  // Stream in Scene 02's exact real Poly Haven 2K CC0 PBR maps & HDRI asynchronously
  let pbrAssets: Sc02ExternalPbrAssets | null = null;
  let lastFrame = -1;
  void loadSc02ExternalPbrAssets(renderer, abortController.signal)
    .then((loaded) => {
      if (abortController.signal.aborted) {
        loaded.disposeAll();
        return;
      }
      pbrAssets = loaded;
      palette.applyExternalPbr(loaded);
      if (loaded.envMap) {
        booth.environment = loaded.envMap;
      }
      lastFrame = -1;
    })
    .catch(() => {
      // Procedural Scene 02 PBR textures & fallback PMREM remain active cleanly
    });

  // =========================================================================
  // 3. SINGLE-PASS DVR RENDER TARGET + SCENE 02 CCTV DISPLAY SHADER
  //    (Full 1920x1080 on hardware GPU; 1280x720 authentic 720p HD-TVI on software GL)
  // =========================================================================
  const rtW = isSoftwareGl ? 1280 : 1920;
  const rtH = isSoftwareGl ? 720 : 1080;
  const rt = track(new THREE.WebGLRenderTarget(rtW, rtH, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
    samples: 0,
  }));
  const bCam = new THREE.PerspectiveCamera(62, 16 / 9, 0.04, 14);

  const osdCv = document.createElement('canvas');
  osdCv.width = 1920;
  osdCv.height = 1080;
  const ox = osdCv.getContext('2d')!;
  const osdTex = track(new THREE.CanvasTexture(osdCv));
  osdTex.colorSpace = THREE.NoColorSpace;
  osdTex.minFilter = THREE.LinearFilter;
  osdTex.generateMipmaps = false;

  // Filmic linear -> sRGB roll-off + authentic 2018 Hikvision / CP Plus 720p HD-TVI
  // display-referred CCTV look (preserves daylight vs golden-hour vs night dynamic range!)
  const wallMatShader = track(new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: rt.texture },
      tOsd: { value: osdTex },
      uFrame: { value: 1 },
      uFull: { value: 0 },
      uCaptionAlpha: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tScene;
      uniform sampler2D tOsd;
      uniform float uFrame;
      uniform float uFull;
      uniform float uCaptionAlpha;
      varying vec2 vUv;

      float h12(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      // Smooth ACES filmic shoulder so bright daytime sun / monsoon glass doors roll off naturally
      vec3 filmicSrgb(vec3 hdr) {
        vec3 x = max(hdr * 0.86, vec3(0.0));
        vec3 mapped = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
        return pow(clamp(mapped, 0.0, 1.0), vec3(1.0 / 2.2));
      }

      void main() {
        vec2 cellUv = mix(fract(vUv * 4.0), vUv, uFull);
        vec2 cellId = floor(vUv * 4.0);

        // Authentic 2.8mm dome barrel curvature
        vec2 cc = cellUv * 2.0 - 1.0;
        float r2 = dot(cc, cc);
        vec2 warpedCell = (cc * (0.935 + 0.062 * r2)) * 0.5 + 0.5;
        vec2 clampedCell = clamp(warpedCell, 0.002, 0.998);
        vec2 sampleUv = mix((cellId + clampedCell) / 4.0, clampedCell, uFull);

        // Filmic display sRGB sample + horizontal 4:2:0 HD-TVI chroma smear
        vec3 srgbC = filmicSrgb(texture2D(tScene, sampleUv).rgb);
        vec3 srgbL = filmicSrgb(texture2D(tScene, sampleUv - vec2(0.0014, 0.0)).rgb);
        vec3 srgbR = filmicSrgb(texture2D(tScene, sampleUv + vec2(0.0014, 0.0)).rgb);
        vec3 srgbBlur = (srgbL + srgbC * 2.0 + srgbR) * 0.25;

        const vec3 LW = vec3(0.299, 0.587, 0.114);
        float Y = dot(srgbC, LW);
        vec3 chroma = srgbBlur - dot(srgbBlur, LW);
        vec3 col = Y + chroma * 0.74;

        // Cheap 1/3" CMOS WDR auto-exposure: subtle lifted shadow floor & soft highlight knee
        col = col * 1.12 - 0.004;
        col = mix(vec3(0.032, 0.038, 0.038), vec3(1.0), clamp(col, 0.0, 1.0));
        col = min(col * vec3(0.98, 1.0, 1.01), vec3(0.97));
        col = pow(col, vec3(0.95));

        // Subtle H.264 16px macroblock flattening in deep shadows only
        vec2 blkCenter = (floor(sampleUv * vec2(1280.0, 720.0) / 16.0) + 0.5) * 16.0 / vec2(1280.0, 720.0);
        float blkY = dot(filmicSrgb(texture2D(tScene, blkCenter).rgb), LW);
        float flatness = smoothstep(0.07, 0.0, abs(Y - blkY)) * smoothstep(0.26, 0.04, Y);
        col = mix(col, col + (blkY - Y) * 0.38, flatness * 0.42);

        // Luma-weighted fine CMOS grain (stronger in dark night tiles, clean in sunlit daytime tiles!)
        vec2 np = floor(sampleUv * vec2(1280.0, 720.0));
        float n = h12(np + uFrame * 17.31) + h12(np * 1.67 + uFrame * 3.13) - 1.0;
        float nAmp = mix(0.018, 0.0035, smoothstep(0.04, 0.55, Y));
        col += n * nAmp;

        // Dome lens corner falloff
        col *= 1.0 - 0.20 * r2;

        // Crisp dark DVR grid dividers in 4x4 multiview
        if (uFull < 0.5) {
          float gx = step(0.0035, cellUv.x) * step(cellUv.x, 0.9965);
          float gy = step(0.0055, cellUv.y) * step(cellUv.y, 0.9945);
          col *= gx * gy;
        }

        // Composite crisp Hikvision DVR OSD in display space
        vec4 osd = texture2D(tOsd, vUv);
        col = mix(col, osd.rgb, osd.a);

        // Soft broadcast gradient scrim under full-screen Act 4 documentary lower-third
        float scrim = smoothstep(0.36, 0.0, vUv.y) * uFull * uCaptionAlpha * 0.64;
        col *= 1.0 - scrim;

        // Convert back to calibrated linear below BloomEffect threshold (1.45) for AgX pipeline
        vec3 outLin = pow(clamp(col, 0.0, 1.0), vec3(2.2)) * 1.12;
        gl_FragColor = vec4(outLin, 1.0);
      }
    `,
    toneMapped: false,
  }));

  const quad = new THREE.Mesh(track(new THREE.PlaneGeometry(16 / 9, 1)), wallMatShader);
  quad.position.set(0, 0, 0);
  group.add(quad);

  // Documentary Act 4 lower-third caption fading in over full-screen CH16 ATM MUMBAI (f134-f192)
  const caption = makeCaption(bag, [
    '18 ARRESTED IN INDIA · CASH MULES',
    'A waiter, a driver, a shoemaker, a pharmacy graduate — paid to withdraw on cloned cards',
    'Pune Police Cyber Chargesheet (Dec 2018) · Bombay High Court Bail Orders',
  ]);
  group.add(caption.plane);

  // =========================================================================
  // 4. PER-CITY SCENE 02 CONFIGURATION + REAL SOLAR TIME-OF-DAY LIGHTING
  // =========================================================================
  const configureCityBooth = (city: CityFeed, f: number, full: boolean) => {
    currentFullScreenMode = full;
    const sol = SOLAR_SPECS[city.solar];

    // Color-grade Scene 02's ACP surround, booth plaster walls & vitrified floor tiles
    palette.cosmosKioskNavy.color.set(city.kioskCol);
    palette.slateWall.color.set(city.wallCol);
    palette.slateFloor.color.set(city.floorCol);

    // Swap backlit header topper (CH16 Mumbai displays Scene 02's authentic Cosmos Bank topper!)
    const topper = intlToppers[city.seed - 1];
    if (topper) {
      intlTopperMesh.visible = true;
      intlTopperMat.map = topper.map;
      intlTopperMat.emissiveMap = topper.emissiveMap;
      intlTopperMat.needsUpdate = true;
    } else {
      intlTopperMesh.visible = false;
    }

    // Drive Scene 02's exact 288-frame mechanical ATM + passing-traffic state
    const sc02Frame = full
      ? 144 + ((f - 128) / 64) * 104
      : 1 + ((f * 1.15 + city.frameOffset) % 287);
    const sc02State = evaluateSc02State(sc02Frame);

    vestibuleSet.updateEnvironment(sc02State);
    atmRig.update(sc02State);

    clonedCard.position.set(sc02State.cardPos[0], sc02State.cardPos[1], sc02State.cardPos[2]);
    clonedCard.visible = sc02State.cardVisible;

    // Apply astronomically accurate local solar lighting (pre-dawn / daylight / desert sun /
    // Mumbai monsoon afternoon / golden hour / sunset dusk / Tokyo twilight night!)
    ambientFloor.color.set(sol.ambientCol);
    ambientFloor.intensity = sol.ambientInt;

    hemiLight.color.set(sol.hemiSkyCol);
    hemiLight.groundColor.set(sol.hemiGroundCol);
    hemiLight.intensity = sol.hemiInt;

    boothFog.color.set(sol.fogCol);
    booth.environmentIntensity = sol.envIntensity;

    ceilingTrofferKey.color.setRGB(city.trofferTint[0], city.trofferTint[1], city.trofferTint[2]);
    ceilingTrofferKey.intensity = sol.trofferInt * sc02State.ceilingBallastShimmer;

    exteriorSolarKey.color.set(sol.extKeyCol);
    exteriorSolarKey.intensity = sol.extKeyInt;
    exteriorSolarKey.position.set(sol.extKeyPos[0], sol.extKeyPos[1], sol.extKeyPos[2]);
    exteriorSolarKey.target.position.set(sol.extKeyTarget[0], sol.extKeyTarget[1], sol.extKeyTarget[2]);
    exteriorSolarKey.target.updateMatrixWorld();

    doorWallBounce.color.set(sol.doorBounceCol);
    doorWallBounce.intensity = sol.doorBounceInt;

    giFloorBounce.color.set(sol.giFloorCol);
    giFloorBounce.intensity = sol.giFloorInt;

    if (doorRectLight) {
      doorRectLight.color.set(sol.doorGlassEmissive);
      doorRectLight.intensity = sol.doorGlassEmissiveInt * 2.0;
    }

    // Override Scene 02's frosted glass door & exterior street backdrop for real day vs night!
    // Use Cosmos Co-op Bank door texture exclusively on CH16 MUMBAI; generic 24H ATM glass door elsewhere.
    if (doorGlassMat) {
      const targetDoorTex = city.useCosmosTopper ? cosmosFrostedDoorTex : genericFrostedDoorTex;
      if (doorGlassMat.map !== targetDoorTex) {
        doorGlassMat.map = targetDoorTex;
        doorGlassMat.emissiveMap = targetDoorTex;
        doorGlassMat.needsUpdate = true;
      }
      doorGlassMat.emissive.set(sol.doorGlassEmissive);
      doorGlassMat.emissiveIntensity =
        sol.doorGlassEmissiveInt + sc02State.headlightIntensity * 0.35 * sol.headlightMul;
    }
    if (streetBackdropMat) {
      streetBackdropMat.color.set(sol.streetBackdropCol);
      streetBackdropMat.emissive.set(sol.streetBackdropEmissive);
      streetBackdropMat.emissiveIntensity = sol.streetBackdropEmissiveInt;
    }
    if (streetGroundMat) {
      streetGroundMat.color.set(sol.streetGroundCol);
    }
    if (sodiumLampObj) sodiumLampObj.visible = sol.showNightLamps;
    if (wetSodiumStreakObj) wetSodiumStreakObj.visible = sol.showNightLamps;
    if (passingCarObj) passingCarObj.visible = sol.headlightMul > 0.1;

    // Passing headlights scaled by time of day (zero in blazing midday, active in dawn/twilight)
    passingHeadlight.position.x = THREE.MathUtils.lerp(1.48, -1.22, sc02State.headlightProgress);
    passingHeadlight.target.position.x = THREE.MathUtils.lerp(0.28, -1.08, sc02State.headlightProgress);
    passingHeadlight.target.updateMatrixWorld();
    passingHeadlight.intensity = sc02State.headlightIntensity * 14.0 * sol.headlightMul;
    passingTaillight.intensity = sc02State.taillightIntensity * 2.8 * sol.headlightMul;

    slotLedLight.color.copy(sc02State.ledIsVermilion ? vermilionColor : atmGreenColor);
    slotLedLight.intensity = sc02State.slotLightIntensity * 0.95;
    cashBayLight.intensity = sc02State.cashBayLightIntensity * 1.15;
    screenGlowLight.color.copy(
      sc02State.screenPhase === 'override' ? screenOverrideColor : screenCoolColor,
    );
    screenGlowLight.intensity = sc02State.screenPhase === 'override' ? 0.92 : 0.84;

    // Distinct authentic high-corner ceiling dome perspectives across the 16 feeds
    if (full) {
      // Hero CH16 ATM MUMBAI full-screen dome framing (Scene 02 CAM_04 composition)
      bCam.position.set(0.72, 2.34, 0.90);
      bCam.lookAt(-0.62, 1.04, -0.14);
      bCam.fov = 58;
    } else if (city.dome === 'dome_left') {
      bCam.position.set(0.80, 2.44, 0.96);
      bCam.lookAt(-0.54, 0.96, -0.18);
      bCam.fov = 62 + city.fovDelta;
    } else if (city.dome === 'dome_right') {
      bCam.position.set(0.78, 2.42, -0.88);
      bCam.lookAt(-0.60, 1.00, 0.14);
      bCam.fov = 60 + city.fovDelta;
    } else {
      bCam.position.set(0.24, 2.16, 0.68);
      bCam.lookAt(-0.78, 1.12, -0.06);
      bCam.fov = 54 + city.fovDelta;
    }
    bCam.updateProjectionMatrix();
  };

  // =========================================================================
  // 5. DETERMINISTIC PER-FRAME RENDER + HIKVISION DVR OSD
  // =========================================================================
  const update = (f: number) => {
    const fi = Math.round(f);
    if (fi === lastFrame) return;
    lastFrame = fi;

    const full = f >= 128;
    const selectingCh16 = f >= 106 && f < 128;
    wallMatShader.uniforms.uFrame.value = fi;
    wallMatShader.uniforms.uFull.value = full ? 1 : 0;
    wallMatShader.uniforms.uCaptionAlpha.value = smooth(134, 148, f) * (1 - smooth(184, 192, f));

    const prevTarget = renderer.getRenderTarget();
    const prevAuto = renderer.autoClear;
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    const prevVp = new THREE.Vector4();
    const prevSc = new THREE.Vector4();
    const prevScTest = renderer.getScissorTest();
    renderer.getViewport(prevVp);
    renderer.getScissor(prevSc);

    ceilingTrofferKey.castShadow = full;
    renderer.shadowMap.autoUpdate = full;
    if (full) renderer.shadowMap.needsUpdate = true;

    renderer.setRenderTarget(rt);
    renderer.setScissorTest(true);
    renderer.autoClear = false;
    renderer.setViewport(0, 0, rtW, rtH);
    renderer.setScissor(0, 0, rtW, rtH);
    renderer.clear(true, true, false);

    if (full) {
      renderer.setViewport(0, 0, rtW, rtH);
      renderer.setScissor(0, 0, rtW, rtH);
      configureCityBooth(CITIES[15], f, true);
      renderer.render(booth, bCam);
    } else {
      const cw = rtW / 4;
      const ch = rtH / 4;
      for (let i = 0; i < 16; i++) {
        const col = i % 4;
        const row = 3 - Math.floor(i / 4); // WebGL y=0 is bottom
        renderer.setViewport(col * cw, row * ch, cw, ch);
        renderer.setScissor(col * cw, row * ch, cw, ch);
        renderer.clearDepth();
        configureCityBooth(CITIES[i], f, false);
        renderer.render(booth, bCam);
      }
    }

    renderer.setRenderTarget(prevTarget);
    renderer.setViewport(prevVp);
    renderer.setScissor(prevSc);
    renderer.setScissorTest(prevScTest);
    renderer.autoClear = prevAuto;
    renderer.shadowMap.autoUpdate = prevShadowAuto;

    // Authentic 2018 Hikvision / CP Plus DVR OSD
    ox.clearRect(0, 0, 1920, 1080);
    const baseSec = 15 * 3600 + 14 * 60 + 4 + Math.floor(f / 24);
    const pad2 = (n: number) => String(n).padStart(2, '0');
    const drawOsd = (i: number, x: number, y: number, w: number, h: number, big: boolean) => {
      const city = CITIES[i];
      const totalSec = ((baseSec + city.tzOffsetMin * 60) % 86400 + 86400) % 86400;
      const hh = Math.floor(totalSec / 3600);
      const mm = Math.floor((totalSec % 3600) / 60);
      const ss = totalSec % 60;
      const stamp = `11-08-2018 Sat  ${pad2(hh)}:${pad2(mm)}:${pad2(ss)}`;
      const chLabel = big ? 'CH16   COSMOS ATM MUMBAI' : `${city.ch}  ${city.city}`;

      const sz = big ? 38 : 20;
      const pad = big ? 38 : 14;
      ox.font = `700 ${sz}px "IBM Plex Mono", "Courier New", monospace`;
      ox.lineWidth = big ? 6 : 3.5;
      ox.lineJoin = 'round';
      ox.strokeStyle = 'rgba(10, 12, 16, 0.88)';
      ox.fillStyle = 'rgba(242, 245, 248, 0.96)';

      ox.textAlign = 'left';
      ox.textBaseline = 'top';
      ox.strokeText(stamp, x + pad, y + pad);
      ox.fillText(stamp, x + pad, y + pad);

      ox.textAlign = 'right';
      if (big) {
        ox.textBaseline = 'top';
        ox.strokeText(chLabel, x + w - pad, y + pad);
        ox.fillText(chLabel, x + w - pad, y + pad);
      } else {
        ox.textBaseline = 'bottom';
        ox.strokeText(chLabel, x + w - pad, y + h - pad);
        ox.fillText(chLabel, x + w - pad, y + h - pad);
      }
    };

    if (full) {
      drawOsd(15, 0, 0, 1920, 1080, true);
    } else {
      const cw = 480;
      const ch = 270;
      for (let i = 0; i < 16; i++) {
        drawOsd(i, (i % 4) * cw, Math.floor(i / 4) * ch, cw, ch, false);
      }
      if (selectingCh16) {
        const pulse = 0.65 + 0.35 * Math.sin((f - 106) * 0.65);
        ox.strokeStyle = `rgba(220, 42, 32, ${pulse.toFixed(2)})`;
        ox.lineWidth = 4;
        ox.strokeRect(3 * cw + 3, 3 * ch + 3, cw - 6, ch - 6);
      }
    }
    osdTex.needsUpdate = true;
  };

  const afterCamera = (f: number, cam: THREE.Camera) => {
    const op = smooth(134, 148, f) * (1 - smooth(184, 192, f));
    caption.place(cam, op);
  };

  const pose = (): Sc05CameraPose => {
    const fov = 30;
    const d = 0.5 / Math.tan(THREE.MathUtils.degToRad(fov / 2));
    return {
      position: [0, 0, d],
      target: [0, 0, 0],
      fov,
      focusDistance: d,
      focusRange: 10,
      bokehScale: 0,
      lampPos: [-0.22, 1.24, -0.14],
      lampTarget: [0, 0, 0],
      lampIntensityMul: 0,
    };
  };

  const dispose = () => {
    abortController.abort();
    pbrAssets?.disposeAll();
    fallbackEnv.dispose();
    sc02Textures.disposeAll();
    palette.disposeAll();
    bag.dispose();
  };

  return { group, scale: 'room', update, afterCamera, pose, dispose };
}
