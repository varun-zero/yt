import * as THREE from 'three';
import {
  ATM_ANCHOR,
  CARD_DIMS,
  VESTIBULE_BOUNDS,
  type Sc02FrameState,
} from './timeline';
import type { Sc02Textures } from './textures';
import type { Sc02ExternalPbrAssets } from './pbrAssets';

export interface Sc02MaterialPalette {
  slateWall: THREE.MeshStandardMaterial;
  slateFloor: THREE.MeshPhysicalMaterial;
  seamDark: THREE.MeshStandardMaterial;
  blackSteel: THREE.MeshPhysicalMaterial;
  gunmetal: THREE.MeshPhysicalMaterial;
  brushedStainless: THREE.MeshPhysicalMaterial;
  cardSlotWornSteel: THREE.MeshPhysicalMaterial;
  agedBrass: THREE.MeshPhysicalMaterial;
  cosmosKioskNavy: THREE.MeshStandardMaterial;
  atmAbsGrey: THREE.MeshPhysicalMaterial;
  atmAbsWorn: THREE.MeshPhysicalMaterial;
  atmChassisDark: THREE.MeshPhysicalMaterial;
  vermilionAccent: THREE.MeshStandardMaterial;
  contactShadowMat: THREE.MeshBasicMaterial;
  applyExternalPbr: (pbr: Sc02ExternalPbrAssets) => void;
  disposeAll: () => void;
}

export function createSc02MaterialPalette(textures: Sc02Textures): Sc02MaterialPalette {
  const slateWall = new THREE.MeshStandardMaterial({
    color: '#20252e',
    map: textures.slateWall.map,
    roughnessMap: textures.slateWall.roughnessMap,
    bumpMap: textures.slateWall.bumpMap,
    bumpScale: 0.0014,
    roughness: 0.86,
    metalness: 0.05,
  });

  // 0.60m x 0.60m vitrified floor tiles with scuffed foot-traffic roughness (0.22-0.48)
  const slateFloor = new THREE.MeshPhysicalMaterial({
    color: '#d4dae4',
    map: textures.slateFloor.map,
    roughnessMap: textures.slateFloor.roughnessMap,
    bumpMap: textures.slateFloor.bumpMap,
    bumpScale: 0.0018,
    roughness: 1.0, // driven directly by roughnessMap (0.22..0.48 + 0.87 grout)
    metalness: 0.04,
    clearcoat: 0.24,
    clearcoatRoughness: 0.26,
    envMapIntensity: 0.95,
  });

  const seamDark = new THREE.MeshStandardMaterial({
    color: '#080a0e',
    roughness: 0.92,
    metalness: 0.04,
  });

  const blackSteel = new THREE.MeshPhysicalMaterial({
    color: '#171b22',
    roughness: 0.44,
    metalness: 0.82,
    anisotropy: 0.35,
    envMapIntensity: 1.3,
  });

  const gunmetal = new THREE.MeshPhysicalMaterial({
    color: '#343a45',
    roughnessMap: textures.brushedMetal.roughnessMap,
    normalMap: textures.brushedMetal.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.42, // photoreal: real HDRI exposes over-mirrored brushing; satin it down
    metalness: 0.86,
    anisotropy: 0.3,
    clearcoat: 0.06,
    clearcoatRoughness: 0.32,
    envMapIntensity: 0.95,
  });

  const brushedStainless = new THREE.MeshPhysicalMaterial({
    color: '#adb6c4',
    roughnessMap: textures.brushedMetal.roughnessMap,
    normalMap: textures.brushedMetal.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.28,
    metalness: 0.92,
    anisotropy: 0.78,
    clearcoat: 0.06,
    clearcoatRoughness: 0.26,
    envMapIntensity: 1.95,
  });

  // Hero Card-Slot Anisotropic Scratched Brushed Stainless Steel
  const cardSlotWornSteel = new THREE.MeshPhysicalMaterial({
    color: '#b4bdc9',
    roughnessMap: textures.cardSlotWear.roughnessMap,
    normalMap: textures.cardSlotWear.normalMap,
    normalScale: new THREE.Vector2(0.72, 0.72),
    roughness: 0.28,
    metalness: 0.92,
    anisotropy: 0.78,
    clearcoat: 0.08,
    clearcoatRoughness: 0.24,
    envMapIntensity: 2.25,
  });

  const agedBrass = new THREE.MeshPhysicalMaterial({
    color: '#c8a252',
    roughnessMap: textures.brushedMetal.roughnessMap,
    normalMap: textures.brushedMetal.normalMap,
    normalScale: new THREE.Vector2(0.38, 0.38),
    roughness: 0.34,
    metalness: 0.85,
    anisotropy: 0.58,
    clearcoat: 0.08,
    clearcoatRoughness: 0.28,
    envMapIntensity: 2.1,
  });

  // Deep authentic Cosmos Bank navy-blue matte-satin ACP panels with subtle brushed-metal grain
  const cosmosKioskNavy = new THREE.MeshStandardMaterial({
    color: '#0e213e',
    roughnessMap: textures.brushedMetal.roughnessMap,
    normalMap: textures.brushedMetal.normalMap,
    normalScale: new THREE.Vector2(0.08, 0.08),
    roughness: 0.44,
    metalness: 0.22,
    envMapIntensity: 0.78,
  });

  // Two-tone NCR/Diebold industrial gunmetal-grey ABS (#363C47)
  const atmAbsGrey = new THREE.MeshPhysicalMaterial({
    color: '#363c47',
    roughnessMap: textures.brushedMetal.roughnessMap,
    normalMap: textures.brushedMetal.normalMap,
    normalScale: new THREE.Vector2(0.14, 0.14),
    roughness: 0.52,
    metalness: 0.16,
    clearcoat: 0.06,
    clearcoatRoughness: 0.44,
    envMapIntensity: 1.0,
  });

  // Subtle baked contact-wear ABS (smoother 0.26 rubbed sheen on wrist ledge & privacy wings)
  const atmAbsWorn = new THREE.MeshPhysicalMaterial({
    color: '#3a414d',
    roughnessMap: textures.brushedMetal.roughnessMap,
    normalMap: textures.brushedMetal.normalMap,
    normalScale: new THREE.Vector2(0.10, 0.10),
    roughness: 0.26,
    metalness: 0.20,
    clearcoat: 0.18,
    clearcoatRoughness: 0.26,
    envMapIntensity: 1.25,
  });

  // Matte industrial charcoal lower safe vault & inner fascia (#1C2028)
  const atmChassisDark = new THREE.MeshPhysicalMaterial({
    color: '#1c2028',
    roughnessMap: textures.brushedMetal.roughnessMap,
    roughness: 0.52,
    metalness: 0.36,
    clearcoat: 0.06,
    clearcoatRoughness: 0.44,
    envMapIntensity: 1.05,
  });

  const vermilionAccent = new THREE.MeshStandardMaterial({
    color: '#d92b21',
    emissive: '#6e110c',
    emissiveIntensity: 0.16,
    roughness: 0.34,
    metalness: 0.06,
  });

  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
  });

  const disposeAll = () => {
    [
      slateWall,
      slateFloor,
      seamDark,
      blackSteel,
      gunmetal,
      brushedStainless,
      cardSlotWornSteel,
      agedBrass,
      cosmosKioskNavy,
      atmAbsGrey,
      atmAbsWorn,
      atmChassisDark,
      vermilionAccent,
      contactShadowMat,
    ].forEach((m) => m.dispose());
  };

  const applyExternalPbr = (pbr: Sc02ExternalPbrAssets) => {
    // Real Poly Haven 2K CC0 painted plaster wall scan graded deep moody night plaster
    slateWall.color.set('#4a515c'); // dark 3 AM painted plaster, lifted off the black void
    slateWall.map = pbr.plasteredWall.map;
    slateWall.normalMap = pbr.plasteredWall.normalMap;
    slateWall.normalScale = new THREE.Vector2(0.75, 0.75);
    slateWall.roughnessMap = pbr.plasteredWall.roughnessMap;
    slateWall.aoMap = null;
    slateWall.bumpMap = null;
    slateWall.roughness = 0.92;
    slateWall.metalness = 0.02;
    slateWall.envMapIntensity = 0.30;
    slateWall.needsUpdate = true;

    // Real Poly Haven 2K CC0 interior_tiles scan graded muted warm-stone + scuffed foot-traffic roughness mask
    slateFloor.color.set('#80868f');
    slateFloor.map = pbr.interiorTiles.map;
    slateFloor.normalMap = pbr.interiorTiles.normalMap;
    slateFloor.normalScale = new THREE.Vector2(0.58, 0.58);
    slateFloor.roughnessMap = textures.slateFloor.roughnessMap;
    slateFloor.bumpMap = textures.slateFloor.bumpMap;
    slateFloor.bumpScale = 0.0014;
    slateFloor.roughness = 1.0; // driven by scuffed foot-traffic roughness mask (0.20 edges -> 0.48 worn standing spot)
    slateFloor.clearcoat = 0.28;
    slateFloor.clearcoatRoughness = 0.24;
    slateFloor.envMapIntensity = 0.85;
    slateFloor.needsUpdate = true;

    // Clean brushed stainless steel (rich metallic tone, zero blown-out white glare under AgX)
    brushedStainless.color.set('#848e9b');
    brushedStainless.map = null;
    brushedStainless.normalMap = textures.brushedMetal.normalMap;
    brushedStainless.normalScale = new THREE.Vector2(0.45, 0.45);
    brushedStainless.roughnessMap = textures.brushedMetal.roughnessMap;
    brushedStainless.aoMap = null;
    brushedStainless.roughness = 0.32;
    brushedStainless.metalness = 0.90;
    brushedStainless.anisotropy = 0.78;
    brushedStainless.envMapIntensity = 1.45;
    brushedStainless.needsUpdate = true;

    // Hero brushed-steel card throat: darker machined steel + card-scrape micro-scratches so green/vermilion rim & gold chip pop!
    cardSlotWornSteel.color.set('#737c89');
    cardSlotWornSteel.map = null;
    cardSlotWornSteel.normalMap = textures.cardSlotWear.normalMap;
    cardSlotWornSteel.normalScale = new THREE.Vector2(0.80, 0.80);
    cardSlotWornSteel.roughnessMap = textures.cardSlotWear.roughnessMap;
    cardSlotWornSteel.aoMap = null;
    cardSlotWornSteel.roughness = 0.34;
    cardSlotWornSteel.metalness = 0.90;
    cardSlotWornSteel.anisotropy = 0.80;
    cardSlotWornSteel.envMapIntensity = 1.45;
    cardSlotWornSteel.needsUpdate = true;

    // Clean dark machined anodized gunmetal (bezels, keypad deck, cash bay surround)
    gunmetal.color.set('#262c36');
    gunmetal.map = null;
    gunmetal.normalMap = textures.brushedMetal.normalMap;
    gunmetal.normalScale = new THREE.Vector2(0.32, 0.32);
    gunmetal.roughnessMap = textures.brushedMetal.roughnessMap;
    gunmetal.aoMap = null;
    gunmetal.roughness = 0.38;
    gunmetal.metalness = 0.84;
    gunmetal.envMapIntensity = 1.35;
    gunmetal.needsUpdate = true;

    // Authentic Indian NCR SelfServ 22 dark industrial pewter-graphite powder-coated ABS (NO flat plastic white!)
    atmAbsGrey.color.set('#3d4551');
    atmAbsGrey.normalMap = textures.brushedMetal.normalMap;
    atmAbsGrey.normalScale = new THREE.Vector2(0.14, 0.14);
    atmAbsGrey.roughnessMap = textures.brushedMetal.roughnessMap;
    atmAbsGrey.roughness = 0.54;
    atmAbsGrey.metalness = 0.16;
    atmAbsGrey.clearcoat = 0.08;
    atmAbsGrey.clearcoatRoughness = 0.42;
    atmAbsGrey.envMapIntensity = 0.78;
    atmAbsGrey.needsUpdate = true;

    atmChassisDark.normalMap = textures.brushedMetal.normalMap;
    atmChassisDark.normalScale = new THREE.Vector2(0.18, 0.18);
    atmChassisDark.roughnessMap = textures.brushedMetal.roughnessMap;
    atmChassisDark.roughness = 0.52;
    atmChassisDark.metalness = 0.34;
    atmChassisDark.envMapIntensity = 0.95;
    atmChassisDark.needsUpdate = true;

    blackSteel.normalMap = textures.brushedMetal.normalMap;
    blackSteel.normalScale = new THREE.Vector2(0.28, 0.28);
    blackSteel.roughnessMap = textures.brushedMetal.roughnessMap;
    blackSteel.roughness = 0.42;
    blackSteel.metalness = 0.84;
    blackSteel.envMapIntensity = 1.35;
    blackSteel.needsUpdate = true;

    agedBrass.color.set('#cca454');
    agedBrass.normalMap = textures.brushedMetal.normalMap;
    agedBrass.normalScale = new THREE.Vector2(0.42, 0.42);
    agedBrass.roughnessMap = textures.brushedMetal.roughnessMap;
    agedBrass.roughness = 0.34;
    agedBrass.metalness = 0.85;
    agedBrass.envMapIntensity = 2.6;
    agedBrass.needsUpdate = true;
  };

  return {
    slateWall,
    slateFloor,
    seamDark,
    blackSteel,
    gunmetal,
    brushedStainless,
    cardSlotWornSteel,
    agedBrass,
    cosmosKioskNavy,
    atmAbsGrey,
    atmAbsWorn,
    atmChassisDark,
    vermilionAccent,
    contactShadowMat,
    applyExternalPbr,
    disposeAll,
  };
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const rr = Math.min(r, w * 0.45, h * 0.45);
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + rr, y);
  s.lineTo(x + w - rr, y);
  s.quadraticCurveTo(x + w, y, x + w, y + rr);
  s.lineTo(x + w, y + h - rr);
  s.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  s.lineTo(x + rr, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - rr);
  s.lineTo(x, y + rr);
  s.quadraticCurveTo(x, y, x + rr, y);
  return s;
}

