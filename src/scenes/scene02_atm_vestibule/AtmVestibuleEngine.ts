import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  BloomEffect,
  DepthOfFieldEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
  SMAAEffect,
  SMAAPreset,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { applyPhotorealPass } from '../shared/photorealPass';
import { CctvEffect, CctvOsd } from './cctvEffect';

import {
  ATM_ANCHOR,
  SC02_DURATION_SEC,
  SC02_FPS,
  SC02_TOTAL_FRAMES,
  type Sc02CameraId,
  type Sc02FrameState,
  evaluateSc02Camera,
  evaluateSc02State,
  frameToSec,
  secToFrame,
} from './timeline';
import { createSc02Textures, type Sc02Textures } from './textures';
import { loadSc02ExternalPbrAssets, type Sc02ExternalPbrAssets } from './pbrAssets';
import {
  buildAtmVolumetricLightPool,
  buildClonedDebitCard,
  buildFloorBrassMarker,
  buildRecessedAtmTerminal,
  buildVestibuleSet,
  createSc02MaterialPalette,
  type AtmInteractiveRig,
  type Sc02MaterialPalette,
  type VestibuleSetHandle,
} from './builder';

export interface Sc02EngineCallbacks {
  onFrameSync: (state: Sc02FrameState) => void;
  onContextLost?: () => void;
}

export interface Sc02EngineInitOptions {
  cleanMode?: boolean;
  noPost?: boolean;
  evidenceVisible?: boolean;
}

export interface Sc02PublicDocEngine {
  readonly sceneId: 'sc02';
  readonly fps: number;
  readonly totalFrames: number;
  isReady: () => Promise<boolean>;
  setFrame: (frameIndex: number) => Sc02FrameState;
  setCamera: (mode: Sc02CameraId) => void;
  setHudVisible?: (visible: boolean) => void;
  setClean?: (clean: boolean) => void;
  setNoPost: (noPost: boolean) => void;
  setEvidenceVisible: (visible: boolean) => void;
  getState: () => Sc02FrameState;
  countHumanMeshes: () => number;
}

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
 * Fallback procedural Indian night ATM cabin PMREM environment used before the
 * real 2K Poly Haven night HDRI finishes streaming in.
 * - Overhead 4400K recessed troffer
 * - Warm 2700K sodium street bounce on the frosted door side (-Z)
 * - Subtle cool fascia specular strip for brushed stainless & EMV gold highlights
 */
function createFallbackCabinPmremEnv(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#05070b');

  const topPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 1.2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.55, 2.8) }),
  );
  topPanel.position.set(-0.4, 4.0, -0.05);
  topPanel.rotation.x = Math.PI / 2;
  envScene.add(topPanel);

  // Warm 2700K sodium-vapor exterior streetlamp panel on the -Z door side
  const doorSodium = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 3.0),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 2.15, 0.95) }),
  );
  doorSodium.position.set(0.9, 1.8, -4.1);
  doorSodium.lookAt(0, 1.1, 0);
  envScene.add(doorSodium);

  // Soft overhead ATM kiosk fascia specular bounce
  const fasciaPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 1.8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.9, 1.45) }),
  );
  fasciaPanel.position.set(-4.0, 1.5, -0.2);
  fasciaPanel.lookAt(0, 1.1, 0);
  envScene.add(fasciaPanel);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

export class AtmVestibuleEngine {
  private container: HTMLElement;
  private callbacks: Sc02EngineCallbacks;
  private isSoftwareGl: boolean;
  private isCleanMode: boolean;
  private isNoPost: boolean;
  private evidenceVisible: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  // pmndrs/postprocessing + N8AO pipeline (zero NoiseEffect in clean mode!)
  private composer: EffectComposer | null = null;
  private n8aoPass: N8AOPostPass | null = null;
  private bloomEffect: BloomEffect | null = null;
  private dofEffect: DepthOfFieldEffect | null = null;
  private vignetteEffect: VignetteEffect | null = null;
  // cam4 = DVR footage from the cabin's ceiling dome camera (display-referred, after AgX)
  private cctvEffect: CctvEffect | null = null;
  private cctvOsd: CctvOsd | null = null;

