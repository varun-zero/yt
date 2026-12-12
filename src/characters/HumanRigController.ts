import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  ATM_CALIBRATION_LOCAL,
  HAND_POSE_LIBRARY,
  blendHandPoses,
  clamp,
  computeAmbientLifeOffsets,
  computeClavicleAndSpineCoupling,
  computeHeadAimSplit,
  evaluateAtmSequence,
  evaluateWalkStealth,
  normalizeMixamoBoneName,
  solveAnalyticTwoBoneIk,
  type ActionClipName,
  type AtmSequenceTargets,
  type FingerCurlSpec,
  type HandPoseName,
  type HandPoseSpec,
  type HandSide,
  type Vec3Tuple,
} from './humanBiomechanics';

export interface WardrobeConfig {
  top: 'hoodie' | 'shirt';
  cap: boolean;
  backpack: boolean;
  gloves: boolean;
}

export interface HumanRigOptions {
  /** URL to the rigged character GLB (defaults to /assets/characters/doc_human_master.glb) */
  modelUrl?: string;
  /** Target standing height in meters (auto-scales any Mixamo GLB to match) */
  heightMeters?: number;
  /** Initial wardrobe configuration */
  wardrobe?: Partial<WardrobeConfig>;
  /** Max texture anisotropy (pass renderer.capabilities.getMaxAnisotropy()) */
  maxAnisotropy?: number;
}

interface BoneEntry {
  bone: THREE.Object3D;
  restQuat: THREE.Quaternion;
  restPos: THREE.Vector3;
}

interface HandIkTargetState {
  active: boolean;
  worldPos: THREE.Vector3;
  targetQuat: THREE.Quaternion | null;
  elbowPolePos: THREE.Vector3 | null;
  weight: number;
  /** Optional world-space desired finger-forward & palm-normal basis when targetQuat is null */
  forwardWorld: THREE.Vector3 | null;
  upWorld: THREE.Vector3 | null;
}

// Reusable scratch math objects (zero GC allocations inside per-frame update())
const _v0 = new THREE.Vector3();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _v5 = new THREE.Vector3();
const _v6 = new THREE.Vector3();
const _q0 = new THREE.Quaternion();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();
const _e0 = new THREE.Euler(0, 0, 0, 'XYZ');
const _m0 = new THREE.Matrix4();
const _m1 = new THREE.Matrix4();

/**
 * Generates a subtle matte tactile ceramic/clay micro-grain normal + roughness pair
 * for the faceless charcoal-graphite head & hands (gives realistic matte rim sheen without plastic glare).
 */
function createMatteClayMicroMaps(aniso: number): {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const nc = document.createElement('canvas');
  nc.width = nc.height = size;
  const nctx = nc.getContext('2d')!;
  const nImg = nctx.createImageData(size, size);

  const rc = document.createElement('canvas');
  rc.width = rc.height = size;
  const rctx = rc.getContext('2d')!;
  const rImg = rctx.createImageData(size, size);

  // Deterministic pseudo-random tactile ceramic micro-grain
  let seed = 133791;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const h = new Float32Array(size * size);
  for (let i = 0; i < h.length; i++) h[i] = rand();

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const hl = h[y * size + ((x - 1 + size) % size)];
      const hr = h[y * size + ((x + 1) % size)];
      const hu = h[((y - 1 + size) % size) * size + x];
      const hd = h[((y + 1) % size) * size + x];
      const dx = (hr - hl) * 0.45;
      const dy = (hd - hu) * 0.45;
      const p = idx * 4;
      nImg.data[p] = clamp(Math.round((dx * 0.5 + 0.5) * 255), 0, 255);
      nImg.data[p + 1] = clamp(Math.round((dy * 0.5 + 0.5) * 255), 0, 255);
      nImg.data[p + 2] = 250;
      nImg.data[p + 3] = 255;

      const rv = clamp(Math.round((0.58 + h[idx] * 0.14) * 255), 0, 255);
      rImg.data[p] = rv;
      rImg.data[p + 1] = rv;
      rImg.data[p + 2] = rv;
      rImg.data[p + 3] = 255;
    }
  }
  nctx.putImageData(nImg, 0, 0);
  rctx.putImageData(rImg, 0, 0);

  const normalMap = new THREE.CanvasTexture(nc);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(6, 6);
  normalMap.anisotropy = aniso;

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(6, 6);
  roughnessMap.anisotropy = aniso;

  return { normalMap, roughnessMap };
}

/**
 * Generates subtle cotton-chambray micro-weave albedo for the casual Indian shirt preset.
 */