function makeBeveledBox(dx: number, dy: number, dz: number, bevel = 0.0025): THREE.BufferGeometry {
  const b = Math.min(bevel, dx * 0.22, dy * 0.22, dz * 0.22);
  const shape = createRoundedRectShape(Math.max(0.001, dz - b * 2), Math.max(0.001, dy - b * 2), b);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, dx - b * 2),
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.rotateY(Math.PI / 2);
  geo.translate(-(dx - b * 2) / 2, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

export interface VestibuleSetHandle {
  group: THREE.Group;
  updateEnvironment: (state: Sc02FrameState) => void;
}

/**
 * 01_Set_CosmosCabin: Tight Pune/Maharashtra Indian ATM Kiosk Interior (2.25m W x 2.50m D x 2.65m H)
 *  - Scuffed vitrified 0.60m x 0.60m tile floor strictly at Y = 0.000m
 *  - Beveled aluminum-framed frosted PUSH / PULL glass door + exterior 2.5m night street depth plane
 *    with animated 3:00 AM passing-car headlight sweep across the frosted bands
 *  - Wall-mounted chamfered Split AC indoor unit at Y = 2.24m with dim standby LED
 *  - Brushed-steel receipt trash bin filled with crumpled receipts + 1 stray curled floor receipt
 *  - Ceiling CCTV dome camera (+0.88, 2.54, -0.96) with tiny dim red diode
 */
export function buildVestibuleSet(
  palette: Sc02MaterialPalette,
  textures: Sc02Textures,
  isSoftwareGl: boolean,
): VestibuleSetHandle {
  const group = new THREE.Group();
  group.name = '01_Set_CosmosCabin';

  const { minX, maxX, minZ, maxZ, height } = VESTIBULE_BOUNDS;
  const depthX = maxX - minX; // 2.50m
  const widthZ = maxZ - minZ; // 2.25m
  const centerX = (minX + maxX) / 2;
  const centerZ = (minZ + maxZ) / 2;

  // 1. Vitrified Tile Floor strictly at Y = 0.000m
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(depthX, widthZ), palette.slateFloor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(centerX, 0.0, centerZ);
  floor.receiveShadow = true;
  group.add(floor);

  // 2. Dark recessed backing behind modular back wall (leaving door opening clear on minZ!)
  const backWallBacking = new THREE.Mesh(new THREE.PlaneGeometry(widthZ, height), palette.seamDark);
  backWallBacking.rotation.y = Math.PI / 2;
  backWallBacking.position.set(minX - 0.024, height / 2, centerZ);
  group.add(backWallBacking);

  // 3. Modular Matte Commercial Wall Panels behind ATM (minX wall)
  const gap = 0.003;
  const slabThick = 0.018;
  const backCols = 3;
  const backRows = 4;
  const bColW = widthZ / backCols;
  const bRowH = (height - 0.08) / backRows;
  for (let c = 0; c < backCols; c++) {
    for (let r = 0; r < backRows; r++) {
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(slabThick, bRowH - gap, bColW - gap),
        palette.slateWall,
      );
      slab.position.set(minX - slabThick / 2, 0.08 + (r + 0.5) * bRowH, minZ + (c + 0.5) * bColW);
      slab.receiveShadow = true;
      group.add(slab);
    }
  }

  // 4. Side Wall (minZ = -1.12m) with Real Opening for Frosted PUSH / PULL Glass Entrance Door
  const solidSideW = 1.44;
  const solidSidePanel = new THREE.Mesh(
    new THREE.BoxGeometry(solidSideW, height - 0.08, slabThick),
    palette.slateWall,
  );
  solidSidePanel.position.set(minX + solidSideW / 2, 0.08 + (height - 0.08) / 2, minZ - slabThick / 2);
  solidSidePanel.receiveShadow = true;
  group.add(solidSidePanel);

  const doorHeaderW = depthX - solidSideW;
  const doorHeaderH = height - 2.12;
  const doorHeaderPanel = new THREE.Mesh(
    new THREE.BoxGeometry(doorHeaderW, doorHeaderH, slabThick),
    palette.slateWall,
  );
  doorHeaderPanel.position.set(
    minX + solidSideW + doorHeaderW / 2,
    2.12 + doorHeaderH / 2,
    minZ - slabThick / 2,
  );
  doorHeaderPanel.receiveShadow = true;
  group.add(doorHeaderPanel);

  // Beveled Anodized Aluminum-Framed Frosted PUSH / PULL Glass Door
  const doorGroup = new THREE.Group();
  doorGroup.name = 'PROP_Indian_ATM_Glass_Door';
  const doorCenterX = minX + solidSideW + doorHeaderW / 2;
  const doorW = doorHeaderW - 0.05;
  const doorH = 2.12;
  doorGroup.position.set(doorCenterX, doorH / 2, minZ + 0.008);

  const aluMat = new THREE.MeshPhysicalMaterial({
    color: '#282e38',
    roughness: 0.34,
    metalness: 0.84,
    anisotropy: 0.45,
    envMapIntensity: 1.6,
  });

  const frameT = 0.050;
  const topRail = new THREE.Mesh(makeBeveledBox(doorW, frameT, 0.044, 0.004), aluMat);
  topRail.position.y = doorH / 2 - frameT / 2;
  const botRail = new THREE.Mesh(makeBeveledBox(doorW, 0.098, 0.044, 0.004), aluMat);
  botRail.position.y = -doorH / 2 + 0.049;
  const leftStile = new THREE.Mesh(makeBeveledBox(frameT, doorH, 0.044, 0.004), aluMat);
  leftStile.position.x = -doorW / 2 + frameT / 2;
  const rightStile = new THREE.Mesh(makeBeveledBox(frameT, doorH, 0.044, 0.004), aluMat);
  rightStile.position.x = doorW / 2 - frameT / 2;

  // Optical Frosted PUSH / PULL Glass Pane catching warm 2700K Indian sodium streetlamp glow from outside
  const doorGlassMat = new THREE.MeshPhysicalMaterial({
    map: textures.frostedDoorTex,
    roughnessMap: textures.frostedDoorRoughness,
    emissiveMap: textures.frostedDoorTex,
    emissive: new THREE.Color('#c8762a'),
    emissiveIntensity: 0.42,
    roughness: 1.0, // driven by frostedDoorRoughness (0.45 stripes / 0.08 clear gaps)
    metalness: 0.04,
    ior: 1.52,
    transmission: isSoftwareGl ? 0 : 0.78,
    thickness: 0.012,
    transparent: true,
    opacity: isSoftwareGl ? 0.64 : 1.0,
    clearcoat: 0.90,
    clearcoatRoughness: 0.14,
    depthWrite: false,
  });
  const doorGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(doorW - frameT * 2, doorH - 0.145),
    doorGlassMat,
  );
  doorGlass.position.z = 0.002;
  doorGlass.renderOrder = 3;

  // Dynamic translucent warm headlight glow band sweeping right across the frosted glass surface (f72..172)
  const doorSweepGlowMat = new THREE.MeshBasicMaterial({
    color: '#ffd498',
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const doorSweepCanvas = document.createElement('canvas');
  doorSweepCanvas.width = 256;
  doorSweepCanvas.height = 256;
  const dsCtx = doorSweepCanvas.getContext('2d')!;
  const dsGrad = dsCtx.createRadialGradient(128, 128, 6, 128, 128, 124);
  dsGrad.addColorStop(0, 'rgba(255, 240, 212, 0.92)');
  dsGrad.addColorStop(0.45, 'rgba(210, 224, 244, 0.42)');
  dsGrad.addColorStop(1, 'rgba(180, 200, 230, 0)');
  dsCtx.fillStyle = dsGrad;
  dsCtx.fillRect(0, 0, 256, 256);
  const dsTex = new THREE.CanvasTexture(doorSweepCanvas);
  dsTex.colorSpace = THREE.SRGBColorSpace;
  doorSweepGlowMat.map = dsTex;

  const doorSweepPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 1.38), doorSweepGlowMat);
  doorSweepPlane.position.set(0.35, -0.04, -0.018);
  doorSweepPlane.renderOrder = 2;

  // Brushed-stainless vertical pull bar handle. Specular AA: a 24mm tube is only a few pixels wide in
  // cam1, so the brushed normal map aliases into sparkling dots; use smooth satin stainless instead.
  const handleSteel = new THREE.MeshStandardMaterial({ color: '#a3acb7', roughness: 0.4, metalness: 1.0 });
  const handleBar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.48, 24),
    handleSteel,
  );
  handleBar.position.set(-doorW / 2 + 0.11, -0.04, 0.056);
  handleBar.castShadow = true;
  const handlePostTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0085, 0.0085, 0.052, 16),
    handleSteel,
  );
  handlePostTop.rotation.x = Math.PI / 2;
  handlePostTop.position.set(-doorW / 2 + 0.11, 0.16, 0.028);
  const handlePostBot = handlePostTop.clone();
  handlePostBot.position.y = -0.24;

  // Overhead hydraulic door closer body + articulated scissor linkage arm (real Indian glass door hardware)
  const closerBody = new THREE.Mesh(
    makeBeveledBox(0.21, 0.052, 0.044, 0.004),
    palette.gunmetal,
  );
  closerBody.position.set(doorW / 2 - 0.20, doorH / 2 - 0.055, 0.042);
  closerBody.castShadow = true;
  const closerArm1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.012, 0.012), palette.brushedStainless);
  closerArm1.position.set(doorW / 2 - 0.28, doorH / 2 - 0.025, 0.058);
  closerArm1.rotation.z = 0.14;
  closerArm1.rotation.y = 0.24;
  const closerArm2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.010, 0.010), palette.brushedStainless);
  closerArm2.position.set(doorW / 2 - 0.36, doorH / 2 - 0.012, 0.032);
  closerArm2.rotation.y = -0.36;

  doorGroup.add(
    topRail,
    botRail,
    leftStile,
    rightStile,
    doorGlass,
    doorSweepPlane,
    handleBar,
    handlePostTop,
    handlePostBot,
    closerBody,
    closerArm1,
    closerArm2,
  );
  group.add(doorGroup);

  // Grounded Dark Ribbed Rubber/Coir Entrance Doormat flush at Y = 0.000m right inside the glass door
  const doormatGroup = new THREE.Group();
  doormatGroup.name = 'PROP_Indian_Entrance_Doormat';
  const doormatMat = new THREE.MeshStandardMaterial({
    color: '#1b1d20',
    bumpMap: textures.doormatBumpTex,
    bumpScale: 0.0045,
    roughness: 0.94,
    metalness: 0.02,
  });
  const doormatMesh = new THREE.Mesh(makeBeveledBox(0.66, 0.010, 0.42, 0.003), doormatMat);
  doormatMesh.position.set(0.32, 0.005, minZ + 0.27);
  doormatMesh.receiveShadow = true;
  doormatMesh.castShadow = true;
  doormatGroup.add(doormatMesh);
  group.add(doormatGroup);

  // Exterior Night Street Depth Backdrop 2.5m outside glass door (Z = -3.57m)
  const exteriorGroup = new THREE.Group();
  exteriorGroup.name = 'EXT_Pune_Night_Street_Depth';
  const streetBackdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(6.4, 3.8),
    new THREE.MeshStandardMaterial({ color: '#080b12', roughness: 0.94, metalness: 0.02 }),
  );
  streetBackdrop.position.set(0.35, 1.5, minZ - 2.50);
  streetBackdrop.receiveShadow = false;

  // Wet-monsoon Pune street asphalt ground plane outside the glass door reflecting warm sodium light
  const streetGround = new THREE.Mesh(
    new THREE.PlaneGeometry(6.4, 2.7),
    new THREE.MeshStandardMaterial({ color: '#11141c', roughness: 0.26, metalness: 0.16 }),
  );
  streetGround.rotation.x = -Math.PI / 2;
  streetGround.position.set(0.35, -0.02, minZ - 1.35);

  // Soft radial bokeh texture helper for warm 2700K Indian sodium streetlamp + passing traffic lights
  const makeBokehTex = (c0: string, c1: string, c2: string) => {
    const bc = document.createElement('canvas');
    // Photoreal pass: light seen through frosted/dirty glass scatters into a Gaussian-like halo,
    // not a hard-edged CG disc. Many stops with exponential falloff -> no visible rim.
    bc.width = bc.height = 256;
    const bCtx = bc.getContext('2d')!;
    const bg = bCtx.createRadialGradient(128, 128, 0, 128, 128, 127);
    const parse = (c: string) => c.match(/[\d.]+/g)!.map(Number);
    const [r0, g0, b0, a0] = parse(c0);
    const [r1, g1, b1] = parse(c1);
    const [r2, g2, b2] = parse(c2);
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const w = Math.min(1, t / 0.45);
      const r = t < 0.45 ? r0 + (r1 - r0) * w : r1 + (r2 - r1) * Math.min(1, (t - 0.45) / 0.55);
      const g = t < 0.45 ? g0 + (g1 - g0) * w : g1 + (g2 - g1) * Math.min(1, (t - 0.45) / 0.55);
      const b = t < 0.45 ? b0 + (b1 - b0) * w : b1 + (b2 - b1) * Math.min(1, (t - 0.45) / 0.55);
      const a = a0 * Math.exp(-6.5 * t * t) * (1 - t * t);
      bg.addColorStop(t, `rgba(${r.toFixed(0)}, ${g.toFixed(0)}, ${b.toFixed(0)}, ${a.toFixed(4)})`);
    }
    bCtx.fillStyle = bg;
    bCtx.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(bc);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  const sodiumBokehTex = makeBokehTex(
    'rgba(255, 214, 146, 0.85)',
    'rgba(255, 168, 78, 0.42)',
    'rgba(190, 108, 36, 0.12)',
  );
  const headlightBokehTex = makeBokehTex(
    'rgba(255, 248, 232, 0.92)',
    'rgba(255, 224, 172, 0.45)',
    'rgba(220, 178, 120, 0.12)',
  );
  const taillightBokehTex = makeBokehTex(
    'rgba(255, 92, 68, 0.78)',
    'rgba(220, 42, 28, 0.34)',
    'rgba(150, 22, 14, 0.08)',
  );

  // Warm 2700K Indian sodium streetlamp bokeh high outside + wet pavement reflection streak
  const sodiumLamp = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 0.95),
    new THREE.MeshBasicMaterial({
      map: sodiumBokehTex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  sodiumLamp.position.set(0.75, 2.02, minZ - 2.38);

  const wetSodiumStreak = new THREE.Mesh(
    new THREE.PlaneGeometry(1.2, 1.4),
    new THREE.MeshBasicMaterial({
      map: sodiumBokehTex,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  wetSodiumStreak.rotation.x = -Math.PI / 2;
  wetSodiumStreak.position.set(0.65, -0.01, minZ - 1.35);

  const passingCarGroup = new THREE.Group();
  const headlightOrbMat = new THREE.MeshBasicMaterial({
    map: headlightBokehTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const hlLeft = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.48), headlightOrbMat);
  hlLeft.position.set(-0.42, 0.76, minZ - 2.15);
  const hlRight = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.48), headlightOrbMat);
  hlRight.position.set(0.42, 0.76, minZ - 2.15);

  const taillightOrbMat = new THREE.MeshBasicMaterial({
    map: taillightBokehTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const tlGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.56), taillightOrbMat);
  tlGlow.position.set(0.85, 0.74, minZ - 2.18);
  passingCarGroup.add(hlLeft, hlRight, tlGlow);

  exteriorGroup.add(streetBackdrop, streetGround, sodiumLamp, wetSodiumStreak, passingCarGroup);
  group.add(exteriorGroup);

  // 5. Rear Wall (maxX) & Opposite Side Wall (maxZ) enclosing the tight booth
  const rearWall = new THREE.Mesh(new THREE.PlaneGeometry(widthZ, height), palette.slateWall);
  rearWall.rotation.y = -Math.PI / 2;
  rearWall.position.set(maxX, height / 2, centerZ);
  rearWall.receiveShadow = true;
  group.add(rearWall);

  const oppWall = new THREE.Mesh(new THREE.PlaneGeometry(depthX, height), palette.slateWall);
  oppWall.receiveShadow = true;
  oppWall.rotation.y = Math.PI;
  oppWall.position.set(centerX, height / 2, maxZ);
  group.add(oppWall);

  // 6. Quiet Multilingual Wall Signage sitting softly in shadow
  const noticeGroup = new THREE.Group();
  noticeGroup.name = 'PROP_Indian_ATM_Notice_Plaque';
  noticeGroup.position.set(minX + 0.014, 1.40, 0.72);
  const plaqueFaceMat = new THREE.MeshStandardMaterial({
    map: textures.indianNoticePlaqueTex,
    roughness: 0.44,
    metalness: 0.08,
  });
  const plaqueMesh = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.36, 0.28), [
    plaqueFaceMat,
    palette.blackSteel,
    palette.blackSteel,
    palette.blackSteel,
    palette.blackSteel,
    palette.blackSteel,
  ]);
  plaqueMesh.castShadow = true;
  plaqueMesh.receiveShadow = true;
  noticeGroup.add(plaqueMesh);
  group.add(noticeGroup);

  // Bilingual Marathi / English Door Notice mounted cleanly beside the glass entrance frame
  const doorNoticeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.005), [
    palette.blackSteel,
    palette.blackSteel,
    palette.blackSteel,
    palette.blackSteel,
    new THREE.MeshStandardMaterial({ map: textures.doorNoticeTex, roughness: 0.42, metalness: 0.05 }),
    palette.blackSteel,
  ]);
  doorNoticeMesh.name = 'PROP_Marathi_Door_Notice';
  doorNoticeMesh.position.set(-0.28, 1.44, minZ + 0.012);
  doorNoticeMesh.rotation.z = -0.012; // subtle real-world slightly off-level paste
  doorNoticeMesh.castShadow = true;
  doorNoticeMesh.receiveShadow = true;
  group.add(doorNoticeMesh);

  // 7. Exposed Indian Utility Details: Surface-Mounted White/Grey PVC Electrical Conduit Trunking + Voltage Stabilizer / MCB Box
  const pvcMat = new THREE.MeshStandardMaterial({
    color: '#5b616b',
    roughness: 0.56,
    metalness: 0.06,
  });
  const pvcRunBack = new THREE.Mesh(makeBeveledBox(0.018, 0.022, widthZ - 0.08, 0.003), pvcMat);
  pvcRunBack.position.set(minX + 0.010, 2.38, centerZ);
  const pvcRunSide = new THREE.Mesh(makeBeveledBox(solidSideW + 0.92, 0.022, 0.018, 0.003), pvcMat);
  pvcRunSide.position.set(minX + (solidSideW + 0.92) / 2, 2.38, minZ + 0.010);
  const pvcDropMcb = new THREE.Mesh(makeBeveledBox(0.018, 0.56, 0.022, 0.003), pvcMat);
  pvcDropMcb.position.set(minX + 0.010, 2.10, 0.72);
  group.add(pvcRunBack, pvcRunSide, pvcDropMcb);

  // Wall-mounted Indian MCB Switchbox / Voltage Stabilizer on back wall left of ATM (Y = 1.84m)
  const mcbGroup = new THREE.Group();
  mcbGroup.name = 'PROP_Indian_MCB_Stabilizer';
  mcbGroup.position.set(minX + 0.042, 1.86, 0.72);
  const mcbBox = new THREE.Mesh(makeBeveledBox(0.076, 0.18, 0.16, 0.005), pvcMat);
  mcbBox.castShadow = true;
  mcbBox.receiveShadow = true;
  const mcbFace = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.13, 0.12), palette.gunmetal);
  mcbFace.position.set(0.037, 0.005, 0);
  // 4 miniature MCB breaker toggles + tiny glowing red rocker power LED
  for (let i = 0; i < 4; i++) {
    const breaker = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.022, 0.014), palette.blackSteel);
    breaker.position.set(0.042, 0.012, -0.033 + i * 0.022);
    mcbGroup.add(breaker);
  }
  const mcbPowerLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.006, 0.010, 0.008),
    new THREE.MeshStandardMaterial({
      color: '#d9281e',
      emissive: '#ff2b1c',
      emissiveIntensity: 1.8,
      roughness: 0.25,
    }),
  );
  mcbPowerLed.position.set(0.041, -0.038, 0.036);
  mcbGroup.add(mcbBox, mcbFace, mcbPowerLed);
  group.add(mcbGroup);

  // 8. Perforated Brushed-Steel Receipt Trash Bin (Y = 0.000m) filled with 6 crumpled receipts
  //    PLUS 1 stray curled floor receipt whose corner subtly flutters in the AC draft!
  const binGroup = new THREE.Group();
  binGroup.name = 'PROP_Indian_Receipt_Dustbin';
  binGroup.position.set(-1.10, 0.0, -0.76);
  const binShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), palette.contactShadowMat);
  binShadow.rotation.x = -Math.PI / 2;
  binShadow.position.y = 0.0014;
  const binPerforatedMat = new THREE.MeshPhysicalMaterial({
    map: textures.dustbinPerforatedTex,
    roughnessMap: textures.brushedMetal.roughnessMap,
    roughness: 0.32,
    metalness: 0.88,
    envMapIntensity: 1.8,
  });
  const binBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.106, 0.096, 0.38, 32, 1, false),
    binPerforatedMat,
  );
  binBody.position.y = 0.19;
  binBody.castShadow = true;
  binBody.receiveShadow = true;
  const binRim = new THREE.Mesh(new THREE.TorusGeometry(0.106, 0.007, 12, 28), palette.blackSteel);
  binRim.rotation.x = Math.PI / 2;
  binRim.position.y = 0.38;
  const binInner = new THREE.Mesh(new THREE.CircleGeometry(0.099, 24), palette.seamDark);
  binInner.rotation.x = -Math.PI / 2;
  binInner.position.y = 0.335;

  const crumpledPaperMat = new THREE.MeshStandardMaterial({
    map: textures.receiptTex,
    color: '#cbc4b8',
    roughness: 0.90,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const binSlips: Array<{ x: number; y: number; z: number; rx: number; ry: number; rz: number; s: number }> = [
    { x: -0.024, y: 0.358, z: 0.018, rx: 0.42, ry: 0.6, rz: 0.35, s: 1.0 },
    { x: 0.028, y: 0.364, z: -0.016, rx: -0.55, ry: 1.4, rz: -0.28, s: 0.92 },
    { x: -0.010, y: 0.352, z: -0.032, rx: 0.68, ry: 2.3, rz: 0.52, s: 0.88 },
    { x: 0.038, y: 0.354, z: 0.026, rx: -0.35, ry: -0.8, rz: 0.65, s: 0.95 },
    { x: 0.004, y: 0.372, z: 0.006, rx: 0.25, ry: 0.9, rz: -0.45, s: 1.06 },
    { x: -0.040, y: 0.350, z: -0.008, rx: 0.72, ry: 2.8, rz: -0.32, s: 0.85 },
  ];
  binSlips.forEach((sl, idx) => {
    const geo = new THREE.PlaneGeometry(0.056, 0.072, 4, 6);
    const pa = geo.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const vx = pa.getX(i);
      const vy = pa.getY(i);
      const crumple = Math.sin(vx * 90 + idx) * 0.006 + Math.cos(vy * 72 + idx * 1.7) * 0.009;
      pa.setZ(i, crumple);
    }
    geo.computeVertexNormals();
    const slip = new THREE.Mesh(geo, crumpledPaperMat);
    slip.position.set(sl.x, sl.y, sl.z);
    slip.rotation.set(sl.rx, sl.ry, sl.rz);
    slip.scale.setScalar(sl.s);
    slip.castShadow = true;
    binGroup.add(slip);
  });

  binGroup.add(binShadow, binBody, binRim, binInner);
  group.add(binGroup);

  // Stray discarded curled thermal receipt slip resting flat on floor tiles (Y = 0.0012m) with subtle AC-draft flutter
  const strayGeo = new THREE.PlaneGeometry(0.062, 0.094, 5, 10);
  const baseStrayPos = new Float32Array(strayGeo.attributes.position.array);
  const updateStrayReceiptFlutter = (flutter: number) => {
    const sPos = strayGeo.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
      const lx = baseStrayPos[i * 3];
      const ly = baseStrayPos[i * 3 + 1];
      const t = (ly + 0.047) / 0.094;
      const tipWeight = Math.pow(Math.max(0, t - 0.58) / 0.42, 2);
      const curlY =
        tipWeight * (0.012 + flutter * 0.0028) + Math.pow(Math.abs(lx) / 0.031, 2) * 0.003;
      sPos.setXYZ(i, lx, curlY, ly);
    }
    sPos.needsUpdate = true;
    strayGeo.computeVertexNormals();
  };
  updateStrayReceiptFlutter(0);
  const strayReceipt = new THREE.Mesh(strayGeo, crumpledPaperMat);
  strayReceipt.name = 'PROP_Stray_Floor_Receipt';
  strayReceipt.position.set(-0.74, 0.0012, -0.56);
  strayReceipt.rotation.y = 0.72;
  strayReceipt.castShadow = true;
  strayReceipt.receiveShadow = true;
  group.add(strayReceipt);

  // 9. Compact Red 2kg ABC Wall-Mounted Fire Extinguisher tucked unobtrusively in shadow corner by door
  const extGroup = new THREE.Group();
  extGroup.name = 'PROP_Indian_Fire_Extinguisher_2KG';
  extGroup.position.set(-0.22, 0.68, minZ + 0.088);
  const extProfile = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.056, 0.0),
    new THREE.Vector2(0.058, 0.012),
    new THREE.Vector2(0.058, 0.255),
    new THREE.Vector2(0.050, 0.285),
    new THREE.Vector2(0.022, 0.305),
    new THREE.Vector2(0.020, 0.320),
  ];
  const extTankMat = new THREE.MeshPhysicalMaterial({
    map: textures.fireExtLabelTex,
    roughness: 0.34,
    metalness: 0.16,
    clearcoat: 0.55,
    clearcoatRoughness: 0.26,
  });
  const extTank = new THREE.Mesh(new THREE.LatheGeometry(extProfile, 24), extTankMat);
  extTank.rotation.y = -Math.PI * 0.48;
  extTank.castShadow = true;
  extTank.receiveShadow = true;
  // Small cast-brass valve + gauge: smooth satin metals (normal-mapped brushing aliases at this size)
  const extValveMat = new THREE.MeshStandardMaterial({ color: '#a8874a', roughness: 0.5, metalness: 1.0 });
  const extGaugeMat = new THREE.MeshStandardMaterial({ color: '#9aa2ac', roughness: 0.45, metalness: 1.0 });
  const extValve = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.020, 0.044, 20), extValveMat);
  extValve.position.y = 0.338;
  const extLeverTop = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.008, 0.014), palette.blackSteel);
  extLeverTop.position.set(0.032, 0.366, 0);
  extLeverTop.rotation.z = 0.22;
  const extLeverBot = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.008, 0.014), palette.blackSteel);
  extLeverBot.position.set(0.030, 0.348, 0);
  const extGauge = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.008, 20), extGaugeMat);
  extGauge.rotation.x = Math.PI / 2;
  extGauge.position.set(0, 0.342, 0.020);
  const extHorn = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.020, 0.11, 14), palette.blackSteel);
  extHorn.position.set(-0.046, 0.295, 0.012);
  extHorn.rotation.z = 0.38;
  const extBracket = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.18, 0.014), palette.blackSteel);
  extBracket.position.set(0, 0.16, -0.068);
  extGroup.add(extTank, extValve, extLeverTop, extLeverBot, extGauge, extHorn, extBracket);
  group.add(extGroup);

  // 10. Indian Split AC Indoor Unit (Voltas / Blue Star proportions, Y = 2.18m)
  //     with louvers, curved insulated drain/refrigerant conduit, and crisp dim-green "24°C" LED readout!
  const acGroup = new THREE.Group();
  acGroup.name = 'PROP_Indian_Split_AC';
  acGroup.position.set(-0.56, 2.18, minZ + 0.102);
  const acMat = new THREE.MeshPhysicalMaterial({
    color: '#9aa0a9',
    roughness: 0.40,
    metalness: 0.06,
    clearcoat: 0.18,
    clearcoatRoughness: 0.34,
  });
  const acBody = new THREE.Mesh(makeBeveledBox(0.84, 0.25, 0.195, 0.018), acMat);
  acBody.castShadow = true;
  acBody.receiveShadow = true;
  const acSeamLine = new THREE.Mesh(new THREE.BoxGeometry(0.83, 0.003, 0.004), palette.seamDark);
  acSeamLine.position.set(0, 0.032, 0.098);
  const acVentRecess = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.048, 0.014), palette.seamDark);
  acVentRecess.position.set(0, -0.074, 0.095);
  const acLouverTop = new THREE.Mesh(new THREE.BoxGeometry(0.73, 0.010, 0.022), acMat);
  acLouverTop.position.set(0, -0.064, 0.102);
  acLouverTop.rotation.x = 0.28;
  const acLouverBot = new THREE.Mesh(new THREE.BoxGeometry(0.73, 0.010, 0.022), acMat);
  acLouverBot.position.set(0, -0.084, 0.102);
  acLouverBot.rotation.x = 0.38;
  const acDisplay = new THREE.Mesh(
    new THREE.PlaneGeometry(0.062, 0.024),
    new THREE.MeshStandardMaterial({
      map: textures.acLedDisplayTex,
      emissiveMap: textures.acLedDisplayTex,
      emissive: new THREE.Color('#5ef096'),
      emissiveIntensity: 0.95,
      roughness: 0.22,
    }),
  );
  acDisplay.position.set(0.28, -0.014, 0.101);
  // Curved insulated copper/drain conduit pipe looping cleanly from right side of AC into wall
  const acPipeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.41, -0.06, -0.02),
    new THREE.Vector3(0.48, -0.08, -0.02),
    new THREE.Vector3(0.51, -0.15, -0.04),
    new THREE.Vector3(0.51, -0.18, -0.098),
  ]);
  const acPipe = new THREE.Mesh(new THREE.TubeGeometry(acPipeCurve, 14, 0.018, 10, false), pvcMat);
  acPipe.castShadow = true;
  acGroup.add(acBody, acSeamLine, acVentRecess, acLouverTop, acLouverBot, acDisplay, acPipe);
  group.add(acGroup);

  // 11. Lower Wall Dark Granite Dado Skirting (0.95m H) + Brushed Trim Strip + Dark Floor Base Skirting
  const dadoMat = new THREE.MeshStandardMaterial({
    name: 'sc02_dado_granite',
    color: '#1b2029',
    roughnessMap: textures.brushedMetal.roughnessMap,
    normalMap: textures.slateWall.normalMap ?? null,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughness: 0.44,
    metalness: 0.10,
    envMapIntensity: 0.65,
  });
  const dadoBack = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.95, widthZ), dadoMat);
  dadoBack.position.set(minX + 0.005, 0.475, centerZ);
  dadoBack.receiveShadow = true;
  const dadoSide = new THREE.Mesh(new THREE.BoxGeometry(solidSideW, 0.95, 0.008), dadoMat);
  dadoSide.position.set(minX + solidSideW / 2, 0.475, minZ + 0.005);
  dadoSide.receiveShadow = true;
  // Satin (not mirror-brushed) trim: the brushed normal map on this 16mm strip aliased into a row of
  // sparkling dots under the passing headlights in cam1.
  const dadoTrimMat = new THREE.MeshStandardMaterial({ color: '#3a4049', roughness: 0.62, metalness: 0.8 });
  const dadoTrimBack = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.016, widthZ), dadoTrimMat);
  dadoTrimBack.position.set(minX + 0.008, 0.955, centerZ);
  const dadoTrimSide = new THREE.Mesh(new THREE.BoxGeometry(solidSideW, 0.016, 0.014), dadoTrimMat);
  dadoTrimSide.position.set(minX + solidSideW / 2, 0.955, minZ + 0.008);
  const skirtBack = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.08, widthZ), palette.blackSteel);
  skirtBack.position.set(minX + 0.006, 0.04, centerZ);
  skirtBack.receiveShadow = true;
  const skirtSide = new THREE.Mesh(new THREE.BoxGeometry(solidSideW, 0.08, 0.010), palette.blackSteel);
  skirtSide.position.set(minX + solidSideW / 2, 0.04, minZ + 0.006);
  skirtSide.receiveShadow = true;
  group.add(dadoBack, dadoSide, dadoTrimBack, dadoTrimSide, skirtBack, skirtSide);

  // 12. Tight Ceiling (Y = 2.58m) & Recessed 2x2 4400K LED Troffer Fixture with Organic Ballast Hum
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(depthX, widthZ), palette.seamDark);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(centerX, height, centerZ);
  const ceilingGrid = new THREE.Mesh(
    new THREE.BoxGeometry(depthX - 0.10, 0.025, widthZ - 0.10),
    palette.slateWall,
  );
  ceilingGrid.position.set(centerX, height - 0.012, centerZ);

  const trofferFrame = new THREE.Mesh(
    makeBeveledBox(0.60, 0.018, 0.60, 0.003),
    palette.gunmetal,
  );
  trofferFrame.position.set(-0.56, height - 0.026, -0.05);
  const ceilingTrofferMat = new THREE.MeshStandardMaterial({
    color: '#eef5ff',
    emissive: '#e6f0ff',
    emissiveIntensity: 1.55,
    roughness: 0.30,
  });
  const ceilingLedFixture = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.012, 0.54), ceilingTrofferMat);
  ceilingLedFixture.position.set(-0.56, height - 0.030, -0.05);
  group.add(ceiling, ceilingGrid, trofferFrame, ceilingLedFixture);

  // 13. Ceiling Corner CCTV Dome Camera (+0.80, 2.48, -0.94) with tiny dim red IR standby diode
  const cctv = new THREE.Group();
  cctv.name = 'PROP_Ceiling_CCTV_Dome';
  cctv.position.set(0.80, height - 0.10, minZ + 0.13);
  const cctvBase = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.066, 0.028, 22), palette.blackSteel);
  cctvBase.position.y = 0.014;
  const cctvDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.050, 20, 14, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
    new THREE.MeshPhysicalMaterial({ color: '#090b0f', roughness: 0.12, metalness: 0.2, clearcoat: 1.0 }),
  );
  const cctvLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.0020, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#c9261c' }),
  );
  cctvLed.position.set(-0.040, -0.008, 0.032);
  cctv.add(cctvBase, cctvDome, cctvLed);
  group.add(cctv);

  let lastFlutter = 999;
  const updateEnvironment = (state: Sc02FrameState) => {
    // Passing car headlights + subtle distant taillight red hint outside glass door (f72..172)
    const sweepX = THREE.MathUtils.lerp(1.9, -1.5, state.headlightProgress);
    passingCarGroup.position.x = sweepX;
    headlightOrbMat.opacity = state.headlightIntensity * 0.68;
    taillightOrbMat.opacity = state.taillightIntensity * 0.42;

    doorSweepPlane.position.x = THREE.MathUtils.lerp(0.42, -0.42, state.headlightProgress);
    doorSweepGlowMat.opacity = state.headlightIntensity * 0.58;
    doorGlassMat.emissiveIntensity = 0.34 + state.headlightIntensity * 0.38;

    // Subtle organic 4400K LED troffer ballast hum (±1.5%)
    ceilingTrofferMat.emissiveIntensity = 1.55 * state.ceilingBallastShimmer;

    // Subtle AC airflow flutter on stray floor receipt corner
    if (Math.abs(state.acDraftFlutter - lastFlutter) > 0.02) {
      lastFlutter = state.acDraftFlutter;
      updateStrayReceiptFlutter(state.acDraftFlutter);
    }
  };

  return { group, updateEnvironment };
}

