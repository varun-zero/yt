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
  OFFICE_ANCHORS,
  SC04_DURATION_SEC,
  SC04_FPS,
  SC04_TOTAL_FRAMES,
  type Sc04CameraId,
  type Sc04FrameState,
  evaluateSc04CameraPose,
  evaluateSc04State,
  frameToSec,
  secToFrame,
} from './timeline';
import { createSc04Textures, type Sc04Textures } from './textures';
import { loadSc04ExternalPbrAssets, type Sc04ExternalPbrAssets } from './pbrAssets';
import {
  buildSwiftOfficeScene,
  createSc04MaterialPalette,
  type Sc04MaterialPalette,
  type Sc04RigHandle,
} from './builder';

export interface Sc04EngineCallbacks {
  onFrameSync: (state: Sc04FrameState) => void;
  onContextLost?: () => void;
}

export interface Sc04EngineInitOptions {
  cleanMode?: boolean;
  noPost?: boolean;
}

export interface Sc04PublicDocEngine {
  readonly sceneId: 'sc04';
  readonly fps: number;
  readonly totalFrames: number;
  isReady: () => Promise<boolean>;
  setFrame: (frameIndex: number) => Sc04FrameState;
  setCamera: (mode: Sc04CameraId) => void;
  setHudVisible?: (visible: boolean) => void;
  setClean?: (clean: boolean) => void;
  setNoPost: (noPost: boolean) => void;
  getState: () => Sc04FrameState;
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
 * Fallback procedural Monsoon-Dawn Treasury Office PMREM before real 2K HDRI streams in:
 * - Cool 6200K overcast monsoon dawn window on -X
 * - Warm 2900K practical architect desk lamp pool on lower left
 * - Soft dark slate office partition on +X
 */
function createFallbackMonsoonOfficePmrem(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#0c1118');

  const dawnWindow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 2.2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.55, 3.15) }),
  );
  dawnWindow.position.set(-4.0, 1.8, -0.4);
  dawnWindow.lookAt(0, 1.1, -0.4);
  envScene.add(dawnWindow);

  const warmLampPool = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 1.2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 1.75, 0.85) }),
  );
  warmLampPool.position.set(-1.6, 0.4, -1.6);
  warmLampPool.lookAt(0, 1.0, 0);
  envScene.add(warmLampPool);

  const ceilingBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 3.2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.62, 0.72) }),
  );
  ceilingBounce.position.set(0, 3.8, -0.2);
  ceilingBounce.rotation.x = Math.PI / 2;
  envScene.add(ceilingBounce);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

export class SwiftOfficeEngine {
  private container: HTMLElement;
  private callbacks: Sc04EngineCallbacks;
  private isSoftwareGl: boolean;
  private isNoPost: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  // pmndrs/postprocessing + N8AO pipeline (identical cinema stack to Scene 02/03, ZERO NoiseEffect!)
  private composer: EffectComposer | null = null;
  private n8aoPass: N8AOPostPass | null = null;
  private bloomEffect: BloomEffect | null = null;
  private dofEffect: DepthOfFieldEffect | null = null;
  private vignetteEffect: VignetteEffect | null = null;

  private textures: Sc04Textures;
  private palette: Sc04MaterialPalette;
  private pbrAssets: Sc04ExternalPbrAssets | null = null;
  private fallbackEnvTexture: THREE.Texture | null = null;
  private rig: Sc04RigHandle;

  // Natural Monsoon Dawn vs Warm Architect Desk Lamp + Practical Hardware Micro-Lights
  private windowKeySpot: THREE.SpotLight;
  private deskLampSpot: THREE.SpotLight;
  private monitorBounceLight: THREE.PointLight;
  private usbTokenLight: THREE.PointLight;
  private phoneAlertLight: THREE.PointLight;

  private readonly tokenIdleGreenColor = new THREE.Color('#2bc46e');
  private readonly tokenVermilionColor = new THREE.Color('#e82418');
  private readonly monitorNormalColor = new THREE.Color('#bdd0e4');
  private readonly monitorAlertColor = new THREE.Color('#d29a94');

