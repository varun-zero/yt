import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ATM_CALIBRATION_LOCAL,
  HumanRigController,
  type WardrobeConfig,
} from '../../characters/HumanRigController';
import type { ActionClipName } from '../../characters/humanBiomechanics';

export type CharLabCameraId =
  | 'Turnaround_34'
  | 'Side_Profile'
  | 'Hand_Macro'
  | 'Action_Wide';

export const CHAR_LAB_CAMERAS: readonly CharLabCameraId[] = [
  'Turnaround_34',
  'Side_Profile',
  'Hand_Macro',
  'Action_Wide',
] as const;

export interface CharLabSnapshotState {
  ready: boolean;
  camera: CharLabCameraId;
  action: ActionClipName;
  frame: number;
  totalFrames: number;
  playing: boolean;
  showProps: boolean;
  wardrobe: WardrobeConfig;
}

export interface CharLabEngineCallbacks {
  onStateChange?: (state: CharLabSnapshotState) => void;
}

const FPS = 24;
const ACTION_FRAMES: Record<ActionClipName, number> = {
  idle_guarded: 240,
  atm_sequence: 240,
  walk_stealth: 48, // 2-second seamless loop @ 24fps
};

const _vHand = new THREE.Vector3();
const _vLook = new THREE.Vector3();
const _vCamGoal = new THREE.Vector3();

function detectSoftwareWebGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Generates the subtle forensic metric height calibration chart backdrop (0.0m - 2.0m).
 * Clean studio drafting hairlines on matte dark slate — zero neon glow.
 */
function createHeightCalibrationTexture(aniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Matte obsidian-slate gradient backdrop
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#0a0d12');
  grad.addColorStop(0.55, '#10141c');
  grad.addColorStop(1, '#090c10');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Height range covered by backdrop plane: Y = 0.00m (bottom) to Y = 2.20m (top)
  const maxMeters = 2.2;
  const yForMeters = (m: number) => h - (m / maxMeters) * h;

  // Vertical center reference line
  ctx.strokeStyle = 'rgba(180, 196, 220, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, 0);
  ctx.lineTo(w * 0.5, h);
  ctx.stroke();

  // Horizontal metric calibration hairlines every 10cm, emphasized every 50cm + 1.76m stature line
  ctx.font = '500 18px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textBaseline = 'middle';

  for (let cm = 0; cm <= 200; cm += 10) {
    const m = cm / 100;
    const y = yForMeters(m);
    const isMajor = cm % 50 === 0;

    ctx.strokeStyle = isMajor ? 'rgba(190, 206, 228, 0.24)' : 'rgba(170, 188, 212, 0.08)';
    ctx.lineWidth = isMajor ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.14, y);
    ctx.lineTo(w * 0.86, y);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = 'rgba(195, 210, 230, 0.45)';
      ctx.textAlign = 'left';
      ctx.fillText(`${m.toFixed(1)}m`, w * 0.145, y - 12);
      ctx.textAlign = 'right';
      ctx.fillText(`${cm}cm`, w * 0.855, y - 12);
    }
  }

  // Subtle 1.76m stature reference line (warm brass forensic hairline)
  const y176 = yForMeters(1.76);
  ctx.strokeStyle = 'rgba(204, 158, 92, 0.34)';
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(w * 0.20, y176);
  ctx.lineTo(w * 0.80, y176);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(204, 158, 92, 0.62)';
  ctx.textAlign = 'right';
  ctx.fillText('1.76m REF', w * 0.795, y176 - 11);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  return tex;
}

/**
 * Generates soft radial contact shadow disc for floor grounding at Y = 0.000m.
 */
