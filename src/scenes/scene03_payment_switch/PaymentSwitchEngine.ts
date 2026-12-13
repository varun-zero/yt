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

import {
  RACK_ANCHORS,
  SC03_DURATION_SEC,
  SC03_FPS,
  SC03_TOTAL_FRAMES,
  type Sc03CameraId,
  type Sc03FrameState,
  evaluateSc03Camera,
  evaluateSc03State,
  frameToSec,
  secToFrame,
} from './timeline';
import { createSc03Textures, type Sc03Textures } from './textures';
import { loadSc03ExternalPbrAssets, type Sc03ExternalPbrAssets } from './pbrAssets';
import {
  buildPaymentSwitchScene,
  createSc03MaterialPalette,
  type Sc03MaterialPalette,
  type Sc03RigHandle,
} from './builder';

export interface Sc03EngineCallbacks {
  onFrameSync: (state: Sc03FrameState) => void;
  onContextLost?: () => void;
}

export interface Sc03EngineInitOptions {
  cleanMode?: boolean;
  noPost?: boolean;
}

export interface Sc03PublicDocEngine {
  readonly sceneId: 'sc03';
  readonly fps: number;
  readonly totalFrames: number;
  isReady: () => Promise<boolean>;
  setFrame: (frameIndex: number) => Sc03FrameState;
  setCamera: (mode: Sc03CameraId) => void;
  setHudVisible?: (visible: boolean) => void;
  setClean?: (clean: boolean) => void;
  setNoPost: (noPost: boolean) => void;
  getState: () => Sc03FrameState;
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
 * Fallback procedural Data Center Cold Aisle PMREM environment before real 2K HDRI streams in:
 * - Overhead 5200K cool industrial aisle strips
 * - Warm 2700K amber far-corridor UPS spill on -Z
 * - Subtle neutral brushed-steel side rack bounce
 */
function createFallbackServerRoomPmrem(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#05070b');

  const topStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 4.4),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.65, 3.0) }),
  );
  topStrip.position.set(0.0, 4.0, -0.5);
  topStrip.rotation.x = Math.PI / 2;
  envScene.add(topStrip);

  // Warm 2700K UPS maintenance corridor spill at far -Z end
  const amberCorridor = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 2.8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 1.9, 0.72) }),
  );
  amberCorridor.position.set(0.0, 1.4, -4.4);
  amberCorridor.lookAt(0, 1.2, 0);
  envScene.add(amberCorridor);

  const sideFill = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 1.8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 0.9, 1.05) }),
  );
  sideFill.position.set(4.0, 1.5, -0.4);
  sideFill.lookAt(0, 1.2, 0);
  envScene.add(sideFill);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

export class PaymentSwitchEngine {
  private container: HTMLElement;
  private callbacks: Sc03EngineCallbacks;
  private isSoftwareGl: boolean;
  private isNoPost: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  // pmndrs/postprocessing + N8AO pipeline (identical cinema stack to Scene 02, ZERO NoiseEffect!)
  private composer: EffectComposer | null = null;
  private n8aoPass: N8AOPostPass | null = null;
  private bloomEffect: BloomEffect | null = null;
  private dofEffect: DepthOfFieldEffect | null = null;
  private vignetteEffect: VignetteEffect | null = null;

  private textures: Sc03Textures;
  private palette: Sc03MaterialPalette;
  private pbrAssets: Sc03ExternalPbrAssets | null = null;
  private fallbackEnvTexture: THREE.Texture | null = null;
  private rig: Sc03RigHandle;

  // Natural Data Center Multi-Temperature Lights
  private overheadSpotFront: THREE.SpotLight;
  private overheadSpotRear: THREE.SpotLight;
  private kvmScreenLight: THREE.PointLight;
  private rackAPatchLight: THREE.PointLight;
  private rackBCbsLight: THREE.PointLight;
  private sfp24Light: THREE.PointLight;