export interface AtmInteractiveRig {
  group: THREE.Group;
  ledMat: THREE.MeshStandardMaterial;
  shutterMesh: THREE.Mesh;
  cashStackGroup: THREE.Group;
  receiptMesh: THREE.Mesh;
  update: (state: Sc02FrameState) => void;
}

/**
 * 02_Hero_ATM: Freestanding NCR/Diebold Indian Lobby ATM nested inside the Cosmos Bank ACP Kiosk Surround
 *  - Beveled ExtrudeGeometry cabinetry & subtle wrist-ledge contact wear
 *  - Dual-layer recessed 15-inch optical display (recessed LCD + smudged anti-glare protective glass pane)
 *  - Anisotropic scratched brushed-steel card-reader throat with visible dark internal rollers & Status LED bar
 *  - 16 individually beveled static metallic PIN keys inside hooded privacy wings (ZERO ghost pressing)
 *  - Motorized steel cash shutter revealing 18-sheet layered archival ochre-slate currency stack
 *  - Dynamic vertex-curling matte thermal receipt strip
 */
export function buildRecessedAtmTerminal(
  textures: Sc02Textures,
  palette: Sc02MaterialPalette,
  isSoftwareGl: boolean,
): AtmInteractiveRig {
  const group = new THREE.Group();
  group.name = '02_Hero_ATM';

  const { wallX, centerZ } = ATM_ANCHOR;
  const backWallX = VESTIBULE_BOUNDS.minX; // -1.45m

  // =========================================================================
  // PART A: COSMOS BANK NAVY-BLUE MATTE-SATIN ACP KIOSK SURROUND (0.98m x 2.18m)
  // =========================================================================
  const surroundW = 0.98;
  const surroundH = 2.18;
  const surroundFrontX = -0.80;
  const surroundDepth = surroundFrontX - backWallX; // 0.65m
  const surroundMidX = (backWallX + surroundFrontX) / 2;
  const sidePanelThick = 0.062;

  const surBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.030, surroundH, surroundW),
    palette.cosmosKioskNavy,
  );
  surBack.position.set(backWallX + 0.015, surroundH / 2, centerZ);
  surBack.receiveShadow = true;
  group.add(surBack);

  const sideWingGeo = makeBeveledBox(surroundDepth, surroundH, sidePanelThick, 0.004);
  const surSideL = new THREE.Mesh(sideWingGeo, palette.cosmosKioskNavy);
  surSideL.position.set(surroundMidX, surroundH / 2, centerZ - surroundW / 2 + sidePanelThick / 2);
  surSideL.castShadow = true;
  surSideL.receiveShadow = true;
  const surSideR = surSideL.clone();
  surSideR.position.z = centerZ + surroundW / 2 - sidePanelThick / 2;
  group.add(surSideL, surSideR);

  const trimGeo = makeBeveledBox(0.014, surroundH, 0.016, 0.002);
  const trimL = new THREE.Mesh(trimGeo, palette.gunmetal);
  trimL.position.set(surroundFrontX + 0.004, surroundH / 2, centerZ - surroundW / 2 + sidePanelThick / 2);
  const trimR = trimL.clone();
  trimR.position.z = centerZ + surroundW / 2 - sidePanelThick / 2;
  group.add(trimL, trimR);

  const headerH = surroundH - 1.66;
  const headerBox = new THREE.Mesh(
    makeBeveledBox(surroundDepth + 0.02, headerH, surroundW + 0.008, 0.005),
    palette.cosmosKioskNavy,
  );
  headerBox.position.set(surroundMidX + 0.01, 1.66 + headerH / 2, centerZ);
  headerBox.castShadow = true;
  headerBox.receiveShadow = true;
  group.add(headerBox);

  const headerSignMat = new THREE.MeshStandardMaterial({
    map: textures.atmTopperTex,
    emissiveMap: textures.atmTopperEmissive,
    emissive: new THREE.Color('#d2dff0'),
    emissiveIntensity: 0.68,
    roughness: 0.28,
    metalness: 0.06,
  });
  const headerSignFace = new THREE.Mesh(
    new THREE.PlaneGeometry(surroundW - 0.04, headerH - 0.08),
    headerSignMat,
  );
  headerSignFace.rotation.y = Math.PI / 2;
  headerSignFace.position.set(surroundFrontX + 0.022, 1.66 + headerH / 2, centerZ);
  group.add(headerSignFace);

  const taskLampMat = new THREE.MeshStandardMaterial({
    color: '#f5e4c8',
    emissive: '#f0d8b4',
    emissiveIntensity: 1.55,
    roughness: 0.25,
  });
  const underHeaderLamp = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.042), taskLampMat);
  underHeaderLamp.rotation.x = Math.PI / 2;
  underHeaderLamp.rotation.z = Math.PI / 2;
  underHeaderLamp.position.set(surroundFrontX - 0.07, 1.656, centerZ);
  group.add(underHeaderLamp);

  // =========================================================================
  // PART B: BEVELED NCR SELFSERV 22 / SE CASH LOBBY CHASSIS (0.52m W x 1.54m H)
  // =========================================================================
  const cabBackX = -1.415;
  const cabWidth = 0.52;
  const vaultFrontX = -0.78;
  const vaultDepth = vaultFrontX - cabBackX; // 0.635m
  const vaultMidX = (cabBackX + vaultFrontX) / 2;

  const cabShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 1.12), palette.contactShadowMat);
  cabShadow.rotation.x = -Math.PI / 2;
  cabShadow.position.set(vaultMidX + 0.04, 0.0015, centerZ);
  group.add(cabShadow);

  const plinth = new THREE.Mesh(
    makeBeveledBox(vaultDepth - 0.05, 0.065, cabWidth - 0.05, 0.003),
    palette.blackSteel,
  );
  plinth.position.set(vaultMidX - 0.01, 0.0325, centerZ);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const vaultH = 0.775;
  const vaultBody = new THREE.Mesh(
    makeBeveledBox(vaultDepth, vaultH, cabWidth, 0.006),
    palette.atmChassisDark,
  );
  vaultBody.position.set(vaultMidX, 0.065 + vaultH / 2, centerZ);
  vaultBody.castShadow = true;
  vaultBody.receiveShadow = true;
  group.add(vaultBody);

  const vaultDoor = new THREE.Mesh(
    makeBeveledBox(0.012, 0.62, cabWidth - 0.06, 0.002),
    palette.gunmetal,
  );
  vaultDoor.position.set(vaultFrontX + 0.003, 0.45, centerZ);
  const vaultScuff = new THREE.Mesh(
    makeBeveledBox(0.014, 0.075, cabWidth - 0.04, 0.002),
    palette.brushedStainless,
  );
  vaultScuff.position.set(vaultFrontX + 0.005, 0.115, centerZ);
  const vaultLock = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.010, 16),
    palette.brushedStainless,
  );
  vaultLock.rotation.z = Math.PI / 2;
  vaultLock.position.set(vaultFrontX + 0.009, 0.68, centerZ - 0.17);
  group.add(vaultDoor, vaultScuff, vaultLock);

  // Beveled Console Desk (Y = 0.84..1.03m) + rubbed-sheen angled wrist ledge below keypad
  const deskFrontX = -0.72;
  const deskDepth = deskFrontX - cabBackX;
  const deskMidX = (cabBackX + deskFrontX) / 2;
  const deskBody = new THREE.Mesh(
    makeBeveledBox(deskDepth, 0.185, cabWidth + 0.014, 0.007),
    palette.atmAbsGrey,
  );
  deskBody.position.set(deskMidX, 0.93, centerZ);
  deskBody.castShadow = true;
  deskBody.receiveShadow = true;
  group.add(deskBody);

  // Subtle baked-wear polished wrist ledge right in front of keypad
  const wristLedge = new THREE.Mesh(
    makeBeveledBox(0.048, 0.022, 0.24, 0.004),
    palette.atmAbsWorn,
  );
  wristLedge.position.set(deskFrontX - 0.022, 1.018, ATM_ANCHOR.keypadZ);
  wristLedge.rotation.z = -0.32;
  group.add(wristLedge);

  // Upper chassis housing + beveled outer cheeks & brow
  const upperBackDepth = 0.43;
  const upperBody = new THREE.Mesh(
    makeBeveledBox(upperBackDepth, 0.60, cabWidth, 0.006),
    palette.atmChassisDark,
  );
  upperBody.position.set(cabBackX + upperBackDepth / 2, 1.31, centerZ);
  upperBody.castShadow = true;
  upperBody.receiveShadow = true;
  group.add(upperBody);

  const cheekGeo = makeBeveledBox(0.16, 0.58, 0.036, 0.005);
  const absCheekL = new THREE.Mesh(cheekGeo, palette.atmAbsGrey);
  absCheekL.position.set(wallX - 0.01, 1.31, centerZ - cabWidth / 2 + 0.018);
  absCheekL.castShadow = true;
  absCheekL.receiveShadow = true;
  const absCheekR = absCheekL.clone();
  absCheekR.position.z = centerZ + cabWidth / 2 - 0.018;
  const absBrow = new THREE.Mesh(
    makeBeveledBox(0.20, 0.048, cabWidth + 0.012, 0.006),
    palette.atmAbsGrey,
  );
  absBrow.position.set(wallX, 1.595, centerZ);
  absBrow.castShadow = true;
  absBrow.receiveShadow = true;
  group.add(absCheekL, absCheekR, absBrow);

  const innerFascia = new THREE.Mesh(
    new THREE.BoxGeometry(0.016, 0.56, cabWidth - 0.056),
    palette.atmChassisDark,
  );
  innerFascia.position.set(wallX - 0.056, 1.31, centerZ);
  innerFascia.receiveShadow = true;
  group.add(innerFascia);

  // =========================================================================
  // 1. DUAL-LAYER RECESSED 15-INCH OPTICAL DISPLAY (Y = 1.38m, tilted 12 deg)
  //    Inner recessed LCD (4mm back) + Outer anti-glare smudged protective glass
  // =========================================================================
  const screenGroup = new THREE.Group();
  screenGroup.name = 'ATM_DualLayer_Optical_Display';
  screenGroup.position.set(ATM_ANCHOR.screenX, ATM_ANCHOR.screenY, ATM_ANCHOR.screenZ);
  screenGroup.rotation.z = THREE.MathUtils.degToRad(12); // exact 12 deg tilt

  // Recessed outer bezel surround framing a genuine 6mm deep pocket
  const screenBezelTop = new THREE.Mesh(makeBeveledBox(0.022, 0.018, 0.344, 0.002), palette.blackSteel);
  screenBezelTop.position.set(0.004, 0.124, 0);
  const screenBezelBot = screenBezelTop.clone();
  screenBezelBot.position.y = -0.124;
  const screenBezelL = new THREE.Mesh(makeBeveledBox(0.022, 0.266, 0.024, 0.002), palette.blackSteel);
  screenBezelL.position.set(0.004, 0, -0.162);
  const screenBezelR = screenBezelL.clone();
  screenBezelR.position.z = 0.162;
  const screenBackPlate = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.254, 0.330), palette.seamDark);
  screenBackPlate.position.x = -0.006;
  screenGroup.add(screenBezelTop, screenBezelBot, screenBezelL, screenBezelR, screenBackPlate);

  // Inner Recessed LCD (4mm behind outer protective glass pane) — deep dark substrate so black UI pixels stay razor-sharp!
  const screenMat = new THREE.MeshStandardMaterial({
    color: '#0c1016',
    map: textures.atmScreenTex,
    emissiveMap: textures.atmScreenTex,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.78,
    roughness: 0.84,
    metalness: 0.0,
  });
  const screenFace = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.23), screenMat);
  screenFace.rotation.y = Math.PI / 2;
  screenFace.position.x = 0.004;
  screenGroup.add(screenFace);

  // Outer Anti-Glare Protective Glass Pane (4mm forward of LCD, subtle smudge sheen without milky glare)
  // Photoreal: AR-coated cover glass � untinted, no clearcoat lobe, weak env reflection, so the LCD
  // stays dark and legible in the wide cam1 instead of veiling milky.
  const outerGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    specularIntensity: 0.45,
    roughnessMap: textures.screenGlassRoughness,
    roughness: 1.0, // driven by screenGlassRoughness (0.05..0.22 smudges & wipe marks)
    metalness: 0.02,
    ior: 1.52,
    clearcoat: 0.0,
    clearcoatRoughness: 0.10,
    transmission: isSoftwareGl ? 0 : 0.97,
    thickness: 0.004,
    transparent: true,
    opacity: isSoftwareGl ? 0.055 : 1.0,
    envMapIntensity: 0.22,
    depthWrite: false,
  });
  outerGlassMat.userData.photoreal = false; // keep the authored smudge map; no extra haze
  const outerGlassPane = new THREE.Mesh(new THREE.PlaneGeometry(0.302, 0.232), outerGlassMat);
  outerGlassPane.rotation.y = Math.PI / 2;
  outerGlassPane.position.x = 0.0085; // 4.5mm physical optical air gap ahead of LCD!
  outerGlassPane.renderOrder = 5;
  screenGroup.add(outerGlassPane);

  // 8 physical beveled stainless softkeys flanking display in recessed pockets
  const softKeyGeo = makeBeveledBox(0.011, 0.016, 0.014, 0.0018);
  const softKeyPocketGeo = new THREE.BoxGeometry(0.006, 0.020, 0.018);
  [-0.070, -0.023, 0.023, 0.070].forEach((ky) => {
    [-0.164, 0.164].forEach((kz) => {
      const pocket = new THREE.Mesh(softKeyPocketGeo, palette.seamDark);
      pocket.position.set(0.012, ky, kz);
      const btn = new THREE.Mesh(softKeyGeo, palette.brushedStainless);
      btn.position.set(0.015, ky, kz);
      screenGroup.add(pocket, btn);
    });
  });
  group.add(screenGroup);

  // Built-in Pinhole Face Camera & Compact Convex Rearview Mirror
  const pinholeBezel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.014, 0.010, 16),
    palette.blackSteel,
  );
  pinholeBezel.rotation.z = Math.PI / 2;
  pinholeBezel.position.set(wallX - 0.020, 1.545, ATM_ANCHOR.screenZ);
  const pinholeLens = new THREE.Mesh(
    new THREE.SphereGeometry(0.0055, 10, 8),
    new THREE.MeshPhysicalMaterial({ color: '#05080f', roughness: 0.05, metalness: 0.2, clearcoat: 1.0 }),
  );
  pinholeLens.position.set(wallX - 0.016, 1.545, ATM_ANCHOR.screenZ);
  group.add(pinholeBezel, pinholeLens);

  const mirrorGroup = new THREE.Group();
  mirrorGroup.position.set(wallX - 0.012, 1.525, centerZ - 0.195);
  mirrorGroup.rotation.y = 0.22;
  const mirrorFrame = new THREE.Mesh(makeBeveledBox(0.012, 0.064, 0.092, 0.002), palette.blackSteel);
  const mirrorGlass = new THREE.Mesh(
    new THREE.SphereGeometry(0.080, 16, 12, -0.42, 0.84, Math.PI / 2 - 0.28, 0.56),
    new THREE.MeshPhysicalMaterial({
      color: '#c8d2de',
      roughness: 0.05,
      metalness: 0.94,
      clearcoat: 1.0,
      envMapIntensity: 2.2,
    }),
  );
  mirrorGlass.position.set(-0.070, 0, 0);
  mirrorGroup.add(mirrorFrame, mirrorGlass);
  group.add(mirrorGroup);

  // =========================================================================
  // 2. HERO SCRATCHED ANISOTROPIC BRUSHED-STEEL CARD-READER THROAT (Y = 1.24m)
  //    True recessed 60mm x 4.5mm x 55mm throat + visible internal rubber feed rollers + micro LED bar
  // =========================================================================
  const readerGroup = new THREE.Group();
  readerGroup.name = 'ATM_Hero_CardReader_Throat';
  readerGroup.position.set(ATM_ANCHOR.slotX, ATM_ANCHOR.slotY, ATM_ANCHOR.slotZ);

  const mountPlate = new THREE.Mesh(
    makeBeveledBox(0.068, 0.094, 0.116, 0.003),
    palette.gunmetal,
  );
  mountPlate.position.set(-0.064, 0, 0);
  mountPlate.castShadow = true;
  mountPlate.receiveShadow = true;
  readerGroup.add(mountPlate);

  const throatW = 0.060; // 60mm wide
  const throatH = 0.0048; // 4.8mm high
  const hoodDepth = 0.042;
  const cheekW = 0.023;
  const lipH = 0.026;

  const topLip = new THREE.Mesh(
    makeBeveledBox(hoodDepth, lipH, throatW + cheekW * 2, 0.0026),
    palette.cardSlotWornSteel,
  );
  topLip.position.set(-hoodDepth / 2, throatH / 2 + lipH / 2, 0);
  topLip.castShadow = true;
  topLip.receiveShadow = true;

  const botLip = new THREE.Mesh(
    makeBeveledBox(hoodDepth, lipH, throatW + cheekW * 2, 0.0026),
    palette.cardSlotWornSteel,
  );
  botLip.position.set(-hoodDepth / 2, -(throatH / 2 + lipH / 2), 0);
  botLip.castShadow = true;
  botLip.receiveShadow = true;

  const leftCheek = new THREE.Mesh(
    makeBeveledBox(hoodDepth, throatH + 0.002, cheekW, 0.0014),
    palette.cardSlotWornSteel,
  );
  leftCheek.position.set(-hoodDepth / 2, 0, -(throatW / 2 + cheekW / 2));

  const rightCheek = leftCheek.clone();
  rightCheek.position.z = throatW / 2 + cheekW / 2;

  // Machined chamfered stainless intake funnel bevel strips framing the exact mouth
  const funnelRimGeo = makeBeveledBox(0.006, 0.005, throatW + 0.012, 0.0012);
  const funnelTop = new THREE.Mesh(funnelRimGeo, palette.cardSlotWornSteel);
  funnelTop.position.set(-0.001, throatH / 2 + 0.0028, 0);
  funnelTop.rotation.z = -0.22;
  const funnelBot = new THREE.Mesh(funnelRimGeo, palette.cardSlotWornSteel);
  funnelBot.position.set(-0.001, -(throatH / 2 + 0.0028), 0);
  funnelBot.rotation.z = 0.22;

  const topShroud = new THREE.Mesh(makeBeveledBox(0.024, 0.007, 0.110, 0.0015), palette.blackSteel);
  topShroud.position.set(-0.014, throatH / 2 + lipH + 0.003, 0);
  const botShroud = topShroud.clone();
  botShroud.position.y = -(throatH / 2 + lipH + 0.003);

  // True 55mm deep recessed dark card throat + visible internal rubber feed rollers
  const throatFloor = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.002, throatW), palette.seamDark);
  throatFloor.position.set(-0.036, -throatH / 2 - 0.001, 0);
  const throatCeil = throatFloor.clone();
  throatCeil.position.y = throatH / 2 + 0.001;
  const throatBack = new THREE.Mesh(new THREE.BoxGeometry(0.004, throatH + 0.004, throatW), palette.seamDark);
  throatBack.position.set(-0.068, 0, 0);

  const rollerMat = new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.78, metalness: 0.18 });
  const rollerGeo = new THREE.CylinderGeometry(0.0032, 0.0032, throatW - 0.006, 12);
  rollerGeo.rotateX(Math.PI / 2);
  const rollerTop = new THREE.Mesh(rollerGeo, rollerMat);
  rollerTop.position.set(-0.016, 0.0042, 0);
  const rollerBot = new THREE.Mesh(rollerGeo, rollerMat);
  rollerBot.position.set(-0.016, -0.0042, 0);

  // Authentic NCR MEEI translucent anti-skimmer hood lip + internal LED diffuser (ATM green -> Stamp Vermilion at f112)
  const ledMat = new THREE.MeshPhysicalMaterial({
    color: '#24c868',
    emissive: '#24c868',
    emissiveIntensity: 1.5,
    roughness: 0.20,
    metalness: 0.0,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  const meeiHoodLipMat = new THREE.MeshPhysicalMaterial({
    color: '#1b6e42',
    emissive: '#1e9a54',
    emissiveIntensity: 0.35,
    roughness: 0.22,
    metalness: 0.05,
    clearcoat: 0.9,
    clearcoatRoughness: 0.14,
    transparent: true,
    opacity: 0.84,
  });
  const meeiTopArch = new THREE.Mesh(makeBeveledBox(0.010, 0.0055, throatW + 0.018, 0.0014), meeiHoodLipMat);
  meeiTopArch.position.set(0.0025, throatH / 2 + 0.0055, 0);
  const meeiBotArch = new THREE.Mesh(makeBeveledBox(0.010, 0.0055, throatW + 0.018, 0.0014), meeiHoodLipMat);
  meeiBotArch.position.set(0.0025, -(throatH / 2 + 0.0055), 0);
  readerGroup.add(meeiTopArch, meeiBotArch);

  const ledRecess = new THREE.Mesh(new THREE.BoxGeometry(0.0035, 0.0065, 0.038), palette.blackSteel);
  ledRecess.position.set(0.0002, 0.016, 0);
  const ledBar = new THREE.Mesh(new THREE.BoxGeometry(0.0025, 0.0035, 0.032), ledMat);
  ledBar.position.set(0.0014, 0.016, 0);

  // Small VISA / RuPay / NFS badge below slot
  const networkBadge = new THREE.Mesh(
    new THREE.BoxGeometry(0.004, 0.026, 0.104),
    [
      new THREE.MeshStandardMaterial({ map: textures.networkDecalsTex, roughness: 0.42, metalness: 0.1 }),
      palette.blackSteel,
      palette.blackSteel,
      palette.blackSteel,
      palette.blackSteel,
      palette.blackSteel,
    ],
  );
  networkBadge.position.set(-0.032, -0.056, 0);

  readerGroup.add(
    topLip,
    botLip,
    leftCheek,
    rightCheek,
    funnelTop,
    funnelBot,
    topShroud,
    botShroud,
    throatFloor,
    throatCeil,
    throatBack,
    rollerTop,
    rollerBot,
    ledRecess,
    ledBar,
    networkBadge,
  );
  group.add(readerGroup);

  // =========================================================================
  // 3. RECESSED PRIVACY-SHIELDED TACTILE PIN PAD (Y = 1.04m, 28 deg slope, 100% STATIC)
  // =========================================================================
  const keypadGroup = new THREE.Group();
  keypadGroup.name = 'ATM_Static_EPP_Keypad';
  keypadGroup.position.set(ATM_ANCHOR.keypadX, ATM_ANCHOR.keypadY + 0.002, ATM_ANCHOR.keypadZ);
  keypadGroup.rotation.z = -THREE.MathUtils.degToRad(26);

  const padDeck = new THREE.Mesh(makeBeveledBox(0.148, 0.016, 0.208, 0.0025), palette.gunmetal);
  padDeck.receiveShadow = true;
  keypadGroup.add(padDeck);

  // Hooded industrial privacy wing-guards with subtle rubbed contact wear
  const wingGuardGeo = makeBeveledBox(0.146, 0.054, 0.008, 0.002);
  const wingGuardL = new THREE.Mesh(wingGuardGeo, palette.atmAbsWorn);
  wingGuardL.position.set(0.0, 0.030, -0.106);
  wingGuardL.castShadow = true;
  const wingGuardR = wingGuardL.clone();
  wingGuardR.position.z = 0.106;
  const wingGuardBack = new THREE.Mesh(makeBeveledBox(0.009, 0.056, 0.220, 0.002), palette.atmAbsWorn);
  wingGuardBack.position.set(-0.072, 0.031, 0);
  wingGuardBack.castShadow = true;
  const wingHoodTop = new THREE.Mesh(makeBeveledBox(0.056, 0.007, 0.220, 0.002), palette.atmAbsWorn);
  wingHoodTop.position.set(-0.048, 0.058, 0);
  wingHoodTop.castShadow = true;
  keypadGroup.add(wingGuardL, wingGuardR, wingGuardBack, wingHoodTop);

  const keyLayout = [
    ['1', '2', '3', 'CANCEL'],
    ['4', '5', '6', 'CLEAR'],
    ['7', '8', '9', 'ENTER'],
    ['STAR', '0', 'HASH', 'BLANK'],
  ];
  // Individually beveled metallic keycap base + crisp laser-etched worn top face
  const keyBaseGeo = makeBeveledBox(0.022, 0.008, 0.028, 0.0016);
  const keyTopGeo = new THREE.PlaneGeometry(0.019, 0.025);
  keyLayout.forEach((row, rIdx) => {
    row.forEach((keyId, cIdx) => {
      const isFunc = keyId === 'CANCEL' || keyId === 'CLEAR' || keyId === 'ENTER';
      const topMat = new THREE.MeshStandardMaterial({
        map: textures.keypadLabels[keyId],
        roughnessMap: isFunc ? null : textures.keypadWearRoughness,
        roughness: isFunc ? 0.62 : 1.0, // center finger-wear 0.18 vs 0.38 edges on numeric steel keys
        metalness: isFunc ? 0.14 : 0.72,
      });
      const kx = -0.044 + rIdx * 0.029;
      const kz = 0.060 - cIdx * 0.040;
      const keyBase = new THREE.Mesh(keyBaseGeo, palette.brushedStainless);
      keyBase.position.set(kx, 0.010, kz);
      keyBase.castShadow = true;
      const keyTop = new THREE.Mesh(keyTopGeo, topMat);
      keyTop.rotation.x = -Math.PI / 2;
      keyTop.position.set(kx, 0.0144, kz);
      keypadGroup.add(keyBase, keyTop);
    });
  });
  group.add(keypadGroup);

  // =========================================================================
  // 4. MOTORIZED CASH DISPENSER BAY (Y = 0.92m) & 18-SHEET ARCHIVAL CURRENCY STACK
  // =========================================================================
  const cashBayGroup = new THREE.Group();
  cashBayGroup.name = 'ATM_Motorized_Cash_Dispenser';
  cashBayGroup.position.set(ATM_ANCHOR.cashBayX, ATM_ANCHOR.cashBayY, ATM_ANCHOR.cashBayZ);

  const bayBezelTop = new THREE.Mesh(makeBeveledBox(0.044, 0.014, 0.214, 0.0022), palette.brushedStainless);
  bayBezelTop.position.set(0.002, 0.030, 0);
  const bayBezelBot = new THREE.Mesh(makeBeveledBox(0.064, 0.014, 0.214, 0.0022), palette.brushedStainless);
  bayBezelBot.position.set(0.012, -0.026, 0);
  const bayBezelL = new THREE.Mesh(makeBeveledBox(0.044, 0.068, 0.015, 0.0022), palette.brushedStainless);
  bayBezelL.position.set(0.002, 0.002, -0.099);
  const bayBezelR = bayBezelL.clone();
  bayBezelR.position.z = 0.099;
  const bayDarkInner = new THREE.Mesh(new THREE.BoxGeometry(0.080, 0.046, 0.184), palette.seamDark);
  bayDarkInner.position.set(-0.046, 0.002, 0);

  // Interior downward micro-LED strip illuminating currency bay when shutter opens
  const bayLedMat = new THREE.MeshStandardMaterial({
    color: '#ffe2ba',
    emissive: '#ffd59c',
    emissiveIntensity: 0.0,
    roughness: 0.25,
  });
  const bayLed = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.003, 0.14), bayLedMat);
  bayLed.position.set(-0.002, 0.021, 0);

  // Physical beveled brushed-steel shutter door retracting smoothly upward into upper pocket
  const shutterMesh = new THREE.Mesh(
    makeBeveledBox(0.006, 0.042, 0.180, 0.0014),
    palette.brushedStainless,
  );
  shutterMesh.position.set(0.012, 0.002, 0);
  shutterMesh.castShadow = true;

  // Stepped 18-sheet layered archival banknote stack (#8D8779 ochre-slate + matte paper band)
  const cashStackGroup = new THREE.Group();
  cashStackGroup.name = 'PROP_Archival_Currency_Stack';
  cashStackGroup.position.set(-0.050, -0.012, 0);

  const sheetTopMat = new THREE.MeshStandardMaterial({
    color: '#9e9788',
    map: textures.currencyTopTex,
    roughness: 0.90,
    metalness: 0.0,
  });
  const sheetEdgeMat = new THREE.MeshStandardMaterial({
    color: '#6e685c',
    roughness: 0.92,
    metalness: 0.0,
  });
  const sheetGeo = new THREE.BoxGeometry(0.068, 0.00066, 0.144);
  const sheetCount = 20;
  for (let i = 0; i < sheetCount; i++) {
    const isTop = i === sheetCount - 1;
    // Slight natural stepped fan (+0.16mm micro-stagger per sheet) so edge reads as real 20-sheet Indian banknote stack!
    const staggerX = Math.sin(i * 1.3) * 0.0008 + (i / sheetCount) * 0.0024;
    const staggerZ = Math.cos(i * 1.9) * 0.0006;
    const sheet = new THREE.Mesh(
      sheetGeo,
      isTop
        ? [sheetEdgeMat, sheetEdgeMat, sheetTopMat, sheetEdgeMat, sheetEdgeMat, sheetEdgeMat]
        : sheetEdgeMat,
    );
    sheet.position.set(staggerX, i * 0.00076, staggerZ);
    sheet.castShadow = isTop;
    sheet.receiveShadow = true;
    cashStackGroup.add(sheet);
  }

  // Physical matte kraft teller paper strap wrapping around the 20-sheet stack
  const bandMat = new THREE.MeshStandardMaterial({ color: '#aba28f', roughness: 0.88, metalness: 0.0 });
  const bandMesh = new THREE.Mesh(new THREE.BoxGeometry(0.070, 0.017, 0.022), bandMat);
  bandMesh.position.set(0.001, 0.0078, -0.002);
  cashStackGroup.add(bandMesh);

  cashBayGroup.add(
    bayBezelTop,
    bayBezelBot,
    bayBezelL,
    bayBezelR,
    bayDarkInner,
    bayLed,
    shutterMesh,
    cashStackGroup,
  );
  group.add(cashBayGroup);

  // =========================================================================
  // 5. THERMAL RECEIPT THROAT (Y = 1.42m) + 36-SEGMENT DYNAMICALLY CURLING PAPER STRIP
  // =========================================================================
  const receiptSlotGroup = new THREE.Group();
  receiptSlotGroup.name = 'ATM_Thermal_Receipt_Printer';
  receiptSlotGroup.position.set(ATM_ANCHOR.receiptX, ATM_ANCHOR.receiptY, ATM_ANCHOR.receiptZ);

  const recFrame = new THREE.Mesh(makeBeveledBox(0.026, 0.024, 0.092, 0.0022), palette.brushedStainless);
  const recThroat = new THREE.Mesh(new THREE.BoxGeometry(0.029, 0.0042, 0.068), palette.seamDark);
  recThroat.position.x = 0.002;
  receiptSlotGroup.add(recFrame, recThroat);

  // 36-segment subdivided thermal receipt strip deformed dynamically per frame with gravity curl + AC-draft tip sway
  const recSegW = 6;
  const recSegL = 36;
  const recGeo = new THREE.PlaneGeometry(0.060, 0.062, recSegW, recSegL);
  const baseRecPositions = new Float32Array(recGeo.attributes.position.array);
  const receiptMat = new THREE.MeshStandardMaterial({
    map: textures.receiptTex,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const receiptMesh = new THREE.Mesh(recGeo, receiptMat);
  receiptMesh.position.set(0.006, 0, 0);
  receiptMesh.castShadow = true;
  receiptMesh.visible = false;
  receiptSlotGroup.add(receiptMesh);
  group.add(receiptSlotGroup);

  const updateReceiptCurl = (feedMeters: number, acFlutter: number) => {
    const pos = recGeo.attributes.position;
    const activeLen = Math.max(0.002, feedMeters);
    const curlFactor = Math.min(1, feedMeters / 0.062);
    for (let i = 0; i < pos.count; i++) {
      const origX = baseRecPositions[i * 3]; // width across Z (-0.030..+0.030)
      const origY = baseRecPositions[i * 3 + 1]; // +0.031 top (at slot) -> -0.031 bottom (tip)
      const s = (0.031 - origY) / 0.062; // 0 at slot mouth -> 1 at hanging tip
      const dist = s * activeLen;
      const angle = s * (0.35 + 1.28 * curlFactor);
      const swayX = s * s * acFlutter * 0.0022 * curlFactor;
      const outX = dist * Math.cos(angle * 0.65) + 0.004 + swayX;
      const dropY = -dist * Math.sin(angle * 0.72) - s * s * 0.017 * curlFactor;
      const edgeCup = (origX * origX) * 6.5 * s * curlFactor;
      pos.setXYZ(i, outX - edgeCup, dropY, origX);
    }
    pos.needsUpdate = true;
    recGeo.computeVertexNormals();
  };

  const atmGreenColor = new THREE.Color('#24c868');
  const vermilionColor = new THREE.Color('#e82418');
  let lastReceiptSig = '';

  const update = (state: Sc02FrameState) => {
    textures.updateAtmScreen(state);

    if (state.ledIsVermilion) {
      ledMat.color.copy(vermilionColor);
      ledMat.emissive.copy(vermilionColor);
      ledMat.emissiveIntensity = 1.65;
      meeiHoodLipMat.color.set('#7a1c18');
      meeiHoodLipMat.emissive.copy(vermilionColor);
      meeiHoodLipMat.emissiveIntensity = 0.55;
    } else {
      ledMat.color.copy(atmGreenColor);
      ledMat.emissive.copy(atmGreenColor);
      ledMat.emissiveIntensity = 0.72 + 0.78 * state.ledIntensity;
      meeiHoodLipMat.color.set('#1b6e42');
      meeiHoodLipMat.emissive.copy(atmGreenColor);
      meeiHoodLipMat.emissiveIntensity = 0.22 + 0.26 * state.ledIntensity;
    }

    // Retract beveled steel shutter cleanly upward with realistic 1.5mm mechanical spring-settle overshoot
    shutterMesh.position.y = 0.002 + state.shutterOpen * 0.038 + state.shutterOvershootMeters;
    shutterMesh.position.x = 0.012 - state.shutterOpen * 0.016;
    bayLedMat.emissiveIntensity = state.cashBayLightIntensity * 1.9;

    // Slide 20-sheet Indian banknote stack smoothly forward 52mm
    cashStackGroup.position.x = -0.052 + state.cashSlideMeters;
    cashStackGroup.visible = state.shutterOpen > 0.04;

    // Dynamically curl 36-segment thermal paper strip as it feeds 0 -> 62mm with live AC-draft micro-sway
    if (state.receiptFeedMeters > 0.001) {
      receiptMesh.visible = true;
      const sig = `${Math.round(state.receiptFeedMeters * 2000)}:${Math.round(state.acDraftFlutter * 40)}`;
      if (sig !== lastReceiptSig) {
        lastReceiptSig = sig;
        updateReceiptCurl(state.receiptFeedMeters, state.acDraftFlutter);
      }
    } else {
      receiptMesh.visible = false;
    }
  };

  return { group, ledMat, shutterMesh, cashStackGroup, receiptMesh, update };
}

/**
 * PROP_Cloned_Card: Exact ISO ID-1 (85.6mm x 53.98mm x 0.9mm, 3.2mm rounded beveled corners)
 * Matte obsidian PVC (#111419, clearcoat 0.42), embossed 16-digit relief normal map,
 * recessed physical brushed-gold EMV chip pad (#C8A252), and Stamp Vermilion top stripe.
 */
export function buildClonedDebitCard(
  textures: Sc02Textures,
  palette: Sc02MaterialPalette,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'PROP_Cloned_Card';

  const { length, width, thickness } = CARD_DIMS;
  const cardShape = createRoundedRectShape(length, width, 0.0032);
  const cardGeo = new THREE.ExtrudeGeometry(cardShape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.00024,
    bevelSize: 0.00024,
    bevelSegments: 2,
    curveSegments: 12,
  });
  cardGeo.rotateX(-Math.PI / 2);
  cardGeo.translate(0, -thickness / 2, 0);
  cardGeo.computeVertexNormals();

  const cardBody = new THREE.Mesh(
    cardGeo,
    new THREE.MeshPhysicalMaterial({
      color: '#e4e1da' /* blank white PVC card stock */,
      roughness: 0.34,
      metalness: 0.06,
      clearcoat: 0.42,
      clearcoatRoughness: 0.22,
    }),
  );
  cardBody.castShadow = true;
  cardBody.receiveShadow = true;
  group.add(cardBody);

  const faceMat = new THREE.MeshPhysicalMaterial({
    map: textures.clonedCard.map,
    roughnessMap: textures.clonedCard.roughnessMap,
    normalMap: textures.clonedCard.normalMap ?? null,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.38,
    metalness: 0.14,
    clearcoat: 0.42,
    clearcoatRoughness: 0.24,
    envMapIntensity: 1.5,
  });
  const topFace = new THREE.Mesh(new THREE.PlaneGeometry(length - 0.002, width - 0.002), faceMat);
  topFace.rotation.x = -Math.PI / 2;
  topFace.position.y = thickness / 2 + 0.00032;
  group.add(topFace);

  // Physical metallic brushed-gold EMV chip pad flush-recessed over the chip region so 95mm macro catches real metal glint!
  // Matches chipX=528..680 / 1024, chipY=186..304 / 646 on topFace
  const chipW = (152 / 1024) * (length - 0.002);
  const chipH = (118 / 646) * (width - 0.002);
  const chipCenterX = ((528 + 76) / 1024 - 0.5) * (length - 0.002);
  const chipCenterZ = ((186 + 59) / 646 - 0.5) * (width - 0.002);
  const chipPad = new THREE.Mesh(
    new THREE.BoxGeometry(chipW, 0.00018, chipH),
    new THREE.MeshPhysicalMaterial({
      color: '#cfa858',
      roughnessMap: textures.brushedMetal.roughnessMap,
      normalMap: textures.brushedMetal.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.22,
      metalness: 0.94,
      anisotropy: 0.65,
      envMapIntensity: 2.6,
    }),
  );
  chipPad.position.set(chipCenterX, thickness / 2 + 0.00036, chipCenterZ);
  chipPad.visible = false; // blank magstripe clone: no EMV chip
  group.add(chipPad);

  // Sharp Stamp Vermilion card edge rails
  const edgeRight = new THREE.Mesh(new THREE.BoxGeometry(length - 0.006, 0.0012, 0.0006), palette.vermilionAccent);
  edgeRight.position.set(0, 0, width / 2 + 0.00016);
  const edgeLeft = edgeRight.clone();
  edgeLeft.position.z = -(width / 2 + 0.00016);
  group.add(edgeRight, edgeLeft);

  return group;
}

