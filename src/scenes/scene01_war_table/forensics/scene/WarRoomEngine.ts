import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { N8AOPass } from 'n8ao';
import { applyPhotorealPass } from '../../../shared/photorealPass';

import {
  DURATION_SEC,
  FPS,
  HEIST_ARCS,
  ORIGIN_NODE,
  STANDEE_SPECS,
  TABLE_Y,
  TOTAL_FRAMES,
  type CameraModeId,
  type HeistFrameState,
  evaluateCameraRig,
  evaluateHeistState,
  getExhibitById,
} from '../timeline';
import { createAllSceneTextures, type SceneTextures } from './textures';
import {
  buildArchivalStandee,
  buildArchitecturalBackdrop,
  buildForegroundEvidenceCluster,
  buildForensicWarTable,
  buildVectorMapAndNodes,
  createMaterialPalette,
  type MaterialPalette,
} from './props';

export type ArcVisualStyle = 'optical' | 'twine';

export interface WarRoomCallbacks {
  onFrameSync: (state: HeistFrameState) => void;
  onSelectExhibit: (exhibitId: string | null) => void;
  onArcIgnite?: (isSwift: boolean) => void;
  onContextLost?: () => void;
}

export interface DocEnginePublicApi {
  setFrame: (frameIndex: number) => HeistFrameState;
  setCamera: (mode: CameraModeId) => void;
  setClean?: (clean: boolean) => void;
  getState: () => HeistFrameState;
  readonly fps: number;
  readonly totalFrames: number;
}

declare global {
  interface Window {
    __DOC_ENGINE__?: DocEnginePublicApi;
  }
}

/**
 * Clean 35mm Cinema Lens Optics:
 * Subtle optical vignette (0.40) and micro chromatic aberration (0.00025).
 * Film grain is disabled (0.0) by default so dark shadows remain silky clean for DaVinci Resolve / FFmpeg mastering.
 */
const CinemaLensShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uGrainIntensity: { value: 0.0 },
    uVignetteDarkness: { value: 0.40 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uGrainIntensity;
    uniform float uVignetteDarkness;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      // Micro chromatic aberration (0.00025)
      float ca = 0.00025 * dist * dist;
      float r = texture2D(tDiffuse, vUv + centered * ca).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - centered * ca).b;
      vec3 col = vec3(r, g, b);

      // Optional midtone-weighted grain (0.0 by default — never lifts dark shadows into static)
      if (uGrainIntensity > 0.0001) {
        float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
        float shadowMask = smoothstep(0.03, 0.22, luma);
        float grainTick = floor(uTime * 24.0);
        float grain = (rand(vUv * 720.0 + grainTick) - 0.5) * uGrainIntensity * shadowMask;
        col += vec3(grain);
      }

      // Optical lens vignette (darkness 0.40)
      float vig = smoothstep(0.96, 0.38, dist);
      col *= mix(1.0 - uVignetteDarkness, 1.0, vig);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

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
 * Custom Dark Studio Softbox PMREM:
 * Narrow warm (3100K) + cool (6500K) strip reflections separated by matte black negative-fill cards
 * so brushed brass and smoked acrylic show crisp studio specular contrast instead of flat grey wash.
 */
function createDarkStudioSoftboxEnv(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#020305');

  // Narrow warm-neutral overhead diffuser strip (4300K)
  const topWarm = new THREE.Mesh(
    new THREE.PlaneGeometry(5.8, 0.9),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 3.3, 2.9) }),
  );
  topWarm.position.set(-0.2, 4.6, 0.2);
  topWarm.rotation.x = Math.PI / 2;
  envScene.add(topWarm);

  // Warm front-left grazing softbox card (3100K) for brass knurling & card bevels
  const leftWarm = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 1.6),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 2.7, 1.4) }),
  );
  leftWarm.position.set(-4.8, 1.8, 2.6);
  leftWarm.lookAt(0, 0.8, 0);
  envScene.add(leftWarm);

  // Cool steel-blue back-right rim strip (6500K) for smoked acrylic slab edges
  const rightCool = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 1.8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 2.1, 3.2) }),
  );
  rightCool.position.set(4.8, 2.1, -3.4);
  rightCool.lookAt(0, 0.8, 0);
  envScene.add(rightCool);

  const envRT = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return envRT.texture;
}

