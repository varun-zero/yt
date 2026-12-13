import * as THREE from 'three';
import {
  HEIST_ARCS,
  MAP_CENTER_X,
  MAP_CENTER_Z,
  MAP_DEPTH,
  MAP_WIDTH,
  ORIGIN_NODE,
  STANDEE_SPECS,
  TABLE_Y,
  type StandeeSpec,
} from '../timeline';
import type { SceneTextures } from './textures';

export interface MaterialPalette {
  blackSteel: THREE.MeshStandardMaterial;
  agedBrass: THREE.MeshStandardMaterial;
  knurledBrass: THREE.MeshStandardMaterial;
  slate: THREE.MeshStandardMaterial;
  kraftPaper: THREE.MeshStandardMaterial;
  vermilionTrim: THREE.MeshStandardMaterial;
  smokedAcrylic: THREE.MeshPhysicalMaterial;
  smokedAcrylicFresnel: THREE.ShaderMaterial;
  contactShadowMat: THREE.MeshBasicMaterial;
  disposeAll: () => void;
}

export function createMaterialPalette(
  textures: SceneTextures,
  isSoftwareGl: boolean,
): MaterialPalette {
  // Matte powder-coated black steel (#14161A, roughness 0.55)
  const blackSteel = new THREE.MeshStandardMaterial({
    color: '#14161a',
    roughness: 0.55,
    metalness: 0.78,
  });

  // Aged brushed brass (#B89246, metalness 0.85, roughness 0.34, smooth anisotropic grain)
  // Photoreal pass: brass is a conductor -> metalness 1.0; anisotropic brushing along the rail axis.
  const agedBrass = new THREE.MeshPhysicalMaterial({
    color: '#b8914a',
    roughness: 0.42,
    metalness: 1.0,
    anisotropy: 0.55,
    roughnessMap: textures.brassBrush.roughnessMap,
    bumpMap: textures.brassBrush.bumpMap,
    bumpScale: 0.00038,
  });

  // Slightly deeper machined knurl brass for vertical plinth flutes
  const knurledBrass = new THREE.MeshPhysicalMaterial({
    color: '#9a783a',
    roughness: 0.38,
    metalness: 1.0,
    anisotropy: 0.3,
  });

  // Seamless monolithic honed dark slate (#0F1217 to #181C23, wide smooth honed satin)
  // Photoreal pass: honed slate is a dielectric (metalness 0) with a satin sheen (~0.55 roughness),
  // deepened albedo and a faint sealer coat so the overhead pool draws a soft broad highlight.
  const slate = new THREE.MeshPhysicalMaterial({
    map: textures.slate.map,
    color: '#8a8f98',
    roughnessMap: textures.slate.roughnessMap,
    bumpMap: textures.slate.bumpMap,
    bumpScale: 0.0016,
    roughness: 0.66,
    metalness: 0.0,
    specularIntensity: 0.7,
    clearcoat: 0.12,
    clearcoatRoughness: 0.55,
  });

  // Warm unbleached archival kraft folder (#967751, matte fibrous roughness 0.86)
  const kraftPaper = new THREE.MeshStandardMaterial({
    color: '#967751',
    roughness: 0.86,
    metalness: 0.0,
  });

  // Stamp Vermilion (#C9261C) — disciplined sole accent color
  const vermilionTrim = new THREE.MeshStandardMaterial({
    color: '#c9261c',
    emissive: '#8f1912',
    emissiveIntensity: 0.32,
    roughness: 0.36,
    metalness: 0.12,
  });

  // Smoked polished optical acrylic slab (deep charcoal glass body + high-IOR clearcoat sheen)
  const smokedAcrylic = new THREE.MeshPhysicalMaterial({
    color: '#1e2530',
    emissive: '#0c1118',
    emissiveIntensity: isSoftwareGl ? 0.34 : 0.18,
    roughness: 0.06,
    metalness: 0.05,
    transparent: true,
    opacity: isSoftwareGl ? 0.44 : 0.36,
    transmission: isSoftwareGl ? 0 : 0.78,
    thickness: 0.022,
    ior: 1.52,
    reflectivity: 1.0,
    specularIntensity: 1.0,
    specularColor: new THREE.Color('#dce8f7'),
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 2.3,
    depthWrite: false,
  });

  // View-dependent Fresnel, studio bevel edge refraction & plinth-slot TIR for smoked acrylic slabs
  const smokedAcrylicFresnel = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uSlabHeight: { value: 0.136 },
      uCoolRimColor: { value: new THREE.Color('#b6cce6') },
      uWarmKeyColor: { value: new THREE.Color('#dec8a4') },
      uPlinthTirColor: { value: new THREE.Color('#c9261c') },
      uRimDir: { value: new THREE.Vector3(0.68, 0.42, -0.60).normalize() },
      uKeyDir: { value: new THREE.Vector3(-0.72, 0.38, 0.58).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalNormal;
      varying vec3 vLocalPos;

      void main() {
        vLocalNormal = normalize(normal);
        vLocalPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uSlabHeight;
      uniform vec3 uCoolRimColor;
      uniform vec3 uWarmKeyColor;
      uniform vec3 uPlinthTirColor;
      uniform vec3 uRimDir;
      uniform vec3 uKeyDir;

      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalNormal;
      varying vec3 vLocalPos;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(vViewDir);
        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);

        // True physical Fresnel term (Schlick-style curve tuned for IOR 1.52 acrylic)
        float fresnel = pow(1.0 - ndotv, 2.75);

        // Isolate chamfered 45° bevels & perimeter thickness walls from flat front/back faces
        float bevelMask = 1.0 - smoothstep(0.68, 0.96, abs(vLocalNormal.z));

        // Directional studio softbox catchlights on bevels (6500K cool rim + 3100K warm grazing key)
        vec3 Hrim = normalize(uRimDir + V);
        vec3 Hkey = normalize(uKeyDir + V);
        float specRim = pow(max(dot(N, Hrim), 0.0), 22.0);
        float specKey = pow(max(dot(N, Hkey), 0.0), 18.0);
        float rimWrap = max(dot(N, uRimDir) * 0.5 + 0.5, 0.0);
        float keyWrap = max(dot(N, uKeyDir) * 0.5 + 0.5, 0.0);

        // Crisp physical edge highlight combining Fresnel + directional studio bevel catchlights
        vec3 edgeTint = mix(uCoolRimColor, uWarmKeyColor, 0.34 * keyWrap);
        float edgeStrength = bevelMask * (0.28 + 0.52 * fresnel + 0.42 * specRim + 0.32 * specKey);
        vec3 col = edgeTint * edgeStrength;

        // Subtle studio vertical glass reflection gradient across flat smoked face (separates glass from dark wall)
        float hNorm = clamp(vLocalPos.y / max(uSlabHeight, 0.001), 0.0, 1.0);
        float faceSheen = (1.0 - bevelMask) * (0.042 + 0.14 * fresnel + 0.045 * smoothstep(0.15, 0.92, hNorm) * rimWrap);
        col += uCoolRimColor * faceSheen;

        // Subtle total internal reflection (TIR) at bottom 22mm where acrylic seats into brass/vermilion slot
        float bottomFade = exp(-max(vLocalPos.y, 0.0) * 38.0);
        float tirEdge = bottomFade * (0.16 + 0.62 * bevelMask);
        col += uPlinthTirColor * tirEdge * 0.52;

        float alpha = clamp(length(col) * 1.15, 0.0, 0.88);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
  });

  const disposeAll = () => {
    blackSteel.dispose();
    agedBrass.dispose();
    knurledBrass.dispose();
    slate.dispose();
    kraftPaper.dispose();
    vermilionTrim.dispose();
    smokedAcrylic.dispose();
    smokedAcrylicFresnel.dispose();
    contactShadowMat.dispose();
  };

  return {
    blackSteel,
    agedBrass,
    knurledBrass,
    slate,
    kraftPaper,
    vermilionTrim,
    smokedAcrylic,
    smokedAcrylicFresnel,
    contactShadowMat,
    disposeAll,
  };
}

