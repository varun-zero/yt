import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  computeRightHandPoseSolution,
  computeRightHandedHandBasis,
  solveTwoBoneArmIk,
  type FingerJointAngles,
  type UniversalAttirePreset,
  type UniversalHumanPoseInput,
  type UniversalSkinStyle,
} from './universalHumanPose';
import type { LoadedPbrTextureSet } from '../scenes/scene02_atm_vestibule/pbrAssets';

export interface UniversalHumanAssets {
  shirtCloth: LoadedPbrTextureSet;
  trouserCloth: LoadedPbrTextureSet;
  leather: LoadedPbrTextureSet;
  clayNormalMap: THREE.CanvasTexture;
  clayRoughnessMap: THREE.CanvasTexture;
}

export interface UniversalHumanConfig {
  /** World-space bottom-center anchor on the floor (Y = floor height) */
  position?: [number, number, number];
  /** World Y yaw in radians */
  yaw?: number;
  /** Target standing height in meters (default 1.76m) */
  heightMeters?: number;
  /** Reusable clothing preset (default 'indian_street_hoodie') */
  attire?: UniversalAttirePreset;
  /** Reusable skin/glove finish (default 'charcoal_graphite') */
  skinStyle?: UniversalSkinStyle;
  /** Optional override hex color for the top/hoodie/shirt */
  shirtColorHex?: string;
  /** Optional override hex color for trousers/jeans */
  trouserColorHex?: string;
  /** Optional override GLB path (defaults to /assets/models/rpm_human.glb) */
  modelUrl?: string;
  /** Optional floor contact shadow material */
  contactShadowMat?: THREE.MeshBasicMaterial;
  /** Group name in scene graph */
  name?: string;
}

export interface UniversalHumanHandle {
  group: THREE.Group;
  ready: Promise<boolean>;
  isLoaded: () => boolean;
  setPose: (pose: UniversalHumanPoseInput) => void;
  setAttire: (attire: UniversalAttirePreset, shirtColorHex?: string) => void;
  /** Direct Three.js anchor attached to RightHand between thumb pad and curled index pad for zero-gap card parenting */
  getCardPinchAnchor: () => THREE.Group | null;
  getBoneWorldPosition: (boneName: string, out: THREE.Vector3) => boolean;
  dispose: () => void;
}

interface BoneRestState {
  bone: THREE.Object3D;
  restQuat: THREE.Quaternion;
  restPos: THREE.Vector3;
}

/**
 * Generates matte woven cotton fabric texture — supports either brushed cotton fleece (hoodie)
 * or subtle Indian micro-chambray cotton weave (casual shirt).
 */