interface AnimatedArcObj {
  id: string;
  isSwift: boolean;
  curve: THREE.QuadraticBezierCurve3;
  tubeGeo: THREE.TubeGeometry;
  tubeMesh: THREE.Mesh;
  beadMesh: THREE.Mesh;
  hasTriggeredAudio: boolean;
}

export class WarRoomEngine {
  private container: HTMLElement;
  private callbacks: WarRoomCallbacks;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private composer: EffectComposer | null = null;
  private bokehPass: BokehPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private filmPass: ShaderPass | null = null;
  private smaaPass: SMAAPass | null = null;
  private n8aoPass: N8AOPass | null = null;

  private textures: SceneTextures;
  private palette: MaterialPalette;
  private envTexture: THREE.Texture | null = null;
  private pendantGroup: THREE.Group;

  private animatedArcs: AnimatedArcObj[] = [];
  private arcVermilionMat: THREE.MeshStandardMaterial;
  private arcTwineMat: THREE.MeshStandardMaterial;
  private puneBounceLight: THREE.PointLight;
  private interactables: THREE.Object3D[] = [];

  private totalArcIndices: number;
  private timelineSec = 0;
  private isPlaying = true;
  private cameraMode: CameraModeId = 'hero';
  private activeExhibitId: string | null = null;
  private arcStyle: ArcVisualStyle = 'optical';

  private frameId = 0;
  private isDisposed = false;
  private lastNow = performance.now();
  private lastHudSyncNow = 0;
  private pointerDownPos = { x: 0, y: 0 };

  private readonly _desiredPos = new THREE.Vector3();
  private readonly _desiredTarget = new THREE.Vector3();
  private readonly _currentTarget = new THREE.Vector3(0.06, TABLE_Y + 0.04, 0.0);
  private readonly _raycaster = new THREE.Raycaster();
  private readonly _ndc = new THREE.Vector2();
  private currentFocusDist = 1.05;
  private currentAperture = 0.0008;
  private needsSnapCamera = true;

  constructor(container: HTMLElement, callbacks: WarRoomCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Cinema AgX tone mapping (exposure 1.0)
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 0.88; // photoreal pass: low-key nocturnal exposure
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.dataset.testid = 'war-room-canvas';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    // Photoreal pass: lifted off-black (no pure crushed void) so the room depth survives AgX
    this.scene.background = new THREE.Color('#0a0d12');
    this.scene.fog = new THREE.FogExp2('#0a0d12', 0.14);

    // Custom dark studio softbox PMREM
    this.envTexture = createDarkStudioSoftboxEnv(this.renderer);
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = 0.42;

    this.camera = new THREE.PerspectiveCamera(35, width / height, 0.025, 22);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 0.24;
    this.controls.maxDistance = 3.2;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.enabled = false;

    if (!this.isSoftwareGl) {
      // WebGL2 4x MSAA HalfFloat render target to eliminate brass chamfer sparkle & shimmering
      const msaaTarget = new THREE.WebGLRenderTarget(width, height, {
        type: THREE.HalfFloatType,
        samples: 4,
      });
      this.composer = new EffectComposer(this.renderer, msaaTarget);
      this.composer.addPass(new RenderPass(this.scene, this.camera));

      // Photoreal pass: full-res N8AO contact occlusion (markers, folders, plinths sit ON the slate)
      this.n8aoPass = new N8AOPass(this.scene, this.camera, width, height);
      Object.assign(this.n8aoPass.configuration, {
        halfRes: false, aoSamples: 16, denoiseSamples: 8, denoiseRadius: 10,
        aoRadius: 0.05, distanceFalloff: 0.45, intensity: 2.7, gammaCorrection: false,
      });
      this.composer.addPass(this.n8aoPass as unknown as RenderPass);

      // Smooth focus-racked shallow Depth of Field
      this.bokehPass = new BokehPass(this.scene, this.camera, {
        focus: 1.05,
        aperture: 0.0008,
        maxblur: 0.006,
      });
      this.composer.addPass(this.bokehPass);

      // Ultra-restrained Bloom (threshold 1.15, strength 0.24 — catches tiny leading pulse bead only)
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.24,
        0.28,
        1.42,
      );
      this.composer.addPass(this.bloomPass);

      this.filmPass = new ShaderPass(CinemaLensShader);
      this.composer.addPass(this.filmPass);

      this.composer.addPass(new OutputPass());

      // Post-tone-map SMAA for razor-smooth brass edges, plinth knurling & 1.9mm routing arcs
      const pr = this.renderer.getPixelRatio();
      this.smaaPass = new SMAAPass();
      this.smaaPass.setSize(width * pr, height * pr);
      this.composer.addPass(this.smaaPass);
    }