function addContactShadow(
  parent: THREE.Object3D,
  w: number,
  d: number,
  mat: THREE.MeshBasicMaterial,
  yOffset = 0.00035,
): void {
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = yOffset;
  parent.add(shadow);
}

function createRoundedRectShape(width: number, height: number, radius: number, centeredY = false): THREE.Shape {
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = centeredY ? -height / 2 : 0;
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

/**
 * Grounded Architectural Evidence-Room Backdrop (2.2m behind table):
 * Matte dark charcoal acoustic/concrete panels with vertical architectural reveal seams,
 * plus a dimly-lit frosted archival glass cabinet & bare steel shelving out of focus in deep shadow (3–6% luminance).
 * ZERO conspiracy corkboards, ZERO scribbled newspapers.
 */
export function buildArchitecturalBackdrop(
  scene: THREE.Scene,
  palette: MaterialPalette,
): { pendantGroup: THREE.Group } {
  // Rear architectural acoustic panels lifted subtly to ~5–7% dark charcoal-slate so glass slabs & shelving separate cleanly
  const wallMat = new THREE.MeshStandardMaterial({
    color: '#181e26',
    emissive: '#0b0e14',
    emissiveIntensity: 0.48,
    roughness: 0.90,
    metalness: 0.04,
  });
  const seamMat = new THREE.MeshStandardMaterial({
    color: '#05070a',
    roughness: 0.95,
    metalness: 0.05,
  });

  // Back architectural wall composed of recessed dark acoustic/concrete panels (2.2m behind table)
  const panelCount = 9;
  const panelW = 0.94;
  for (let i = 0; i < panelCount; i++) {
    const px = (i - (panelCount - 1) / 2) * (panelW + 0.016);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(panelW, 3.8, 0.04), wallMat);
    panel.position.set(px, 1.85, -2.22);
    panel.receiveShadow = true;
    scene.add(panel);
  }
  const backingWall = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 4.0), seamMat);
  backingWall.position.set(0, 1.85, -2.25);
  scene.add(backingWall);

  // Side walls & dark concrete floor
  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 4.0), wallMat);
  leftWall.position.set(-3.4, 1.85, 0.4);
  leftWall.rotation.y = Math.PI / 2;
  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 4.0), wallMat);
  rightWall.position.set(3.4, 1.85, 0.4);
  rightWall.rotation.y = -Math.PI / 2;
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(9.2, 7.0),
    new THREE.MeshStandardMaterial({ color: '#080a0d', roughness: 0.88, metalness: 0.05 }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(leftWall, rightWall, floor);

  // Subtle bare powder-coated steel archival shelving & frosted cabinet in deep shadow (right-back)
  const shelfGroup = new THREE.Group();
  shelfGroup.position.set(1.18, 0, -2.02);

  const postGeo = new THREE.BoxGeometry(0.028, 2.25, 0.028);
  [
    [-0.58, -0.18],
    [0.58, -0.18],
    [-0.58, 0.18],
    [0.58, 0.18],
  ].forEach(([sx, sz]) => {
    const post = new THREE.Mesh(postGeo, palette.blackSteel);
    post.position.set(sx, 1.125, sz);
    shelfGroup.add(post);
  });

  const shelfGeo = new THREE.BoxGeometry(1.18, 0.018, 0.38);
  [0.55, 1.05, 1.55, 2.05].forEach((sy) => {
    const shelf = new THREE.Mesh(shelfGeo, palette.blackSteel);
    shelf.position.y = sy;
    shelfGroup.add(shelf);
  });

  // Dimly-lit frosted archival glass cabinet door inset (very low 4% luminance strictly for depth separation)
  const frostedGlassMat = new THREE.MeshStandardMaterial({
    color: '#181f29',
    emissive: '#101620',
    emissiveIntensity: 0.28,
    roughness: 0.48,
    metalness: 0.1,
    transparent: true,
    opacity: 0.55,
  });
  const cabinetDoor = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.96), frostedGlassMat);
  cabinetDoor.position.set(0, 1.55, 0.195);
  shelfGroup.add(cabinetDoor);
  scene.add(shelfGroup);

  // Overhead blackened-steel studio housing (hidden automatically in CAM_02_Overhead_Map)
  const pendantGroup = new THREE.Group();
  pendantGroup.position.set(0.06, TABLE_Y + 1.58, 0.0);
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.045, 0.18), palette.blackSteel);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.8, 10), palette.blackSteel);
  stem.position.y = 0.4;
  pendantGroup.add(housing, stem);
  scene.add(pendantGroup);

  return { pendantGroup };
}