  private readonly greenColor = new THREE.Color('#2ec970');
  private readonly vermilionColor = new THREE.Color('#e82418');
  private readonly amberFaultColor = new THREE.Color('#ff9d1c');
  private readonly kvmNormalColor = new THREE.Color('#8cb4d8');
  private readonly kvmOverrideColor = new THREE.Color('#d66258');

  private timelineSec = 0;
  private isPlaying = true;
  private cameraMode: Sc03CameraId = 'cam1';
  private readyPromise: Promise<boolean>;

  private frameId = 0;
  private isDisposed = false;
  private readonly assetAbortController = new AbortController();
  private lastNow = performance.now();
  private lastHudSyncNow = 0;
  private needsSnapCamera = true;
  private currentFocusDist = 1.85;
  private readonly _desiredPos = new THREE.Vector3();
  private readonly _desiredTarget = new THREE.Vector3();
  private readonly _currentTarget = new THREE.Vector3(-0.55, 1.32, -0.37);

  constructor(
    container: HTMLElement,
    callbacks: Sc03EngineCallbacks,
    options: Sc03EngineInitOptions = {},
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.isNoPost = Boolean(options.noPost);

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = this.isNoPost ? THREE.AgXToneMapping : THREE.NoToneMapping;
    this.renderer.toneMappingExposure = 0.85;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    if (this.isSoftwareGl) {
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.shadowMap.needsUpdate = true;
    }

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.dataset.testid = 'payment-switch-canvas';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#04060a');
    this.scene.fog = new THREE.FogExp2('#05070c', 0.048);

    this.fallbackEnvTexture = createFallbackServerRoomPmrem(this.renderer);
    this.scene.environment = this.fallbackEnvTexture;
    this.scene.environmentIntensity = 0.22;

    this.camera = new THREE.PerspectiveCamera(38, width / height, 0.025, 18);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 0.25;
    this.controls.maxDistance = 3.2;
    this.controls.maxPolarAngle = Math.PI * 0.62;
    this.controls.minPolarAngle = 0.20;
    this.controls.enabled = false;

    // 1. Procedural High-DPI Textures & Material Palette
    this.textures = createSc03Textures(this.renderer.capabilities.getMaxAnisotropy());
    this.palette = createSc03MaterialPalette(this.textures);

    // 2. Enterprise Bank Data Center Cold Aisle + Rack A (AIX) + Rack B (CBS) + Fiber Bridge
    this.rig = buildPaymentSwitchScene(this.textures, this.palette, this.isSoftwareGl);
    this.scene.add(this.rig.group);

    // Photoreal look-dev pass: chamfered hardware edges + deterministic world-space roughness/albedo breakup
    applyPhotorealPass(this.scene, { maxBevel: 0.0015, roughnessBreakup: 0.22, albedoBreakup: 0.06 });

    // =========================================================================
    // 3. NATURAL DATA-CENTER MULTI-TEMPERATURE LIGHTING RIG (decay: 2)
    //    Cool 5200K Overhead Caged LED Strips vs Warm 2700K Far UPS Corridor Spill
    //    + Strictly Localized Practical Hardware Micro-Lights (0.28m–0.58m radius)
    // =========================================================================
    const ambientFloor = new THREE.AmbientLight('#080b10', 0.032);
    this.scene.add(ambientFloor);

    const hemi = new THREE.HemisphereLight('#1e2d42', '#0b0a09', 0.065);
    this.scene.add(hemi);

    // Overhead 5200K Cold-Aisle Front Fixture Key (rakes across Rack A, KVM rails, patch panel & perforated grates)
    this.overheadSpotFront = new THREE.SpotLight(
      '#e4f0ff',
      9.8,
      6.2,
      THREE.MathUtils.degToRad(58),
      0.76,
      2.0,
    );
    this.overheadSpotFront.position.set(0.04, 2.66, 0.24);
    this.overheadSpotFront.target.position.set(-0.48, 0.92, -0.22);
    this.overheadSpotFront.castShadow = true;
    this.overheadSpotFront.shadow.mapSize.set(
      this.isSoftwareGl ? 1024 : 2048,
      this.isSoftwareGl ? 1024 : 2048,
    );
    this.overheadSpotFront.shadow.bias = -0.00028;
    this.overheadSpotFront.shadow.normalBias = 0.014;
    this.overheadSpotFront.shadow.radius = 2.4;
    this.scene.add(this.overheadSpotFront, this.overheadSpotFront.target);

    // Overhead 5200K Cold-Aisle Rear Fixture (fills Rack B & mid-aisle floor tiles cleanly)
    this.overheadSpotRear = new THREE.SpotLight(
      '#dceaff',
      6.4,
      5.8,
      THREE.MathUtils.degToRad(56),
      0.80,
      2.0,
    );
    this.overheadSpotRear.position.set(0.04, 2.66, -1.55);
    this.overheadSpotRear.target.position.set(-0.46, 0.88, -1.20);
    this.overheadSpotRear.castShadow = !this.isSoftwareGl;
    this.overheadSpotRear.shadow.mapSize.set(1024, 1024);
    this.overheadSpotRear.shadow.bias = -0.00032;
    this.overheadSpotRear.shadow.normalBias = 0.014;
    this.scene.add(this.overheadSpotRear, this.overheadSpotRear.target);

    // Warm 2700K Amber UPS / Maintenance Corridor Spill leaking through far -Z glass partition
    const warmCorridorSpill = new THREE.SpotLight(
      '#ff9e44',
      16.5,
      7.4,
      THREE.MathUtils.degToRad(52),
      0.72,
      1.65,
    );
    warmCorridorSpill.position.set(0.08, 2.02, -3.55);
    warmCorridorSpill.target.position.set(-0.18, 0.65, -0.35);
    this.scene.add(warmCorridorSpill, warmCorridorSpill.target);

    // Subtle cool-neutral grazing rim for macro patch panel, brass asset plates & fiber bridge readability
    const aisleRimFill = new THREE.SpotLight(
      '#c8dcf2',
      3.6,
      3.6,
      THREE.MathUtils.degToRad(48),
      0.86,
      2.0,
    );
    aisleRimFill.position.set(0.76, 1.92, 0.42);
    aisleRimFill.target.position.set(-0.55, 1.44, -0.32);
    this.scene.add(aisleRimFill, aisleRimFill.target);

    // GPU RectAreaLights matching the physical overhead 5200K cold-aisle LED strips & far warm partition
    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const stripFront = new THREE.RectAreaLight('#e8f2ff', 2.8, 0.18, 1.15);
      stripFront.position.set(0.04, 2.63, 0.35);
      stripFront.lookAt(-0.25, 0.85, 0.10);
      this.scene.add(stripFront);

      const stripRear = new THREE.RectAreaLight('#e8f2ff', 2.2, 0.18, 1.15);
      stripRear.position.set(0.04, 2.63, -1.55);
      stripRear.lookAt(-0.25, 0.85, -1.55);
      this.scene.add(stripRear);

      const amberGlassRect = new THREE.RectAreaLight('#ff9e44', 1.9, 2.4, 2.2);
      amberGlassRect.position.set(0.0, 1.35, -3.14);
      amberGlassRect.lookAt(0.0, 1.1, 0.5);
      this.scene.add(amberGlassRect);
    }

