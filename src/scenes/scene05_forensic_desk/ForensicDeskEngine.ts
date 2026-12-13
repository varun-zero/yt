import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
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
import { buildOrbitalEarth, type OrbitalEarth } from './orbitalEarth';
import { buildCosmosBuilding, type CosmosBuilding } from './cosmosBuilding';
import { buildSplitFlapBoard, type SplitFlapBoard } from './splitFlap';
import { buildDotMatrixPrinter, type DotMatrixPrinter } from './dotMatrix';
import { buildExtraStages, type Sc05Stage } from './stages';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';

import {
  SC05_FPS,
  SC05_SHOT_MAP,
  evaluateSc05CameraPose,
  evaluateSc05State,
  frameToSec,
  resolveSc05ShotId,
  secToFrame,
  type Sc05CameraMode,
  type Sc05FrameState,
  type Sc05ShotId,
} from './timeline';
import { createSc05Textures, type Sc05Textures } from './textures';
import { buildForensicDeskScene, type Sc05DeskRig } from './builder';

export interface Sc05EngineCallbacks {
  onFrameSync: (state: Sc05FrameState) => void;
  onShotChange?: (shotId: Sc05ShotId) => void;
  onContextLost?: () => void;
}

export interface Sc05EngineInitOptions {
  initialShot?: Sc05ShotId;
  cleanMode?: boolean;
  noPost?: boolean;
}

export interface Sc05PublicDocEngine {
  readonly sceneId: 'sc05';
  readonly fps: number;
  readonly totalFrames: number;
  readonly shotId: Sc05ShotId;
  isReady: () => Promise<boolean>;
  setShot: (shotId: Sc05ShotId | string, frameIndex?: number) => Sc05FrameState;
  setFrame: (frameIndex: number) => Sc05FrameState;
  setCamera: (mode: Sc05CameraMode) => void;
  setHudVisible?: (visible: boolean) => void;
  setClean?: (clean: boolean) => void;
  setNoPost: (noPost: boolean) => void;
  getState: () => Sc05FrameState;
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

function createDarkDeskStudioPmrem(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#07090c');

  // Single warm overhead architect lamp reflector card + subtle cool nocturnal edge card
  const warmCard = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 1.1),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.7, 2.45, 2.15) }), // ~4300K, matches sc01 overhead
  );
  warmCard.position.set(-0.6, 2.6, -0.4);
  warmCard.lookAt(0, 0, 0);
  envScene.add(warmCard);

  const coolCard = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 1.4),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.72, 0.96) }),
  );
  coolCard.position.set(2.4, 1.2, -2.2);
  coolCard.lookAt(0, 0, 0);
  envScene.add(coolCard);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

async function fetchLinearTexture(url: string, maxAniso: number, signal: AbortSignal): Promise<THREE.Texture | null> {
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (signal.aborted) return null;
    const bitmap = await createImageBitmap(blob);
    if (signal.aborted) {
      bitmap.close();
      return null;
    }
    const tex = new THREE.Texture(bitmap);
    tex.colorSpace = THREE.NoColorSpace;
    tex.anisotropy = Math.min(8, maxAniso);
    tex.needsUpdate = true;
    return tex;
  } catch {
    return null;
  }
}

async function fetchHdriPmrem(
  url: string,
  renderer: THREE.WebGLRenderer,
  signal: AbortSignal,
): Promise<THREE.Texture | null> {
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    if (signal.aborted) return null;
    const loader = new RGBELoader();
    const parsed = loader.parse(buf);
    const dataTex = new THREE.DataTexture(parsed.data, parsed.width, parsed.height, THREE.RGBAFormat, parsed.type);
    dataTex.mapping = THREE.EquirectangularReflectionMapping;
    dataTex.colorSpace = THREE.LinearSRGBColorSpace;
    dataTex.minFilter = THREE.LinearFilter;
    dataTex.magFilter = THREE.LinearFilter;
    dataTex.needsUpdate = true;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const rt = pmrem.fromEquirectangular(dataTex);
    pmrem.dispose();
    dataTex.dispose();
    return rt.texture;
  } catch {
    return null;
  }
}