    // 1. Procedural & Natural Earth 110m Vector Textures
    this.textures = createAllSceneTextures(
      this.renderer.capabilities.getMaxAnisotropy(),
      this.isSoftwareGl,
    );
    this.palette = createMaterialPalette(this.textures, this.isSoftwareGl);

    // 2. Grounded Architectural Evidence-Room Backdrop (dark acoustic panels + subtle frosted cabinet)
    const backdrop = buildArchitecturalBackdrop(this.scene, this.palette);
    this.pendantGroup = backdrop.pendantGroup;

    // 3. Monolithic Honed Dark Slate Table + Powder-Coated Steel Frame + Inlaid Brass Ruler
    this.scene.add(buildForensicWarTable(this.textures, this.palette));

    // 4. Verified 2018 Natural Earth Vector World Map + Low Brushed-Brass Node Pucks
    this.scene.add(buildVectorMapAndNodes(this.textures, this.palette));

    // 5. Four Geographically Anchored Knurled-Brass & Smoked-Acrylic Standees (S-01..S-04)
    STANDEE_SPECS.forEach((spec) => {
      const standee = buildArchivalStandee(spec, this.textures, this.palette);
      this.scene.add(standee);
      this.interactables.push(standee);
    });

    // 6. Grounded Foreground Real-World Artifacts (Legible Audit Dossier + Brass Paperclip, ISO Debit Card, Brass Tents)
    const fg = buildForegroundEvidenceCluster(this.textures, this.palette);
    this.scene.add(fg.group);
    this.interactables.push(...fg.interactables);

    // Photoreal look-dev pass: chamfered hardware edges + world-space roughness/albedo breakup
    applyPhotorealPass(this.scene, { maxBevel: 0.004, frequency: 2.2, roughnessBreakup: 0.24, albedoBreakup: 0.06 });

    // 7. Five Razor-Clean 1.9mm Stamp Vermilion (#C9261C) 3D Bezier Routing Arcs (60mm–140mm arch)
    // Restrained emission so they read as physical laser/ink, never a glowing red fireball!
    this.arcVermilionMat = new THREE.MeshStandardMaterial({
      color: '#a81810',
      emissive: '#c9261c',
      emissiveIntensity: 0.56,
      roughness: 0.34,
      metalness: 0.14,
    });
    this.arcTwineMat = new THREE.MeshStandardMaterial({
      color: '#7d1b14',
      emissive: '#1f0604',
      emissiveIntensity: 0.12,
      roughness: 0.92,
      metalness: 0.02,
    });

    // Tiny 3mm leading pulse bead during arc travel (NO radar ripples!)
    const beadMat = new THREE.MeshStandardMaterial({
      color: '#ffd9d4',
      emissive: '#e03526',
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });

    const tubularSegs = 72;
    const radialSegs = 8;
    this.totalArcIndices = tubularSegs * radialSegs * 6;
    const originVec = new THREE.Vector3(ORIGIN_NODE.x, TABLE_Y + 0.0055, ORIGIN_NODE.z);