  private textures: Sc02Textures;
  private palette: Sc02MaterialPalette;
  private pbrAssets: Sc02ExternalPbrAssets | null = null;
  private fallbackEnvTexture: THREE.Texture | null = null;
  private vestibuleSet: VestibuleSetHandle;
  private atmRig: AtmInteractiveRig;
  private volumetricCone: THREE.Mesh;
  private clonedCard: THREE.Group;
  private brassMarker: THREE.Group;

  // Natural 3:00 AM Maharashtra ATM Cabin Lighting Rig
  private ceilingTrofferKey: THREE.SpotLight;
  private passingHeadlight: THREE.SpotLight;
  private passingTaillight: THREE.SpotLight;
  private slotLedLight: THREE.PointLight;
  private cashBayLight: THREE.PointLight;
  private screenGlowLight: THREE.PointLight;

  private readonly atmGreenColor = new THREE.Color('#24c868');
  private readonly vermilionColor = new THREE.Color('#e82418');
  private readonly screenCoolColor = new THREE.Color('#b6d2f0');
  private readonly screenOverrideColor = new THREE.Color('#d8a8a2');

  private timelineSec = 0;
  private isPlaying = true;
  private cameraMode: Sc02CameraId = 'cam1';
  private readyPromise: Promise<boolean>;

  private frameId = 0;
  private isDisposed = false;
  private readonly assetAbortController = new AbortController();
  private lastNow = performance.now();
  private lastHudSyncNow = 0;
  private needsSnapCamera = true;
  private currentFocusDist = 1.65;
  private readonly _desiredPos = new THREE.Vector3();
  private readonly _desiredTarget = new THREE.Vector3();
  private readonly _currentTarget = new THREE.Vector3(-0.74, 1.06, -0.08);

  constructor(
    container: HTMLElement,
    callbacks: Sc02EngineCallbacks,
    options: Sc02EngineInitOptions = {},
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.isCleanMode = Boolean(options.cleanMode);
    this.isNoPost = Boolean(options.noPost);
    this.evidenceVisible = options.evidenceVisible ?? true;

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Note: pmndrs/postprocessing handles AgX tone mapping via ToneMappingEffect;
    // direct renderer toneMapping is switched to AgXToneMapping only when isNoPost === true!
    this.renderer.toneMapping = this.isNoPost ? THREE.AgXToneMapping : THREE.NoToneMapping;
    this.renderer.toneMappingExposure = 0.84;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    if (this.isSoftwareGl) {
      // Primary shadow-casting ceiling troffer is fixed; refresh shadow map on demand for crisp fast software renders
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.shadowMap.needsUpdate = true;
    }

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.dataset.testid = 'atm-vestibule-canvas';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#04060a');
    this.scene.fog = new THREE.FogExp2('#05070c', 0.042);

    this.fallbackEnvTexture = createFallbackCabinPmremEnv(this.renderer);
    this.scene.environment = this.fallbackEnvTexture;
    this.scene.environmentIntensity = 0.18;

    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.025, 16);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 0.22;
    this.controls.maxDistance = 2.05;
    this.controls.maxPolarAngle = Math.PI * 0.58;
    this.controls.minPolarAngle = 0.22;
    this.controls.enabled = false;

    // 1. Procedural PBR Textures & Material Palette (ZERO human textures)
    this.textures = createSc02Textures(
      this.renderer.capabilities.getMaxAnisotropy(),
      this.isSoftwareGl,
    );
    this.palette = createSc02MaterialPalette(this.textures);

    // 2. Authentic Tight Indian Cosmos Bank ATM Cabin (2.15m W x 2.35m D x 2.58m H) + Wet Monsoon Street
    this.vestibuleSet = buildVestibuleSet(this.palette, this.textures, this.isSoftwareGl);
    this.scene.add(this.vestibuleSet.group);

    // 3. Freestanding NCR SelfServ 22 / SE Cash Indian Lobby ATM Cabinet (02_Hero_ATM)
    this.atmRig = buildRecessedAtmTerminal(this.textures, this.palette, this.isSoftwareGl);
    this.scene.add(this.atmRig.group);

    // 4. Hero Evidence Props (PROP_Cloned_Card + optional PROP_Marker_E01 + whisper volumetric shaft)
    this.clonedCard = buildClonedDebitCard(this.textures, this.palette);
    this.scene.add(this.clonedCard);

    this.brassMarker = buildFloorBrassMarker(this.textures, this.palette);
    this.brassMarker.visible = this.evidenceVisible;
    this.scene.add(this.brassMarker);