    // ---- Practical Localized Hardware Micro-Lights (0.28m–0.58m radius, decay: 2) ----
    // 1) 1U KVM Console LCD bounce onto steel keyboard deck
    this.kvmScreenLight = new THREE.PointLight('#8cb4d8', 0.24, 0.48, 2.0);
    this.kvmScreenLight.position.set(
      RACK_ANCHORS.kvmPulloutX + 0.04,
      RACK_ANCHORS.kvmY + 0.12,
      RACK_ANCHORS.rackAZ,
    );
    this.scene.add(this.kvmScreenLight);

    // 2) Rack A Outbound Patch-Bay LED grazing light (calm green -> rhythmic Stamp Vermilion bursts f156..288)
    this.rackAPatchLight = new THREE.PointLight('#2ec970', 0.12, 0.40, 2.0);
    this.rackAPatchLight.position.set(
      RACK_ANCHORS.heroFrontX + 0.08,
      RACK_ANCHORS.switchBayY + 0.01,
      RACK_ANCHORS.rackAZ + 0.06,
    );
    this.scene.add(this.rackAPatchLight);

    // 3) Dedicated Port SFP-24 (CBS UPLINK) micro-light (green -> amber fault -> dead 0.0)
    this.sfp24Light = new THREE.PointLight('#2ec970', 0.08, 0.22, 2.0);
    this.sfp24Light.position.set(
      RACK_ANCHORS.sfp24Pos[0] + 0.05,
      RACK_ANCHORS.sfp24Pos[1] + 0.01,
      RACK_ANCHORS.sfp24Pos[2],
    );
    this.scene.add(this.sfp24Light);