/**
 * Seamless Monolithic Honed Dark Slate War Table + Powder-Coated Black Steel Frame
 * + Inlaid Aged Brushed-Brass Front-Edge Millimeter Ruler
 */
export function buildForensicWarTable(
  textures: SceneTextures,
  palette: MaterialPalette,
): THREE.Group {
  const group = new THREE.Group();

  const tableW = 2.34;
  const tableD = 1.24;
  const topThick = 0.048;

  // Monolithic honed dark slate slab
  const slateTop = new THREE.Mesh(new THREE.BoxGeometry(tableW, topThick, tableD), palette.slate);
  slateTop.position.set(0, TABLE_Y - topThick / 2, 0);
  slateTop.receiveShadow = true;
  group.add(slateTop);

  // Matte powder-coated black steel architectural perimeter frame
  const railT = 0.022;
  const railH = topThick + 0.006;
  const frontRail = new THREE.Mesh(
    new THREE.BoxGeometry(tableW + railT * 2, railH, railT),
    palette.blackSteel,
  );
  frontRail.position.set(0, TABLE_Y - topThick / 2 - 0.002, tableD / 2 + railT / 2);
  const backRail = frontRail.clone();
  backRail.position.z = -(tableD / 2 + railT / 2);
  const leftRail = new THREE.Mesh(new THREE.BoxGeometry(railT, railH, tableD), palette.blackSteel);
  leftRail.position.set(-(tableW / 2 + railT / 2), TABLE_Y - topThick / 2 - 0.002, 0);
  const rightRail = leftRail.clone();
  rightRail.position.x = tableW / 2 + railT / 2;
  group.add(frontRail, backRail, leftRail, rightRail);

  // Heavy structural black-steel legs
  const legGeo = new THREE.BoxGeometry(0.056, TABLE_Y - topThick, 0.056);
  [
    [-1.04, -0.50],
    [1.04, -0.50],
    [-1.04, 0.50],
    [1.04, 0.50],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, palette.blackSteel);
    leg.position.set(lx, (TABLE_Y - topThick) / 2, lz);
    group.add(leg);
  });

  // Inlaid aged brushed-brass millimeter ruler flush along front slate edge
  const rulerTopMat = new THREE.MeshStandardMaterial({
    map: textures.brassRuler,
    roughnessMap: textures.brassBrush.roughnessMap,
    roughness: 0.36,
    metalness: 0.84,
  });
  const ruler = new THREE.Mesh(
    new THREE.BoxGeometry(1.76, 0.002, 0.032),
    [
      palette.agedBrass,
      palette.agedBrass,
      rulerTopMat,
      palette.agedBrass,
      palette.agedBrass,
      palette.agedBrass,
    ],
  );
  ruler.position.set(0.06, TABLE_Y + 0.001, 0.545);
  ruler.receiveShadow = true;
  group.add(ruler);

  return group;
}