/**
 * PROP_Marker_E01: Folded 60 deg machined chamfered brushed-brass evidence tent (68mm W x 62mm H)
 * Grounded flush on Y = 0.000m in the foreground floor zone, angled toward CAM_01.
 */
export function buildFloorBrassMarker(
  textures: Sc02Textures,
  palette: Sc02MaterialPalette,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'PROP_Marker_E01';
  group.position.set(-0.22, 0.0, 0.14);
  group.rotation.y = 0.88; // angled cleanly toward CAM_01_Cabin_Dolly foreground

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.10), palette.contactShadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.0009;
  group.add(shadow);

  const faceMat = new THREE.MeshPhysicalMaterial({
    map: textures.brassMarkerE01,
    roughnessMap: textures.brushedMetal.roughnessMap,
    normalMap: textures.brushedMetal.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.34,
    metalness: 0.85,
    anisotropy: 0.55,
    envMapIntensity: 2.35,
  });

  const leafW = 0.068;
  const leafH = 0.062;
  const leafT = 0.0018;
  const halfAngle = Math.PI / 6; // 60 deg apex fold
  const centerY = (leafH / 2) * Math.cos(halfAngle);
  const centerZ = (leafH / 2) * Math.sin(halfAngle);

  const leafMats = [
    palette.agedBrass,
    palette.agedBrass,
    palette.agedBrass,
    palette.agedBrass,
    faceMat,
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

  const spine = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0016, 0.0016, leafW, 14),
    palette.agedBrass,
  );
  spine.rotation.z = Math.PI / 2;
  spine.position.y = leafH * Math.cos(halfAngle);

  group.add(frontLeaf, backLeaf, spine);
  return group;
}

/**
 * Whisper-subtle volumetric overhead ATM ceiling light shaft
 */
export function buildAtmVolumetricLightPool(): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(0.16, 0.46, 1.32, 24, 1, true);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color('#d8e4f4') },
      uOpacity: { value: 0.022 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        float verticalFade = smoothstep(0.0, 0.72, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
        float edgeSoft = pow(abs(dot(vNormalView, vViewDir)), 1.6);
        float alpha = verticalFade * edgeSoft * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
  const cone = new THREE.Mesh(geo, mat);
  cone.name = 'FX_ATM_Volumetric_Pool';
  cone.position.set(ATM_ANCHOR.wallX + 0.14, 1.00, ATM_ANCHOR.centerZ);
  cone.rotation.z = 0.12;
  return cone;
}