    this.volumetricCone = buildAtmVolumetricLightPool();
    this.scene.add(this.volumetricCone);

    // Photoreal look-dev pass: chamfered hardware edges + deterministic world-space roughness/albedo breakup
    applyPhotorealPass(this.scene, { maxBevel: 0.005, roughnessBreakup: 0.24, albedoBreakup: 0.07 });

    // =========================================================================
    // 5. NATURAL MULTI-TEMPERATURE 3:00 AM INDIAN NIGHT ATM LIGHTING RIG
    //    (Cool 4400K interior troffer vs. Warm 2700K exterior sodium streetlamp
    //     + 3600K passing traffic sweep + practical ATM emitters + subtle GI bounce)
    // =========================================================================
    const ambientFloor = new THREE.AmbientLight('#07090e', 0.028);
    this.scene.add(ambientFloor);

    const hemi = new THREE.HemisphereLight('#1a283c', '#090807', 0.055);
    this.scene.add(hemi);

    // Whisper of 2700K sodium bounce off the floor tiles onto the door-side wall behind the extinguisher
    // (motivated by the exterior lamp spill through the PUSH door; no shadows, short decay-2 falloff).
    const doorWallBounce = new THREE.PointLight('#ffb070', 0.55, 1.6, 2.0);
    doorWallBounce.position.set(-0.05, 0.55, -0.55);
    this.scene.add(doorWallBounce);

    // LGT_Ceiling_Troffer_4400K: Authoritative primary interior overhead light (cool-neutral Indian 2x2 LED panel)
    this.ceilingTrofferKey = new THREE.SpotLight(
      '#d8e8ff',
      7.2,
      4.5,
      THREE.MathUtils.degToRad(54),
      0.78,
      1.38,
    );
    this.ceilingTrofferKey.position.set(-0.44, 2.54, -0.04);
    this.ceilingTrofferKey.target.position.set(-0.76, 0.84, -0.05);
    this.ceilingTrofferKey.castShadow = true;
    this.ceilingTrofferKey.shadow.mapSize.set(
      this.isSoftwareGl ? 1024 : 2048,
      this.isSoftwareGl ? 1024 : 2048,
    );
    this.ceilingTrofferKey.shadow.bias = -0.00028;
    this.ceilingTrofferKey.shadow.normalBias = 0.012;
    this.ceilingTrofferKey.shadow.radius = 2.6;
    this.scene.add(this.ceilingTrofferKey, this.ceilingTrofferKey.target);

    // LGT_ATM_Fascia_3200K: Warm recessed task strip under Cosmos Bank header lighting keypad, card throat & wrist ledge
    const atmFasciaTask = new THREE.SpotLight(
      '#ffdfb0',
      2.1,
      1.75,
      THREE.MathUtils.degToRad(48),
      0.86,
      1.48,
    );
    atmFasciaTask.position.set(-0.78, 1.62, ATM_ANCHOR.centerZ);
    atmFasciaTask.target.position.set(-0.88, 1.00, ATM_ANCHOR.slotZ + 0.08);
    this.scene.add(atmFasciaTask, atmFasciaTask.target);

    // LGT_Exterior_Sodium_2700K: Warm Indian sodium-vapor streetlamp outside frosted glass door (-Z)
    // Rakes golden-amber across doormat, vitrified floor tiles, E-01 brass tent, and the right bevel of the blue Cosmos surround
    const exteriorSodiumKey = new THREE.SpotLight(
      '#ff962c',
      10.2,
      5.0,
      THREE.MathUtils.degToRad(50),
      0.74,
      1.26,
    );
    exteriorSodiumKey.position.set(0.46, 1.90, -1.62);
    exteriorSodiumKey.target.position.set(-0.46, 0.42, 0.14);
    exteriorSodiumKey.castShadow = !this.isSoftwareGl;
    exteriorSodiumKey.shadow.mapSize.set(1024, 1024);
    exteriorSodiumKey.shadow.bias = -0.00038;
    exteriorSodiumKey.shadow.normalBias = 0.012;
    this.scene.add(exteriorSodiumKey, exteriorSodiumKey.target);