function createTopFabricColorTex(
  baseHex: string,
  attire: UniversalAttirePreset,
  aniso = 8,
): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  if (attire === 'indian_street_hoodie' || attire === 'charcoal_jacket') {
    // Matte dark cotton-fleece heathered knit micro-texture (zero shiny synthetic look)
    for (let y = 0; y < size; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.036)';
      ctx.fillRect(0, y, size, 1);
    }
    for (let x = 0; x < size; x += 3) {
      ctx.fillStyle = x % 6 === 0 ? 'rgba(255,255,255,0.014)' : 'rgba(0,0,0,0.025)';
      ctx.fillRect(x, 0, 1, size);
    }
  } else {
    // Subtle woven Indian cotton chambray warp & weft threads + quiet micro-check
    for (let y = 0; y < size; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.045)';
      ctx.fillRect(0, y, size, 1);
    }
    for (let x = 0; x < size; x += 2) {
      ctx.fillStyle = x % 4 === 0 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.040)';
      ctx.fillRect(x, 0, 1, size);
    }
    const step = 32;
    ctx.fillStyle = 'rgba(18, 24, 34, 0.14)';
    for (let i = 0; i < size; i += step) {
      ctx.fillRect(i, 0, 2, size);
      ctx.fillRect(0, i, size, 2);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Tailors the ReadyPlayerMe coat mesh (Wolf3D_Outfit_Top) into either:
 *  - 'indian_street_hoodie': relaxed untucked street zip-hoodie silhouette with soft tapered ribbed cuffs
 *    retracted cleanly above the wrist, flattened blazer lapels/coat-buttons, and natural hoodie waist folds.
 *  - 'casual_indian_shirt': crisp untucked casual Indian button-down shirt silhouette.
 */
function tailorTopGarmentGeometry(
  geometry: THREE.BufferGeometry,
  forearmCenters: {
    leftStart: THREE.Vector3;
    leftEnd: THREE.Vector3;
    rightStart: THREE.Vector3;
    rightEnd: THREE.Vector3;
  },
  isHoodie: boolean,
): void {
  const pos = geometry.attributes.position as THREE.BufferAttribute | undefined;
  const skinIdx = geometry.attributes.skinIndex as THREE.BufferAttribute | undefined;
  const skinWgt = geometry.attributes.skinWeight as THREE.BufferAttribute | undefined;
  if (!pos) return;

  const hemY = isHoodie ? 0.855 : 0.875;
  const v = new THREE.Vector3();
  const seg = new THREE.Vector3();
  const toV = new THREE.Vector3();
  const projPt = new THREE.Vector3();
  const radial = new THREE.Vector3();

  const slimSleeveVertex = (
    vertex: THREE.Vector3,
    start: THREE.Vector3,
    end: THREE.Vector3,
    foreWeight: number,
  ) => {
    seg.subVectors(end, start);
    const segLen = Math.max(1e-4, seg.length());
    toV.subVectors(vertex, start);
    const t = THREE.MathUtils.clamp(toV.dot(seg) / (segLen * segLen), 0, 1.12);
    projPt.copy(start).addScaledVector(seg, t);
    radial.subVectors(vertex, projPt);
    const r = radial.length();

    // Retract cuff back along forearm (~3cm for hoodie ribbed cuff, ~2.4cm for shirt)
    // so the wrist and gloved hand are 100% unobstructed in 3/4 macro close-ups
    let axialRetract = 0;
    if (t > 0.68) {
      axialRetract = ((t - 0.68) / 0.36) * (isHoodie ? 0.030 : 0.026) * foreWeight;
    }

    // Hoodie sleeve tapers cleanly into a soft ribbed cuff with zero coat-button bumps
    const elbowR = isHoodie ? 0.054 : 0.052;
    const wristR = isHoodie ? 0.0335 : 0.0355;
    const maxR = THREE.MathUtils.lerp(elbowR, wristR, THREE.MathUtils.clamp(t, 0, 1));
    let targetR = r;
    if (r > maxR) {
      targetR = maxR + (r - maxR) * 0.02;
    } else if (t > 0.52) {
      targetR = r * THREE.MathUtils.lerp(1.0, isHoodie ? 0.80 : 0.82, (t - 0.52) / 0.48);
    }

    // Soft organic fabric bunching crease near elbow and just above ribbed hoodie cuff
    const crease =
      (Math.sin(t * Math.PI * 5.0) * 0.0016 * (1 - t) +
        (isHoodie ? Math.sin(t * Math.PI * 10.0) * 0.0009 * Math.max(0, t - 0.55) : 0)) *
      foreWeight;

    if (r > 1e-5) {
      radial.multiplyScalar((targetR + crease) / r);
    }
    vertex.copy(projPt).add(radial).addScaledVector(seg, -axialRetract / segLen);
  };

  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i));

    let leftForeW = 0;
    let rightForeW = 0;
    if (skinIdx && skinWgt) {
      for (let k = 0; k < 4; k++) {
        const j = skinIdx.getComponent(i, k);
        const w = skinWgt.getComponent(i, k);
        if (j === 11 || j === 12) leftForeW += w;
        if (j === 35 || j === 36) rightForeW += w;
      }
    }

    if (leftForeW > 0.25) {
      slimSleeveVertex(v, forearmCenters.leftStart, forearmCenters.leftEnd, leftForeW);
    } else if (rightForeW > 0.25) {
      slimSleeveVertex(v, forearmCenters.rightStart, forearmCenters.rightEnd, rightForeW);
    } else {
      const sideArch = isHoodie ? 0.0 : Math.min(0.022, Math.abs(v.x) * 0.09);
      const localHemY = hemY + sideArch;
      if (v.y < localHemY && Math.abs(v.x) < 0.26) {
        // Trim blazer skirts & back vent cleanly into a continuous tucked-in ribbed hoodie hem
        const below = localHemY - v.y;
        const newY = localHemY - Math.min(0.014, below * 0.04);
        const shrink = Math.max(0.86, 1 - below * 0.22);
        v.set(v.x * shrink, newY, v.z * shrink);
      } else if (v.y >= localHemY && v.y < 1.54 && Math.abs(v.x) < 0.26) {
        // Relax tailored blazer waist taper into a casual untucked hoodie drape + flatten sharp lapels & back vent
        const waistFactor = Math.exp(-Math.pow((v.y - 1.04) / 0.20, 2));
        const chestLapelZone = v.y > 1.24 && v.y < 1.50 && v.z > 0.06 && Math.abs(v.x) < 0.14;
        const scaleXZ = isHoodie ? 1.0 + 0.042 * waistFactor : 1.0 - 0.045 * waistFactor;
        const angle = Math.atan2(v.z, v.x);
        const fold =
          (Math.sin(angle * 5.0 + v.y * 13.0) * 0.0024 +
            Math.cos(angle * 3.0 - v.y * 17.0) * 0.0016) *
          (0.35 + 0.65 * waistFactor);
        v.x = v.x * scaleXZ + Math.cos(angle) * fold;
        v.z = v.z * scaleXZ + Math.sin(angle) * fold;
        if (isHoodie && chestLapelZone) {
          v.z = Math.min(v.z, 0.132);
        }
      }
    }

    pos.setXYZ(i, v.x, v.y, v.z);
  }

  pos.needsUpdate = true;
  geometry.computeVertexNormals();
}

/**
 * Builds a low-profile matte dark charcoal-navy baseball cap fitted cleanly onto the Head bone.
 * Curved brim angled slightly down hides the faceless upper head from the overhead CCTV dome.
 */
function buildBaseballCapGroup(
  capMat: THREE.Material,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const cap = new THREE.Group();
  cap.name = 'Wardrobe_Baseball_Cap';
  // Seated snugly down onto RPM skull crown (zero floating rim or helmet gap at back of head)
  cap.position.set(0, 0.092, -0.006);
  cap.rotation.x = 0.04;

  // 1. Snug fitted 6-panel baseball cap crown wrapping down to temple/ear-top level
  const crownGeo = new THREE.SphereGeometry(0.114, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62);
  disposables.push(crownGeo);
  const crown = new THREE.Mesh(crownGeo, capMat);
  crown.scale.set(0.95, 0.96, 1.09);
  crown.castShadow = true;
  crown.receiveShadow = true;
  cap.add(crown);

  // 2. Snug lower fabric band hugging forehead & occipital skull seamlessly
  const bandGeo = new THREE.CylinderGeometry(0.106, 0.104, 0.034, 24, 1, false);
  disposables.push(bandGeo);
  const band = new THREE.Mesh(bandGeo, capMat);
  band.scale.set(0.95, 1.0, 1.08);
  band.position.set(0, -0.022, -0.002);
  band.castShadow = true;
  cap.add(band);

  // 3. Matte top crown squatchee button
  const topBtnGeo = new THREE.CylinderGeometry(0.008, 0.009, 0.005, 12);
  disposables.push(topBtnGeo);
  const topBtn = new THREE.Mesh(topBtnGeo, capMat);
  topBtn.position.set(0, 0.108, -0.002);
  cap.add(topBtn);

  // 4. Sculpted curved baseball cap visor brim extending cleanly forward over the brow
  const brimShape = new THREE.Shape();
  brimShape.moveTo(-0.086, 0.0);
  brimShape.quadraticCurveTo(-0.082, 0.078, 0.0, 0.092);
  brimShape.quadraticCurveTo(0.082, 0.078, 0.086, 0.0);
  brimShape.quadraticCurveTo(0.0, 0.016, -0.086, 0.0);

  const brimGeo = new THREE.ExtrudeGeometry(brimShape, {
    depth: 0.0042,
    bevelEnabled: true,
    bevelThickness: 0.0012,
    bevelSize: 0.0012,
    bevelSegments: 2,
    curveSegments: 14,
  });
  brimGeo.rotateX(Math.PI / 2);
  const bp = brimGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i);
    const y = bp.getY(i);
    const z = bp.getZ(i);
    const archDrop = -(x * x) * 1.45 - Math.max(0, z) * 0.10;
    bp.setY(i, y + archDrop);
  }
  brimGeo.computeVertexNormals();
  disposables.push(brimGeo);

  const brim = new THREE.Mesh(brimGeo, capMat);
  brim.position.set(0, -0.022, 0.094);
  brim.castShadow = true;
  brim.receiveShadow = true;
  cap.add(brim);

  return cap;
}