function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.82)');
  g.addColorStop(0.45, 'rgba(0, 0, 0, 0.48)');
  g.addColorStop(0.8, 'rgba(0, 0, 0, 0.14)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates crisp embossed obsidian-and-vermilion debit card face texture (ISO-7810 proportion).
 */
function createDebitCardTexture(aniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#12151c';
  ctx.fillRect(0, 0, 512, 320);

  // Subtle vermilion forensic accent stripe along top edge (matches Scene 01/02 card language)
  ctx.fillStyle = '#b93624';
  ctx.fillRect(0, 0, 512, 22);

  // Brushed gold EMV chip
  ctx.fillStyle = '#c9a65d';
  ctx.fillRect(58, 108, 72, 54);
  ctx.strokeStyle = '#6f582a';
  ctx.lineWidth = 2;
  ctx.strokeRect(58, 108, 72, 54);
  ctx.beginPath();
  ctx.moveTo(82, 108); ctx.lineTo(82, 162);
  ctx.moveTo(106, 108); ctx.lineTo(106, 162);
  ctx.moveTo(58, 135); ctx.lineTo(130, 135);
  ctx.stroke();

  // Embossed silver card digits
  ctx.fillStyle = 'rgba(218, 224, 232, 0.72)';
  ctx.font = '600 24px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('4591  8802  ••••  1944', 58, 224);
  ctx.fillStyle = 'rgba(175, 185, 198, 0.55)';
  ctx.font = '500 14px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('VALID THRU 08/21', 58, 266);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  return tex;
}

export class CharLabEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: CharLabEngineCallbacks;
  private readonly isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private rig: HumanRigController;

  // Calibration & prop groups
  private ghostAtmGroup: THREE.Group;
  private cardMesh: THREE.Mesh;
  private cardSlotMount: THREE.Group;
  private pinKeyMeshes: THREE.Mesh[] = [];
  private pinKeyMatIdle: THREE.MeshStandardMaterial;
  private pinKeyMatActive: THREE.MeshStandardMaterial;

  // Owned resources for disposal
  private ownedDisposables: Array<{ dispose: () => void }> = [];

  // Playback & deterministic frame state
  private ready = false;
  private disposed = false;
  private activeCamera: CharLabCameraId = 'Turnaround_34';
  private activeAction: ActionClipName = 'idle_guarded';
  private frameFloat = 0;
  private playing = true;
  private showProps = false;
  private userOrbitOverride = false;

  // Loop management
  private loopId = 0;
  private lastTickMs = 0;
  private renderBusy = false;
  private renderDirty = false;
  private lastNotifyMs = 0;

  constructor(container: HTMLElement, callbacks: CharLabEngineCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGl();

    // Renderer configured for clean AgX/ACES studio look-dev with zero heavy noise
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.AgXToneMapping ?? THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || 1280, container.clientHeight || 720);
    container.appendChild(this.renderer.domElement);

    // Scene & Studio Environment (Archival Forensic Noir contrast)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#06080c');
    this.scene.fog = new THREE.Fog('#06080c', 6.0, 14.0);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.scene.environmentIntensity = 0.28;
    this.ownedDisposables.push(envTex);
    pmrem.dispose();

    // Camera & OrbitControls
    const aspect = (container.clientWidth || 1280) / Math.max(1, container.clientHeight || 720);
    this.camera = new THREE.PerspectiveCamera(36, aspect, 0.04, 40);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.25;
    this.controls.maxDistance = 6.0;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.addEventListener('start', () => {
      this.userOrbitOverride = true;
    });
    this.controls.addEventListener('change', () => {
      if (!this.playing) this.requestRender();
    });

    // Build Studio Lighting, Honed-Slate Floor, Calibration Backdrop, Ghost ATM Rig
    this.buildStudioLighting();
    this.buildStudioEnvironment();

    this.pinKeyMatIdle = new THREE.MeshStandardMaterial({
      color: '#4e5b6e',
      roughness: 0.45,
      metalness: 0.65,
      transparent: true,
      opacity: 0.65,
    });
    this.pinKeyMatActive = new THREE.MeshStandardMaterial({
      color: '#d97745',
      emissive: '#a84220',
      emissiveIntensity: 0.9,
      roughness: 0.35,
      metalness: 0.3,
    });
    this.ownedDisposables.push(this.pinKeyMatIdle, this.pinKeyMatActive);

    const { group, slotMount, cardMesh } = this.buildGhostAtmCalibrationProps();
    this.ghostAtmGroup = group;
    this.cardSlotMount = slotMount;
    this.cardMesh = cardMesh;
    this.ghostAtmGroup.visible = this.showProps;
    this.scene.add(this.ghostAtmGroup);

    // Initialize Reusable Biomechanical HumanRigController
    const aniso = this.renderer.capabilities.getMaxAnisotropy();
    this.rig = new HumanRigController({
      modelUrl: '/assets/characters/doc_human_master.glb',
      heightMeters: 1.76,
      wardrobe: { top: 'hoodie', cap: true, backpack: true, gloves: false },
      maxAnisotropy: aniso,
    });
    this.scene.add(this.rig.root);

    this.applyCameraPreset('Turnaround_34', true);
    window.addEventListener('resize', this.handleResize);

    // Expose deterministic QA & inspection API on window.__DOC_ENGINE__
    this.exposeGlobalApi();

    // Load character asset asynchronously
    this.rig
      .load()
      .then(() => {
        if (this.disposed) return;
        this.rig.getCardSocket().add(this.cardMesh);
        this.ready = true;
        this.applyFramePose(this.frameFloat);
        this.applyCameraPreset(this.activeCamera, true);
        if (!this.isSoftwareGl) {
          this.renderer.compile(this.scene, this.camera);
        }
        this.notifyState(true);
        this.startLoop();
      })
      .catch((err) => {
        console.error('[CharLabEngine] Failed to load doc_human_master.glb:', err);
      });
  }

  private buildStudioLighting(): void {
    // Restrained cool-slate hemisphere fill so dark fabrics keep sculpted depth (never washed-out mid-grey)
    const hemi = new THREE.HemisphereLight('#7a95ba', '#101318', 0.36);
    this.scene.add(hemi);

    // 1. Soft 4300K overhead-front-left studio key light (sculpts cloth folds & knuckles)
    const keyLight = new THREE.DirectionalLight('#ffecd1', 2.35);
    keyLight.position.set(1.55, 3.0, 2.25);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 9.0;
    keyLight.shadow.camera.left = -1.6;
    keyLight.shadow.camera.right = 1.6;
    keyLight.shadow.camera.top = 2.4;
    keyLight.shadow.camera.bottom = -0.4;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    // 2. Razor-sharp 6500K cool back-right rim light (carves cap brim, jawline, shoulders, backpack & fingers)
    const rimRight = new THREE.DirectionalLight('#c4deff', 4.4);
    rimRight.position.set(-2.15, 2.20, -1.60);
    this.scene.add(rimRight);

    // 3. Subtle back-left edge kick for clean turnaround separation
    const rimLeft = new THREE.DirectionalLight('#93b8e6', 1.75);
    rimLeft.position.set(1.95, 1.85, -1.75);
    this.scene.add(rimLeft);

    // 4. Low gentle front-right fill bounce (illuminates palm & card face without washing out contrast)
    const bounceFill = new THREE.DirectionalLight('#cfd8e8', 0.55);
    bounceFill.position.set(-1.1, 1.05, 1.9);
    this.scene.add(bounceFill);
  }

  private buildStudioEnvironment(): void {
    const aniso = this.renderer.capabilities.getMaxAnisotropy();
    const loader = new THREE.TextureLoader();

    const loadFloorTex = (url: string, isColor: boolean) => {
      const tex = loader.load(url);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(6, 6);
      tex.anisotropy = aniso;
      if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
      this.ownedDisposables.push(tex);
      return tex;
    };

    // Dark obsidian honed-slate studio floor at Y = 0.000m
    const floorGeo = new THREE.CircleGeometry(6.5, 64);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#0c0f15',
      roughness: 0.78,
      metalness: 0.06,
      normalMap: loadFloorTex('/assets/pbr/granite_tile_03_nor_gl.jpg', false),
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: loadFloorTex('/assets/pbr/granite_tile_03_rough.jpg', false),
      envMapIntensity: 0.22,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.name = 'Studio_HonedSlateFloor';
    floor.receiveShadow = true;
    this.scene.add(floor);
    this.ownedDisposables.push(floorGeo, floorMat);

    // Faint floor calibration ring (1.0m radius) for spatial grounding
    const ringGeo = new THREE.RingGeometry(0.68, 0.692, 72);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#73859f',
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.003;
    this.scene.add(ring);
    this.ownedDisposables.push(ringGeo, ringMat);

    // Soft radial contact shadow disc directly beneath character's shoes
    const contactGeo = new THREE.CircleGeometry(0.42, 32);
    contactGeo.rotateX(-Math.PI / 2);
    const contactTex = createContactShadowTexture();
    const contactMat = new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const contactDisc = new THREE.Mesh(contactGeo, contactMat);
    contactDisc.position.set(0, 0.002, 0.02);
    this.scene.add(contactDisc);
    this.ownedDisposables.push(contactGeo, contactMat, contactTex);

    // Metric height calibration backdrop (0.0m - 2.2m) behind character
    const chartTex = createHeightCalibrationTexture(aniso);
    const wallGeo = new THREE.PlaneGeometry(3.4, 2.2);
    const wallMat = new THREE.MeshStandardMaterial({
      map: chartTex,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.15,
    });
    const wall = new THREE.Mesh(wallGeo, wallMat);
    wall.name = 'Studio_HeightCalibrationBackdrop';
    wall.position.set(0, 1.1, -1.25);
    wall.receiveShadow = true;
    this.scene.add(wall);
    this.ownedDisposables.push(wallGeo, wallMat, chartTex);
  }

  /**
   * Builds toggleable minimalist ghost ATM calibration targets at exact Indian ATM heights
   * (cardSlot: 1.24m, keypad: 1.04m, cashTray: 0.93m) + the embossed debit card prop.
   */
  private buildGhostAtmCalibrationProps(): {
    group: THREE.Group;
    slotMount: THREE.Group;
    cardMesh: THREE.Mesh;
  } {
    const group = new THREE.Group();
    group.name = 'Ghost_ATM_CalibrationRig';

    const glassMat = new THREE.MeshStandardMaterial({
      color: '#4f6482',
      roughness: 0.35,
      metalness: 0.4,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#8aa0be',
      roughness: 0.42,
      metalness: 0.72,
      transparent: true,
      opacity: 0.55,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: '#c48f4a',
      roughness: 0.38,
      metalness: 0.78,
      transparent: true,
      opacity: 0.75,
    });
    this.ownedDisposables.push(glassMat, frameMat, accentMat);

    // Translucent ATM fascia reference plane (Z = 0.52m)
    const fasciaGeo = new THREE.BoxGeometry(0.56, 0.76, 0.016);
    const fascia = new THREE.Mesh(fasciaGeo, glassMat);
    fascia.position.set(-0.04, 1.16, ATM_CALIBRATION_LOCAL.fasciaZ + 0.02);
    group.add(fascia);
    this.ownedDisposables.push(fasciaGeo);

    // 1. Card Reader Slot bezel @ Y = 1.24m
    const slotGeo = new THREE.BoxGeometry(0.088, 0.024, 0.042);
    const slotBezel = new THREE.Mesh(slotGeo, accentMat);
    slotBezel.position.set(
      ATM_CALIBRATION_LOCAL.cardSlot.x,
      ATM_CALIBRATION_LOCAL.cardSlot.y,
      ATM_CALIBRATION_LOCAL.cardSlot.z + 0.025,
    );
    group.add(slotBezel);
    this.ownedDisposables.push(slotGeo);

    // Slot card mount (holds card once rollers swallow it)
    const slotMount = new THREE.Group();
    slotMount.position.set(
      ATM_CALIBRATION_LOCAL.cardSlot.x,
      ATM_CALIBRATION_LOCAL.cardSlot.y,
      ATM_CALIBRATION_LOCAL.cardSlot.z,
    );
    group.add(slotMount);

    // 2. Tilted Stainless PIN Keypad Deck @ Y = 1.04m
    const padDeckGeo = new THREE.BoxGeometry(0.16, 0.014, 0.13);
    const padDeck = new THREE.Mesh(padDeckGeo, frameMat);
    padDeck.position.set(
      ATM_CALIBRATION_LOCAL.keypadCenter.x,
      ATM_CALIBRATION_LOCAL.keypadCenter.y - 0.012,
      ATM_CALIBRATION_LOCAL.keypadCenter.z + 0.015,
    );
    padDeck.rotation.x = 0.42;
    group.add(padDeck);
    this.ownedDisposables.push(padDeckGeo);

    // 4 target PIN buttons aligned with ATM_CALIBRATION_LOCAL.pinKeys
    const keyGeo = new THREE.BoxGeometry(0.018, 0.008, 0.018);
    this.ownedDisposables.push(keyGeo);
    this.pinKeyMeshes = ATM_CALIBRATION_LOCAL.pinKeys.map((pt) => {
      const m = new THREE.Mesh(keyGeo, this.pinKeyMatIdle);
      m.position.set(pt.x, pt.y, pt.z);
      m.rotation.x = 0.42;
      group.add(m);
      return m;
    });

    // 3. Cash Dispenser Shutter @ Y = 0.93m
    const trayGeo = new THREE.BoxGeometry(0.22, 0.028, 0.045);
    const trayMesh = new THREE.Mesh(trayGeo, frameMat);
    trayMesh.position.set(
      ATM_CALIBRATION_LOCAL.cashTray.x,
      ATM_CALIBRATION_LOCAL.cashTray.y,
      ATM_CALIBRATION_LOCAL.cashTray.z + 0.028,
    );
    group.add(trayMesh);
    this.ownedDisposables.push(trayGeo);

    // 4. Physical ISO-7810 Embossed Obsidian-and-Vermilion Debit Card (85.6mm x 54mm x 1.2mm)
    const cardTex = createDebitCardTexture(this.renderer.capabilities.getMaxAnisotropy());
    const cardGeo = new THREE.BoxGeometry(0.054, 0.0856, 0.0014);
    const cardMat = new THREE.MeshStandardMaterial({
      map: cardTex,
      roughness: 0.34,
      metalness: 0.18,
      envMapIntensity: 0.75,
    });
    const cardMesh = new THREE.Mesh(cardGeo, cardMat);
    cardMesh.name = 'Prop_EmbossedDebitCard';
    cardMesh.castShadow = true;
    // Offset card so rear edge sits directly inside thumb-index pinch pad while front chip extends forward
    cardMesh.position.set(0.0, 0.028, 0.003);
    this.ownedDisposables.push(cardGeo, cardMat, cardTex);

    return { group, slotMount, cardMesh };
  }

  private applyFramePose(frameFloat: number): void {
    const total = ACTION_FRAMES[this.activeAction];
    const wrappedFrame = ((frameFloat % total) + total) % total;
    const normT = wrappedFrame / total;
    const timeSec = wrappedFrame / FPS;

    this.rig.setAction(this.activeAction, normT);
    this.rig.update(timeSec);

    // Update ghost ATM card & keypad feedback when in atm_sequence
    const atm = this.rig.getLastAtmState();
    const showCard = this.activeAction === 'atm_sequence';
    this.cardMesh.visible = showCard;

    if (atm) {
      if (atm.cardInHand) {
        if (this.cardMesh.parent !== this.rig.getCardSocket()) {
          this.rig.getCardSocket().add(this.cardMesh);
          this.cardMesh.position.set(0.0, 0.028, 0.003);
          this.cardMesh.rotation.set(0, 0, 0);
        }
      } else {
        if (this.cardMesh.parent !== this.cardSlotMount) {
          this.cardSlotMount.add(this.cardMesh);
          this.cardMesh.rotation.set(Math.PI / 2, 0, 0);
        }
        // Slide card into slot throat (invisible once swallowed)
        this.cardMesh.position.set(0, 0, 0.018 + atm.cardSlotInsertion * 0.05);
        this.cardMesh.visible = atm.cardSlotInsertion < 0.95 && this.showProps;
      }

      this.pinKeyMeshes.forEach((mesh, idx) => {
        mesh.material = idx === atm.activePinKeyIndex ? this.pinKeyMatActive : this.pinKeyMatIdle;
      });
    } else {
      this.pinKeyMeshes.forEach((m) => {
        m.material = this.pinKeyMatIdle;
      });
    }

    // Track RightHand dynamically when in Hand_Macro camera
    if (this.activeCamera === 'Hand_Macro' && !this.userOrbitOverride) {
      this.updateHandMacroCamera();
    }
  }

  private updateHandMacroCamera(): void {
    if (!this.rig.getBoneWorldPosition('RightHand', _vHand)) return;
    // 95mm forensic macro angle slightly above & right-front so thumb/index card pinch & solo PIN tap read unobstructed
    _vLook.copy(_vHand).add(new THREE.Vector3(0.018, 0.012, 0.068));
    _vCamGoal.copy(_vLook).add(new THREE.Vector3(-0.30, 0.16, 0.26));
    this.camera.fov = 24;
    this.camera.position.copy(_vCamGoal);
    this.controls.target.copy(_vLook);
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }

  public applyCameraPreset(camId: CharLabCameraId, immediate = false): void {
    this.activeCamera = camId;
    this.userOrbitOverride = false;

    if (camId === 'Turnaround_34') {
      this.camera.fov = 38; // ~50mm full head-to-sole framing
      this.camera.position.set(1.42, 1.18, 2.66);
      this.controls.target.set(0.0, 0.90, 0.0);
    } else if (camId === 'Side_Profile') {
      this.camera.fov = 34; // ~60mm full side profile with full sneakers visible
      this.camera.position.set(-3.04, 1.02, 0.12);
      this.controls.target.set(0.0, 0.90, 0.02);
    } else if (camId === 'Hand_Macro') {
      this.updateHandMacroCamera();
    } else if (camId === 'Action_Wide') {
      this.camera.fov = 42; // ~42mm oblique full-body framing
      this.camera.position.set(-1.90, 1.32, 2.26);
      this.controls.target.set(-0.04, 0.92, 0.16);
    }

    this.camera.updateProjectionMatrix();
    this.controls.update();
    if (immediate) this.renderNow();
    else this.requestRender();
    this.notifyState(true);
  }

  // ---------------- Public Control Methods ----------------

  public setAction(action: ActionClipName): void {
    this.activeAction = action;
    this.frameFloat = 0;
    if (action === 'atm_sequence' && !this.showProps) {
      this.showProps = true;
      this.ghostAtmGroup.visible = true;
    }
    this.applyFramePose(this.frameFloat);
    this.requestRender();
    this.notifyState(true);
  }

  public setFrame(frameIndex: number): void {
    this.playing = false;
    const total = ACTION_FRAMES[this.activeAction];
    this.frameFloat = ((frameIndex % total) + total) % total;
    this.applyFramePose(this.frameFloat);
    this.renderNow();
    this.notifyState(true);
  }

  public setPlaying(playing: boolean): void {
    this.playing = playing;
    this.lastTickMs = performance.now();
    this.notifyState(true);
    if (playing) this.startLoop();
  }

  public setWardrobe(opts: Partial<WardrobeConfig>): void {
    this.rig.setWardrobe(opts);
    this.requestRender();
    this.notifyState(true);
  }

  public setShowProps(show: boolean): void {
    this.showProps = show;
    this.ghostAtmGroup.visible = show;
    this.requestRender();
    this.notifyState(true);
  }

  public getState(): CharLabSnapshotState {
    return {
      ready: this.ready,
      camera: this.activeCamera,
      action: this.activeAction,
      frame: Math.round(this.frameFloat),
      totalFrames: ACTION_FRAMES[this.activeAction],
      playing: this.playing,
      showProps: this.showProps,
      wardrobe: this.rig.getWardrobe(),
    };
  }

  // ---------------- Software-WebGL-Safe Render & Animation Loop ----------------

  private afterDraw(cb: () => void): void {
    if (this.disposed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.loopId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.loopId = window.setTimeout(cb, 80);
      }
    };
    this.loopId = window.setTimeout(poll, 5);
  }

  private renderNow(): void {
    if (this.disposed) return;
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  private requestRender(): void {
    if (this.disposed) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.loopId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;
      this.renderNow();
      const done = () => {
        this.renderBusy = false;
        if (this.renderDirty) this.requestRender();
      };
      if (this.isSoftwareGl) this.afterDraw(done);
      else done();
    });
  }

  private startLoop(): void {
    if (this.disposed) return;
    cancelAnimationFrame(this.loopId);
    clearTimeout(this.loopId);
    this.lastTickMs = performance.now();

    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const dt = Math.min(0.1, Math.max(0, (now - this.lastTickMs) / 1000));
      this.lastTickMs = now;

      if (this.playing && this.ready) {
        const total = ACTION_FRAMES[this.activeAction];
        this.frameFloat = (this.frameFloat + dt * FPS) % total;
        this.applyFramePose(this.frameFloat);
        this.notifyState(false);
      }

      this.renderNow();

      if (this.playing) {
        if (this.isSoftwareGl) this.afterDraw(tick);
        else this.loopId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) this.afterDraw(tick);
    else this.loopId = requestAnimationFrame(tick);
  }

  private notifyState(force: boolean): void {
    if (!this.callbacks.onStateChange) return;
    const now = performance.now();
    if (!force && now - this.lastNotifyMs < 110) return; // <= 10Hz HUD updates
    this.lastNotifyMs = now;
    this.callbacks.onStateChange(this.getState());
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.requestRender();
  };

  private exposeGlobalApi(): void {
    const api = {
      sceneId: 'char_lab',
      isReady: () => this.ready,
      setCamera: (cam: CharLabCameraId | number) => {
        if (typeof cam === 'number') {
          const idx = Math.max(0, Math.min(CHAR_LAB_CAMERAS.length - 1, cam - 1));
          this.applyCameraPreset(CHAR_LAB_CAMERAS[idx], true);
        } else {
          this.applyCameraPreset(cam, true);
        }
      },
      setFrame: (frameIndex: number) => this.setFrame(frameIndex),
      setAction: (action: ActionClipName) => this.setAction(action),
      setWardrobe: (opts: Partial<WardrobeConfig>) => this.setWardrobe(opts),
      setShowProps: (show: boolean) => this.setShowProps(show),
      setPlaying: (playing: boolean) => this.setPlaying(playing),
      getState: () => this.getState(),
      getBoneWorld: (boneName: string) => {
        const out = new THREE.Vector3();
        return this.rig.getBoneWorldPosition(boneName, out)
          ? [Number(out.x.toFixed(4)), Number(out.y.toFixed(4)), Number(out.z.toFixed(4))]
          : null;
      },
    };
    (window as unknown as Record<string, unknown>).__DOC_ENGINE__ = api;
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.loopId);
    clearTimeout(this.loopId);
    window.removeEventListener('resize', this.handleResize);
    this.controls.dispose();
    this.rig.dispose();
    this.ownedDisposables.forEach((d) => d.dispose());
    this.ownedDisposables = [];
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