  private timelineSec = 0;
  private isPlaying = true;
  private cameraMode: Sc04CameraId = 'cam1';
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
  private readonly _currentTarget = new THREE.Vector3(-0.14, 1.05, -0.92);

  constructor(
    container: HTMLElement,
    callbacks: Sc04EngineCallbacks,
    options: Sc04EngineInitOptions = {},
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
    this.renderer.domElement.dataset.testid = 'swift-office-canvas';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0c1118');
    this.scene.fog = new THREE.FogExp2('#101620', 0.032);

    this.fallbackEnvTexture = createFallbackMonsoonOfficePmrem(this.renderer);
    this.scene.environment = this.fallbackEnvTexture;
    this.scene.environmentIntensity = 0.24;

    this.camera = new THREE.PerspectiveCamera(37, width / height, 0.025, 18);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 0.24;
    this.controls.maxDistance = 3.0;
    this.controls.maxPolarAngle = Math.PI * 0.62;
    this.controls.minPolarAngle = 0.22;
    this.controls.enabled = false;

    // 1. Procedural High-DPI Institutional Textures & Material Palette
    this.textures = createSc04Textures(this.renderer.capabilities.getMaxAnisotropy());
    this.palette = createSc04MaterialPalette(this.textures);

    // 2. Tight 2018 Pune Bank Treasury / SWIFT Operations Cabin (zero humans)
    this.rig = buildSwiftOfficeScene(this.textures, this.palette, this.isSoftwareGl);
    this.scene.add(this.rig.group);

    // Photoreal look-dev pass: chamfered hardware edges + deterministic world-space roughness/albedo breakup
    applyPhotorealPass(this.scene, { maxBevel: 0.002, roughnessBreakup: 0.26, albedoBreakup: 0.07 });

    // =========================================================================
    // 3. NATURAL MONSOON-DAWN WARM-VS-COOL LIGHTING RIG (decay: 2)
    //    Cool 6200K Overcast Monsoon Sky through Left Venetian Blinds
    //    vs Warm 2900K Practical Architect Desk Lamp onto Printer & Token
    //    + Tightly Bounded Hardware Micro-Lights (0.22m–0.65m radius)
    // =========================================================================
    const ambientFloor = new THREE.AmbientLight('#0d121a', 0.045);
    this.scene.add(ambientFloor);

    const hemi = new THREE.HemisphereLight('#3b4e68', '#141210', 0.14);
    this.scene.add(hemi);

    // 1) Exterior Cool 6200K Monsoon Dawn Key shining through the 24 curved Venetian blind slats
    this.windowKeySpot = new THREE.SpotLight(
      '#b8d0ec',
      28.0,
      7.6,
      THREE.MathUtils.degToRad(46),
      0.42,
      2.0,
    );
    this.windowKeySpot.position.set(-2.35, 2.28, -0.45);
    this.windowKeySpot.target.position.set(0.24, 0.86, -0.82);
    this.windowKeySpot.castShadow = true;
    this.windowKeySpot.shadow.mapSize.set(
      this.isSoftwareGl ? 1024 : 2048,
      this.isSoftwareGl ? 1024 : 2048,
    );
    this.windowKeySpot.shadow.camera.near = 0.55;
    this.windowKeySpot.shadow.camera.far = 5.6;
    this.windowKeySpot.shadow.bias = -0.00035;
    this.windowKeySpot.shadow.normalBias = 0.015;
    // Overcast monsoon dawn through wet glass is a large, diffuse source: wide PCF penumbra on the
    // slat shadows and slightly lifted shadow density (sky fill reaches into the slat gaps).
    this.windowKeySpot.shadow.radius = 7.0;
    this.windowKeySpot.shadow.blurSamples = 16;
    this.windowKeySpot.shadow.intensity = 0.82;
    this.scene.add(this.windowKeySpot, this.windowKeySpot.target);

    // Soft interior monsoon skylight fill just inside the window for realistic ambient bounce
    const windowSoftFill = new THREE.SpotLight(
      '#a8c4e4',
      3.8,
      5.2,
      THREE.MathUtils.degToRad(68),
      0.92,
      2.0,
    );
    windowSoftFill.position.set(-1.42, 1.82, -0.30);
    windowSoftFill.target.position.set(0.32, 0.92, -0.78);
    this.scene.add(windowSoftFill, windowSoftFill.target);

    // Subtle cool corridor spill through the frosted right glass office partition
    const partitionSpill = new THREE.SpotLight(
      '#9eb4cc',
      2.2,
      4.4,
      THREE.MathUtils.degToRad(58),
      0.88,
      2.0,
    );
    partitionSpill.position.set(1.48, 1.92, -0.15);
    partitionSpill.target.position.set(0.38, 0.84, -0.62);
    this.scene.add(partitionSpill, partitionSpill.target);

    // 2) Warm 2900K Practical Architect Desk Lamp casting a focused downward golden pool onto printer, paper slip & USB token
    this.deskLampSpot = new THREE.SpotLight(
      '#ffb058',
      7.8,
      2.7,
      THREE.MathUtils.degToRad(48),
      0.76,
      2.0,
    );
    this.deskLampSpot.position.set(
      OFFICE_ANCHORS.lampHeadPos[0],
      OFFICE_ANCHORS.lampHeadPos[1] - 0.045,
      OFFICE_ANCHORS.lampHeadPos[2] + 0.01,
    );
    this.deskLampSpot.target.position.set(-0.48, OFFICE_ANCHORS.deskTopY, -0.75);
    this.deskLampSpot.castShadow = true;
    this.deskLampSpot.shadow.mapSize.set(1024, 1024);
    this.deskLampSpot.shadow.camera.near = 0.12;
    this.deskLampSpot.shadow.camera.far = 2.4;
    this.deskLampSpot.shadow.bias = -0.00025;
    this.deskLampSpot.shadow.normalBias = 0.010;
    this.deskLampSpot.shadow.radius = 2.4;
    this.scene.add(this.deskLampSpot, this.deskLampSpot.target);

    // Tiny warm bulb interior bounce inside the architect lamp hood
    const lampShadeBounce = new THREE.PointLight('#ffbd76', 0.16, 0.42, 2.0);
    lampShadeBounce.position.set(
      OFFICE_ANCHORS.lampHeadPos[0],
      OFFICE_ANCHORS.lampHeadPos[1] - 0.03,
      OFFICE_ANCHORS.lampHeadPos[2],
    );
    this.scene.add(lampShadeBounce);

    // GPU RectAreaLights for elongated specular highlights along the dark walnut desk & brushed aluminum frames
    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const windowRect = new THREE.RectAreaLight('#a6c4e6', 2.4, 1.55, 1.32);
      windowRect.position.set(-1.49, 1.56, -0.52);
      windowRect.lookAt(0.32, 0.94, -0.78);
      this.scene.add(windowRect);

      const partitionRect = new THREE.RectAreaLight('#8ea4bc', 0.85, 1.65, 1.45);
      partitionRect.position.set(1.50, 1.58, -0.35);
      partitionRect.lookAt(-0.15, 0.96, -0.72);
      this.scene.add(partitionRect);
    }