/**
 * Builds a relaxed resting hoodie hood + subtle front zipper track on Spine2
 * (deletes every vestige of formal Western blazer collar / lapels).
 */
function buildHoodieCollarAndRestingHood(
  hoodieMat: THREE.Material,
  hardwareMat: THREE.Material,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Wardrobe_Hoodie_Details';

  // Soft resting hood bunched naturally behind neck & upper shoulder blades
  const hoodRingGeo = new THREE.TorusGeometry(0.094, 0.032, 12, 26, Math.PI * 1.32);
  disposables.push(hoodRingGeo);
  const hoodRing = new THREE.Mesh(hoodRingGeo, hoodieMat);
  hoodRing.rotation.x = Math.PI / 2 + 0.34;
  hoodRing.rotation.z = Math.PI * 0.84;
  hoodRing.position.set(0, 0.145, -0.048);
  hoodRing.scale.set(1.16, 1.05, 0.84);
  hoodRing.castShadow = true;
  hoodRing.receiveShadow = true;
  g.add(hoodRing);

  // Draped fabric pouch of the resting hood hanging softly behind the nape
  const hoodBackGeo = new THREE.SphereGeometry(0.105, 18, 12);
  disposables.push(hoodBackGeo);
  const hoodBack = new THREE.Mesh(hoodBackGeo, hoodieMat);
  hoodBack.scale.set(1.08, 0.62, 0.52);
  hoodBack.position.set(0, 0.105, -0.118);
  hoodBack.rotation.x = 0.24;
  hoodBack.castShadow = true;
  hoodBack.receiveShadow = true;
  g.add(hoodBack);

  // Subtle matte dark center zipper seam down front torso
  const zipGeo = new THREE.BoxGeometry(0.007, 0.28, 0.004);
  disposables.push(zipGeo);
  const zip = new THREE.Mesh(zipGeo, hardwareMat);
  zip.position.set(0, -0.015, 0.130);
  g.add(zip);

  return g;
}

/**
 * Builds a compact matte dark canvas/nylon everyday backpack worn by Indian ATM cash-out mules
 * (attached flush to Spine2 with sculpted rounded main body, front cash pouch, zipper pulls & shoulder straps).
 */
function buildCompactBackpackGroup(
  bagMat: THREE.Material,
  hardwareMat: THREE.Material,
  disposables: THREE.BufferGeometry[],
): THREE.Group {
  const bag = new THREE.Group();
  bag.name = 'Wardrobe_Compact_Backpack';
  // Seated tight & flush against the hoodie upper/mid back (zero floating gap!)
  bag.position.set(0, -0.035, -0.105);
  bag.rotation.x = 0.06;

  const makeRoundedBox = (w: number, h: number, d: number, r: number): THREE.BufferGeometry => {
    const s = new THREE.Shape();
    const x = -w / 2;
    const y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: d,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.016,
      bevelSegments: 3,
      curveSegments: 8,
    });
    geo.translate(0, 0, -d / 2);
    disposables.push(geo);
    return geo;
  };

  // 1. Main compact daypack compartment sitting flush against spine (24cm W x 34cm H x 8.5cm D)
  const mainBody = new THREE.Mesh(makeRoundedBox(0.24, 0.34, 0.085, 0.044), bagMat);
  mainBody.position.set(0, 0.0, -0.052);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  bag.add(mainBody);

  // 2. Front zippered secondary pocket
  const frontPocket = new THREE.Mesh(makeRoundedBox(0.19, 0.15, 0.032, 0.026), bagMat);
  frontPocket.position.set(0, -0.072, -0.108);
  frontPocket.castShadow = true;
  frontPocket.receiveShadow = true;
  bag.add(frontPocket);

  // 3. Subtle matte dark-metal zipper tracks & top carry loop
  const zipLineGeo = new THREE.BoxGeometry(0.18, 0.005, 0.006);
  disposables.push(zipLineGeo);
  const pocketZip = new THREE.Mesh(zipLineGeo, hardwareMat);
  pocketZip.position.set(0, 0.005, -0.135);
  bag.add(pocketZip);

  const loopGeo = new THREE.TorusGeometry(0.022, 0.005, 8, 16, Math.PI);
  disposables.push(loopGeo);
  const topLoop = new THREE.Mesh(loopGeo, bagMat);
  topLoop.position.set(0, 0.184, -0.032);
  bag.add(topLoop);

  // 4. Snug contoured padded shoulder straps hugging closely over shoulders & down chest (zero wide gaps!)
  const buildStrap = (sideSign: number) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sideSign * 0.084, 0.138, -0.015),
      new THREE.Vector3(sideSign * 0.105, 0.168, 0.058),
      new THREE.Vector3(sideSign * 0.118, 0.130, 0.155),
      new THREE.Vector3(sideSign * 0.120, 0.020, 0.205),
      new THREE.Vector3(sideSign * 0.125, -0.110, 0.175),
      new THREE.Vector3(sideSign * 0.118, -0.150, 0.075),
      new THREE.Vector3(sideSign * 0.095, -0.148, -0.015),
    ]);
    const strapGeo = new THREE.TubeGeometry(curve, 24, 0.012, 8, false);
    disposables.push(strapGeo);
    const strap = new THREE.Mesh(strapGeo, bagMat);
    strap.scale.set(1.35, 1.0, 0.42);
    strap.castShadow = true;
    strap.receiveShadow = true;
    bag.add(strap);

    const buckleGeo = new THREE.BoxGeometry(0.024, 0.018, 0.008);
    disposables.push(buckleGeo);
    const buckle = new THREE.Mesh(buckleGeo, hardwareMat);
    buckle.position.set(sideSign * 0.122, -0.025, 0.204);
    bag.add(buckle);
  };
  buildStrap(-1);
  buildStrap(1);

  return bag;
}