export class ForensicDeskEngine {
  private container: HTMLElement;
  private callbacks: Sc05EngineCallbacks;
  private isSoftwareGl: boolean;
  private isNoPost: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private composer: EffectComposer | null = null;
  private n8aoPass: N8AOPostPass | null = null;
  private bloomEffect: BloomEffect | null = null;
  private dofEffect: DepthOfFieldEffect | null = null;
  // Shot 01 is staged in orbit (night-side Earth) instead of on the desk map
  private earth!: OrbitalEarth;
  // Shot 04 is staged on the street outside the Cosmos building at night
  private building!: CosmosBuilding;
  private flapBoard!: SplitFlapBoard;
  private printer!: DotMatrixPrinter;
  // Shots 05/06/07/10 off-desk sets, keyed by shot id
  private stages: Partial<Record<string, Sc05Stage>> = {};
  private readonly streetFog = new THREE.FogExp2('#0b0e13', 0.011);
  private readonly nightSky = new THREE.Color('#0b0e14');
  private savedEnvIntensity: number | null = null;
  private readonly spaceColor = new THREE.Color('#010204');
  private readonly roomColor = new THREE.Color('#090b0e');
  private readonly defaultLampColor = new THREE.Color('#ffdcb4');
  private readonly bloodMapLampColor = new THREE.Color('#ffb86c');
  private vignetteEffect: VignetteEffect | null = null;

  private textures: Sc05Textures;
  private rig: Sc05DeskRig;
  private fallbackEnvTex: THREE.Texture | null = null;
  private loadedEnvTex: THREE.Texture | null = null;
  private loadedSlateNormal: THREE.Texture | null = null;
  private loadedSlateRough: THREE.Texture | null = null;

  // Exactly 2 lights: warm 2900K overhead architect desk lamp SpotLight + dim cool 6000K rim DirectionalLight
  private deskLampSpot: THREE.SpotLight;
  private coolRimLight: THREE.DirectionalLight;

  private activeShotId: Sc05ShotId;
  private timelineSec = 0;
  private isPlaying = true;
  private cameraMode: Sc05CameraMode = 'hero';
  private readyPromise: Promise<boolean>;

  private frameId = 0;
  private isDisposed = false;
  private readonly assetAbortController = new AbortController();
  private lastNow = performance.now();
  private lastHudSyncNow = 0;
  private needsSnapCamera = true;
  private currentFocusDist = 0.72;
  private readonly _desiredPos = new THREE.Vector3();
  private readonly _desiredTarget = new THREE.Vector3();
  private readonly _currentTarget = new THREE.Vector3(0, 0.002, 0);

  constructor(container: HTMLElement, callbacks: Sc05EngineCallbacks, options?: Sc05EngineInitOptions) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.isNoPost = Boolean(options?.noPost);
    this.activeShotId = options?.initialShot ?? 'shot_01_map_spread';

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.renderer = new THREE.WebGLRenderer({
      antialias: this.isNoPost,
      powerPreference: 'high-performance',
      stencil: false,
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isSoftwareGl ? 1 : 2));
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = this.isNoPost ? THREE.AgXToneMapping : THREE.NoToneMapping;
    this.renderer.toneMappingExposure = 0.84;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = !this.isSoftwareGl;
    this.renderer.shadowMap.needsUpdate = true;

    container.appendChild(this.renderer.domElement);
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // Deep nocturnal room void so the honed-slate desk melts organically into shadows
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#090b0e');

    this.fallbackEnvTex = createDarkDeskStudioPmrem(this.renderer);
    this.scene.environment = this.fallbackEnvTex;
    this.scene.environmentIntensity = 0.14;

    this.camera = new THREE.PerspectiveCamera(38, width / height, 0.04, 14.0);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enabled = false;
    this.controls.minDistance = 0.16;
    this.controls.maxDistance = 2.4;
    this.controls.maxPolarAngle = Math.PI * 0.47;

