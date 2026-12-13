import * as THREE from 'three';
import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';

/**
 * 2018 Indian ATM-cabin CCTV look (Hikvision / CP Plus HD-TVI 720p dome on a 4/8-ch DVR).
 *
 * Display-referred: runs in its own EffectPass AFTER AgX tone mapping, because a DVR records the
 * camera's already-encoded 8-bit video. Everything is deterministic (sensor noise is hashed from
 * uFrame, never Math.random), so setFrame(n) always returns the same pixels.
 *
 * Signal chain modelled, in order:
 *  1. 2.8 mm wide lens: barrel distortion + slight corner softness and fall-off.
 *  2. 1/3" CMOS at 1280x720 resampled to 1920x1080: lower-res luma, chroma at half that again
 *     (4:2:0 + analog HD-TVI chroma bandwidth -> colour bleeds sideways past edges).
 *  3. Auto-exposure / WDR on a cheap sensor: lifted blacks, clipped highlights, desaturated,
 *     slightly cool-green white balance under the 4400K troffer.
 *  4. Sensor noise (luma-weighted, stronger in shadows) + DVR H.264 macroblocking (16 px blocks,
 *     visible as faint flat tiles in dark gradients).
 *  5. OSD (date/time, camera name) burned in by the DVR on undistorted screen coordinates.
 */