/**
 * Reusable, standalone 67-bone adult documentary human rig supporting:
 *  - 'indian_street_hoodie' (matte dark charcoal-graphite faceless figure, low-pulled baseball cap,
 *    untucked dark zip hoodie with resting hood & ribbed cuffs, compact backpack, dark denim jeans, low-top sneakers)
 *  - 'casual_indian_shirt' / 'formal_indian_shirt' / 'charcoal_jacket' / 'studio_clay'
 * Features direct CardPinchAnchor attachment on RightHand + 1-pass exact contact IK lock.
 */
export function createUniversalHumanRig(
  assets: UniversalHumanAssets,
  config: UniversalHumanConfig = {},
): UniversalHumanHandle {
  const root = new THREE.Group();
  root.name = config.name ?? 'Universal_Documentary_Human';
  const [px, py, pz] = config.position ?? [0, 0, 0];
  root.position.set(px, py, pz);
  root.rotation.y = config.yaw ?? 0;

  const attire: UniversalAttirePreset = config.attire ?? 'indian_street_hoodie';
  const skinStyle: UniversalSkinStyle = config.skinStyle ?? 'charcoal_graphite';
  const isHoodie = attire === 'indian_street_hoodie';

  if (config.contactShadowMat) {
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.62), config.contactShadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, 0.0016, 0.02);
    root.add(shadow);
  }

  // 1. Faceless Skin / Matte Nitrile-Gloved Hand Material
  // Default 'charcoal_graphite' (#1A1D23, roughness 0.62, metalness 0.04) NEVER exceeds Bloom threshold!
  const isDarkSkin = skinStyle === 'charcoal_graphite' || skinStyle === 'noir_silhouette';
  const skinColor =
    skinStyle === 'charcoal_graphite'
      ? '#1a1d23'
      : skinStyle === 'noir_silhouette'
        ? '#14171c'
        : skinStyle === 'warm_stoneware'
          ? '#c7b8a3'
          : '#cfc3b0';

  const claySkin = new THREE.MeshPhysicalMaterial({
    color: skinColor,
    normalMap: assets.clayNormalMap,
    normalScale: new THREE.Vector2(isDarkSkin ? 0.35 : 0.55, isDarkSkin ? 0.35 : 0.55),
    roughnessMap: assets.clayRoughnessMap,
    roughness: isDarkSkin ? 0.64 : 0.78,
    metalness: isDarkSkin ? 0.04 : 0.0,
    sheen: isDarkSkin ? 0.16 : 0.28,
    sheenRoughness: 0.76,
    sheenColor: new THREE.Color(isDarkSkin ? '#3f4b5e' : '#f0e5d6'),
    clearcoat: isDarkSkin ? 0.02 : 0.03,
    clearcoatRoughness: 0.64,
    envMapIntensity: isDarkSkin ? 0.26 : 0.36,
  });

  // 2. Top Garment Material (matte cotton zip hoodie or woven Indian cotton shirt)
  const initialTopHex =
    config.shirtColorHex ??
    (attire === 'indian_street_hoodie'
      ? '#1a1e26'
      : attire === 'charcoal_jacket'
        ? '#20252e'
        : attire === 'formal_indian_shirt'
          ? '#7a8a9c'
          : '#5c6b7c');
  const shirtColorTex = createTopFabricColorTex(initialTopHex, attire, 8);

  const shirtMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    map: shirtColorTex,
    normalMap: assets.shirtCloth.normalMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: assets.shirtCloth.roughnessMap,
    aoMap: assets.shirtCloth.aoMap,
    aoMapIntensity: 0.88,
    roughness: 0.88,
    metalness: 0.0,
    sheen: isHoodie ? 0.26 : 0.42,
    sheenRoughness: 0.86,
    sheenColor: new THREE.Color(isHoodie ? '#4e5c70' : '#9ab0c8'),
    envMapIntensity: 0.22,
  });

  // 3. Dark Worn Denim Jeans Material
  const trouserMat = new THREE.MeshPhysicalMaterial({
    color: config.trouserColorHex ?? '#151922',
    map: assets.trouserCloth.map,
    normalMap: assets.trouserCloth.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: assets.trouserCloth.roughnessMap,
    aoMap: assets.trouserCloth.aoMap,
    aoMapIntensity: 0.88,
    roughness: 0.90,
    metalness: 0.0,
    sheen: 0.28,
    sheenRoughness: 0.86,
    sheenColor: new THREE.Color('#3b4a60'),
    envMapIntensity: 0.22,
  });

  // 4. Footwear Material (everyday dark matte low-top sneakers for hoodie mule, espresso leather for shirt)
  const footwearMat = new THREE.MeshPhysicalMaterial({
    color: isHoodie ? '#171a21' : '#1f1814',
    map: assets.leather.map,
    normalMap: assets.leather.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: assets.leather.roughnessMap,
    aoMap: assets.leather.aoMap,
    aoMapIntensity: 0.78,
    roughness: isHoodie ? 0.78 : 0.42,
    metalness: isHoodie ? 0.02 : 0.05,
    clearcoat: isHoodie ? 0.0 : 0.26,
    clearcoatRoughness: 0.45,
    envMapIntensity: isHoodie ? 0.35 : 1.30,
  });

  // 5. Baseball Cap, Backpack Canvas & Matte Hardware Materials
  const capMat = new THREE.MeshPhysicalMaterial({
    color: '#141820',
    normalMap: assets.shirtCloth.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: assets.shirtCloth.roughnessMap,
    roughness: 0.86,
    metalness: 0.0,
    sheen: 0.22,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color('#47556b'),
    envMapIntensity: 0.24,
  });

  const bagMat = new THREE.MeshPhysicalMaterial({
    color: '#12151a',
    normalMap: assets.trouserCloth.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: assets.trouserCloth.roughnessMap,
    roughness: 0.85,
    metalness: 0.04,
    sheen: 0.18,
    sheenRoughness: 0.84,
    sheenColor: new THREE.Color('#3b4656'),
    envMapIntensity: 0.25,
  });

  const hardwareMat = new THREE.MeshStandardMaterial({
    color: '#2c3038',
    roughness: 0.42,
    metalness: 0.65,
  });

  const buttonMat = new THREE.MeshStandardMaterial({
    color: '#d8d3c8',
    roughness: 0.32,
    metalness: 0.1,
  });

  let loaded = false;
  let avatarRoot: THREE.Object3D | null = null;
  let cardPinchAnchor: THREE.Group | null = null;
  const bones = new Map<string, BoneRestState>();
  const extraDisposableGeos: THREE.BufferGeometry[] = [];

  // Reusable zero-GC math scratch buffers
  const _shoulderW = new THREE.Vector3();
  const _elbowW = new THREE.Vector3();
  const _wristW = new THREE.Vector3();
  const _curDirW = new THREE.Vector3();
  const _desDirW = new THREE.Vector3();
  const _curWorldQ = new THREE.Quaternion();
  const _parentWorldQ = new THREE.Quaternion();
  const _deltaQ = new THREE.Quaternion();
  const _targetWorldQ = new THREE.Quaternion();
  const _euler = new THREE.Euler();
  const _qTmp = new THREE.Quaternion();
  const _xVec = new THREE.Vector3();
  const _yVec = new THREE.Vector3();
  const _zVec = new THREE.Vector3();
  const _basisM = new THREE.Matrix4();
  const _restHandInvQ = new THREE.Quaternion();
  const _contactCurW = new THREE.Vector3();
  const _thumbW = new THREE.Vector3();
  const _idxW = new THREE.Vector3();
  const _invHandMat = new THREE.Matrix4();

  let hasHandRestBasis = false;
  let upperLen = 0.285;
  let foreLen = 0.252;

  const getBone = (name: string): BoneRestState | undefined => bones.get(name);

  const aimBoneToWorldDir = (
    bone: THREE.Object3D,
    child: THREE.Object3D,
    desiredWorldDir: THREE.Vector3,
  ) => {
    bone.updateMatrixWorld(true);
    bone.getWorldPosition(_shoulderW);
    child.getWorldPosition(_elbowW);
    _curDirW.subVectors(_elbowW, _shoulderW).normalize();
    _desDirW.copy(desiredWorldDir).normalize();

    _deltaQ.setFromUnitVectors(_curDirW, _desDirW);
    bone.getWorldQuaternion(_curWorldQ);
    _targetWorldQ.copy(_deltaQ).multiply(_curWorldQ);

    if (bone.parent) {
      bone.parent.getWorldQuaternion(_parentWorldQ).invert();
      bone.quaternion.copy(_parentWorldQ).multiply(_targetWorldQ);
    } else {
      bone.quaternion.copy(_targetWorldQ);
    }
    bone.updateMatrixWorld(true);
  };

  const applyLocalDeltaEuler = (name: string, rx: number, ry: number, rz: number) => {
    const entry = getBone(name);
    if (!entry) return;
    _euler.set(rx, ry, rz, 'XYZ');
    _qTmp.setFromEuler(_euler);
    entry.bone.quaternion.copy(entry.restQuat).multiply(_qTmp);
  };

  const applyFingerChain = (prefix: string, angles: FingerJointAngles) => {
    applyLocalDeltaEuler(`${prefix}1`, angles.j1[0], angles.j1[1], angles.j1[2]);
    applyLocalDeltaEuler(`${prefix}2`, angles.j2[0], angles.j2[1], angles.j2[2]);
    applyLocalDeltaEuler(`${prefix}3`, angles.j3[0], angles.j3[1], angles.j3[2]);
  };

  const solveRightArmOnce = (
    wristTarget: [number, number, number],
    handSol: ReturnType<typeof computeRightHandPoseSolution>,
    rArm: THREE.Object3D,
    rFore: THREE.Object3D,
    rHand: THREE.Object3D,
  ) => {
    rArm.getWorldPosition(_shoulderW);
    const ik = solveTwoBoneArmIk(
      [_shoulderW.x, _shoulderW.y, _shoulderW.z],
      wristTarget,
      upperLen,
      foreLen,
      [0.30, -0.84, -0.45],
    );

    _desDirW.set(
      ik.elbowPos[0] - _shoulderW.x,
      ik.elbowPos[1] - _shoulderW.y,
      ik.elbowPos[2] - _shoulderW.z,
    ).normalize();
    aimBoneToWorldDir(rArm, rFore, _desDirW);

    rFore.getWorldPosition(_elbowW);
    _desDirW.set(
      wristTarget[0] - _elbowW.x,
      wristTarget[1] - _elbowW.y,
      wristTarget[2] - _elbowW.z,
    ).normalize();
    aimBoneToWorldDir(rFore, rHand, _desDirW);

    if (hasHandRestBasis && rHand.parent) {
      const basis = computeRightHandedHandBasis(handSol.fwdDir, handSol.dorsalUpDir);
      _xVec.set(basis.xAxis[0], basis.xAxis[1], basis.xAxis[2]);
      _yVec.set(basis.yAxis[0], basis.yAxis[1], basis.yAxis[2]);
      _zVec.set(basis.zAxis[0], basis.zAxis[1], basis.zAxis[2]);

      _basisM.makeBasis(_xVec, _yVec, _zVec);
      _targetWorldQ.setFromRotationMatrix(_basisM).multiply(_restHandInvQ);

      rHand.parent.getWorldQuaternion(_parentWorldQ).invert();
      rHand.quaternion.copy(_parentWorldQ).multiply(_targetWorldQ);
    }

    applyFingerChain('RightHandThumb', handSol.thumb);
    applyFingerChain('RightHandIndex', handSol.index);
    applyFingerChain('RightHandMiddle', handSol.middle);
    applyFingerChain('RightHandRing', handSol.ring);
    applyFingerChain('RightHandPinky', handSol.pinky);
    rArm.updateMatrixWorld(true);
  };

  /**
   * Positions CardPinchAnchor directly between the live posed RightHandThumb4 (top pad)
   * and RightHandIndex3 (underside support) so a parented debit card sits cleanly clamped
   * between thumb & index with zero air gap and aligns strictly level with world -X.
   */
  const syncCardPinchAnchorToFingers = (rHand: THREE.Object3D) => {
    if (!cardPinchAnchor) return;
    const thumbTip = getBone('RightHandThumb4')?.bone ?? getBone('RightHandThumb3')?.bone;
    const idxMid = getBone('RightHandIndex3')?.bone ?? getBone('RightHandIndex2')?.bone;
    if (!thumbTip || !idxMid) return;

    rHand.updateMatrixWorld(true);
    thumbTip.getWorldPosition(_thumbW);
    idxMid.getWorldPosition(_idxW);

    // Exact midpoint between thumb pad (top) and curled index pad (underneath),
    // shifted 16mm forward along -X so fingertips visibly clamp the trailing 20mm of the card!
    _contactCurW.addVectors(_thumbW, _idxW).multiplyScalar(0.5);
    _contactCurW.x -= 0.016;
    _contactCurW.y -= 0.004;

    _invHandMat.copy(rHand.matrixWorld).invert();
    cardPinchAnchor.position.copy(_contactCurW).applyMatrix4(_invHandMat);

    // Keep card strictly horizontal in world space (zero crooked tilt into slot throat)
    rHand.getWorldQuaternion(_parentWorldQ).invert();
    cardPinchAnchor.quaternion.copy(_parentWorldQ);
    cardPinchAnchor.updateMatrixWorld(true);
  };

  const ready = new Promise<boolean>((resolve) => {
    const loader = new GLTFLoader();
    loader.load(
      config.modelUrl ?? '/assets/models/rpm_human.glb',
      (gltf) => {
        const model = gltf.scene;
        avatarRoot = model;

        const targetHeight = config.heightMeters ?? 1.76;
        const scale = targetHeight / 1.84;
        model.scale.setScalar(scale);
        model.updateMatrixWorld(true);

        model.traverse((obj) => {
          if (obj.name) {
            bones.set(obj.name, {
              bone: obj,
              restQuat: obj.quaternion.clone(),
              restPos: obj.position.clone(),
            });
          }
        });

        const invModelMat = model.matrixWorld.clone().invert();
        const toModelLocal = (name: string, fallback: THREE.Vector3): THREE.Vector3 => {
          const b = getBone(name)?.bone;
          if (!b) return fallback;
          return b.getWorldPosition(new THREE.Vector3()).applyMatrix4(invModelMat);
        };
        const forearmCenters = {
          leftStart: toModelLocal('LeftForeArm', new THREE.Vector3(0.32, 1.24, 0)),
          leftEnd: toModelLocal('LeftHand', new THREE.Vector3(0.46, 1.03, 0)),
          rightStart: toModelLocal('RightForeArm', new THREE.Vector3(-0.32, 1.24, 0)),
          rightEnd: toModelLocal('RightHand', new THREE.Vector3(-0.46, 1.03, 0)),
        };

        const box = new THREE.Box3().setFromObject(model);
        model.position.y = -box.min.y;

        model.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.frustumCulled = false;

            const n = mesh.name;
            if (n === 'Wolf3D_Teeth' || n === 'Wolf3D_Beard') {
              mesh.visible = false;
            } else if (n === 'Wolf3D_Head' || n === 'EyeLeft' || n === 'EyeRight' || n === 'Wolf3D_Body') {
              mesh.material = claySkin;
            } else if (n === 'Wolf3D_Outfit_Top') {
              tailorTopGarmentGeometry(mesh.geometry, forearmCenters, isHoodie);
              mesh.material = shirtMat;
            } else if (n === 'Wolf3D_Outfit_Bottom') {
              mesh.material = trouserMat;
            } else if (n === 'Wolf3D_Outfit_Footwear') {
              mesh.material = footwearMat;
            } else {
              mesh.visible = false;
            }
          }
        });

        const spine2 = getBone('Spine2')?.bone;
        const headBone = getBone('Head')?.bone;
        const rForeBone = getBone('RightForeArm')?.bone;
        const lForeBone = getBone('LeftForeArm')?.bone;
        const rHand = getBone('RightHand')?.bone;

        if (isHoodie) {
          // Authentic Indian ATM mule street wardrobe: baseball cap + resting hoodie hood + ribbed cuffs + compact backpack
          if (headBone) {
            headBone.add(buildBaseballCapGroup(capMat, extraDisposableGeos));
          }
          if (spine2) {
            spine2.add(buildHoodieCollarAndRestingHood(shirtMat, hardwareMat, extraDisposableGeos));
            spine2.add(buildCompactBackpackGroup(bagMat, hardwareMat, extraDisposableGeos));
          }
          // Soft dark matte ribbed hoodie cuff sleeves sealing the forearm-wrist opening seamlessly
          const addRibbedHoodieCuff = (foreBone: THREE.Object3D | undefined) => {
            if (!foreBone) return;
            const ribGeo = new THREE.CylinderGeometry(0.0365, 0.0395, 0.052, 20);
            extraDisposableGeos.push(ribGeo);
            const rib = new THREE.Mesh(ribGeo, capMat);
            rib.position.set(0, 0.205, 0);
            rib.castShadow = true;
            rib.receiveShadow = true;
            foreBone.add(rib);
          };
          addRibbedHoodieCuff(rForeBone);
          addRibbedHoodieCuff(lForeBone);
        } else {
          // Reusable casual Indian cotton shirt preset (preserved for other documentary scenes)
          if (spine2) {
            const collarGeo = new THREE.TorusGeometry(0.068, 0.013, 10, 28);
            extraDisposableGeos.push(collarGeo);
            const collar = new THREE.Mesh(collarGeo, shirtMat);
            collar.rotation.x = Math.PI / 2 + 0.14;
            collar.position.set(0, 0.148, 0.008);
            collar.scale.set(1.06, 1.12, 0.85);
            collar.castShadow = true;
            spine2.add(collar);

            const placketGeo = new THREE.BoxGeometry(0.022, 0.24, 0.006);
            extraDisposableGeos.push(placketGeo);
            const placket = new THREE.Mesh(placketGeo, shirtMat);
            placket.position.set(0, 0.015, 0.112);
            spine2.add(placket);

            const btnGeo = new THREE.CylinderGeometry(0.0042, 0.0042, 0.0025, 12);
            btnGeo.rotateX(Math.PI / 2);
            extraDisposableGeos.push(btnGeo);
            [0.085, 0.015, -0.055].forEach((by) => {
              const btn = new THREE.Mesh(btnGeo, buttonMat);
              btn.position.set(0, by, 0.116);
              spine2.add(btn);
            });
          }

          const addShirtCuffButton = (foreBone: THREE.Object3D | undefined, sideSign: number) => {
            if (!foreBone) return;
            const cuffBtnGeo = new THREE.CylinderGeometry(0.0034, 0.0034, 0.0020, 12);
            cuffBtnGeo.rotateZ(Math.PI / 2);
            extraDisposableGeos.push(cuffBtnGeo);
            const cuffBtn = new THREE.Mesh(cuffBtnGeo, buttonMat);
            cuffBtn.position.set(sideSign * 0.036, 0.195, -0.006);
            foreBone.add(cuffBtn);
          };
          addShirtCuffButton(rForeBone, -1);
          addShirtCuffButton(lForeBone, 1);
        }

        // Attach CardPinchAnchor directly to RightHand for zero-gap debit card parenting
        if (rHand) {
          cardPinchAnchor = new THREE.Group();
          cardPinchAnchor.name = 'CardPinchAnchor';
          rHand.add(cardPinchAnchor);
        }

        root.add(model);
        root.updateMatrixWorld(true);

        const rArm = getBone('RightArm')?.bone;
        const rFore = getBone('RightForeArm')?.bone;
        const rMid1 = getBone('RightHandMiddle1')?.bone;
        const rIdx1 = getBone('RightHandIndex1')?.bone;
        const rPinky1 = getBone('RightHandPinky1')?.bone;

        if (rArm && rFore && rHand) {
          rArm.getWorldPosition(_shoulderW);
          rFore.getWorldPosition(_elbowW);
          rHand.getWorldPosition(_wristW);
          upperLen = _shoulderW.distanceTo(_elbowW);
          foreLen = _elbowW.distanceTo(_wristW);
        }

        if (rHand && rMid1 && rIdx1 && rPinky1) {
          rHand.updateMatrixWorld(true);
          const pW = rHand.getWorldPosition(new THREE.Vector3());
          const pM = rMid1.getWorldPosition(new THREE.Vector3());
          const pI = rIdx1.getWorldPosition(new THREE.Vector3());
          const pP = rPinky1.getWorldPosition(new THREE.Vector3());

          const invHandQ = rHand.getWorldQuaternion(new THREE.Quaternion()).invert();
          const fLoc = pM.sub(pW).applyQuaternion(invHandQ).normalize();
          const rLoc = pP.sub(pI).applyQuaternion(invHandQ).normalize();
          const uLoc = new THREE.Vector3().crossVectors(rLoc, fLoc).normalize();
          rLoc.crossVectors(fLoc, uLoc).normalize();

          _basisM.makeBasis(fLoc, uLoc, rLoc);
          _restHandInvQ.setFromRotationMatrix(_basisM).invert();
          hasHandRestBasis = true;
        }

        loaded = true;
        resolve(true);
      },
      undefined,
      (err) => {
        console.error('UniversalHumanRig failed to load model:', err);
        resolve(false);
      },
    );
  });

  const setPose = (pose: UniversalHumanPoseInput) => {
    if (!loaded || !avatarRoot) return;

    for (const entry of bones.values()) {
      entry.bone.quaternion.copy(entry.restQuat);
      entry.bone.position.copy(entry.restPos);
    }

    const t = pose.idleTimeSec ?? 0;
    const breath = pose.breathOffsetY ?? Math.sin(t * 1.35) * 0.0020;
    const lean = pose.torsoLeanRad ?? 0.12; // ~7 deg natural guarded forward hunch
    const twist = pose.torsoTwistRad ?? 0.0;
    const hunch = pose.shoulderHunch ?? 0.72;
    const weightShift = pose.weightShiftX ?? Math.sin(t * 0.45) * 0.005;

    // 1. Guarded, slightly hunched Indian ATM posture (never stiff corporate mannequin)
    const hips = getBone('Hips');
    if (hips) {
      hips.bone.position.y = hips.restPos.y - 0.014 + breath;
      hips.bone.position.x = hips.restPos.x + weightShift;
    }

    applyLocalDeltaEuler('Spine', 0.04 + lean * 0.36, 0.03 + twist * 0.35, -weightShift * 1.8);
    applyLocalDeltaEuler('Spine1', 0.05 + lean * 0.48, 0.03 + twist * 0.40, 0.0);
    applyLocalDeltaEuler('Spine2', 0.05 + lean * 0.44 + breath * 2.4, 0.02 + twist * 0.25, 0.0);

    // Guarded inward-rolled shoulders shielding the PIN pad from the ceiling CCTV dome
    applyLocalDeltaEuler('LeftShoulder', 0.08 * hunch, 0.14 * hunch, -0.06 * hunch);
    applyLocalDeltaEuler('RightShoulder', 0.07 * hunch + lean * 0.25, -0.16 * hunch - lean * 0.32, 0.05 * hunch);

    // Head tilted down ~16-22 deg under baseball cap brim
    const headPitch = pose.headPitchRad ?? 0.30 + lean * 0.45;
    const headYaw = pose.headYawRad ?? -0.05;
    applyLocalDeltaEuler('Neck', headPitch * 0.46, headYaw * 0.45, 0.0);
    applyLocalDeltaEuler('Head', headPitch * 0.54, headYaw * 0.55, 0.012 * Math.sin(t * 0.6));

    // Casual staggered street stance (~14cm stride offset, knees relaxed, weight on left hip)
    applyLocalDeltaEuler('LeftUpLeg', -0.09, 0.06, -0.028);
    applyLocalDeltaEuler('LeftLeg', 0.14, 0, 0);
    applyLocalDeltaEuler('LeftFoot', -0.05, 0, 0);
    applyLocalDeltaEuler('RightUpLeg', 0.11, -0.07, 0.030);
    applyLocalDeltaEuler('RightLeg', 0.12, 0, 0);
    applyLocalDeltaEuler('RightFoot', -0.06, 0, 0);

    // 2. Relaxed Left Arm hanging slightly forward beside hoodie pocket / guarding the left flank
    root.updateMatrixWorld(true);
    const lArm = getBone('LeftArm')?.bone;
    const lFore = getBone('LeftForeArm')?.bone;
    const lHand = getBone('LeftHand')?.bone;
    if (lArm && lFore && lHand) {
      const sway = Math.sin(t * 0.85) * 0.016;
      _desDirW.set(0.08 + sway, -0.96, 0.26).normalize();
      aimBoneToWorldDir(lArm, lFore, _desDirW);
      _desDirW.set(-0.34 + sway, -0.92, 0.18).normalize();
      aimBoneToWorldDir(lFore, lHand, _desDirW);
    }
    ['Index', 'Middle', 'Ring', 'Pinky'].forEach((f, i) => {
      const c = 0.42 + i * 0.09;
      applyLocalDeltaEuler(`LeftHand${f}1`, c, 0, 0);
      applyLocalDeltaEuler(`LeftHand${f}2`, c * 1.15, 0, 0);
      applyLocalDeltaEuler(`LeftHand${f}3`, c * 0.72, 0, 0);
    });
    applyLocalDeltaEuler('LeftHandThumb1', 0.22, 0.14, 0.28);
    applyLocalDeltaEuler('LeftHandThumb2', 0.18, 0, 0);

    // 3. Right Arm 2-Bone IK + Exact Hand/Finger Pose + 1-Pass Sub-mm Contact Lock
    const rArm = getBone('RightArm')?.bone;
    const rFore = getBone('RightForeArm')?.bone;
    const rHand = getBone('RightHand')?.bone;

    if (rArm && rFore && rHand && pose.rightHandTarget) {
      const handSol = computeRightHandPoseSolution(pose);
      let wristTarget: [number, number, number] = [
        pose.rightHandTarget[0],
        pose.rightHandTarget[1],
        pose.rightHandTarget[2],
      ];

      solveRightArmOnce(wristTarget, handSol, rArm, rFore, rHand);
      syncCardPinchAnchorToFingers(rHand);

      // Exact 1-pass kinematic contact refinement so either CardPinchAnchor (Frames 1..82)
      // or RightHandIndex4 (PIN key taps) physically lands on exactContactTarget with zero gap!
      if (pose.exactContactTarget) {
        let gotPoint = false;
        if (pose.exactContactMode === 'cardPinch' && cardPinchAnchor) {
          cardPinchAnchor.getWorldPosition(_contactCurW);
          gotPoint = true;
        } else if (pose.exactContactMode === 'indexTip') {
          const idxTip = getBone('RightHandIndex4')?.bone ?? getBone('RightHandIndex3')?.bone;
          if (idxTip) {
            idxTip.getWorldPosition(_contactCurW);
            gotPoint = true;
          }
        }

        if (gotPoint) {
          wristTarget = [
            wristTarget[0] + (pose.exactContactTarget[0] - _contactCurW.x),
            wristTarget[1] + (pose.exactContactTarget[1] - _contactCurW.y),
            wristTarget[2] + (pose.exactContactTarget[2] - _contactCurW.z),
          ];
          solveRightArmOnce(wristTarget, handSol, rArm, rFore, rHand);
          syncCardPinchAnchorToFingers(rHand);
        }
      }
    }

    root.updateMatrixWorld(true);
  };

  const setAttire = (nextAttire: UniversalAttirePreset, shirtColorHex?: string) => {
    const hex =
      shirtColorHex ??
      (nextAttire === 'indian_street_hoodie'
        ? '#1a1e26'
        : nextAttire === 'charcoal_jacket'
          ? '#20252e'
          : nextAttire === 'formal_indian_shirt'
            ? '#7a8a9c'
            : nextAttire === 'studio_clay'
              ? '#cfc3b0'
              : '#5c6b7c');
    const nextTex = createTopFabricColorTex(hex, nextAttire, 8);
    shirtMat.map?.dispose();
    shirtMat.map = nextTex;
    shirtMat.needsUpdate = true;
  };

  const getBoneWorldPosition = (boneName: string, out: THREE.Vector3): boolean => {
    const entry = getBone(boneName);
    if (!entry) return false;
    entry.bone.updateMatrixWorld(true);
    entry.bone.getWorldPosition(out);
    return true;
  };

  const dispose = () => {
    shirtColorTex.dispose();
    claySkin.dispose();
    shirtMat.dispose();
    trouserMat.dispose();
    footwearMat.dispose();
    capMat.dispose();
    bagMat.dispose();
    hardwareMat.dispose();
    buttonMat.dispose();
    extraDisposableGeos.forEach((g) => g.dispose());
    if (avatarRoot) {
      avatarRoot.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).geometry?.dispose();
        }
      });
    }
  };

  return {
    group: root,
    ready,
    isLoaded: () => loaded,
    setPose,
    setAttire,
    getCardPinchAnchor: () => cardPinchAnchor,
    getBoneWorldPosition,
    dispose,
  };
}