    // -------------------------------------------------------------------------
    // 2-Light Cinema Tabletop Rig
    // -------------------------------------------------------------------------
    // 1. Warm 2900K practical overhead architect desk lamp (soft penumbra 0.65, 2048x2048 shadows)
    // Photoreal pass: 4300K warm-neutral key (was 2900K amber, which tinted every paper sepia and
    // broke continuity with sc01-sc04). Wider, softer penumbra like a diffused task light.
    this.deskLampSpot = new THREE.SpotLight('#ffdcb4', 13.0, 4.2, 0.82, 0.85, 2.0);
    this.deskLampSpot.position.set(-0.22, 1.24, -0.14);
    this.deskLampSpot.target.position.set(0, 0, 0);
    this.deskLampSpot.castShadow = true;
    const shadowRes = this.isSoftwareGl ? 1024 : 2048;
    this.deskLampSpot.shadow.mapSize.set(shadowRes, shadowRes);
    this.deskLampSpot.shadow.camera.near = 0.25;
    this.deskLampSpot.shadow.camera.far = 3.6;
    this.deskLampSpot.shadow.bias = -0.00018;
    this.deskLampSpot.shadow.normalBias = 0.003;
    this.deskLampSpot.shadow.radius = 4.0;
    this.deskLampSpot.shadow.blurSamples = 12;
    this.scene.add(this.deskLampSpot);
    this.scene.add(this.deskLampSpot.target);

    // 2. Dim cool 6000K nocturnal grazing rim light for slate & brass edge separation
    this.coolRimLight = new THREE.DirectionalLight('#a9c2e0', 0.6);
    this.coolRimLight.position.set(1.5, 0.95, -1.7);
    this.coolRimLight.castShadow = false;
    this.scene.add(this.coolRimLight);

    // Cool 6000K room bounce (night window / monitor spill) so shadow sides of paper read blue-grey,
    // not brown: the warm/cool separation every other scene in the episode uses.
    const roomBounce = new THREE.HemisphereLight('#7f93ae', '#16140f', 0.12);
    this.scene.add(roomBounce);