    // LGT_Passing_Traffic_3600K: Animated passing-vehicle headlight sweeping through frosted door (f72..172)
    this.passingHeadlight = new THREE.SpotLight(
      '#ffe6c0',
      0.0,
      5.4,
      THREE.MathUtils.degToRad(38),
      0.72,
      1.32,
    );
    this.passingHeadlight.position.set(1.42, 1.04, -1.78);
    this.passingHeadlight.target.position.set(0.24, 0.48, 0.44);
    this.scene.add(this.passingHeadlight, this.passingHeadlight.target);

    // LGT_Passing_Taillight: Subtle brief red-amber taillight wash outside frosted door (f144..174)
    this.passingTaillight = new THREE.SpotLight(
      '#ff4a2e',
      0.0,
      4.4,
      THREE.MathUtils.degToRad(44),
      0.82,
      1.38,
    );
    this.passingTaillight.position.set(-0.35, 1.02, -1.76);
    this.passingTaillight.target.position.set(-0.78, 0.56, 0.32);
    this.scene.add(this.passingTaillight, this.passingTaillight.target);

    // Macro specular grazing kicker (carves gold EMV chip, embossed digits & scratched brushed-steel throat in 95mm macro)
    const macroEdgeRim = new THREE.SpotLight(
      '#c8dcf4',
      1.25,
      1.75,
      THREE.MathUtils.degToRad(32),
      0.80,
      1.48,
    );
    macroEdgeRim.position.set(-0.10, 1.52, 0.30);
    macroEdgeRim.target.position.set(ATM_ANCHOR.slotX + 0.02, ATM_ANCHOR.slotY + 0.01, ATM_ANCHOR.slotZ);
    this.scene.add(macroEdgeRim, macroEdgeRim.target);

    // Two ultra-low-energy Fake GI Bounce lights (non-shadow-casting) so bevel undersides & matte plaster feel organically lit
    const giFloorBounce = new THREE.PointLight('#b89878', 0.24, 1.75, 1.85);
    giFloorBounce.position.set(-0.42, 0.22, -0.02);
    this.scene.add(giFloorBounce);

    const giSurroundBounce = new THREE.PointLight('#3d6294', 0.16, 1.60, 1.85);
    giSurroundBounce.position.set(-0.62, 1.32, 0.28);
    this.scene.add(giSurroundBounce);

    // GPU RectAreaLights for smooth physical specular ribbons on vitrified floor tiles, brushed stainless & glass
    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const trofferRect = new THREE.RectAreaLight('#e8f1fc', 2.2, 0.56, 0.56);
      trofferRect.position.set(-0.44, 2.55, -0.04);
      trofferRect.lookAt(-0.72, 0.84, -0.04);
      this.scene.add(trofferRect);