function createChambrayShirtTexture(aniso: number): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#26303d';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(0, y, size, 1);
  }
  for (let x = 0; x < size; x += 2) {
    ctx.fillStyle = x % 4 === 0 ? 'rgba(255,255,255,0.026)' : 'rgba(0,0,0,0.042)';
    ctx.fillRect(x, 0, 1, size);
  }
  // Quiet tonal woven Indian cotton micro-check
  ctx.fillStyle = 'rgba(14, 18, 26, 0.22)';
  for (let i = 0; i < size; i += 28) {
    ctx.fillRect(i, 0, 2, size);
    ctx.fillRect(0, i, size, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.anisotropy = aniso;
  return tex;
}

/**
 * Scene-agnostic Reusable Three.js Biomechanical Character Controller.
 * Works directly with public/assets/characters/doc_human_master.glb AND any standard Mixamo-rigged .glb.
 */
export class HumanRigController {
  public readonly root: THREE.Group;
  private readonly modelRoot: THREE.Group;
  private readonly options: Required<HumanRigOptions>;

  private loaded = false;
  private bones = new Map<string, BoneEntry>();
  private meshesByName = new Map<string, THREE.Mesh>();
  private cardSocket: THREE.Group;

  // PBR materials & textures managed for clean disposal
  private materials: Record<string, THREE.MeshStandardMaterial> = {};
  private ownedTextures: THREE.Texture[] = [];

  // Wardrobe state
  private wardrobe: WardrobeConfig;

  // Action clip state
  private currentAction: ActionClipName = 'idle_guarded';
  private actionNormalizedTime = 0;
  private lastAtmState: AtmSequenceTargets | null = null;

  // External manual override targets (IK / look / hand poses)
  private handIk: Record<HandSide, HandIkTargetState> = {
    right: {
      active: false,
      worldPos: new THREE.Vector3(),
      targetQuat: null,
      elbowPolePos: null,
      weight: 0,
      forwardWorld: null,
      upWorld: null,
    },
    left: {
      active: false,
      worldPos: new THREE.Vector3(),
      targetQuat: null,
      elbowPolePos: null,
      weight: 0,
      forwardWorld: null,
      upWorld: null,
    },
  };

  private lookTarget = {
    active: false,
    worldPos: new THREE.Vector3(),
    weight: 0,
  };

  private handPoseOverride: Record<HandSide, { pose: HandPoseName; blend: number } | null> = {
    right: null,
    left: null,
  };

  // Cached limb bone lengths (measured dynamically from loaded skeleton so ANY Mixamo GLB works!)
  private armLengths: Record<HandSide, { upper: number; lower: number }> = {
    right: { upper: 0.274, lower: 0.242 },
    left: { upper: 0.274, lower: 0.242 },
  };

  constructor(options: HumanRigOptions = {}) {
    this.options = {
      modelUrl: options.modelUrl ?? '/assets/characters/doc_human_master.glb',
      heightMeters: options.heightMeters ?? 1.76,
      wardrobe: {
        top: options.wardrobe?.top ?? 'hoodie',
        cap: options.wardrobe?.cap ?? true,
        backpack: options.wardrobe?.backpack ?? true,
        gloves: options.wardrobe?.gloves ?? false,
      },
      maxAnisotropy: options.maxAnisotropy ?? 8,
    };
    this.wardrobe = {
      top: this.options.wardrobe.top ?? 'hoodie',
      cap: this.options.wardrobe.cap ?? true,
      backpack: this.options.wardrobe.backpack ?? true,
      gloves: this.options.wardrobe.gloves ?? false,
    };

    this.root = new THREE.Group();
    this.root.name = 'DocHumanRig_Root';

    this.modelRoot = new THREE.Group();
    this.modelRoot.name = 'DocHumanRig_Model';
    this.root.add(this.modelRoot);

    this.cardSocket = new THREE.Group();
    this.cardSocket.name = 'RightHand_CardPinchSocket';

    this.initMaterials();
  }

  private initMaterials(): void {
    const aniso = this.options.maxAnisotropy;
    const loader = new THREE.TextureLoader();

    const loadTex = (url: string, isColor: boolean, repX: number, repY: number): THREE.Texture => {
      const tex = loader.load(url);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repX, repY);
      tex.anisotropy = aniso;
      if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
      this.ownedTextures.push(tex);
      return tex;
    };

    const clay = createMatteClayMicroMaps(aniso);
    this.ownedTextures.push(clay.normalMap, clay.roughnessMap);

    const chambrayMap = createChambrayShirtTexture(aniso);
    this.ownedTextures.push(chambrayMap);

    // Bundled Poly Haven 1K PBR cloth & leather micro-maps
    const linenNor = loadTex('/assets/pbr/rough_linen_nor_gl.jpg', false, 6, 6);
    const linenRough = loadTex('/assets/pbr/rough_linen_rough.jpg', false, 6, 6);
    const linenAo = loadTex('/assets/pbr/rough_linen_ao.jpg', false, 6, 6);

    const denimNor = loadTex('/assets/pbr/denim_fabric_04_nor_gl.jpg', false, 5, 5);
    const denimRough = loadTex('/assets/pbr/denim_fabric_04_rough.jpg', false, 5, 5);
    const denimAo = loadTex('/assets/pbr/denim_fabric_04_ao.jpg', false, 5, 5);

    const leatherNor = loadTex('/assets/pbr/fabric_leather_02_nor_gl.jpg', false, 4, 4);
    const leatherRough = loadTex('/assets/pbr/fabric_leather_02_rough.jpg', false, 4, 4);

    // 1. Matte dark charcoal-graphite ceramic skin (#1a1f28, dead-matte so hands NEVER bloom white!)
    this.materials.skin = new THREE.MeshStandardMaterial({
      name: 'DocHuman_SkinCharcoal',
      color: new THREE.Color('#1a1f28'),
      roughness: 0.78,
      metalness: 0.02,
      normalMap: clay.normalMap,
      normalScale: new THREE.Vector2(0.16, 0.16),
      roughnessMap: clay.roughnessMap,
      envMapIntensity: 0.24,
    });

    // Optional dark nitrile/tactical matte gloves override
    this.materials.gloves = new THREE.MeshStandardMaterial({
      name: 'DocHuman_GlovesMatte',
      color: new THREE.Color('#101318'),
      roughness: 0.56,
      metalness: 0.06,
      normalMap: leatherNor,
      normalScale: new THREE.Vector2(0.28, 0.28),
      envMapIntensity: 0.35,
    });

    // 2. Heavyweight dark charcoal cotton-fleece hoodie
    this.materials.hoodie = new THREE.MeshStandardMaterial({
      name: 'DocHuman_HoodieCotton',
      color: new THREE.Color('#151a22'),
      roughness: 0.93,
      metalness: 0.01,
      normalMap: linenNor,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: linenRough,
      aoMap: linenAo,
      aoMapIntensity: 0.58,
      envMapIntensity: 0.18,
    });

    // 3. Casual untucked Indian cotton-chambray collared shirt
    this.materials.shirt = new THREE.MeshStandardMaterial({
      name: 'DocHuman_IndianShirtChambray',
      color: new THREE.Color('#d2dae6'),
      map: chambrayMap,
      roughness: 0.89,
      metalness: 0.01,
      normalMap: linenNor,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: linenRough,
      aoMap: linenAo,
      aoMapIntensity: 0.45,
      envMapIntensity: 0.22,
    });

    // 4. Dark indigo-charcoal denim trousers
    this.materials.trousers = new THREE.MeshStandardMaterial({
      name: 'DocHuman_DenimTrousers',
      color: new THREE.Color('#121822'),
      roughness: 0.90,
      metalness: 0.02,
      normalMap: denimNor,
      normalScale: new THREE.Vector2(0.62, 0.62),
      roughnessMap: denimRough,
      aoMap: denimAo,
      aoMapIntensity: 0.52,
      envMapIntensity: 0.18,
    });

    // 5. Low-top matte leather/rubber sneakers (zero metallic glare)
    this.materials.shoes = new THREE.MeshStandardMaterial({
      name: 'DocHuman_Sneakers',
      color: new THREE.Color('#12151b'),
      roughness: 0.80,
      metalness: 0.03,
      normalMap: leatherNor,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughnessMap: leatherRough,
      envMapIntensity: 0.20,
    });

    // 6. Structured cotton-twill baseball cap
    this.materials.cap = new THREE.MeshStandardMaterial({
      name: 'DocHuman_CapTwill',
      color: new THREE.Color('#12171f'),
      roughness: 0.94,
      metalness: 0.01,
      normalMap: denimNor,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: denimRough,
      envMapIntensity: 0.18,
    });

    // 7. Ballistic nylon commuter backpack & padded straps
    this.materials.backpack = new THREE.MeshStandardMaterial({
      name: 'DocHuman_BackpackNylon',
      color: new THREE.Color('#171d26'),
      roughness: 0.84,
      metalness: 0.05,
      normalMap: linenNor,
      normalScale: new THREE.Vector2(0.68, 0.68),
      roughnessMap: leatherRough,
      envMapIntensity: 0.24,
    });
  }

  /**
   * Loads the rigged GLB (default: /assets/characters/doc_human_master.glb, or ANY Mixamo .glb).
   * Auto-normalizes height to heightMeters, grounds soles at Y=0, indexes Mixamo bones,
   * overrides materials to Archival Forensic Noir, and mounts cardSocket on RightHand.
   */
  public async load(urlOverride?: string): Promise<THREE.Group> {
    const url = urlOverride ?? this.options.modelUrl;
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(url);

    // Clear any prior loaded model
    while (this.modelRoot.children.length > 0) {
      this.modelRoot.remove(this.modelRoot.children[0]);
    }
    this.bones.clear();
    this.meshesByName.clear();

    const sceneRoot = gltf.scene;
    sceneRoot.updateMatrixWorld(true);

    // Normalize standing height and ground soles flush at Y = 0.000m (works for ANY Mixamo GLB!)
    const box = new THREE.Box3().setFromObject(sceneRoot);
    const size = box.getSize(new THREE.Vector3());
    if (size.y > 0.2) {
      const scaleFactor = this.options.heightMeters / size.y;
      sceneRoot.scale.multiplyScalar(scaleFactor);
      sceneRoot.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(sceneRoot);
      sceneRoot.position.y -= scaledBox.min.y;
    }

    this.modelRoot.add(sceneRoot);
    sceneRoot.updateMatrixWorld(true);

    // Index normalized Mixamo bones & assign Archival Forensic Noir PBR materials
    sceneRoot.traverse((obj) => {
      const normName = normalizeMixamoBoneName(obj.name);
      if ((obj as THREE.Bone).isBone || (normName && !((obj as THREE.Mesh).isMesh))) {
        if (normName && !this.bones.has(normName)) {
          this.bones.set(normName, {
            bone: obj,
            restQuat: obj.quaternion.clone(),
            restPos: obj.position.clone(),
          });
        }
      }

      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false; // prevent skinned mesh frustum pop during macro shots
        this.meshesByName.set(mesh.name, mesh);

        // Auto-map materials cleanly whether loading doc_human_master.glb OR a raw third-party Mixamo GLB!
        const lower = mesh.name.toLowerCase();
        if (lower.includes('head') || lower.includes('body') || lower.includes('hand') || lower.includes('skin')) {
          mesh.material = this.materials.skin;
        } else if (lower.includes('hoodie') || lower.includes('jacket') || lower.includes('coat') || lower.includes('top')) {
          mesh.material = this.materials.hoodie;
        } else if (lower.includes('shirt')) {
          mesh.material = this.materials.shirt;
        } else if (lower.includes('trouser') || lower.includes('jean') || lower.includes('pant') || lower.includes('bottom')) {
          mesh.material = this.materials.trousers;
        } else if (lower.includes('shoe') || lower.includes('sneaker') || lower.includes('foot')) {
          mesh.material = this.materials.shoes;
        } else if (lower.includes('cap') || lower.includes('hat')) {
          mesh.material = this.materials.cap;
        } else if (lower.includes('backpack') || lower.includes('bag')) {
          mesh.material = this.materials.backpack;
        } else {
          // Generic fallback for any dropped-in Mixamo GLB mesh so it matches the documentary style
          mesh.material = this.materials.hoodie;
        }

        // Hide unwanted facial parts if someone drops in an unmodified ReadyPlayerMe GLB
        if (lower.includes('eye') || lower.includes('teeth') || lower.includes('beard')) {
          mesh.visible = false;
        }
      }
    });

    // Measure exact upper/lower arm bone lengths in world space (scales cleanly with any Mixamo rig)
    this.measureArmLengths('right');
    this.measureArmLengths('left');

    // Attach cardSocket directly to RightHand between thumb pad (top) and curled index/middle pads (underneath)
    const rightHand = this.bones.get('RightHand')?.bone;
    if (rightHand) {
      rightHand.add(this.cardSocket);
      // Seated cleanly between distal thumb pad and index/middle pads so card extends flat forward without palm clipping
      this.cardSocket.position.set(0.022, 0.088, 0.022);
      this.cardSocket.rotation.set(0.08, Math.PI * 0.47, -0.06);
    }

    this.applyWardrobeVisibility();
    this.loaded = true;
    this.update(0);
    return this.root;
  }

  private measureArmLengths(side: HandSide): void {
    const prefix = side === 'right' ? 'Right' : 'Left';
    const arm = this.bones.get(`${prefix}Arm`)?.bone;
    const fore = this.bones.get(`${prefix}ForeArm`)?.bone;
    const hand = this.bones.get(`${prefix}Hand`)?.bone;
    if (!arm || !fore || !hand) return;
    arm.getWorldPosition(_v0);
    fore.getWorldPosition(_v1);
    hand.getWorldPosition(_v2);
    const upper = _v0.distanceTo(_v1);
    const lower = _v1.distanceTo(_v2);
    if (upper > 0.05 && lower > 0.05) {
      this.armLengths[side] = { upper, lower };
    }
  }

  public isLoaded(): boolean {
    return this.loaded;
  }

  public getCardSocket(): THREE.Group {
    return this.cardSocket;
  }

  public getWardrobe(): WardrobeConfig {
    return { ...this.wardrobe };
  }

  public getAction(): ActionClipName {
    return this.currentAction;
  }

  public getLastAtmState(): AtmSequenceTargets | null {
    return this.lastAtmState;
  }

  public setWardrobe(opts: Partial<WardrobeConfig>): void {
    this.wardrobe = { ...this.wardrobe, ...opts };
    this.applyWardrobeVisibility();
  }

  private applyWardrobeVisibility(): void {
    const hoodie = this.meshesByName.get('outfit_hoodie_casual');
    const shirt = this.meshesByName.get('outfit_shirt_casual');
    const cap = this.meshesByName.get('acc_baseball_cap');
    const backpack = this.meshesByName.get('acc_backpack_fitted');
    const hands = this.meshesByName.get('body_hands_neck');

    if (hoodie) hoodie.visible = this.wardrobe.top === 'hoodie';
    if (shirt) shirt.visible = this.wardrobe.top === 'shirt';
    if (cap) cap.visible = this.wardrobe.cap;
    if (backpack) backpack.visible = this.wardrobe.backpack;
    if (hands) {
      hands.material = this.wardrobe.gloves ? this.materials.gloves : this.materials.skin;
    }
  }

  public setHandTarget(
    side: HandSide,
    worldPos: THREE.Vector3,
    targetQuat: THREE.Quaternion | null,
    elbowPolePos: THREE.Vector3 | null,
    weight = 1.0,
  ): void {
    const st = this.handIk[side];
    st.active = weight > 1e-4;
    st.worldPos.copy(worldPos);
    st.targetQuat = targetQuat ? targetQuat.clone() : null;
    st.elbowPolePos = elbowPolePos ? elbowPolePos.clone() : null;
    st.weight = clamp(weight, 0, 1);
    st.forwardWorld = null;
    st.upWorld = null;
  }

  public clearHandTarget(side: HandSide): void {
    const st = this.handIk[side];
    st.active = false;
    st.weight = 0;
    st.targetQuat = null;
    st.elbowPolePos = null;
    st.forwardWorld = null;
    st.upWorld = null;
  }

  public setLookTarget(worldPos: THREE.Vector3, weight = 1.0): void {
    this.lookTarget.active = weight > 1e-4;
    this.lookTarget.worldPos.copy(worldPos);
    this.lookTarget.weight = clamp(weight, 0, 1);
  }

  public clearLookTarget(): void {
    this.lookTarget.active = false;
    this.lookTarget.weight = 0;
  }

  public setHandPose(side: HandSide, poseName: HandPoseName, blend = 1.0): void {
    this.handPoseOverride[side] = { pose: poseName, blend: clamp(blend, 0, 1) };
  }

  public clearHandPose(side: HandSide): void {
    this.handPoseOverride[side] = null;
  }

  public setAction(actionName: ActionClipName, normalizedTime: number): void {
    this.currentAction = actionName;
    this.actionNormalizedTime = normalizedTime;
  }

  public getBoneWorldPosition(boneName: string, out: THREE.Vector3): boolean {
    const entry = this.bones.get(normalizeMixamoBoneName(boneName));
    if (!entry) return false;
    this.root.updateMatrixWorld(true);
    entry.bone.getWorldPosition(out);
    return true;
  }

  // ---------------- Core Biomechanical Pose Solver ----------------

  private resetAllBonesToBind(): void {
    this.bones.forEach((entry) => {
      entry.bone.quaternion.copy(entry.restQuat);
      entry.bone.position.copy(entry.restPos);
    });
  }

  private addLocalEuler(boneName: string, rx: number, ry: number, rz: number): void {
    const entry = this.bones.get(boneName);
    if (!entry) return;
    _e0.set(rx, ry, rz, 'XYZ');
    _q0.setFromEuler(_e0);
    entry.bone.quaternion.multiply(_q0);
  }

  private localToWorld(local: Vec3Tuple, out: THREE.Vector3): THREE.Vector3 {
    out.set(local.x, local.y, local.z);
    return this.root.localToWorld(out);
  }

  private worldToLocal(world: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    out.copy(world);
    return this.root.worldToLocal(out);
  }

  /**
   * Aligns a bone's world-space child vector (from bone origin to child origin) onto targetDirWorld.
   * Works cleanly on ANY Mixamo / RPM skeleton regardless of rest bone roll!
   */
  private aimBoneToward(
    boneName: string,
    childBoneName: string,
    targetWorldPos: THREE.Vector3,
    weight = 1.0,
  ): void {
    const entry = this.bones.get(boneName);
    const child = this.bones.get(childBoneName);
    if (!entry || !child || weight <= 1e-4) return;

    this.root.updateMatrixWorld(true);
    entry.bone.getWorldPosition(_v0);
    child.bone.getWorldPosition(_v1);

    const curDir = _v2.subVectors(_v1, _v0);
    const tgtDir = _v3.subVectors(targetWorldPos, _v0);
    if (curDir.lengthSq() < 1e-8 || tgtDir.lengthSq() < 1e-8) return;
    curDir.normalize();
    tgtDir.normalize();

    _q0.setFromUnitVectors(curDir, tgtDir);
    if (weight < 0.999) {
      _q1.identity().slerp(_q0, weight);
      _q0.copy(_q1);
    }

    entry.bone.getWorldQuaternion(_q1);
    const desiredWorldQ = _q2.copy(_q0).multiply(_q1);

    if (entry.bone.parent) {
      entry.bone.parent.getWorldQuaternion(_q3).invert();
      entry.bone.quaternion.copy(_q3).multiply(desiredWorldQ);
    } else {
      entry.bone.quaternion.copy(desiredWorldQ);
    }
  }

  /**
   * Applies full analytic 2-bone IK + wrist orientation for right or left arm.
   */
  private solveAndApplyArmIk(
    side: HandSide,
    targetWorld: THREE.Vector3,
    poleWorld: THREE.Vector3,
    weight: number,
    targetQuat: THREE.Quaternion | null,
    forwardWorld: THREE.Vector3 | null,
    upWorld: THREE.Vector3 | null,
  ): void {
    const prefix = side === 'right' ? 'Right' : 'Left';
    const armEntry = this.bones.get(`${prefix}Arm`);
    const foreEntry = this.bones.get(`${prefix}ForeArm`);
    const handEntry = this.bones.get(`${prefix}Hand`);
    if (!armEntry || !foreEntry || !handEntry || weight <= 1e-4) return;

    this.root.updateMatrixWorld(true);
    armEntry.bone.getWorldPosition(_v0);
    const { upper, lower } = this.armLengths[side];

    const sol = solveAnalyticTwoBoneIk(
      { x: _v0.x, y: _v0.y, z: _v0.z },
      { x: targetWorld.x, y: targetWorld.y, z: targetWorld.z },
      upper,
      lower,
      { x: poleWorld.x, y: poleWorld.y, z: poleWorld.z },
    );

    const elbowWorld = _v4.set(sol.elbow.x, sol.elbow.y, sol.elbow.z);
    const wristWorld = _v5.set(sol.wrist.x, sol.wrist.y, sol.wrist.z);

    // 1. Aim upper arm at solved elbow
    this.aimBoneToward(`${prefix}Arm`, `${prefix}ForeArm`, elbowWorld, weight);

    // Gently align humeral roll ONLY when elbow is meaningfully bent (>22 deg) so hanging sleeves stay 100% kink-free
    this.root.updateMatrixWorld(true);
    armEntry.bone.getWorldPosition(_v0);
    const boneAxis = _v1.subVectors(elbowWorld, _v0).normalize();
    const toWrist = _v2.subVectors(wristWorld, elbowWorld).normalize();
    const bendSin = Math.sqrt(Math.max(0, 1 - clamp(boneAxis.dot(toWrist), -1, 1) ** 2));
    const bendWeight = clamp((bendSin - 0.38) / 0.45, 0, 1);
    const desiredBend = _v3.copy(toWrist).addScaledVector(boneAxis, -toWrist.dot(boneAxis));
    if (bendWeight > 0.02 && desiredBend.lengthSq() > 1e-4) {
      desiredBend.normalize();
      armEntry.bone.getWorldQuaternion(_q1);
      const curBend = _v6.set(side === 'right' ? 1 : -1, 0, 0).applyQuaternion(_q1);
      curBend.addScaledVector(boneAxis, -curBend.dot(boneAxis));
      if (curBend.lengthSq() > 1e-4) {
        curBend.normalize();
        const cosA = clamp(curBend.dot(desiredBend), -1, 1);
        const crossSign = _v0.crossVectors(curBend, desiredBend).dot(boneAxis);
        const twistAngle = clamp(Math.atan2(crossSign, cosA), -0.65, 0.65) * 0.5 * bendWeight * weight;
        _q0.setFromAxisAngle(boneAxis, twistAngle);
        const alignedWorldQ = _q2.copy(_q0).multiply(_q1);
        if (armEntry.bone.parent) {
          armEntry.bone.parent.getWorldQuaternion(_q3).invert();
          armEntry.bone.quaternion.copy(_q3).multiply(alignedWorldQ);
        }
      }
    }

    // 2. Aim forearm at solved wrist
    this.aimBoneToward(`${prefix}ForeArm`, `${prefix}Hand`, wristWorld, weight);

    // 3. Orient wrist cleanly toward explicit quaternion OR anatomical forward/up basis
    if (targetQuat && handEntry.bone.parent) {
      this.root.updateMatrixWorld(true);
      handEntry.bone.parent.getWorldQuaternion(_q3).invert();
      _q2.copy(_q3).multiply(targetQuat);
      handEntry.bone.quaternion.slerp(_q2, weight);
    } else if (forwardWorld && upWorld && handEntry.bone.parent) {
      this.root.updateMatrixWorld(true);
      // In RPM/Mixamo hand space: +Y = fingertips (forward), +Z = palm inward, +X = radial (thumb)
      const yAxis = _v1.copy(forwardWorld).normalize();
      const upRef = _v2.copy(upWorld).normalize();
      // Right hand thumb points roughly up/inward; left hand mirrored
      const zAxis = _v3.crossVectors(upRef, yAxis).normalize();
      if (side === 'left') zAxis.negate();
      const xAxis = _v6.crossVectors(yAxis, zAxis).normalize();
      _m0.makeBasis(xAxis, yAxis, zAxis);
      _q1.setFromRotationMatrix(_m0);
      handEntry.bone.parent.getWorldQuaternion(_q3).invert();
      _q2.copy(_q3).multiply(_q1);
      handEntry.bone.quaternion.slerp(_q2, weight * 0.92);
    }
  }

  /**
   * Applies anatomical 3-phalanx finger curls & opposable thumb angles for a hand.
   */
  private applyHandPose(side: HandSide, spec: HandPoseSpec): void {
    const prefix = side === 'right' ? 'RightHand' : 'LeftHand';
    const sideSign = side === 'right' ? 1 : -1;

    // Opposable thumb (Thumb1..Thumb3)
    this.addLocalEuler(
      `${prefix}Thumb1`,
      spec.thumb.flex1X,
      spec.thumb.roll1Y * sideSign,
      spec.thumb.abductZ * sideSign,
    );
    this.addLocalEuler(`${prefix}Thumb2`, spec.thumb.flex2X, 0, 0);
    this.addLocalEuler(`${prefix}Thumb3`, spec.thumb.flex3X, 0, 0);

    const applyFinger = (name: string, f: FingerCurlSpec) => {
      this.addLocalEuler(`${prefix}${name}1`, f.curl1, 0, f.splayZ * sideSign);
      this.addLocalEuler(`${prefix}${name}2`, f.curl2, 0, 0);
      this.addLocalEuler(`${prefix}${name}3`, f.curl3, 0, 0);
    };
    applyFinger('Index', spec.index);
    applyFinger('Middle', spec.middle);
    applyFinger('Ring', spec.ring);
    applyFinger('Pinky', spec.pinky);
  }

  /**
   * Main deterministic frame update.
   * Call with `timeSec = frame / 24` for frame-exact offline/QA rendering or elapsed seconds in realtime.
   */
  public update(timeSec: number): void {
    if (!this.loaded) return;

    this.resetAllBonesToBind();
    this.root.updateMatrixWorld(true);

    // 1. Always-on deterministic ambient life (breathing, subtle shoulder rise, ±4mm hip sway, head drift)
    const ambient = computeAmbientLifeOffsets(timeSec);

    // Base natural relaxed standing S-curve (never robotic T-pose or frozen straight plank!)
    const hipsEntry = this.bones.get('Hips');
    let hipPosOffsetX = ambient.hipSwayX;
    let hipPosOffsetY = ambient.hipBounceY;
    let hipYaw = 0;
    let hipRoll = ambient.hipSwayX * 3.5;

    let spinePitch = 0.035;
    let spine1Pitch = 0.025;
    let spine2Pitch = 0.03 + ambient.chestPitchRad;
    let spine1Yaw = 0;
    let spine2Yaw = 0;
    let spine2Roll = 0;

    let leftClavLift = ambient.shoulderRiseRad;
    let rightClavLift = ambient.shoulderRiseRad;
    let leftClavProtract = 0.02;
    let rightClavProtract = 0.02;

    // Action-driven targets
    let activeRightIk = false;
    const rightIkWorld = new THREE.Vector3();
    const rightPoleWorld = new THREE.Vector3();
    let rightIkWeight = 0;
    let rightForwardWorld: THREE.Vector3 | null = null;
    let rightUpWorld: THREE.Vector3 | null = null;

    let activeLeftIk = false;
    const leftIkWorld = new THREE.Vector3();
    const leftPoleWorld = new THREE.Vector3();
    let leftIkWeight = 0;

    let rightHandSpec: HandPoseSpec = HAND_POSE_LIBRARY.relaxed;
    let leftHandSpec: HandPoseSpec = HAND_POSE_LIBRARY.relaxed;

    let activeLookLocal: Vec3Tuple = {
      x: Math.sin(timeSec * 0.45) * 0.25,
      y: 1.54,
      z: 1.4,
    };
    let activeLookWeight = 0.55;
    this.lastAtmState = null;

    // 2. Evaluate active reusable action clip
    if (this.currentAction === 'idle_guarded') {
      // Natural guarded human stance: subtle staggered foot weight, slight forward hunch, slow cautious glances
      const u = ((this.actionNormalizedTime % 1) + 1) % 1;
      const glanceWave = Math.sin(u * Math.PI * 2);
      const sharpCheck = Math.pow(Math.max(0, Math.sin(u * Math.PI * 2 - 0.6)), 3);

      spinePitch += 0.04;
      spine2Pitch += 0.05;
      spine2Yaw += glanceWave * 0.045;
      leftClavLift += 0.04;
      rightClavLift += 0.04;

      // Subtle grounded weight bias onto left leg with tiny knee softness (never locked straight!)
      this.addLocalEuler('LeftUpLeg', -0.04, 0.05, 0.02);
      this.addLocalEuler('LeftLeg', -0.07, 0, 0);
      this.addLocalEuler('LeftFoot', 0.03, 0, 0);
      this.addLocalEuler('RightUpLeg', 0.05, -0.08, -0.02);
      this.addLocalEuler('RightLeg', -0.10, 0, 0);
      this.addLocalEuler('RightFoot', 0.04, 0, 0);

      // Relaxed poised arms at sides with natural elbow bend (never rigid A-pose)
      activeRightIk = true;
      rightIkWeight = 0.78;
      this.localToWorld(
        { x: -0.25, y: 0.90 + ambient.breathCycle * 0.008, z: 0.11 + Math.sin(timeSec * 0.7) * 0.01 },
        rightIkWorld,
      );
      this.localToWorld({ x: -0.44, y: 1.06, z: -0.16 }, rightPoleWorld);

      activeLeftIk = true;
      leftIkWeight = 0.78;
      this.localToWorld(
        { x: 0.25, y: 0.89 + ambient.breathCycle * 0.008, z: 0.09 - Math.sin(timeSec * 0.7) * 0.01 },
        leftIkWorld,
      );
      this.localToWorld({ x: 0.44, y: 1.06, z: -0.16 }, leftPoleWorld);

      // Cautious glancing left & right under cap brim
      activeLookLocal = {
        x: glanceWave * 0.38 - sharpCheck * 0.42,
        y: 1.56 - sharpCheck * 0.06,
        z: 1.15 - sharpCheck * 0.55,
      };
      activeLookWeight = 0.88;
    } else if (this.currentAction === 'atm_sequence') {
      const atm = evaluateAtmSequence(this.actionNormalizedTime);
      this.lastAtmState = atm;

      // Grounded athletic ATM stance (slight knee softness + forward weight transfer)
      hipPosOffsetY -= 0.012;
      this.addLocalEuler('LeftUpLeg', -0.06, 0.06, 0.02);
      this.addLocalEuler('LeftLeg', -0.11, 0, 0);
      this.addLocalEuler('LeftFoot', 0.05, 0, 0);
      this.addLocalEuler('RightUpLeg', 0.03, -0.07, -0.02);
      this.addLocalEuler('RightLeg', -0.09, 0, 0);
      this.addLocalEuler('RightFoot', 0.05, 0, 0);

      spinePitch += atm.torsoLeanPitchRad * 0.35;
      spine1Pitch += atm.torsoLeanPitchRad * 0.35;
      spine2Pitch += atm.torsoLeanPitchRad * 0.30;
      spine1Yaw += atm.torsoTwistYawRad * 0.4;
      spine2Yaw += atm.torsoTwistYawRad * 0.6;
      leftClavLift += atm.shoulderHunch * 0.06;
      rightClavLift += atm.shoulderHunch * 0.06;

      // Right hand ATM precision target
      activeRightIk = true;
      rightIkWeight = atm.rightHandWeight;
      this.localToWorld(atm.rightHandLocal, rightIkWorld);
      this.localToWorld({ x: -0.46, y: 1.02, z: -0.14 }, rightPoleWorld);

      // Transform desired hand forward/up directions into world space
      const worldQ = this.root.getWorldQuaternion(_q0);
      rightForwardWorld = new THREE.Vector3(
        atm.rightHandForwardLocal.x,
        atm.rightHandForwardLocal.y,
        atm.rightHandForwardLocal.z,
      ).applyQuaternion(worldQ);
      rightUpWorld = new THREE.Vector3(
        atm.rightHandUpLocal.x,
        atm.rightHandUpLocal.y,
        atm.rightHandUpLocal.z,
      ).applyQuaternion(worldQ);

      // Left hand counter-balance
      activeLeftIk = true;
      leftIkWeight = atm.leftHandWeight;
      this.localToWorld(atm.leftHandLocal, leftIkWorld);
      this.localToWorld({ x: 0.45, y: 1.04, z: -0.12 }, leftPoleWorld);

      rightHandSpec = HAND_POSE_LIBRARY[atm.rightHandPose];
      leftHandSpec = HAND_POSE_LIBRARY[atm.leftHandPose];
      activeLookLocal = atm.lookTargetLocal;
      activeLookWeight = atm.lookWeight;
    } else if (this.currentAction === 'walk_stealth') {
      const walk = evaluateWalkStealth(this.actionNormalizedTime);
      hipPosOffsetY += walk.hipYOffset;
      hipPosOffsetX += walk.hipXOffset;
      hipYaw += walk.hipYawRad;
      hipRoll += walk.hipRollRad;
      spine2Yaw += walk.spine2YawRad;
      spine2Pitch += walk.spine2PitchRad;

      // Full-body grounded gait (RPM UpLeg: +rx swings thigh forward; Leg: -rx bends knee backward; Foot: -rx plantarflexes)
      this.addLocalEuler('LeftUpLeg', -walk.leftUpLegPitch, 0, 0);
      this.addLocalEuler('LeftLeg', -walk.leftLegPitch, 0, 0);
      this.addLocalEuler('LeftFoot', -walk.leftFootPitch, 0, 0);
      this.addLocalEuler('LeftToeBase', -walk.leftToePitch, 0, 0);

      this.addLocalEuler('RightUpLeg', -walk.rightUpLegPitch, 0, 0);
      this.addLocalEuler('RightLeg', -walk.rightLegPitch, 0, 0);
      this.addLocalEuler('RightFoot', -walk.rightFootPitch, 0, 0);
      this.addLocalEuler('RightToeBase', -walk.rightToePitch, 0, 0);

      // Opposite-phase arm swing via IK targets in front/behind hip so elbows stay anatomically natural!
      activeLeftIk = true;
      leftIkWeight = 0.85;
      this.localToWorld(
        {
          x: 0.25,
          y: 0.89 + Math.abs(walk.leftArmPitch) * 0.10,
          z: 0.06 + walk.leftArmPitch * 0.48,
        },
        leftIkWorld,
      );
      this.localToWorld({ x: 0.44, y: 1.06, z: -0.22 }, leftPoleWorld);

      activeRightIk = true;
      rightIkWeight = 0.85;
      this.localToWorld(
        {
          x: -0.25,
          y: 0.89 + Math.abs(walk.rightArmPitch) * 0.10,
          z: 0.06 + walk.rightArmPitch * 0.48,
        },
        rightIkWorld,
      );
      this.localToWorld({ x: -0.44, y: 1.06, z: -0.22 }, rightPoleWorld);

      // Subtle stealthy scanning ahead
      const scan = Math.sin(this.actionNormalizedTime * Math.PI * 2) * 0.22;
      activeLookLocal = { x: scan, y: 1.54, z: 1.65 };
      activeLookWeight = 0.82;
    }

    // 3. Apply explicit external IK overrides (from setHandTarget) if active
    if (this.handIk.right.active) {
      activeRightIk = true;
      rightIkWorld.copy(this.handIk.right.worldPos);
      rightIkWeight = this.handIk.right.weight;
      if (this.handIk.right.elbowPolePos) rightPoleWorld.copy(this.handIk.right.elbowPolePos);
      if (this.handIk.right.forwardWorld) rightForwardWorld = this.handIk.right.forwardWorld;
      if (this.handIk.right.upWorld) rightUpWorld = this.handIk.right.upWorld;
    }
    if (this.handIk.left.active) {
      activeLeftIk = true;
      leftIkWorld.copy(this.handIk.left.worldPos);
      leftIkWeight = this.handIk.left.weight;
      if (this.handIk.left.elbowPolePos) leftPoleWorld.copy(this.handIk.left.elbowPolePos);
    }

    // 4. Compute automatic 15-25% Clavicle + Spine follow-through from reaching hands
    if (activeRightIk && rightIkWeight > 0.05) {
      const targetLocal = this.worldToLocal(rightIkWorld, _v0);
      const coupling = computeClavicleAndSpineCoupling(
        'right',
        { x: targetLocal.x, y: targetLocal.y, z: targetLocal.z },
        { x: -0.17, y: 1.40, z: 0.0 },
        rightIkWeight,
      );
      rightClavLift += coupling.clavicleElevationRad;
      rightClavProtract += coupling.clavicleProtractionRad;
      spine1Yaw += coupling.spine1YawRad;
      spine2Yaw += coupling.spine2YawRad;
      spine1Pitch += coupling.spine1PitchRad;
      spine2Pitch += coupling.spine2PitchRad;
      spine2Roll += coupling.spine2RollRad;
    }
    if (activeLeftIk && leftIkWeight > 0.05) {
      const targetLocal = this.worldToLocal(leftIkWorld, _v0);
      const coupling = computeClavicleAndSpineCoupling(
        'left',
        { x: targetLocal.x, y: targetLocal.y, z: targetLocal.z },
        { x: 0.17, y: 1.40, z: 0.0 },
        leftIkWeight * 0.45,
      );
      leftClavLift += coupling.clavicleElevationRad;
      leftClavProtract += coupling.clavicleProtractionRad;
    }

    // 5. Commit Hips, Spine, Clavicles BEFORE solving Arm IK so shoulders physically lead the reach!
    if (hipsEntry) {
      hipsEntry.bone.position.set(
        hipsEntry.restPos.x + hipPosOffsetX,
        hipsEntry.restPos.y + hipPosOffsetY,
        hipsEntry.restPos.z,
      );
      this.addLocalEuler('Hips', 0, hipYaw, hipRoll);
    }
    this.addLocalEuler('Spine', spinePitch, 0, 0);
    this.addLocalEuler('Spine1', spine1Pitch, spine1Yaw, 0);
    this.addLocalEuler('Spine2', spine2Pitch, spine2Yaw, spine2Roll);

    // Verified RPM/Mixamo clavicle axes: -rx lifts shoulder up; -rz protracts Right, +rz protracts Left
    this.addLocalEuler('RightShoulder', -rightClavLift, 0, -rightClavProtract);
    this.addLocalEuler('LeftShoulder', -leftClavLift, 0, leftClavProtract);

    // 6. Natural Head Aim split 40% Neck / 60% Head (+ deterministic micro-drift)
    if (this.lookTarget.active) {
      const l = this.worldToLocal(this.lookTarget.worldPos, _v0);
      activeLookLocal = { x: l.x, y: l.y, z: l.z };
      activeLookWeight = this.lookTarget.weight;
    }
    const headSplit = computeHeadAimSplit(
      activeLookLocal,
      { x: 0, y: 1.61, z: 0.02 },
      activeLookWeight,
    );
    // Compensate slightly for Spine2 yaw/pitch so head stays locked smoothly on gaze target
    const netYawFactor = 1.0;
    this.addLocalEuler(
      'Neck',
      headSplit.neckPitchRad + ambient.headDriftPitchRad * 0.4,
      (headSplit.neckYawRad - spine2Yaw * 0.35) * netYawFactor + ambient.headDriftYawRad * 0.4,
      0,
    );
    this.addLocalEuler(
      'Head',
      headSplit.headPitchRad + ambient.headDriftPitchRad * 0.6,
      (headSplit.headYawRad - spine2Yaw * 0.35) * netYawFactor + ambient.headDriftYawRad * 0.6,
      0,
    );

    // 7. Solve & Apply 2-Bone Analytic Arm IK
    if (activeRightIk) {
      this.solveAndApplyArmIk(
        'right',
        rightIkWorld,
        rightPoleWorld,
        rightIkWeight,
        this.handIk.right.active ? this.handIk.right.targetQuat : null,
        rightForwardWorld,
        rightUpWorld,
      );
    }
    if (activeLeftIk) {
      this.solveAndApplyArmIk(
        'left',
        leftIkWorld,
        leftPoleWorld,
        leftIkWeight,
        this.handIk.left.active ? this.handIk.left.targetQuat : null,
        null,
        null,
      );
    }

    // 8. Apply 15-bone 3-phalanx anatomical hand poses (with optional manual override slerp)
    if (this.handPoseOverride.right) {
      rightHandSpec = blendHandPoses(
        HAND_POSE_LIBRARY.relaxed,
        HAND_POSE_LIBRARY[this.handPoseOverride.right.pose],
        this.handPoseOverride.right.blend,
      );
    }
    if (this.handPoseOverride.left) {
      leftHandSpec = blendHandPoses(
        HAND_POSE_LIBRARY.relaxed,
        HAND_POSE_LIBRARY[this.handPoseOverride.left.pose],
        this.handPoseOverride.left.blend,
      );
    }
    this.applyHandPose('right', rightHandSpec);
    this.applyHandPose('left', leftHandSpec);

    this.root.updateMatrixWorld(true);
  }

  public dispose(): void {
    this.modelRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry?.dispose();
      }
    });
    Object.values(this.materials).forEach((m) => m.dispose());
    this.ownedTextures.forEach((t) => t.dispose());
    this.ownedTextures = [];
  }
}

export { ATM_CALIBRATION_LOCAL };