    // ---- Practical Localized Hardware Micro-Lights (0.22m–0.65m radius, decay: 2) ----
    // 1) Dual-monitor LCD soft bounce grazing the keyboard keycaps & matte desk pad
    this.monitorBounceLight = new THREE.PointLight('#bdd0e4', 0.16, 0.65, 2.0);
    this.monitorBounceLight.position.set(0.04, 1.00, -0.84);
    this.scene.add(this.monitorBounceLight);

    // 2) Physical USB HSM Token micro-light (tight 0.18m radius so vermilion pools on token/desk without bleeding onto keyboard)
    this.usbTokenLight = new THREE.PointLight('#2bc46e', 0.05, 0.18, 2.0);
    this.usbTokenLight.position.set(
      OFFICE_ANCHORS.usbTokenLedPos[0],
      OFFICE_ANCHORS.usbTokenLedPos[1] + 0.014,
      OFFICE_ANCHORS.usbTokenLedPos[2] + 0.006,
    );
    this.scene.add(this.usbTokenLight);

    // 3) Cisco Desk Phone urgent red alert LED micro-light (0.24m radius; pulses f216..288)
    this.phoneAlertLight = new THREE.PointLight('#ff1c14', 0.0, 0.24, 2.0);
    this.phoneAlertLight.position.set(
      OFFICE_ANCHORS.phoneAlertLedPos[0],
      OFFICE_ANCHORS.phoneAlertLedPos[1] + 0.018,
      OFFICE_ANCHORS.phoneAlertLedPos[2] + 0.012,
    );
    this.scene.add(this.phoneAlertLight);