    this.animatedArcs = HEIST_ARCS.map((spec) => {
      const endVec = new THREE.Vector3(spec.endX, TABLE_Y + 0.0052, spec.endZ);
      const mid = new THREE.Vector3().addVectors(originVec, endVec).multiplyScalar(0.5);
      mid.y = TABLE_Y + spec.height;

      const curve = new THREE.QuadraticBezierCurve3(originVec, mid, endVec);
      const radius = spec.isSwift ? 0.0021 : 0.00185;
      const tubeGeo = new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
      tubeGeo.setDrawRange(0, 0);

      const tubeMesh = new THREE.Mesh(tubeGeo, this.arcVermilionMat);
      this.scene.add(tubeMesh);

      const beadMesh = new THREE.Mesh(new THREE.SphereGeometry(0.003, 10, 8), beadMat);
      beadMesh.visible = false;
      this.scene.add(beadMesh);

      return {
        id: spec.id,
        isSwift: Boolean(spec.isSwift),
        curve,
        tubeGeo,
        tubeMesh,
        beadMesh,
        hasTriggeredAudio: false,
      };
    });

    // 8. Motivated Low-Key Cinema Lighting Rig (Kill the Flat Bright Wash)
    // Near-zero ambient fill (#05070B, intensity 0.05)
    // Photoreal: a whisper of cool room bounce so the honed slate reads as stone, not a #000 void
    const hemiFill = new THREE.HemisphereLight('#2a3446', '#0d0c0b', 0.3);
    this.scene.add(hemiFill);

    // Tight 38° Overhead Pool (4300K warm-neutral, penumbra 0.78) strictly pooling onto War Table center
    const overheadPool = new THREE.SpotLight('#fff0dc', 8.2, 4.6, THREE.MathUtils.degToRad(46), 0.92, 1.55); // soft-edged pool reaching the table rim
    overheadPool.position.set(0.06, TABLE_Y + 1.46, 0.02);
    overheadPool.target.position.set(0.06, TABLE_Y, 0.02);
    overheadPool.castShadow = !this.isSoftwareGl;
    overheadPool.shadow.mapSize.set(2048, 2048);
    overheadPool.shadow.bias = -0.00025;
    overheadPool.shadow.normalBias = 0.008;
    this.scene.add(overheadPool, overheadPool.target);

    // Warm 3100K low-angle grazing key from front-left catching paper edges, ISO card bevels, brass ruler & knurling
    const grazingKey = new THREE.SpotLight('#ffd099', 2.4, 2.4, THREE.MathUtils.degToRad(34), 0.76, 1.45);
    grazingKey.position.set(-1.26, TABLE_Y + 0.34, 0.86);
    grazingKey.target.position.set(-0.46, TABLE_Y + 0.01, 0.24);
    this.scene.add(grazingKey, grazingKey.target);

    // Restrained 6500K steel-blue back-right rim solely to trace beveled rims of smoked acrylic slabs
    const coolRim = new THREE.DirectionalLight('#9ec0eb', 0.72);
    coolRim.position.set(1.65, TABLE_Y + 0.62, -1.55);
    coolRim.target.position.set(0.08, TABLE_Y + 0.06, -0.04);
    this.scene.add(coolRim, coolRim.target);

    // Subtle short-radius (0.19m) low-intensity Stamp Vermilion bounce light over Pune (ZERO red fireball!)
    this.puneBounceLight = new THREE.PointLight('#b81c14', 0.04, 0.19, 2.0);
    this.puneBounceLight.position.set(ORIGIN_NODE.x, TABLE_Y + 0.022, ORIGIN_NODE.z);
    this.scene.add(this.puneBounceLight);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    window.addEventListener('resize', this.handleResize);

    // Register deterministic 24fps master-plate API on window.__DOC_ENGINE__
    window.__DOC_ENGINE__ = {
      fps: FPS,
      totalFrames: TOTAL_FRAMES,
      setFrame: (frameIndex: number) => this.setDeterministicFrame(frameIndex),
      setCamera: (mode: CameraModeId) => this.setCameraMode(mode),
      getState: () => evaluateHeistState(this.timelineSec),
    };