      const sodiumDoorRect = new THREE.RectAreaLight('#ffbd6e', 1.45, 0.92, 1.96);
      sodiumDoorRect.position.set(0.32, 1.06, -1.04);
      sodiumDoorRect.lookAt(-0.50, 0.86, -0.06);
      this.scene.add(sodiumDoorRect);
    }

    // Practical ATM Emitters
    // 1) 15" LCD optical display spill
    this.screenGlowLight = new THREE.PointLight('#b6d2f0', 0.84, 1.28, 1.6);
    this.screenGlowLight.position.set(-0.78, 1.38, ATM_ANCHOR.centerZ + 0.06);
    this.scene.add(this.screenGlowLight);

    // 2) NCR MEEI Card-Slot LED spill (ATM green #24C868 f1..111 -> Stamp Vermilion #E82418 at f112)
    this.slotLedLight = new THREE.PointLight('#24c868', 0.0, 0.26, 2.2);
    this.slotLedLight.position.set(
      ATM_ANCHOR.slotX + 0.024,
      ATM_ANCHOR.slotY + 0.016,
      ATM_ANCHOR.slotZ + 0.004,
    );
    this.scene.add(this.slotLedLight);

    // 3) Warm interior cash bay dispenser micro-LED
    this.cashBayLight = new THREE.PointLight('#ffe0b5', 0.0, 0.30, 1.9);
    this.cashBayLight.position.set(
      ATM_ANCHOR.cashBayX + 0.012,
      ATM_ANCHOR.cashBayY + 0.024,
      ATM_ANCHOR.cashBayZ,
    );
    this.scene.add(this.cashBayLight);

    // =========================================================================
    // 6. CINEMA POST-PROCESSING STACK (pmndrs/postprocessing + N8AOPostPass)
    //    Full-res N8AO + Selective Mipmap Bloom + Subtle World-Space DoF +
    //    SMAA HIGH + Optical Vignette + AgX Tone Mapping (ZERO NoiseEffect!)
    // =========================================================================
    this.initPostProcessing(width, height);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    window.addEventListener('resize', this.handleResize);

    // Async load real 2K Poly Haven CC0 PBR textures + night HDRI environment
    this.readyPromise = this.loadRealAssets();

    // Register deterministic 24fps broadcast export API on window.__DOC_ENGINE__
    const api: Sc02PublicDocEngine = {
      sceneId: 'sc02',
      fps: SC02_FPS,
      totalFrames: SC02_TOTAL_FRAMES,
      isReady: () => this.readyPromise,
      setFrame: (frameIndex: number) => this.setDeterministicFrame(frameIndex),
      setCamera: (mode: Sc02CameraId) => this.setCameraMode(mode),
      setNoPost: (noPost: boolean) => this.setNoPost(noPost),
      setEvidenceVisible: (visible: boolean) => this.setEvidenceVisible(visible),
      getState: () => evaluateSc02State(secToFrame(this.timelineSec)),
      countHumanMeshes: () => this.countHumanMeshes(),
    };
    (window as unknown as { __DOC_ENGINE__?: Sc02PublicDocEngine }).__DOC_ENGINE__ = api;

    this.applySceneAtFrame(1, 1 / SC02_FPS, true, true);
    this.renderFrameOnce();
    this.lastNow = performance.now();
    this.scheduleNextFrame();
  }

  private initPostProcessing(width: number, height: number): void {
    try {
      this.composer = new EffectComposer(this.renderer, {
        frameBufferType: THREE.HalfFloatType,
        multisampling: this.isSoftwareGl ? 0 : 4,
      });

      const renderPass = new RenderPass(this.scene, this.camera);
      this.composer.addPass(renderPass);

      // Bilaterally denoised N8AO contact shadows (zero stippling on dark walls/tiles)
      // On GPU: full-resolution 16 samples + 8 denoise samples.
      // On CPU SwiftShader: depth-aware upsampled halfRes with 8 AO samples + 6 bilateral denoise samples so 1080p frames stay smooth & exportable.
      this.n8aoPass = new N8AOPostPass(this.scene, this.camera, width, height);
      this.n8aoPass.configuration.halfRes = this.isSoftwareGl;
      this.n8aoPass.configuration.aoSamples = this.isSoftwareGl ? 5 : 16;
      this.n8aoPass.configuration.denoiseSamples = this.isSoftwareGl ? 4 : 8;
      this.n8aoPass.configuration.denoiseRadius = 12;
      this.n8aoPass.configuration.denoiseIterations = this.isSoftwareGl ? 1 : 2;
      this.n8aoPass.configuration.aoRadius = 0.16;
      this.n8aoPass.configuration.distanceFalloff = 1.0;
      this.n8aoPass.configuration.intensity = 1.85;
      this.n8aoPass.configuration.gammaCorrection = false;
      this.composer.addPass(this.n8aoPass);

      // Selective specular/emissive bloom (threshold 1.40 -> only MEEI LED, ceiling troffer, & street bokeh bloom)
      this.bloomEffect = new BloomEffect({
        mipmapBlur: true,
        luminanceThreshold: 1.40,
        luminanceSmoothing: 0.18,
        intensity: 0.24,
      });

      // Subtle cinema world-space depth of field (bokehScale dynamically tuned per lens)
      this.dofEffect = new DepthOfFieldEffect(this.camera, {
        focusDistance: 1.65,
        focusRange: 1.8,
        bokehScale: 0.9,
        resolutionScale: this.isSoftwareGl ? 0.3 : 0.5,
      });

      // High-precision subpixel anti-aliasing on brass, brushed stainless & keypad edges
      const smaaEffect = new SMAAEffect({
        preset: this.isSoftwareGl ? SMAAPreset.MEDIUM : SMAAPreset.HIGH,
      });

      // Restrained optical lens vignette
      this.vignetteEffect = new VignetteEffect({
        offset: 0.36,
        darkness: 0.34,
      });

      // AgX filmic tone mapping (zero NoiseEffect!)
      const toneMappingEffect = new ToneMappingEffect({
        mode: ToneMappingMode.AGX,
      });

      const effectPass = new EffectPass(
        this.camera,
        this.bloomEffect,
        this.dofEffect,
        smaaEffect,
        this.vignetteEffect,
        toneMappingEffect,
      );
      this.composer.addPass(effectPass);

      this.cctvOsd = new CctvOsd();
      this.cctvEffect = new CctvEffect(this.cctvOsd.texture);
      this.cctvEffect.setActive(this.cameraMode === 'cam4');
      this.composer.addPass(new EffectPass(this.camera, this.cctvEffect));
    } catch (err) {
      console.warn('Post-processing init fallback to direct AgX render:', err);
      this.composer = null;
      this.renderer.toneMapping = THREE.AgXToneMapping;
    }
  }

  private async loadRealAssets(): Promise<boolean> {
    try {
      const pbr = await loadSc02ExternalPbrAssets(
        this.renderer,
        this.assetAbortController.signal,
      );
      if (this.isDisposed) {
        pbr.disposeAll();
        return false;
      }
      this.pbrAssets = pbr;
      this.palette.applyExternalPbr(pbr);
      // Real granite_tile_03 scan on the lower dado (the set was loaded but never applied)
      this.scene.traverse((o) => {
        const mm = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (!mm || mm.name !== 'sc02_dado_granite' || mm.userData.graniteApplied) return;
        mm.userData.graniteApplied = true;
        mm.map = pbr.dadoGranite.map ?? null;
        mm.normalMap = pbr.dadoGranite.normalMap ?? null;
        mm.normalScale = new THREE.Vector2(0.6, 0.6);
        mm.roughnessMap = pbr.dadoGranite.roughnessMap ?? null;
        mm.color.set('#5a5f68');
        mm.roughness = 0.9;
        mm.metalness = 0;
        mm.needsUpdate = true;
      });
      applyPhotorealPass(this.scene, { maxBevel: 0.005, roughnessBreakup: 0.24, albedoBreakup: 0.07 });

      if (pbr.envMap) {
        this.scene.environment = pbr.envMap;
        this.scene.environmentIntensity = 0.12; // photoreal: night HDRI is fill/reflection only, keep 3 AM low-key
      }

      if (this.isSoftwareGl) {
        this.renderer.shadowMap.needsUpdate = true;
      }

      const curFrame = secToFrame(this.timelineSec);
      this.applySceneAtFrame(curFrame, 1 / SC02_FPS, true, true);
      this.renderFrameOnce();
      return true;
    } catch {
      // Procedural PBR fallback materials remain active if external texture fetch is interrupted.
      return false;
    }
  }

  public countHumanMeshes(): number {
    let count = 0;
    this.scene.traverse((obj) => {
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
        count += 1;
        return;
      }
      if (/human|clay|doll|suspect|mule|hand|finger|torso|avatar/i.test(obj.name)) {
        count += 1;
      }
    });
    return count;
  }

  public setCleanMode(clean: boolean): void {
    this.isCleanMode = clean;
    this.renderFrameOnce();
  }

  public setNoPost(noPost: boolean): void {
    this.isNoPost = noPost;
    this.renderer.toneMapping =
      noPost || !this.composer ? THREE.AgXToneMapping : THREE.NoToneMapping;
    this.renderFrameOnce();
  }

  public setEvidenceVisible(visible: boolean): void {
    this.evidenceVisible = visible;
    this.brassMarker.visible = visible;
    this.renderFrameOnce();
  }

  public setDeterministicFrame(frameIndex: number): Sc02FrameState {
    const clamped = Math.max(1, Math.min(SC02_TOTAL_FRAMES, Math.round(frameIndex)));
    this.isPlaying = false;
    this.timelineSec = frameToSec(clamped);
    this.needsSnapCamera = true;
    const state = this.applySceneAtFrame(clamped, 1 / SC02_FPS, true, true);
    this.renderFrameOnce();
    return state;
  }

  public setPlaying(playing: boolean): void {
    this.isPlaying = playing;
    this.lastNow = performance.now();
  }

  public setTimelineFrame(frame: number): void {
    this.timelineSec = frameToSec(frame);
    this.applySceneAtFrame(frame, 1 / SC02_FPS, true, this.isSoftwareGl);
    this.renderFrameOnce();
  }

  public setCameraMode(mode: Sc02CameraId): void {
    this.cameraMode = mode;
    if (mode !== 'orbit') {
      this.controls.enabled = false;
      this.needsSnapCamera = true;
    } else {
      this.controls.enabled = true;
      this.controls.target.copy(this._currentTarget);
      this.controls.update();
    }
    this.applySceneAtFrame(secToFrame(this.timelineSec), 1 / SC02_FPS, true, true);
    this.renderFrameOnce();
  }

  private renderFrameOnce(): void {
    if (this.isDisposed) return;
    if (this.isNoPost || !this.composer) {
      this.renderer.toneMapping = THREE.AgXToneMapping;
      this.renderer.render(this.scene, this.camera);
    } else {
      this.renderer.toneMapping = THREE.NoToneMapping;
      this.composer.render();
    }
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost?.();
  };

  private handleResize = (): void => {
    if (this.isDisposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.n8aoPass) {
      this.n8aoPass.setSize(width, height);
    }
  };

  private applySceneAtFrame(
    frameFloat: number,
    dt: number,
    forceHud: boolean,
    snapCamera: boolean,
  ): Sc02FrameState {
    // cam4 is DVR footage: Indian bank DVRs in 2018 recorded at 12 fps to stretch HDD retention,
    // so the picture holds every second frame of the 24 fps timeline (deterministic).
    if (this.cameraMode === 'cam4') {
      frameFloat = 1 + Math.floor((Math.max(1, frameFloat) - 1) / 2) * 2;
    }
    const state = evaluateSc02State(frameFloat);
    if (this.cctvEffect && this.cctvOsd) {
      this.cctvEffect.setActive(this.cameraMode === 'cam4');
      if (this.cameraMode === 'cam4') {
        this.cctvOsd.update(state.istTime.replace(' IST', ''));
        this.cctvEffect.setFrame(frameFloat);
      }
    }

    // 1. Update cabin environment: ballast shimmer, AC draft stray receipt, & passing traffic bokeh
    this.vestibuleSet.updateEnvironment(state);
    this.ceilingTrofferKey.intensity = 7.2 * state.ceilingBallastShimmer;

    const sweepSrcX = THREE.MathUtils.lerp(1.44, -0.58, state.headlightProgress);
    const sweepDstX = THREE.MathUtils.lerp(0.62, -0.96, state.headlightProgress);
    this.passingHeadlight.position.set(sweepSrcX, 1.04, -1.78);
    this.passingHeadlight.target.position.set(sweepDstX, 0.46, 0.52);
    this.passingHeadlight.target.updateMatrixWorld();
    this.passingHeadlight.intensity = state.headlightIntensity * 7.6;

    this.passingTaillight.intensity = state.taillightIntensity * 3.8;

    // 2. Update ATM dual-layer screen, MEEI green->vermilion LED, steel shutter, 20-sheet stack & thermal receipt
    this.atmRig.update(state);

    // 3. Update purely motorized debit card transform (docked -> 2-stage roller intake -> eject)
    this.clonedCard.visible = state.cardVisible;
    this.clonedCard.position.set(...state.cardPos);
    this.clonedCard.rotation.set(0, 0, 0);

    // 4. Update practical localized ATM lights (MEEI green -> vermilion snap at f112, cash bay LED, screen spill)
    this.slotLedLight.color.copy(state.ledIsVermilion ? this.vermilionColor : this.atmGreenColor);
    this.slotLedLight.intensity = state.slotLightIntensity * (state.ledIsVermilion ? 0.50 : 0.28);
    this.cashBayLight.intensity = state.cashBayLightIntensity * 0.85;

    this.screenGlowLight.color.copy(
      state.screenPhase === 'override' ? this.screenOverrideColor : this.screenCoolColor,
    );
    this.screenGlowLight.intensity =
      state.screenPhase === 'override' ? 0.62 : state.screenPhase === 'dispensing' ? 0.56 : 0.48;

    // 5. Camera rig evaluation
    let targetFocusDist = 1.65;
    let targetFocusRange = 2.0;
    let targetBokehScale = 0.8;

    if (this.cameraMode !== 'orbit') {
      const rig = evaluateSc02Camera(this.cameraMode, frameFloat);
      this._desiredPos.set(...rig.position);
      this._desiredTarget.set(...rig.target);
      targetFocusDist = rig.focusDistance;

      if (this.cameraMode === 'cam2') {
        targetFocusRange = 0.42;
        targetBokehScale = 1.45;
      } else if (this.cameraMode === 'cam3') {
        targetFocusRange = 0.65;
        targetBokehScale = 1.15;
      } else if (this.cameraMode === 'cam4') {
        targetFocusRange = 6.0;
        targetBokehScale = 0.0; // Deep-focus CCTV security lens
      } else {
        targetFocusRange = 2.1;
        targetBokehScale = 0.65;
      }

      if (snapCamera || this.needsSnapCamera) {
        this.camera.position.copy(this._desiredPos);
        this._currentTarget.copy(this._desiredTarget);
        this.camera.fov = rig.fov;
        this.currentFocusDist = targetFocusDist;
        this.needsSnapCamera = false;
      } else {
        const k = 4.6;
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this._desiredPos.x, k, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this._desiredPos.y, k, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this._desiredPos.z, k, dt);
        this._currentTarget.x = THREE.MathUtils.damp(this._currentTarget.x, this._desiredTarget.x, k, dt);
        this._currentTarget.y = THREE.MathUtils.damp(this._currentTarget.y, this._desiredTarget.y, k, dt);
        this._currentTarget.z = THREE.MathUtils.damp(this._currentTarget.z, this._desiredTarget.z, k, dt);
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, rig.fov, k, dt);
      }

      this.camera.lookAt(this._currentTarget);
      this.camera.updateProjectionMatrix();
    } else {
      this.controls.update();
      this._currentTarget.copy(this.controls.target);
      targetFocusDist = this.camera.position.distanceTo(this.controls.target);
      targetFocusRange = 2.6;
      targetBokehScale = 0.45;
    }

    if (this.dofEffect) {
      this.currentFocusDist = snapCamera
        ? targetFocusDist
        : THREE.MathUtils.damp(this.currentFocusDist, targetFocusDist, 6.0, dt);
      this.dofEffect.cocMaterial.worldFocusDistance = this.currentFocusDist;
      this.dofEffect.cocMaterial.worldFocusRange = targetFocusRange;
      this.dofEffect.bokehScale = targetBokehScale;
    }

    const now = performance.now();
    if (forceHud || now - this.lastHudSyncNow >= 85) {
      this.lastHudSyncNow = now;
      this.callbacks.onFrameSync(state);
    }

    return state;
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.isDisposed) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 150);
        }
      };
      this.frameId = window.setTimeout(poll, 8);
    } else {
      this.frameId = window.setTimeout(cb, 170);
    }
  }

  private tick = (): void => {
    if (this.isDisposed) return;
    const now = performance.now();
    const maxStep = this.isSoftwareGl ? 0.65 : 0.1;
    const dt = Math.min((now - this.lastNow) / 1000, maxStep);
    this.lastNow = now;

    if (!this.isPlaying && this.cameraMode !== 'orbit') {
      // Idle cleanly while deterministic frame-stepping or paused so headless screenshots never contend with background draws
      this.frameId = window.setTimeout(this.tick, 140);
      return;
    }

    if (this.isPlaying) {
      this.timelineSec += dt;
      if (this.timelineSec > SC02_DURATION_SEC) {
        this.timelineSec = 0;
      }
    }

    const frameFloat = 1 + (this.timelineSec / SC02_DURATION_SEC) * (SC02_TOTAL_FRAMES - 1);
    this.applySceneAtFrame(frameFloat, dt, false, false);
    this.renderFrameOnce();
    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.isDisposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = window.requestAnimationFrame(this.tick);
    }
  }

  public dispose(): void {
    this.isDisposed = true;
    this.assetAbortController.abort();
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    const w = window as unknown as { __DOC_ENGINE__?: Sc02PublicDocEngine };
    if (w.__DOC_ENGINE__?.sceneId === 'sc02') {
      delete w.__DOC_ENGINE__;
    }

    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    window.removeEventListener('resize', this.handleResize);

    this.controls.dispose();
    this.pbrAssets?.disposeAll();
    this.textures.disposeAll();
    this.palette.disposeAll();
    this.fallbackEnvTexture?.dispose();
    this.volumetricCone.geometry.dispose();
    (this.volumetricCone.material as THREE.Material).dispose();
    this.n8aoPass?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