/**
 * Real Natural Earth 110m 2018 Vector Map + Low Brushed-Brass Node Pucks (10mm Ø × 4mm H)
 */
export function buildVectorMapAndNodes(
  textures: SceneTextures,
  palette: MaterialPalette,
): THREE.Group {
  const group = new THREE.Group();

  const mapMat = new THREE.MeshStandardMaterial({
    map: textures.worldMap.map,
    bumpMap: textures.worldMap.bumpMap,
    bumpScale: 0.00042,
    roughnessMap: textures.worldMap.roughnessMap,
    roughness: 0.88,
    metalness: 0.03,
  });

  // Crisp inset archival map sheet flush on slate (hairline brass recess border)
  const mapMesh = new THREE.Mesh(new THREE.PlaneGeometry(MAP_WIDTH, MAP_DEPTH), mapMat);
  mapMesh.rotation.x = -Math.PI / 2;
  mapMesh.position.set(MAP_CENTER_X, TABLE_Y + 0.001, MAP_CENTER_Z);
  mapMesh.receiveShadow = true;
  group.add(mapMesh);

  // Pune Origin Brass Node Puck (14mm Ø × 4.5mm H) with hairline vermilion ring
  const originGroup = new THREE.Group();
  originGroup.position.set(ORIGIN_NODE.x, TABLE_Y + 0.001, ORIGIN_NODE.z);
  addContactShadow(originGroup, 0.028, 0.028, palette.contactShadowMat);
  const originPuck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.007, 0.0076, 0.0045, 24),
    palette.agedBrass,
  );
  originPuck.position.y = 0.00225;
  originPuck.castShadow = true;
  const originRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.0074, 0.0008, 8, 24),
    palette.vermilionTrim,
  );
  originRing.rotation.x = Math.PI / 2;
  originRing.position.y = 0.0044;
  originGroup.add(originPuck, originRing);
  group.add(originGroup);

  // Low Brushed-Brass Destination Node Pucks (10mm Ø × 4mm H) at all 5 verified cities
  const destPuckGeo = new THREE.CylinderGeometry(0.005, 0.0054, 0.004, 20);
  const destCapGeo = new THREE.CylinderGeometry(0.0022, 0.0022, 0.0008, 14);
  HEIST_ARCS.forEach((arc) => {
    const nGroup = new THREE.Group();
    nGroup.position.set(arc.endX, TABLE_Y + 0.001, arc.endZ);
    addContactShadow(nGroup, 0.020, 0.020, palette.contactShadowMat);

    const puck = new THREE.Mesh(destPuckGeo, palette.agedBrass);
    puck.position.y = 0.002;
    puck.castShadow = true;

    const centerDot = new THREE.Mesh(destCapGeo, palette.vermilionTrim);
    centerDot.position.y = 0.0042;

    nGroup.add(puck, centerDot);
    group.add(nGroup);
  });

  return group;
}