    // 4. Cinema Post-Processing Stack (matching Scene 02/03 — ZERO NoiseEffect!)
    this.initPostProcessing(width, height);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    window.addEventListener('resize', this.handleResize);

    // Async load real Poly Haven 2K CC0 textures & HDRI
    this.readyPromise = this.loadRealAssets();

    // Register deterministic 24fps master export API on window.__DOC_ENGINE__
    const api: Sc04PublicDocEngine = {
      sceneId: 'sc04',
      fps: SC04_FPS,
      totalFrames: SC04_TOTAL_FRAMES,
      isReady: () => this.readyPromise,
      setFrame: (frameIndex: number) => this.setDeterministicFrame(frameIndex),
      setCamera: (mode: Sc04CameraId) => this.setCameraMode(mode),
      setNoPost: (noPost: boolean) => this.setNoPost(noPost),
      getState: () => evaluateSc04State(secToFrame(this.timelineSec)),
      countHumanMeshes: () => this.countHumanMeshes(),
    };
    (window as unknown as { __DOC_ENGINE__?: Sc04PublicDocEngine }).__DOC_ENGINE__ = api;

    this.applySceneAtFrame(1, 1 / SC04_FPS, true, true);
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
      this.n8aoPass.configuration.aoRadius = 0.14;
      this.n8aoPass.configuration.distanceFalloff = 1.0;
      this.n8aoPass.configuration.intensity = 1.7;
      this.n8aoPass.configuration.gammaCorrection = false;
      this.composer.addPass(this.n8aoPass);

      // Selective specular/LED bloom (threshold 1.40, intensity 0.20 -> only real LEDs & bulb glow)
      this.bloomEffect = new BloomEffect({
        mipmapBlur: true,
        luminanceThreshold: 1.40,
        luminanceSmoothing: 0.18,
        intensity: 0.20,
      });

      // World-space Depth of Field tuned dynamically per cinema lens
      this.dofEffect = new DepthOfFieldEffect(this.camera, {
        focusDistance: 1.85,
        focusRange: 2.1,
        bokehScale: 0.72,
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
      console.warn('Scene 04 post-processing fallback to direct AgX:', err);
      this.composer = null;
      this.renderer.toneMapping = THREE.AgXToneMapping;
    }
  }