    // 4) Rack B (Core Banking CBS) status glow (healthy muted green f1..111 -> completely 0.0 dark f118..288)
    this.rackBCbsLight = new THREE.PointLight('#2eb86a', 0.28, 0.56, 2.0);
    this.rackBCbsLight.position.set(
      RACK_ANCHORS.heroFrontX + 0.10,
      RACK_ANCHORS.cbsTelemetryY - 0.12,
      RACK_ANCHORS.rackBZ,
    );
    this.scene.add(this.rackBCbsLight);

    // 4. Cinema Post-Processing Stack (matching Scene 02 — zero NoiseEffect!)
    this.initPostProcessing(width, height);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    window.addEventListener('resize', this.handleResize);

    // Async load real Poly Haven 2K CC0 textures & industrial night HDRI
    this.readyPromise = this.loadRealAssets();

    // Register deterministic 24fps master export API on window.__DOC_ENGINE__
    const api: Sc03PublicDocEngine = {
      sceneId: 'sc03',
      fps: SC03_FPS,
      totalFrames: SC03_TOTAL_FRAMES,
      isReady: () => this.readyPromise,
      setFrame: (frameIndex: number) => this.setDeterministicFrame(frameIndex),
      setCamera: (mode: Sc03CameraId) => this.setCameraMode(mode),
      setNoPost: (noPost: boolean) => this.setNoPost(noPost),
      getState: () => evaluateSc03State(secToFrame(this.timelineSec)),
      countHumanMeshes: () => this.countHumanMeshes(),
    };
    (window as unknown as { __DOC_ENGINE__?: Sc03PublicDocEngine }).__DOC_ENGINE__ = api;

    this.applySceneAtFrame(1, 1 / SC03_FPS, true, true);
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

      // Full-res N8AO on GPU, depth-aware halfRes on SwiftShader (zero stippling)
      this.n8aoPass = new N8AOPostPass(this.scene, this.camera, width, height);
      this.n8aoPass.configuration.halfRes = this.isSoftwareGl;
      this.n8aoPass.configuration.aoSamples = this.isSoftwareGl ? 5 : 16;
      this.n8aoPass.configuration.denoiseSamples = this.isSoftwareGl ? 4 : 8;
      this.n8aoPass.configuration.denoiseRadius = 12;
      this.n8aoPass.configuration.denoiseIterations = this.isSoftwareGl ? 1 : 2;
      this.n8aoPass.configuration.aoRadius = 0.18;
      this.n8aoPass.configuration.distanceFalloff = 1.0;
      this.n8aoPass.configuration.intensity = 1.85;
      this.n8aoPass.configuration.gammaCorrection = false;
      this.composer.addPass(this.n8aoPass);

      // Selective specular/LED bloom (threshold 1.40, intensity 0.22 -> only real LEDs & ceiling strip glow)
      this.bloomEffect = new BloomEffect({
        mipmapBlur: true,
        luminanceThreshold: 1.40,
        luminanceSmoothing: 0.18,
        intensity: 0.22,
      });

      // World-space Depth of Field tuned dynamically per cinema lens
      this.dofEffect = new DepthOfFieldEffect(this.camera, {
        focusDistance: 1.85,
        focusRange: 1.8,
        bokehScale: 0.9,
        resolutionScale: this.isSoftwareGl ? 0.3 : 0.5,
      });