/**
 * Locked Standee Architecture (S-01..S-04):
 * Circular knurled aged brushed-brass plinth with recessed hairline Stamp Vermilion ring,
 * angled brass nameplate, and thin beveled smoked acrylic slab holding clean clinical
 * monochrome halftone silhouette + minimal technical dossier card (emissiveIntensity <= 0.25).
 */
export function buildArchivalStandee(
  spec: StandeeSpec,
  textures: SceneTextures,
  palette: MaterialPalette,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(spec.x, TABLE_Y + 0.001, spec.z);
  group.rotation.y = spec.yaw;
  group.userData.exhibitId = spec.id;

  const plinthR = 0.040;
  const plinthH = 0.022;

  addContactShadow(group, plinthR * 2.5, plinthR * 2.5, palette.contactShadowMat);

  // 1. Matte powder-coated black steel lower skirt
  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(plinthR, plinthR + 0.0018, 0.0045, 40),
    palette.blackSteel,
  );
  skirt.position.y = 0.00225;
  skirt.castShadow = true;
  skirt.receiveShadow = true;
  group.add(skirt);

  // 2. Inner brushed-brass core cylinder
  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(plinthR - 0.0015, plinthR - 0.001, 0.015, 40),
    palette.agedBrass,
  );
  core.position.y = 0.0115;
  core.castShadow = true;
  group.add(core);

  // 3. 72 Machined vertical knurl flutes wrapping around the brass plinth
  const fluteCount = 72;
  const fluteGeo = new THREE.BoxGeometry(0.0013, 0.0125, 0.0017);
  const fluteAngles: number[] = [];
  for (let i = 0; i < fluteCount; i++) {
    const a = (i / fluteCount) * Math.PI * 2;
    const frontDelta = Math.atan2(Math.sin(a), Math.cos(a));
    if (Math.abs(frontDelta) < 0.36) continue;
    fluteAngles.push(a);
  }
  const knurlMesh = new THREE.InstancedMesh(fluteGeo, palette.knurledBrass, fluteAngles.length);
  const dummy = new THREE.Object3D();
  fluteAngles.forEach((angle, idx) => {
    dummy.position.set(
      Math.sin(angle) * (plinthR - 0.0005),
      0.0115,
      Math.cos(angle) * (plinthR - 0.0005),
    );
    dummy.rotation.set(0, angle, 0);
    dummy.updateMatrix();
    knurlMesh.setMatrixAt(idx, dummy.matrix);
  });
  knurlMesh.instanceMatrix.needsUpdate = true;
  group.add(knurlMesh);

  // 4. Upper chamfered brushed-brass top cap + recessed hairline Stamp Vermilion ring
  const topCap = new THREE.Mesh(
    new THREE.CylinderGeometry(plinthR - 0.0035, plinthR - 0.001, 0.0032, 40),
    palette.agedBrass,
  );
  topCap.position.y = plinthH - 0.0016;
  topCap.receiveShadow = true;
  group.add(topCap);

  const vermilionRing = new THREE.Mesh(
    new THREE.TorusGeometry(plinthR - 0.0042, 0.0009, 10, 40),
    palette.vermilionTrim,
  );
  vermilionRing.rotation.x = Math.PI / 2;
  vermilionRing.position.y = plinthH - 0.0005;
  group.add(vermilionRing);

  // Dark machined slot on top cap
  const slot = new THREE.Mesh(
    new THREE.BoxGeometry(plinthR * 1.68, 0.0012, 0.0055),
    palette.blackSteel,
  );
  slot.position.y = plinthH + 0.0002;
  group.add(slot);

  // 5. Angled brushed-brass nameplate ("S-01" .. "S-04")
  const plaqueTex = textures.standeePlaques[spec.id];
  if (plaqueTex) {
    const plaqueGroup = new THREE.Group();
    plaqueGroup.position.set(0, 0.010, plinthR + 0.001);
    plaqueGroup.rotation.x = -0.26;
    const plaqueBacking = new THREE.Mesh(
      new THREE.BoxGeometry(0.028, 0.011, 0.0022),
      palette.agedBrass,
    );
    const plaqueFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.026, 0.0095),
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        roughness: 0.38,
        metalness: 0.72,
      }),
    );
    plaqueFace.position.z = 0.0012;
    plaqueGroup.add(plaqueBacking, plaqueFace);
    group.add(plaqueGroup);
  }

  // 6. Beveled 4.6mm Smoked Optical Acrylic Slab (rounded corners + 4-segment chamfer) + Physical Fresnel Shell
  const slabW = 0.072;
  const slabH = 0.136;
  const slabT = 0.0046;
  const slabShape = createRoundedRectShape(slabW, slabH, 0.0048, false);
  const slabGeo = new THREE.ExtrudeGeometry(slabShape, {
    depth: slabT,
    bevelEnabled: true,
    bevelThickness: 0.0011,
    bevelSize: 0.0011,
    bevelSegments: 4,
    curveSegments: 16,
  });
  slabGeo.translate(0, 0, -slabT / 2);

  const slabMesh = new THREE.Mesh(slabGeo, palette.smokedAcrylic);
  slabMesh.position.y = plinthH - 0.001;
  slabMesh.renderOrder = 2;
  group.add(slabMesh);

  // Physical Fresnel + chamfer bevel specular + plinth-slot TIR edge highlight shell
  const fresnelShell = new THREE.Mesh(slabGeo, palette.smokedAcrylicFresnel);
  fresnelShell.position.y = plinthH - 0.001;
  fresnelShell.scale.set(1.002, 1.001, 1.02);
  fresnelShell.renderOrder = 4;
  group.add(fresnelShell);

  const dispTex = textures.standeeDisplays[spec.id];
  if (dispTex) {
    // Restrained cool-white readability (emissiveIntensity: 0.22 <= 0.25, ZERO neon glow)
    const dispMat = new THREE.MeshStandardMaterial({
      map: dispTex,
      emissiveMap: dispTex,
      // Acid-etched frosting is a diffuse scatterer, not a light source: low self-glow, frosted roughness
      emissive: new THREE.Color('#dfe5ee'),
      emissiveIntensity: 0.07,
      transparent: true,
      opacity: 0.9,
      roughness: 0.62,
      metalness: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const dispPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(slabW * 0.94, slabH * 0.94),
      dispMat,
    );
    dispPlane.position.set(0, plinthH + slabH * 0.49, 0.0003);
    dispPlane.renderOrder = 3;
    group.add(dispPlane);
  }

  return group;
}