const fragmentShader = /* glsl */ `
uniform float uFrame;
uniform vec2 uSensorRes;
uniform sampler2D uOsd;
uniform float uDistortion;
uniform float uOn;

float h12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 barrel(vec2 uv) {
  vec2 d = uv - 0.5;
  d.x *= resolution.x / resolution.y;
  float r2 = dot(d, d);
  float k = uDistortion;
  // scale < 1 so the warped image still fills the frame (corners pull in from beyond the edge)
  vec2 w = d * (1.0 + k * r2) / (1.0 + k * 0.62);
  w.x /= resolution.x / resolution.y;
  return w + 0.5;
}

vec3 sampleSensor(vec2 uv, vec2 res) {
  // resample onto the sensor grid with a small tent filter (soft 720p optics + lens MTF)
  vec2 px = 1.0 / res;
  vec3 c = texture2D(inputBuffer, uv).rgb * 0.40;
  c += texture2D(inputBuffer, uv + vec2(px.x, 0.0)).rgb * 0.15;
  c += texture2D(inputBuffer, uv - vec2(px.x, 0.0)).rgb * 0.15;
  c += texture2D(inputBuffer, uv + vec2(0.0, px.y)).rgb * 0.15;
  c += texture2D(inputBuffer, uv - vec2(0.0, px.y)).rgb * 0.15;
  return c;
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  // Pass-through for cinema cameras (this pass stays last in the chain so it owns the screen output)
  if (uOn < 0.5) { outputColor = inputColor; return; }
  vec2 suv = barrel(uv);

  // 1/2. luma at sensor res, chroma at ~1/2 horizontal res with a sideways smear
  vec3 base = sampleSensor(suv, uSensorRes);
  vec3 chromaSrc = vec3(0.0);
  float cw = 0.0;
  for (int i = -3; i <= 3; i++) {
    float w = 1.0 - abs(float(i)) / 4.0;
    chromaSrc += texture2D(inputBuffer, suv + vec2(float(i) * 2.2 / uSensorRes.x, 0.0)).rgb * w;
    cw += w;
  }
  chromaSrc /= cw;
  const vec3 LW = vec3(0.299, 0.587, 0.114);
  float Y = dot(base, LW);
  vec3 chroma = chromaSrc - dot(chromaSrc, LW);
  vec3 col = Y + chroma * 0.62; // 3. cheap sensor saturation

  // 3. auto-gain: lifted, slightly green-black floor; hard-knee highlight clip; cool WB
  col = col * 1.22 - 0.012;
  col = mix(vec3(0.042, 0.050, 0.046), vec3(1.0), clamp(col, 0.0, 1.0));
  col = min(col * vec3(0.96, 1.0, 1.02), vec3(0.97));
  col = pow(col, vec3(0.92));

  // 1. lens fall-off and soft corners
  vec2 dc = uv - 0.5;
  col *= 1.0 - dot(dc, dc) * 0.55;

  // 4. H.264 macroblocking: a few levels of quantisation inside 16 px blocks in dark flats
  vec2 blk = floor(uv * resolution / 16.0);
  float blkAvg = dot(sampleSensor((blk + 0.5) * 16.0 / resolution, uSensorRes * 0.25), LW);
  float flatness = smoothstep(0.08, 0.0, abs(Y - blkAvg)) * smoothstep(0.35, 0.05, Y);
  col = mix(col, col + (blkAvg - Y) * 0.55, flatness * 0.5);

  // 4. sensor noise, deterministic per frame, sensor-pixel sized, heavier in shadows
  vec2 np = floor(suv * uSensorRes);
  float n = h12(np + uFrame * 17.31) + h12(np * 1.7 + uFrame * 3.13) - 1.0;
  // 3D-DNR on the camera leaves only soft shadow grain
  float nAmp = mix(0.026, 0.006, smoothstep(0.0, 0.5, Y));
  col += n * nAmp;
  // faint chroma noise (colour speckle typical of night-mode sensors)
  col += (vec3(h12(np + 11.0 + uFrame), h12(np + 23.0 + uFrame), h12(np + 37.0 + uFrame)) - 0.5) * 0.009;

  // 5. OSD burned in on undistorted coordinates
  vec4 osd = texture2D(uOsd, uv);
  col = mix(col, osd.rgb, osd.a);

  outputColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export class CctvEffect extends Effect {
  constructor(osdTexture: THREE.Texture) {
    super('CctvEffect', fragmentShader, {
      blendFunction: BlendFunction.NORMAL,
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map<string, THREE.Uniform>([
        ['uFrame', new THREE.Uniform(0)],
        ['uSensorRes', new THREE.Uniform(new THREE.Vector2(1280, 720))],
        ['uOsd', new THREE.Uniform(osdTexture)],
        ['uDistortion', new THREE.Uniform(0.34)],
        ['uOn', new THREE.Uniform(0)],
      ]),
    });
  }

  setActive(on: boolean): void {
    (this.uniforms.get('uOn') as THREE.Uniform).value = on ? 1 : 0;
  }

  setFrame(frame: number): void {
    (this.uniforms.get('uFrame') as THREE.Uniform).value = frame;
  }
}

/**
 * Hikvision-style DVR on-screen display, as Indian bank installers configured it in 2018:
 * top-left "DD-MM-YYYY Day HH:MM:SS", bottom-right camera name. White glyphs with a thin dark
 * edge (the DVR's "transparent & not flashing" OSD mode), no player chrome, no REC badge.
 */
export class CctvOsd {
  readonly texture: THREE.CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private last = '';

  constructor(
    private readonly cameraName = 'COSMOS BANK ATM S1CN4419',
    private readonly date = '11-08-2018 Sat',
  ) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1920;
    this.canvas.height = 1080;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.NoColorSpace; // composited display-referred, after tone mapping
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
  }

  /** time: "HH:MM:SS" */
  update(time: string): void {
    if (time === this.last) return;
    this.last = time;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, 1920, 1080);
    // DVR OSD glyphs are rendered at the 720p stream size then scaled: blocky-ish sans, wide tracking
    ctx.font = 'bold 44px "Arial Narrow", Arial, "Helvetica Neue", sans-serif';
    ctx.textBaseline = 'top';
    ctx.lineJoin = 'round';
    const draw = (text: string, x: number, y: number, align: CanvasTextAlign) => {
      ctx.textAlign = align;
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(16,16,16,0.85)';
      ctx.strokeText(text, x, y);
      ctx.fillStyle = 'rgba(244,244,244,0.96)';
      ctx.fillText(text, x, y);
    };
    draw(`${this.date} ${time}`, 52, 44, 'left');
    draw(this.cameraName, 1868, 1080 - 44 - 46, 'right');
    this.texture.needsUpdate = true;
  }
}