  private async loadRealAssets(): Promise<boolean> {
    try {
      const pbr = await loadSc04ExternalPbrAssets(
        this.renderer,
        this.assetAbortController.signal,
      );
      if (this.isDisposed) {
        pbr.disposeAll();
        return false;
      }
      this.pbrAssets = pbr;
      this.palette.applyExternalPbr(pbr);
      applyPhotorealPass(this.scene, { maxBevel: 0.002, roughnessBreakup: 0.26, albedoBreakup: 0.07 });

      if (pbr.envMap) {
        this.scene.environment = pbr.envMap;
        this.scene.environmentIntensity = 0.11; // photoreal: HDRI fill only, prevents milky LCD glass + plaster veil
      }

      if (this.isSoftwareGl) {
        this.renderer.shadowMap.needsUpdate = true;
      }

      const curFrame = secToFrame(this.timelineSec);
      this.applySceneAtFrame(curFrame, 1 / SC04_FPS, true, true);
      this.renderFrameOnce();
      return true;
    } catch {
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

  public setDeterministicFrame(frameIndex: number): Sc04FrameState {
    const clamped = Math.max(1, Math.min(SC04_TOTAL_FRAMES, Math.round(frameIndex)));
    this.isPlaying = false;
    this.timelineSec = frameToSec(clamped);
    this.needsSnapCamera = true;
    const state = this.applySceneAtFrame(clamped, 1 / SC04_FPS, true, true);
    this.renderFrameOnce();
    return state;
  }

  public setPlaying(playing: boolean): void {
    this.isPlaying = playing;
    this.lastNow = performance.now();
  }

  public setTimelineFrame(frame: number): void {
    this.timelineSec = frameToSec(frame);
    this.applySceneAtFrame(frame, 1 / SC04_FPS, true, this.isSoftwareGl);
    this.renderFrameOnce();
  }

  public setCameraMode(mode: Sc04CameraId): void {
    this.cameraMode = mode;
    if (mode !== 'orbit') {
      this.controls.enabled = false;
      this.needsSnapCamera = true;
    } else {
      this.controls.enabled = true;
      this.controls.target.copy(this._currentTarget);
      this.controls.update();
    }
    this.applySceneAtFrame(secToFrame(this.timelineSec), 1 / SC04_FPS, true, true);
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
  ): Sc04FrameState {
    const state = evaluateSc04State(frameFloat);

    // 1. Update dual SWIFT screens, wall clock second hand, curling printer slip, USB token & phone LEDs
    this.rig.update(state);

    // 2. Subtle natural overcast cloud modulation on exterior monsoon window key (barely perceptible +/-2%)
    const cloudBreath = 1.0 + 0.018 * Math.sin(state.progress * Math.PI * 1.4);
    this.windowKeySpot.intensity = 28.0 * cloudBreath;

    // 3. Update localized practical hardware micro-lights
    this.monitorBounceLight.color
      .copy(this.monitorNormalColor)
      .lerp(this.monitorAlertColor, state.traceAlertStrength * 0.45);
    this.monitorBounceLight.intensity = 0.16 + state.traceAlertStrength * 0.03;

    if (state.tokenIdleGreen > 0.01) {
      this.usbTokenLight.color.copy(this.tokenIdleGreenColor);
      this.usbTokenLight.intensity = 0.025 + state.tokenIdleGreen * 0.04;
    } else {
      this.usbTokenLight.color.copy(this.tokenVermilionColor);
      this.usbTokenLight.intensity = 0.03 + state.tokenVermilionPulse * 0.16;
    }

    this.phoneAlertLight.intensity = state.phoneAlertPulse * 0.42;

    // 4. Camera rig evaluation & optical DoF tuning
    let targetFocusDist = 1.85;
    let targetFocusRange = 2.1;
    let targetBokehScale = 0.72;

    if (this.cameraMode !== 'orbit') {
      const pose = evaluateSc04CameraPose(this.cameraMode, frameFloat);
      this._desiredPos.set(...pose.position);
      this._desiredTarget.set(...pose.target);
      targetFocusDist = pose.focusDistance;
      targetFocusRange = pose.focusRange;
      targetBokehScale = pose.bokehScale;

      if (snapCamera || this.needsSnapCamera) {
        this.camera.position.copy(this._desiredPos);
        this._currentTarget.copy(this._desiredTarget);
        this.camera.fov = pose.fov;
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
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, pose.fov, k, dt);
      }

      this.camera.lookAt(this._currentTarget);
      this.camera.updateProjectionMatrix();
    } else {
      this.controls.update();
      this._currentTarget.copy(this.controls.target);
      targetFocusDist = this.camera.position.distanceTo(this.controls.target);
      targetFocusRange = 2.8;
      targetBokehScale = 0.38;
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
      if (this.timelineSec > SC04_DURATION_SEC) {
        this.timelineSec = 0;
      }
    }

    const frameFloat = 1 + (this.timelineSec / SC04_DURATION_SEC) * (SC04_TOTAL_FRAMES - 1);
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

    const w = window as unknown as { __DOC_ENGINE__?: Sc04PublicDocEngine };
    if (w.__DOC_ENGINE__?.sceneId === 'sc04') {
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