/**
 * Grounded Forensic Artifacts (ZERO clichés: no magnifying glass, no USB stick, no pen, no yellow cardboard tents):
 * 1. Unbleached archival kraft folder + real legible 2048x2800 switch audit sheet + real 3D bent brass wire paperclip
 * 2. Exact ISO/IEC 7810 ID-1 rounded-bevel matte obsidian PVC debit card (85.6mm x 53.98mm x 0.9mm)
 * 3. Two folded 60° machined brushed-brass A-frame evidence tents (E-01, E-02, 42mm x 38mm)
 */
export function buildForegroundEvidenceCluster(
  textures: SceneTextures,
  palette: MaterialPalette,
): { group: THREE.Group; interactables: THREE.Object3D[] } {
  const group = new THREE.Group();
  const interactables: THREE.Object3D[] = [];

  // 1. Unbleached Archival Kraft Folder + Real Legible Switch Audit Sheet + Bent Brass Wire Paperclip (E-02)
  const dossierGroup = new THREE.Group();
  dossierGroup.position.set(-0.74, TABLE_Y + 0.0006, 0.20);
  dossierGroup.rotation.y = 0.20;
  dossierGroup.userData.exhibitId = 'dossier';
  addContactShadow(dossierGroup, 0.29, 0.37, palette.contactShadowMat);

  // Slightly open archival kraft folder cover + folder tab
  const folderBase = new THREE.Mesh(new THREE.BoxGeometry(0.236, 0.0024, 0.308), palette.kraftPaper);
  folderBase.position.y = 0.0012;
  folderBase.castShadow = true;
  folderBase.receiveShadow = true;
  dossierGroup.add(folderBase);

  const folderTab = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.0024, 0.018), palette.kraftPaper);
  folderTab.position.set(-0.068, 0.0012, -0.162);
  dossierGroup.add(folderTab);

  // Subtle under-sheet for realistic multi-page paper stack thickness
  const underSheet = new THREE.Mesh(
    new THREE.BoxGeometry(0.214, 0.0014, 0.288),
    new THREE.MeshStandardMaterial({ color: '#aba18e', roughness: 0.88, metalness: 0.0 }),
  );
  underSheet.position.set(0.002, 0.0031, 0.002);
  underSheet.rotation.y = 0.014;
  dossierGroup.add(underSheet);

  // Crisp 2048x2800 legible toned laser audit sheet (#B8AE9B)
  const auditSheet = new THREE.Mesh(
    new THREE.BoxGeometry(0.214, 0.0012, 0.288),
    new THREE.MeshStandardMaterial({
      map: textures.auditLedger.map,
      bumpMap: textures.auditLedger.bumpMap,
      bumpScale: 0.0009,
      roughness: 0.86,
      metalness: 0.0,
    }),
  );
  auditSheet.position.set(0.003, 0.0044, 0.001);
  auditSheet.rotation.y = -0.012;
  auditSheet.castShadow = true;
  auditSheet.receiveShadow = true;
  dossierGroup.add(auditSheet);

  // Real 3D bent brushed-brass wire paperclip fastening upper-left corner of audit sheet
  const clipPts = [
    new THREE.Vector3(-0.088, 0.0056, -0.116),
    new THREE.Vector3(-0.088, 0.0056, -0.144),
    new THREE.Vector3(-0.082, 0.0057, -0.149),
    new THREE.Vector3(-0.075, 0.0057, -0.144),
    new THREE.Vector3(-0.075, 0.0056, -0.111),
    new THREE.Vector3(-0.080, 0.0056, -0.107),
    new THREE.Vector3(-0.085, 0.0056, -0.111),
    new THREE.Vector3(-0.085, 0.0056, -0.136),
  ];
  const clipCurve = new THREE.CatmullRomCurve3(clipPts, false, 'catmullrom', 0.15);
  const paperclip = new THREE.Mesh(
    new THREE.TubeGeometry(clipCurve, 44, 0.00055, 8, false),
    palette.agedBrass,
  );
  paperclip.castShadow = true;
  dossierGroup.add(paperclip);

  group.add(dossierGroup);
  interactables.push(dossierGroup);

  // 2. Exact ISO/IEC 7810 ID-1 Cloned Debit Card (85.6mm × 53.98mm × 0.9mm, 3.18mm rounded corners)
  const cardGroup = new THREE.Group();
  cardGroup.position.set(-0.46, TABLE_Y + 0.0006, 0.34);
  cardGroup.rotation.y = -0.12;
  cardGroup.userData.exhibitId = 'card';
  addContactShadow(cardGroup, 0.106, 0.072, palette.contactShadowMat);

  const cardW = 0.0856;
  const cardD = 0.05398;
  const cardT = 0.0009;
  const cardShape = createRoundedRectShape(cardW, cardD, 0.00318, true);
  const cardGeo = new THREE.ExtrudeGeometry(cardShape, {
    depth: cardT,
    bevelEnabled: true,
    bevelThickness: 0.00025,
    bevelSize: 0.00025,
    bevelSegments: 2,
    curveSegments: 10,
  });
  cardGeo.rotateX(-Math.PI / 2);

  // Normalize top face UVs cleanly to [0..1] across exact ISO card bounds
  const posAttr = cardGeo.attributes.position as THREE.BufferAttribute;
  const uvArr = new Float32Array(posAttr.count * 2);
  for (let i = 0; i < posAttr.count; i++) {
    const px = posAttr.getX(i);
    const pz = posAttr.getZ(i);
    uvArr[i * 2] = (px + cardW / 2) / cardW;
    uvArr[i * 2 + 1] = 1 - (pz + cardD / 2) / cardD;
  }
  cardGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));

  const cardMat = new THREE.MeshStandardMaterial({
    map: textures.clonedCard.map,
    roughnessMap: textures.clonedCard.roughnessMap,
    bumpMap: textures.clonedCard.bumpMap,
    bumpScale: 0.0006,
    roughness: 0.94, // multiplied by ~0.36 roughnessMap => 0.34 satin PVC
    metalness: 0.14,
  });
  const cardMesh = new THREE.Mesh(cardGeo, cardMat);
  cardMesh.position.y = 0.0003;
  cardMesh.castShadow = true;
  cardMesh.receiveShadow = true;
  cardGroup.add(cardMesh);

  // Subtle 2mm Stamp Vermilion front diagnostic bevel strip along card front edge
  const edgeAccent = new THREE.Mesh(
    new THREE.BoxGeometry(cardW - 0.006, 0.0011, 0.0006),
    palette.vermilionTrim,
  );
  edgeAccent.position.set(0, 0.00075, cardD / 2 + 0.0001);
  cardGroup.add(edgeAccent);

  group.add(cardGroup);
  interactables.push(cardGroup);

  // 3. Folded 60° Machined Brushed-Brass A-Frame Evidence Tents (E-01, E-02: 42mm × 38mm, chamfered edges)
  const buildBrassTent = (code: string, tx: number, tz: number, tyaw: number) => {
    const tGroup = new THREE.Group();
    tGroup.position.set(tx, TABLE_Y + 0.0006, tz);
    tGroup.rotation.y = tyaw;
    addContactShadow(tGroup, 0.056, 0.048, palette.contactShadowMat);

    const tentFaceMat = new THREE.MeshStandardMaterial({
      map: textures.brassTents[code],
      roughnessMap: textures.brassBrush.roughnessMap,
      roughness: 0.34,
      metalness: 0.84,
    });

    const leafW = 0.042;
    const leafH = 0.038;
    const leafT = 0.0018;
    // 60° apex angle => each leaf tilts 30° (0.5236 rad) from vertical
    const halfAngle = Math.PI / 6;
    const centerY = (leafH / 2) * Math.cos(halfAngle);
    const centerZ = (leafH / 2) * Math.sin(halfAngle);

    const leafMats = [
      palette.agedBrass,
      palette.agedBrass,
      palette.agedBrass,
      palette.agedBrass,
      tentFaceMat,
      palette.agedBrass,
    ];
    const leafGeo = new THREE.BoxGeometry(leafW, leafH, leafT);

    const frontLeaf = new THREE.Mesh(leafGeo, leafMats);
    frontLeaf.position.set(0, centerY, centerZ);
    frontLeaf.rotation.x = -halfAngle;
    frontLeaf.castShadow = true;
    frontLeaf.receiveShadow = true;

    const backLeaf = new THREE.Mesh(leafGeo, leafMats);
    backLeaf.position.set(0, centerY, -centerZ);
    backLeaf.rotation.order = 'YXZ';
    backLeaf.rotation.y = Math.PI;
    backLeaf.rotation.x = -halfAngle;
    backLeaf.castShadow = true;

    // Chamfered top spine cap sealing the 60° machined bend cleanly
    const spine = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0013, 0.0013, leafW, 12),
      palette.agedBrass,
    );
    spine.rotation.z = Math.PI / 2;
    spine.position.y = leafH * Math.cos(halfAngle);

    tGroup.add(frontLeaf, backLeaf, spine);
    group.add(tGroup);
  };

  buildBrassTent('E-01', -0.34, 0.35, 0.22);
  buildBrassTent('E-02', -0.89, 0.06, 0.32);

  return { group, interactables };
}