    // Build textures & 10-shot forensic desk scene
    this.textures = createSc05Textures(maxAniso);
    this.rig = buildForensicDeskScene(this.textures, maxAniso);
    // Neutralise the cream/sepia paper stock: real 2018 office bond and court paper is near-neutral
    // white; a faint cool multiply cancels the yellow baked into the canvas textures.
    this.rig.root.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!m || !m.map || !(m.map as THREE.CanvasTexture).isCanvasTexture || m.userData.paperTint || m.userData.skipPaperTint) return;
      if (m.map === this.textures.kraftEnvelopeTex) return; // kraft stays kraft-brown
      m.userData.paperTint = true;
      m.color.multiply(new THREE.Color('#eaedf1'));
    });
    this.rig.setActiveShot(this.activeShotId);
    this.scene.add(this.rig.root);

    applyPhotorealPass(this.scene, {
      maxBevel: 0.0018,
      roughnessBreakup: 0.18,
      albedoBreakup: 0.04,
      frequency: 2.2,
    });

    this.earth = buildOrbitalEarth(maxAniso);
    this.earth.group.visible = false;
    this.scene.add(this.earth.group);

    RectAreaLightUniformsLib.init();
    this.building = buildCosmosBuilding();
    this.scene.add(this.building.group);
    this.flapBoard = buildSplitFlapBoard();
    this.scene.add(this.flapBoard.group);
    this.printer = buildDotMatrixPrinter(this.textures.fbiAlertTex, this.textures.paperFiberBumpTex);
    this.scene.add(this.printer.group);
    // textured ABS: same roughness/albedo breakup as the rest of the episode's hardware
    this.stages = buildExtraStages(this.renderer, this.textures, maxAniso);
    for (const st of Object.values(this.stages)) {
      if (!st) continue;
      this.scene.add(st.group);
      if (st.scale === 'table') applyPhotorealPass(st.group, { maxBevel: 0.002, roughnessBreakup: 0.26, albedoBreakup: 0.05, frequency: 6 });
      else applyPhotorealPass(st.group, { maxBevel: 0.006, roughnessBreakup: 0.24, albedoBreakup: 0.07, frequency: 1 });
    }
    applyPhotorealPass(this.printer.group, { maxBevel: 0.002, roughnessBreakup: 0.3, albedoBreakup: 0.06, frequency: 6 });

    if (!this.isNoPost) {
      this.initPostProcessing(width, height);
    }

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    window.addEventListener('resize', this.handleResize);

    // Load local honed-slate PBR maps + real Cosmos_Bank.JPG + dark studio HDRI
    this.readyPromise = this.loadRealAssets(maxAniso);

    // Register deterministic 24fps API on window.__DOC_ENGINE__
    const self = this;
    const api: Sc05PublicDocEngine = {
      sceneId: 'sc05',
      fps: SC05_FPS,
      get totalFrames() {
        return SC05_SHOT_MAP[self.activeShotId].totalFrames;
      },
      get shotId() {
        return self.activeShotId;
      },
      isReady: () => this.readyPromise,
      setShot: (shotId: Sc05ShotId | string, frameIndex?: number) => this.setShot(shotId, frameIndex),
      setFrame: (frameIndex: number) => this.setDeterministicFrame(frameIndex),
      setCamera: (mode: Sc05CameraMode) => this.setCameraMode(mode),
      setNoPost: (noPost: boolean) => this.setNoPost(noPost),
      getState: () => evaluateSc05State(this.activeShotId, secToFrame(this.activeShotId, this.timelineSec)),
      countHumanMeshes: () => 0,
    };
    (window as unknown as { __DOC_ENGINE__?: Sc05PublicDocEngine }).__DOC_ENGINE__ = api;

    this.applySceneAtFrame(1, 1 / SC05_FPS, true, true);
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

      this.composer.addPass(new RenderPass(this.scene, this.camera));

      // Tight tabletop N8AO (0.08m radius) for razor-sharp paper curl & prop contact shadows
      this.n8aoPass = new N8AOPostPass(this.scene, this.camera, width, height);
      this.n8aoPass.configuration.halfRes = this.isSoftwareGl;
      this.n8aoPass.configuration.aoSamples = this.isSoftwareGl ? 5 : 16;
      this.n8aoPass.configuration.denoiseSamples = this.isSoftwareGl ? 4 : 8;
      this.n8aoPass.configuration.denoiseRadius = 10;
      this.n8aoPass.configuration.denoiseIterations = this.isSoftwareGl ? 1 : 2;
      this.n8aoPass.configuration.aoRadius = 0.05;
      this.n8aoPass.configuration.distanceFalloff = 0.5;
      this.n8aoPass.configuration.intensity = 2.2;
      this.n8aoPass.configuration.gammaCorrection = false;
      this.composer.addPass(this.n8aoPass);

      // Ultra-subtle specular-only bloom (threshold 1.45, intensity 0.14 -> brass highlights only, zero paper halo)
      this.bloomEffect = new BloomEffect({
        mipmapBlur: true,
        luminanceThreshold: 1.45,
        luminanceSmoothing: 0.20,
        intensity: 0.14,
      });

      // World-space Depth of Field dynamically driven per shot (macro 85mm shallow bokeh on shots 06 & 08)
      this.dofEffect = new DepthOfFieldEffect(this.camera, {
        worldFocusDistance: 0.72,
        worldFocusRange: 0.45,
        bokehScale: 1.15,
        resolutionScale: this.isSoftwareGl ? 0.32 : 0.65,
      });

      const smaaEffect = new SMAAEffect({
        preset: this.isSoftwareGl ? SMAAPreset.MEDIUM : SMAAPreset.HIGH,
      });

      this.vignetteEffect = new VignetteEffect({
        offset: 0.34,
        darkness: 0.36,
      });

      const toneMappingEffect = new ToneMappingEffect({
        mode: ToneMappingMode.AGX,
      });

      this.composer.addPass(
        new EffectPass(
          this.camera,
          this.bloomEffect,
          this.dofEffect,
          smaaEffect,
          this.vignetteEffect,
          toneMappingEffect,
        ),
      );
    } catch (err) {
      console.warn('Scene 05 post-processing fallback to direct AgX:', err);
      this.composer = null;
      this.renderer.toneMapping = THREE.AgXToneMapping;
    }
  }

  private async loadRealAssets(maxAniso: number): Promise<boolean> {
    const signal = this.assetAbortController.signal;
    try {
      await this.textures.cosmosPhotoReady;
      if (this.isDisposed) return false;

      // Local Poly Haven 2K honed-stone/slate PBR maps (sequential to avoid peak decode stalls)
      const normalMap = await fetchLinearTexture('/assets/pbr/concrete_floor_painted_nor_gl_2k.jpg', maxAniso, signal);
      const roughMap = await fetchLinearTexture('/assets/pbr/concrete_floor_painted_rough_2k.jpg', maxAniso, signal);
      if (this.isDisposed) {
        normalMap?.dispose();
        roughMap?.dispose();
        return false;
      }
      this.loadedSlateNormal = normalMap;
      this.loadedSlateRough = roughMap;
      this.rig.applySlatePbr(normalMap, roughMap);

      const hdriEnv = await fetchHdriPmrem('/assets/pbr/studio_night.hdr' /* neutral studio fill; concrete_tunnel is sodium-orange */, this.renderer, signal);
      if (this.isDisposed) {
        hdriEnv?.dispose();
        return false;
      }
      if (hdriEnv) {
        this.loadedEnvTex = hdriEnv;
        this.scene.environment = hdriEnv;
        this.scene.environmentIntensity = 0.16;
      }

      if (this.isSoftwareGl) {
        this.renderer.shadowMap.needsUpdate = true;
      }

      const curFrame = secToFrame(this.activeShotId, this.timelineSec);
      this.applySceneAtFrame(curFrame, 1 / SC05_FPS, true, true);
      this.renderFrameOnce();
      return true;
    } catch {
      return false;
    }
  }

  public setShot(rawShotId: Sc05ShotId | string, frameIndex?: number): Sc05FrameState {
    const nextId = resolveSc05ShotId(rawShotId);
    this.activeShotId = nextId;
    const meta = SC05_SHOT_MAP[nextId];
    const targetFrame = frameIndex !== undefined
      ? Math.max(1, Math.min(meta.totalFrames, frameIndex))
      : 1;
    if (frameIndex !== undefined) {
      this.isPlaying = false;
    }
    this.timelineSec = frameToSec(nextId, targetFrame);
    this.needsSnapCamera = true;
    this.rig.setActiveShot(nextId);
    if (this.isSoftwareGl) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    const state = this.applySceneAtFrame(targetFrame, 1 / SC05_FPS, true, true);
    this.renderFrameOnce();
    this.callbacks.onShotChange?.(nextId);
    return state;
  }

  public setPlaying(playing: boolean): void {
    this.isPlaying = playing;
    this.lastNow = performance.now();
  }

  public setCameraMode(mode: Sc05CameraMode): void {
    this.cameraMode = mode;
    this.controls.enabled = mode === 'orbit';
    if (mode === 'orbit') {
      this.controls.target.copy(this._currentTarget);
      this.controls.update();
    } else {
      this.needsSnapCamera = true;
    }
    const f = secToFrame(this.activeShotId, this.timelineSec);
    this.applySceneAtFrame(f, 1 / SC05_FPS, true, true);
    this.renderFrameOnce();
  }

  public setNoPost(noPost: boolean): void {
    if (this.isNoPost === noPost) return;
    this.isNoPost = noPost;
    if (noPost) {
      this.composer?.dispose();
      this.composer = null;
      this.n8aoPass = null;
      this.bloomEffect = null;
      this.dofEffect = null;
      this.vignetteEffect = null;
      this.renderer.toneMapping = THREE.AgXToneMapping;
    } else {
      this.renderer.toneMapping = THREE.NoToneMapping;
      this.initPostProcessing(
        Math.max(this.container.clientWidth, 1),
        Math.max(this.container.clientHeight, 1),
      );
    }
    this.renderFrameOnce();
  }

  public setDeterministicFrame(frameIndex: number): Sc05FrameState {
    this.isPlaying = false;
    const meta = SC05_SHOT_MAP[this.activeShotId];
    const clamped = Math.max(1, Math.min(meta.totalFrames, frameIndex));
    this.timelineSec = frameToSec(this.activeShotId, clamped);
    if (this.isSoftwareGl) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    const state = this.applySceneAtFrame(clamped, 1 / SC05_FPS, true, true);
    this.renderFrameOnce();
    return state;
  }

  public reset(): void {
    this.timelineSec = 0;
    this.needsSnapCamera = true;
    const state = this.applySceneAtFrame(1, 1 / SC05_FPS, true, true);
    this.renderFrameOnce();
    this.callbacks.onFrameSync(state);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.isPlaying = false;
    this.callbacks.onContextLost?.();
  };

  private handleResize = (): void => {
    if (this.isDisposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer?.setSize(width, height);
    this.n8aoPass?.setSize(width, height);
  };

  private applySceneAtFrame(
    frameFloat: number,
    dt: number,
    forceHud: boolean,
    snapCamera: boolean,
  ): Sc05FrameState {
    const state = evaluateSc05State(this.activeShotId, frameFloat);
    this.rig.update(state);

    const isDive = this.activeShotId === 'shot_03_title_card';
    const isQuote = this.activeShotId === 'shot_08_un_p51_macro';
    const inOrbit = this.activeShotId === 'shot_01_map_spread' || isDive || isQuote;
    this.rig.root.visible = !inOrbit;
    this.earth.group.visible = inOrbit;
    const onStreet = this.activeShotId === 'shot_04_cosmos_photo';
    this.building.group.visible = onStreet;
    const onBoard = this.activeShotId === 'shot_09_four_records';
    this.flapBoard.group.visible = onBoard;
    const onPrinter = this.activeShotId === 'shot_02_fbi_alert';
    this.printer.group.visible = onPrinter;
    const stage = this.stages[this.activeShotId];
    for (const [id, st] of Object.entries(this.stages)) if (st) st.group.visible = id === this.activeShotId;
    if (onStreet || onBoard || onPrinter || stage) this.rig.root.visible = false;
    if (onPrinter) this.printer.update(frameFloat);
    if (onBoard) this.flapBoard.update(frameFloat);
    this.scene.background = inOrbit ? this.spaceColor : onStreet ? this.nightSky : this.roomColor;
    this.scene.fog = onStreet ? this.streetFog : null;
    if (stage) {
      stage.update(frameFloat, this.camera);
      if (stage.fog !== undefined) this.scene.fog = stage.fog;
      if (stage.background) this.scene.background = stage.background;
    }
    // metre-scale sets need a deeper frustum, a wider AO kernel and no tabletop studio HDRI fill
    const stageScale = stage?.scale ?? 'table';
    const wide = onStreet || stageScale === 'room';
    if (onStreet || wide) {
      if (this.scene.environmentIntensity !== 0.015) {
        this.savedEnvIntensity = this.scene.environmentIntensity;
        this.scene.environmentIntensity = 0.015;
      }
    } else if (this.savedEnvIntensity !== null) {
      this.scene.environmentIntensity = this.savedEnvIntensity;
      this.savedEnvIntensity = null;
    }
    const wantFar = wide ? 400 : 14;
    if (this.camera.far !== wantFar) {
      this.camera.near = wide ? 0.05 : 0.04;
      this.camera.far = wantFar;
      this.camera.updateProjectionMatrix();
    }
    if (this.n8aoPass) this.n8aoPass.configuration.aoRadius = onStreet ? 0.9 : wide ? 0.35 : 0.05;
    if (onStreet) this.building.update(frameFloat);
    if (inOrbit && !isDive && !isQuote) this.earth.update(frameFloat);

    const pose = stage
      ? stage.pose(frameFloat)
      : onPrinter
      ? this.printer.pose(frameFloat)
      : onBoard
      ? this.flapBoard.pose(frameFloat)
      : isQuote
      ? this.earth.poseQuote(frameFloat)
      : isDive
      ? this.earth.poseDive(frameFloat)
      : onStreet
        ? this.building.pose(frameFloat)
        : inOrbit
        ? this.earth.pose(frameFloat)
        : evaluateSc05CameraPose(this.activeShotId, frameFloat);

    // Update practical overhead architect desk lamp position, target, temperature & intensity
    const isBloodMap = this.activeShotId === 'shot_11_blood_map';
    this.deskLampSpot.color.copy(isBloodMap ? this.bloodMapLampColor : this.defaultLampColor);
    this.deskLampSpot.angle = isBloodMap ? 0.62 : 0.82;
    this.deskLampSpot.penumbra = isBloodMap ? 0.72 : 0.85;
    this.deskLampSpot.position.set(...pose.lampPos);
    this.deskLampSpot.target.position.set(...pose.lampTarget);
    this.deskLampSpot.target.updateMatrixWorld();

    // Scale spot intensity gently with lamp height (inverse-square decay = 2) so wide shots & macro shots stay evenly exposed!
    const lampDist = this.deskLampSpot.position.distanceTo(this.deskLampSpot.target.position);
    const normalizedIntensity = 12.2 * (lampDist * lampDist) * pose.lampIntensityMul;
    this.deskLampSpot.intensity = normalizedIntensity;
    this.coolRimLight.intensity = (isBloodMap ? 0.22 : 0.34) * (0.28 + 0.72 * pose.lampIntensityMul);

    let targetFocusDist = pose.focusDistance;
    let targetFocusRange = pose.focusRange;
    let targetBokehScale = pose.bokehScale;

    if (this.cameraMode !== 'orbit') {
      this._desiredPos.set(...pose.position);
      this._desiredTarget.set(...pose.target);

      if (snapCamera || this.needsSnapCamera) {
        this.camera.position.copy(this._desiredPos);
        this._currentTarget.copy(this._desiredTarget);
        this.camera.fov = pose.fov;
        this.currentFocusDist = targetFocusDist;
        this.needsSnapCamera = false;
      } else {
        const k = 5.2;
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this._desiredPos.x, k, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this._desiredPos.y, k, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this._desiredPos.z, k, dt);
        this._currentTarget.x = THREE.MathUtils.damp(this._currentTarget.x, this._desiredTarget.x, k, dt);
        this._currentTarget.y = THREE.MathUtils.damp(this._currentTarget.y, this._desiredTarget.y, k, dt);
        this._currentTarget.z = THREE.MathUtils.damp(this._currentTarget.z, this._desiredTarget.z, k, dt);
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, pose.fov, k, dt);
      }

      this.camera.lookAt(this._currentTarget);
      this.camera.updateProjectionMatrix();
    } else {
      this.controls.update();
      this._currentTarget.copy(this.controls.target);
      targetFocusDist = this.camera.position.distanceTo(this.controls.target);
      targetFocusRange = 1.6;
      targetBokehScale = 0.35;
    }

    if (isDive) this.earth.updateDive(frameFloat, this.camera);
    if (isQuote) this.earth.updateQuote(frameFloat, this.camera);
    if (stage?.afterCamera) stage.afterCamera(frameFloat, this.camera);

    if (this.dofEffect) {
      this.currentFocusDist = snapCamera
        ? targetFocusDist
        : THREE.MathUtils.damp(this.currentFocusDist, targetFocusDist, 6.5, dt);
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

  private renderFrameOnce(): void {
    if (this.isDisposed) return;
    if (this.composer && !this.isNoPost) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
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
          this.frameId = window.setTimeout(cb, 120);
        }
      };
      this.frameId = window.setTimeout(poll, 8);
    } else {
      this.frameId = window.setTimeout(cb, 150);
    }
  }

  private scheduleNextFrame(): void {
    if (this.isDisposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = window.requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.isDisposed) return;
    const now = performance.now();
    const dt = Math.min((now - this.lastNow) / 1000, 0.1);
    this.lastNow = now;

    const meta = SC05_SHOT_MAP[this.activeShotId];
    if (this.isPlaying) {
      this.timelineSec += dt;
      if (this.timelineSec >= meta.durationSec) {
        this.timelineSec = this.timelineSec % meta.durationSec;
      }
      const f = secToFrame(this.activeShotId, this.timelineSec);
      this.applySceneAtFrame(f, dt, false, false);
      this.renderFrameOnce();
    } else if (this.cameraMode === 'orbit') {
      const f = secToFrame(this.activeShotId, this.timelineSec);
      this.applySceneAtFrame(f, dt, false, false);
      this.renderFrameOnce();
    }

    this.scheduleNextFrame();
  };

  public dispose(): void {
    this.isDisposed = true;
    this.assetAbortController.abort();
    if (this.isSoftwareGl) {
      window.clearTimeout(this.frameId);
    } else {
      window.cancelAnimationFrame(this.frameId);
    }
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);

    this.controls.dispose();
    this.composer?.dispose();
    this.earth?.dispose();
    this.building?.dispose();
    this.flapBoard?.dispose();
    this.printer?.dispose();
    for (const st of Object.values(this.stages)) st?.dispose();
    this.rig.dispose();
    this.textures.dispose();
    this.fallbackEnvTex?.dispose();
    this.loadedEnvTex?.dispose();
    this.loadedSlateNormal?.dispose();
    this.loadedSlateRough?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