      const smaaEffect = new SMAAEffect({
        preset: this.isSoftwareGl ? SMAAPreset.MEDIUM : SMAAPreset.HIGH,
      });

      this.vignetteEffect = new VignetteEffect({
        offset: 0.36,
        darkness: 0.32,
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
      console.warn('Scene 03 post-processing fallback to direct AgX:', err);
      this.composer = null;
      this.renderer.toneMapping = THREE.AgXToneMapping;
    }
  }

  private async loadRealAssets(): Promise<boolean> {
    try {
      const pbr = await loadSc03ExternalPbrAssets(
        this.renderer,
        this.assetAbortController.signal,
      );
      if (this.isDisposed) {
        pbr.disposeAll();
        return false;
      }
      this.pbrAssets = pbr;
      this.palette.applyExternalPbr(pbr);
      // Real plastered_wall scan on the UPS corridor wall behind the glass (breaks the flat amber plane)
      if (pbr.wallPlaster) {
        this.scene.traverse((o) => {
          const mm = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
          if (!mm || mm.name !== 'sc03_ups_corridor_plaster' || mm.userData.plasterApplied) return;
          mm.userData.plasterApplied = true;
          mm.map = pbr.wallPlaster!.map ?? null;
          mm.emissiveMap = pbr.wallPlaster!.map ?? null; // corridor spill self-glow follows the plaster texture
          mm.normalMap = pbr.wallPlaster!.normalMap ?? null;
          mm.normalScale = new THREE.Vector2(0.9, 0.9);
          mm.roughnessMap = pbr.wallPlaster!.roughnessMap ?? null;
          mm.emissiveIntensity = 0.12;
          mm.needsUpdate = true;
        });
      }
      applyPhotorealPass(this.scene, { maxBevel: 0.0015, roughnessBreakup: 0.22, albedoBreakup: 0.06 });

      if (pbr.envMap) {
        this.scene.environment = pbr.envMap;
        this.scene.environmentIntensity = 0.22;
      }

      if (this.isSoftwareGl) {
        this.renderer.shadowMap.needsUpdate = true;
      }

      const curFrame = secToFrame(this.timelineSec);
      this.applySceneAtFrame(curFrame, 1 / SC03_FPS, true, true);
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
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) count += 1;
      if (/human|clay|doll|suspect|mule|hand|finger|torso|avatar/i.test(obj.name)) count += 1;
    });
    return count;
  }

  public setCleanMode(_clean: boolean): void {
    this.renderFrameOnce();
  }

  public setNoPost(noPost: boolean): void {
    this.isNoPost = noPost;
    this.renderer.toneMapping =
      noPost || !this.composer ? THREE.AgXToneMapping : THREE.NoToneMapping;
    this.renderFrameOnce();
  }

  public setDeterministicFrame(frameIndex: number): Sc03FrameState {
    const clamped = Math.max(1, Math.min(SC03_TOTAL_FRAMES, Math.round(frameIndex)));
    this.isPlaying = false;
    this.timelineSec = frameToSec(clamped);
    this.needsSnapCamera = true;
    const state = this.applySceneAtFrame(clamped, 1 / SC03_FPS, true, true);
    this.renderFrameOnce();
    return state;
  }

  public setPlaying(playing: boolean): void {
    this.isPlaying = playing;
    this.lastNow = performance.now();
  }

  public setTimelineFrame(frame: number): void {
    this.timelineSec = frameToSec(frame);
    this.applySceneAtFrame(frame, 1 / SC03_FPS, true, this.isSoftwareGl);
    this.renderFrameOnce();
  }

  public setCameraMode(mode: Sc03CameraId): void {
    this.cameraMode = mode;
    if (mode !== 'orbit') {
      this.controls.enabled = false;
      this.needsSnapCamera = true;
    } else {
      this.controls.enabled = true;
      this.controls.target.copy(this._currentTarget);
      this.controls.update();
    }
    this.applySceneAtFrame(secToFrame(this.timelineSec), 1 / SC03_FPS, true, true);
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
    this.composer?.setSize(width, height);
    this.n8aoPass?.setSize(width, height);
  };

  private applySceneAtFrame(
    frameFloat: number,
    dt: number,
    forceHud: boolean,
    snapCamera: boolean,
  ): Sc03FrameState {
    const state = evaluateSc03State(frameFloat);

    // 1. Update racks, patch LEDs, fiber pulses, KVM CanvasTexture & overhead diffusers
    this.rig.update(state);

    // 2. Update overhead cool LED shimmer
    this.overheadSpotFront.intensity = 9.8 * state.overheadShimmer;
    this.overheadSpotRear.intensity = 6.4 * state.overheadShimmer;

    // 3. Update localized practical hardware micro-lights (tightly bounded, zero KVM glare washout)
    this.kvmScreenLight.color.copy(
      state.kvmPhase === 'normal' ? this.kvmNormalColor : this.kvmOverrideColor,
    );
    this.kvmScreenLight.intensity = state.kvmPhase === 'flood' ? 0.16 : 0.12;

    const avgOutbound =
      state.outboundPortLevels.reduce((acc, v) => acc + v, 0) /
      Math.max(1, state.outboundPortLevels.length);
    if (state.outboundFloodLevel > 0.02) {
      this.rackAPatchLight.color.copy(this.greenColor).lerp(this.vermilionColor, state.outboundFloodLevel);
      this.rackAPatchLight.intensity = 0.14 + state.outboundFloodLevel * (0.28 + avgOutbound * 0.42);
    } else {
      this.rackAPatchLight.color.copy(this.greenColor);
      this.rackAPatchLight.intensity = 0.08 + avgOutbound * 0.10;
    }

    if (state.cbsAlive) {
      this.sfp24Light.color.copy(this.greenColor);
      this.sfp24Light.intensity = 0.06 + state.fiberPulseIntensity * 0.06;
    } else if (state.sfp24FaultFlash > 0.02) {
      this.sfp24Light.color.copy(this.amberFaultColor);
      this.sfp24Light.intensity = state.sfp24FaultFlash * 0.34;
    } else {
      this.sfp24Light.intensity = 0.0;
    }

    this.rackBCbsLight.intensity = state.cbsPowerLevel * 0.24;

    // 4. Camera rig evaluation & optical DoF tuning
    let targetFocusDist = 1.85;
    let targetFocusRange = 2.0;
    let targetBokehScale = 0.7;

    if (this.cameraMode !== 'orbit') {
      const rig = evaluateSc03Camera(this.cameraMode, frameFloat);
      this._desiredPos.set(...rig.position);
      this._desiredTarget.set(...rig.target);
      targetFocusDist = rig.focusDistance;

      if (this.cameraMode === 'cam2') {
        targetFocusRange = 0.36;
        targetBokehScale = 1.45;
      } else if (this.cameraMode === 'cam3') {
        targetFocusRange = 0.44;
        targetBokehScale = 1.35;
      } else if (this.cameraMode === 'cam4') {
        targetFocusRange = 1.6;
        targetBokehScale = 0.55;
      } else {
        targetFocusRange = 2.2;
        targetBokehScale = 0.72;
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
      this.frameId = window.setTimeout(this.tick, 140);
      return;
    }

    if (this.isPlaying) {
      this.timelineSec += dt;
      if (this.timelineSec > SC03_DURATION_SEC) {
        this.timelineSec = 0;
      }
    }

    const frameFloat = 1 + (this.timelineSec / SC03_DURATION_SEC) * (SC03_TOTAL_FRAMES - 1);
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

    const w = window as unknown as { __DOC_ENGINE__?: Sc03PublicDocEngine };
    if (w.__DOC_ENGINE__?.sceneId === 'sc03') {
      delete w.__DOC_ENGINE__;
    }

    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    window.removeEventListener('resize', this.handleResize);

    this.controls.dispose();
    this.pbrAssets?.disposeAll();
    this.textures.disposeAll();
    this.palette.disposeAll();
    this.fallbackEnvTexture?.dispose();
    this.rig.dispose();
    this.n8aoPass?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