    this.applySceneAtTime(0, 0.016, true, true);
    this.lastNow = performance.now();
    this.scheduleNextFrame();
  }

  /**
   * Strictly deterministic 24fps frame stepper (frame 1..240) for clean-plate Playwright + FFmpeg capture
   */
  public setDeterministicFrame(frameIndex: number): HeistFrameState {
    const clampedFrame = Math.max(1, Math.min(TOTAL_FRAMES, Math.round(frameIndex)));
    const targetSec = ((clampedFrame - 1) / (TOTAL_FRAMES - 1)) * DURATION_SEC;
    this.isPlaying = false;
    this.timelineSec = targetSec;
    this.needsSnapCamera = true;
    this.applySceneAtTime(this.timelineSec, 1 / FPS, true, true);
    this.renderFrameOnce();
    return evaluateHeistState(this.timelineSec);
  }

  public setPlaying(playing: boolean): void {
    this.isPlaying = playing;
    this.lastNow = performance.now();
  }

  public setTimelineSec(sec: number): void {
    const prevSec = this.timelineSec;
    this.timelineSec = Math.max(0, Math.min(DURATION_SEC, sec));
    if (this.timelineSec < prevSec) {
      this.animatedArcs.forEach((a) => {
        a.hasTriggeredAudio = false;
      });
    }
    this.applySceneAtTime(this.timelineSec, 1 / FPS, true, this.isSoftwareGl);
    this.renderFrameOnce();
  }

  public setCameraMode(mode: CameraModeId): void {
    this.cameraMode = mode;
    this.pendantGroup.visible = mode !== 'overhead';
    if (mode !== 'orbit') {
      this.activeExhibitId = null;
      this.controls.enabled = false;
      this.needsSnapCamera = true;
    } else {
      this.activeExhibitId = null;
      this.controls.enabled = true;
      this.controls.target.copy(this._currentTarget);
      this.controls.update();
    }
    this.applySceneAtTime(this.timelineSec, 1 / FPS, true, true);
    this.renderFrameOnce();
  }

  public focusExhibit(exhibitId: string | null): void {
    this.activeExhibitId = exhibitId;
    if (exhibitId) {
      this.pendantGroup.visible = true;
      this.controls.enabled = false;
      if (this.isSoftwareGl) {
        this.needsSnapCamera = true;
      }
    } else if (this.cameraMode === 'orbit') {
      this.controls.enabled = true;
    }
    this.applySceneAtTime(this.timelineSec, 1 / FPS, true, this.isSoftwareGl);
    this.renderFrameOnce();
  }

  public setArcStyle(style: ArcVisualStyle): void {
    this.arcStyle = style;
    this.animatedArcs.forEach((arc) => {
      arc.tubeMesh.material = style === 'twine' ? this.arcTwineMat : this.arcVermilionMat;
    });
    this.renderFrameOnce();
  }

  private renderFrameOnce(): void {
    if (this.isDisposed) return;
    if (this.isSoftwareGl || !this.composer) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer.render();
    }
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist > 6) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this._ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this._ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this._raycaster.setFromCamera(this._ndc, this.camera);
    const hits = this._raycaster.intersectObjects(this.interactables, true);
    if (hits.length > 0) {
      let node: THREE.Object3D | null = hits[0].object;
      while (node && !node.userData.exhibitId) {
        node = node.parent;
      }
      if (node?.userData.exhibitId) {
        const id = String(node.userData.exhibitId);
        this.focusExhibit(id);
        this.callbacks.onSelectExhibit(id);
      }
    }
  };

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
    if (this.composer && this.bloomPass) {
      this.composer.setSize(width, height);
      this.bloomPass.setSize(width, height);
      if (this.smaaPass) {
        const pr = this.renderer.getPixelRatio();
        this.smaaPass.setSize(width * pr, height * pr);
        this.n8aoPass?.setSize(width, height);
      }
    }
  };

  private applySceneAtTime(tSec: number, dt: number, forceHud: boolean, snapCamera: boolean): void {
    const state = evaluateHeistState(tSec);

    this.animatedArcs.forEach((arc, i) => {
      const progress = state.arcProgress[i] ?? 0;
      const drawCount = Math.floor((progress * this.totalArcIndices) / 6) * 6;
      arc.tubeGeo.setDrawRange(0, drawCount);

      if (progress > 0.02 && !arc.hasTriggeredAudio) {
        arc.hasTriggeredAudio = true;
        if (this.isPlaying) {
          this.callbacks.onArcIgnite?.(arc.isSwift);
        }
      }

      if (this.arcStyle === 'optical' && progress > 0.015 && progress < 0.985) {
        arc.beadMesh.visible = true;
        arc.curve.getPointAt(progress, arc.beadMesh.position);
      } else {
        arc.beadMesh.visible = false;
      }
    });

    this.puneBounceLight.intensity = this.arcStyle === 'optical' ? state.hubIntensity : 0.06;

    let targetFocusDist = 1.05;
    let targetAperture = 0.0008;

    const exhibit = getExhibitById(this.activeExhibitId);
    if (exhibit) {
      this._desiredPos.set(...exhibit.focusPos);
      this._desiredTarget.set(...exhibit.focusTarget);
      targetFocusDist = exhibit.focusDistance;
      targetAperture = 0.0014;

      const shouldSnap = snapCamera || this.needsSnapCamera;
      if (shouldSnap) {
        this.camera.position.copy(this._desiredPos);
        this._currentTarget.copy(this._desiredTarget);
        this.camera.fov = 30;
        this.currentFocusDist = targetFocusDist;
        this.currentAperture = targetAperture;
      } else {
        const k = 4.2;
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this._desiredPos.x, k, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this._desiredPos.y, k, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this._desiredPos.z, k, dt);
        this._currentTarget.x = THREE.MathUtils.damp(this._currentTarget.x, this._desiredTarget.x, k, dt);
        this._currentTarget.y = THREE.MathUtils.damp(this._currentTarget.y, this._desiredTarget.y, k, dt);
        this._currentTarget.z = THREE.MathUtils.damp(this._currentTarget.z, this._desiredTarget.z, k, dt);
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 30, k, dt);
      }
      this.camera.lookAt(this._currentTarget);
      this.camera.updateProjectionMatrix();
      this.needsSnapCamera = false;
    } else if (this.cameraMode !== 'orbit') {
      const rig = evaluateCameraRig(this.cameraMode, tSec);
      this._desiredPos.set(...rig.position);
      this._desiredTarget.set(...rig.target);
      targetFocusDist = rig.focusDistance;
      targetAperture = rig.aperture;

      if (snapCamera || this.needsSnapCamera) {
        this.camera.position.copy(this._desiredPos);
        this._currentTarget.copy(this._desiredTarget);
        this.camera.fov = rig.fov;
        this.currentFocusDist = targetFocusDist;
        this.currentAperture = targetAperture;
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
      if (rig.rollRad !== 0) {
        this.camera.rotation.z += rig.rollRad;
      }
      this.camera.updateProjectionMatrix();
    } else {
      this.controls.update();
      this._currentTarget.copy(this.controls.target);
      targetFocusDist = this.camera.position.distanceTo(this.controls.target);
      targetAperture = 0.00045;
    }

    if (this.bokehPass) {
      this.currentFocusDist = THREE.MathUtils.damp(this.currentFocusDist, targetFocusDist, 5.5, dt);
      this.currentAperture = THREE.MathUtils.damp(this.currentAperture, targetAperture, 5.5, dt);
      const uniforms = this.bokehPass.uniforms as Record<string, { value: number }>;
      if (uniforms.focus) uniforms.focus.value = this.currentFocusDist;
      if (uniforms.aperture) uniforms.aperture.value = this.currentAperture;
    }

    if (this.filmPass) {
      this.filmPass.uniforms.uTime.value = tSec;
    }

    const now = performance.now();
    if (forceHud || now - this.lastHudSyncNow >= 85) {
      this.lastHudSyncNow = now;
      this.callbacks.onFrameSync(state);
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

    if (this.isPlaying) {
      this.timelineSec += dt;
      if (this.timelineSec > DURATION_SEC) {
        this.timelineSec = 0;
        this.animatedArcs.forEach((a) => {
          a.hasTriggeredAudio = false;
        });
      }
    }

    this.applySceneAtTime(this.timelineSec, dt, false, false);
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
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    if (window.__DOC_ENGINE__) {
      delete window.__DOC_ENGINE__;
    }

    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    window.removeEventListener('resize', this.handleResize);

    this.controls.dispose();
    this.textures.disposeAll();
    this.palette.disposeAll();
    this.arcVermilionMat.dispose();
    this.arcTwineMat.dispose();
    this.envTexture?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
