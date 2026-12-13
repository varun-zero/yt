import * as THREE from 'three';
import {
  OFFICE_ANCHORS,
  SC04_ROOM_BOUNDS,
  type Sc04FrameState,
} from './timeline';
import type { Sc04Textures } from './textures';
import type { Sc04ExternalPbrAssets } from './pbrAssets';

export interface Sc04MaterialPalette {
  deskWood: THREE.MeshPhysicalMaterial;
  deskEdgeBand: THREE.MeshStandardMaterial;
  deskMat: THREE.MeshStandardMaterial;
  officeFloor: THREE.MeshPhysicalMaterial;
  plasterWall: THREE.MeshStandardMaterial;
  ceilingAcoustic: THREE.MeshStandardMaterial;
  anodizedAluminum: THREE.MeshPhysicalMaterial;
  brushedSteel: THREE.MeshPhysicalMaterial;
  blindSlatAluminum: THREE.MeshStandardMaterial;
  monitorPlastic: THREE.MeshStandardMaterial;
  printerHousing: THREE.MeshStandardMaterial;
  printerAccent: THREE.MeshStandardMaterial;
  cableJacket: THREE.MeshStandardMaterial;
  brassAccent: THREE.MeshPhysicalMaterial;
  lampMatteBlack: THREE.MeshStandardMaterial;
  applyExternalPbr: (pbr: Sc04ExternalPbrAssets) => void;
  disposeAll: () => void;
}

export interface Sc04RigHandle {
  group: THREE.Group;
  update: (state: Sc04FrameState) => void;
  dispose: () => void;
}

/** Mathematically grounds any Object3D so its world-space Box3 min.y sits flush on targetY */
function groundToY(obj: THREE.Object3D, targetY = 0): void {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (Number.isFinite(box.min.y)) {
    obj.position.y += targetY - box.min.y;
    obj.updateMatrixWorld(true);
  }
}

/** Creates a subtly beveled box via ExtrudeGeometry (never sharp un-beveled default boxes on hero props) */
function createBeveledBoxGeometry(
  w: number,
  h: number,
  d: number,
  bevel = 0.004,
): THREE.BufferGeometry {
  const bw = Math.max(0.004, w - bevel * 2);
  const bh = Math.max(0.004, h - bevel * 2);
  const bd = Math.max(0.002, d - bevel * 2);
  const shape = new THREE.Shape();
  const hw = bw / 2;
  const hh = bh / 2;
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: bd,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

export function createSc04MaterialPalette(textures: Sc04Textures): Sc04MaterialPalette {
  const deskWood = new THREE.MeshPhysicalMaterial({
    color: '#2e241d',
    roughness: 0.58, // matte laminate: broad soft sheen, no plastic hotspot
    metalness: 0.0,
    clearcoat: 0.08,
    clearcoatRoughness: 0.5,
  });

  const deskEdgeBand = new THREE.MeshStandardMaterial({
    color: '#201914',
    roughness: 0.56,
    metalness: 0.06,
  });

  const deskMat = new THREE.MeshStandardMaterial({
    color: '#1b1f25',
    roughness: 0.84,
    metalness: 0.02,
  });

  const officeFloor = new THREE.MeshPhysicalMaterial({
    color: '#3c4046',
    roughness: 0.46,
    metalness: 0.04,
    clearcoat: 0.14,
    clearcoatRoughness: 0.40,
  });

  const plasterWall = new THREE.MeshStandardMaterial({
    color: '#6e737b',
    roughness: 0.86,
    metalness: 0.02,
  });

  const ceilingAcoustic = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: textures.ceilingGridMap,
    bumpMap: textures.ceilingGridBump,
    bumpScale: 0.004,
    roughness: 0.90,
    metalness: 0.04,
  });

  const anodizedAluminum = new THREE.MeshPhysicalMaterial({
    color: '#22262e',
    roughness: 0.38,
    metalness: 0.78,
    bumpMap: textures.brushedMetalBump,
    bumpScale: 0.0015,
    clearcoat: 0.08,
    clearcoatRoughness: 0.34,
  });

  const brushedSteel = new THREE.MeshPhysicalMaterial({
    color: '#9aa2ae',
    map: textures.brushedMetalMap,
    roughnessMap: textures.brushedMetalRough,
    bumpMap: textures.brushedMetalBump,
    bumpScale: 0.0022,
    roughness: 0.34,
    metalness: 0.88,
    clearcoat: 0.10,
    clearcoatRoughness: 0.28,
  });

  const blindSlatAluminum = new THREE.MeshStandardMaterial({
    color: '#7a838e',
    roughness: 0.42,
    metalness: 0.56,
    side: THREE.DoubleSide,
  });

  const monitorPlastic = new THREE.MeshStandardMaterial({
    color: '#181c22',
    roughness: 0.58,
    metalness: 0.08,
  });

  // Photoreal pass: 2018 dot-matrix/receipt printers ship in warm putty-grey textured ABS
  const printerHousing = new THREE.MeshStandardMaterial({
    color: '#5d5b57',
    roughness: 0.56,
    metalness: 0.08,
  });

  const printerAccent = new THREE.MeshStandardMaterial({
    color: '#1d2026',
    roughness: 0.48,
    metalness: 0.14,
  });

  const cableJacket = new THREE.MeshStandardMaterial({
    color: '#15181e',
    roughness: 0.68,
    metalness: 0.04,
  });

  const brassAccent = new THREE.MeshPhysicalMaterial({
    color: '#b09152',
    roughness: 0.30,
    metalness: 0.88,
    clearcoat: 0.12,
    clearcoatRoughness: 0.26,
  });

  const lampMatteBlack = new THREE.MeshStandardMaterial({
    color: '#16191f',
    roughness: 0.46,
    metalness: 0.38,
  });

  const allMats: THREE.Material[] = [
    deskWood,
    deskEdgeBand,
    deskMat,
    officeFloor,
    plasterWall,
    ceilingAcoustic,
    anodizedAluminum,
    brushedSteel,
    blindSlatAluminum,
    monitorPlastic,
    printerHousing,
    printerAccent,
    cableJacket,
    brassAccent,
    lampMatteBlack,
  ];

  const applyExternalPbr = (pbr: Sc04ExternalPbrAssets) => {
    if (pbr.darkWoodDesk) {
      if (pbr.darkWoodDesk.map) {
        deskWood.map = pbr.darkWoodDesk.map;
        deskWood.color.set('#4a372a'); // deeper walnut-laminate tone so the 2900K lamp pool reads rich
      }
      if (pbr.darkWoodDesk.normalMap) {
        deskWood.normalMap = pbr.darkWoodDesk.normalMap;
        deskWood.normalScale = new THREE.Vector2(0.6, 0.6);
      }
      if (pbr.darkWoodDesk.roughnessMap) {
        deskWood.roughnessMap = pbr.darkWoodDesk.roughnessMap;
      }
      deskWood.needsUpdate = true;
    }

    if (pbr.deskMatFabric) {
      if (pbr.deskMatFabric.normalMap) {
        deskMat.normalMap = pbr.deskMatFabric.normalMap;
        deskMat.normalScale = new THREE.Vector2(0.28, 0.28);
      }
      if (pbr.deskMatFabric.roughnessMap) {
        deskMat.roughnessMap = pbr.deskMatFabric.roughnessMap;
      }
      deskMat.needsUpdate = true;
    }

    if (pbr.brushedMetal) {
      if (pbr.brushedMetal.normalMap) {
        anodizedAluminum.normalMap = pbr.brushedMetal.normalMap;
        anodizedAluminum.normalScale = new THREE.Vector2(0.22, 0.22);
      }
      if (pbr.brushedMetal.roughnessMap) {
        anodizedAluminum.roughnessMap = pbr.brushedMetal.roughnessMap;
      }
      anodizedAluminum.needsUpdate = true;
    }

    if (pbr.officeFloor) {
      if (pbr.officeFloor.map) {
        officeFloor.map = pbr.officeFloor.map;
        officeFloor.color.set('#585d64');
      }
      if (pbr.officeFloor.normalMap) {
        officeFloor.normalMap = pbr.officeFloor.normalMap;
        officeFloor.normalScale = new THREE.Vector2(0.26, 0.26);
      }
      if (pbr.officeFloor.roughnessMap) {
        officeFloor.roughnessMap = pbr.officeFloor.roughnessMap;
      }
      officeFloor.needsUpdate = true;
    }

    if (pbr.plasteredWall) {
      if (pbr.plasteredWall.map) {
        plasterWall.map = pbr.plasteredWall.map;
        plasterWall.color.set('#6d737c');
      }
      if (pbr.plasteredWall.normalMap) {
        plasterWall.normalMap = pbr.plasteredWall.normalMap;
        plasterWall.normalScale = new THREE.Vector2(0.85, 0.85); // visible trowel micro-relief under raking dawn light
      }
      if (pbr.plasteredWall.roughnessMap) {
        plasterWall.roughnessMap = pbr.plasteredWall.roughnessMap;
      }
      plasterWall.needsUpdate = true;
    }
  };

  return {
    deskWood,
    deskEdgeBand,
    deskMat,
    officeFloor,
    plasterWall,
    ceilingAcoustic,
    anodizedAluminum,
    brushedSteel,
    blindSlatAluminum,
    monitorPlastic,
    printerHousing,
    printerAccent,
    cableJacket,
    brassAccent,
    lampMatteBlack,
    applyExternalPbr,
    disposeAll: () => {
      allMats.forEach((m) => m.dispose());
    },
  };
}

/** Builds a curved aluminum Venetian blind slat geometry (25mm chord, subtle convex arc) */
function createCurvedBlindSlatGeometry(lengthZ: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const w = 0.025;
  const thickness = 0.0014;
  shape.moveTo(-w / 2, 0);
  shape.quadraticCurveTo(0, 0.0038, w / 2, 0);
  shape.lineTo(w / 2, -thickness);
  shape.quadraticCurveTo(0, 0.0038 - thickness, -w / 2, -thickness);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: lengthZ,
    bevelEnabled: false,
    curveSegments: 5,
  });
  geo.center();
  return geo;
}

/** Builds a realistic 3D coiled telephone cord along a drooping helical CatmullRomCurve3 */
function createCoiledPhoneCordGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  const turns = 15;
  const totalSamples = turns * 10;
  for (let i = 0; i <= totalSamples; i++) {
    const t = i / totalSamples;
    const angle = t * turns * Math.PI * 2;
    const radius = 0.0075 * Math.sin(Math.min(1, t * 7) * (Math.PI / 2)) * Math.sin(Math.min(1, (1 - t) * 7) * (Math.PI / 2));
    // Spine path curves cleanly from phone left-rear jack down onto desk and into handset bottom
    const baseX = -0.078 - Math.sin(t * Math.PI) * 0.036;
    const baseY = 0.022 * (1 - t) + 0.036 * t - Math.sin(t * Math.PI) * 0.020;
    const baseZ = -0.042 + t * 0.135;
    pts.push(
      new THREE.Vector3(
        baseX + Math.cos(angle) * radius,
        Math.max(0.004, baseY + Math.sin(angle) * radius),
        baseZ,
      ),
    );
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 140, 0.0018, 5, false);
}

/**
 * Builds the entire 2018 Pune Bank Treasury / SWIFT Operations Room (zero humans).
 * Every single prop sits flush on floor (Y=0) or desk (Y=0.750m) via Box3 grounding.
 */
export function buildSwiftOfficeScene(
  textures: Sc04Textures,
  palette: Sc04MaterialPalette,
  isSoftwareGl: boolean,
): Sc04RigHandle {
  const root = new THREE.Group();
  root.name = 'SC04_SWIFT_TREASURY_OFFICE';

  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMats.push(m);
    return m;
  };

  const { minX, maxX, maxY, minZ, maxZ } = SC04_ROOM_BOUNDS;
  const roomW = maxX - minX; // 3.20m
  const roomD = maxZ - minZ; // 3.00m

  // =========================================================================
  // 1. ARCHITECTURAL SHELL (FLOOR, CEILING, BACK/FRONT WALLS, LEFT WINDOW + BLINDS, RIGHT GLASS PARTITION)
  // =========================================================================
  const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(roomW, roomD)), palette.officeFloor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 0);
  floor.receiveShadow = true;
  root.add(floor);

  // Suspended acoustic ceiling (Y = 2.75m)
  textures.ceilingGridMap.repeat.set(5, 5);
  textures.ceilingGridBump.repeat.set(5, 5);
  const ceiling = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(roomW, roomD)),
    palette.ceilingAcoustic,
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, maxY, 0);
  root.add(ceiling);

  // Dimmed unlit recessed office LED troffer frames on ceiling (visual authenticity, no harsh flat wash)
  const trofferLensMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#404852',
      roughness: 0.45,
      metalness: 0.05,
      emissive: new THREE.Color('#283342'),
      emissiveIntensity: 0.14,
    }),
  );
  for (const tz of [-0.65, 0.55]) {
    const trofferFrame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.62, 0.02, 0.62)),
      palette.anodizedAluminum,
    );
    trofferFrame.position.set(0.05, maxY - 0.01, tz);
    root.add(trofferFrame);

    const trofferLens = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.56, 0.56)),
      trofferLensMat,
    );
    trofferLens.rotation.x = Math.PI / 2;
    trofferLens.position.set(0.05, maxY - 0.022, tz);
    root.add(trofferLens);
  }

  // Back plaster wall (Z = -1.50m) + charcoal skirting baseboard
  const backWall = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(roomW, maxY)),
    palette.plasterWall,
  );
  backWall.position.set(0, maxY / 2, minZ);
  backWall.receiveShadow = true;
  root.add(backWall);

  const frontWall = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(roomW, maxY)),
    palette.plasterWall,
  );
  frontWall.rotation.y = Math.PI;
  frontWall.position.set(0, maxY / 2, maxZ);
  root.add(frontWall);

  const baseboardMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#1b1f26', roughness: 0.64, metalness: 0.1 }),
  );
  const backSkirt = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(roomW, 0.09, 0.014)),
    baseboardMat,
  );
  backSkirt.position.set(0, 0.045, minZ + 0.007);
  root.add(backSkirt);

  // LEFT EXTERIOR WINDOW WALL (X = -1.60m) with recessed opening Z ∈ [-1.25, +0.95], Y ∈ [0.85, 2.38]
  const winZ0 = -1.25;
  const winZ1 = 0.95;
  const winY0 = 0.85;
  const winY1 = 2.38;
  const winW = winZ1 - winZ0; // 2.20m
  const winH = winY1 - winY0; // 1.53m
  const winMidZ = (winZ0 + winZ1) / 2;
  const winMidY = (winY0 + winY1) / 2;

  const leftWallLower = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.12, winY0, roomD)),
    palette.plasterWall,
  );
  leftWallLower.position.set(minX - 0.06, winY0 / 2, 0);
  leftWallLower.receiveShadow = true;
  root.add(leftWallLower);

  const leftWallUpper = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.12, maxY - winY1, roomD)),
    palette.plasterWall,
  );
  leftWallUpper.position.set(minX - 0.06, winY1 + (maxY - winY1) / 2, 0);
  leftWallUpper.receiveShadow = true;
  root.add(leftWallUpper);

  const leftWallRearPillar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.12, winH, winZ0 - minZ)),
    palette.plasterWall,
  );
  leftWallRearPillar.position.set(minX - 0.06, winMidY, minZ + (winZ0 - minZ) / 2);
  leftWallRearPillar.receiveShadow = true;
  root.add(leftWallRearPillar);

  const leftWallFrontPillar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.12, winH, maxZ - winZ1)),
    palette.plasterWall,
  );
  leftWallFrontPillar.position.set(minX - 0.06, winMidY, winZ1 + (maxZ - winZ1) / 2);
  leftWallFrontPillar.receiveShadow = true;
  root.add(leftWallFrontPillar);

  // Dark granite window sill + dark anodized commercial aluminum mullions
  const windowSill = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.18, 0.028, winW + 0.08, 0.004)),
    palette.anodizedAluminum,
  );
  windowSill.position.set(minX - 0.02, winY0 + 0.014, winMidZ);
  windowSill.receiveShadow = true;
  root.add(windowSill);

  const mullionPosts: Array<[number, number, number, number, number, number]> = [
    [minX - 0.05, winY1 - 0.02, winMidZ, 0.07, 0.04, winW],
    [minX - 0.05, winMidY, winZ0 + 0.02, 0.07, winH, 0.04],
    [minX - 0.05, winMidY, winZ1 - 0.02, 0.07, winH, 0.04],
    [minX - 0.05, winMidY, winMidZ, 0.055, winH, 0.036],
  ];
  for (const [x, y, z, bw, bh, bd] of mullionPosts) {
    const m = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(bw, bh, bd)),
      palette.anodizedAluminum,
    );
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
  }

  // Wet Monsoon Windowpane (raindrop bump + roughness)
  const rainGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#a8c2dc',
      roughness: 0.24,
      roughnessMap: textures.rainWindowRoughTex,
      bumpMap: textures.rainWindowBumpTex,
      bumpScale: 0.008,
      metalness: 0.0,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
  );
  const rainPane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(winW, winH)), rainGlassMat);
  rainPane.rotation.y = Math.PI / 2;
  rainPane.position.set(minX - 0.085, winMidY, winMidZ);
  root.add(rainPane);

  // Soft overcast Pune monsoon-dawn exterior sky backdrop (never black void!)
  const monsoonSkyMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.monsoonSkyTex,
      color: '#d4e2f0',
    }),
  );
  const monsoonBackdrop = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(4.2, 3.2)),
    monsoonSkyMat,
  );
  monsoonBackdrop.rotation.y = Math.PI / 2;
  monsoonBackdrop.position.set(minX - 0.78, 1.55, winMidZ);
  root.add(monsoonBackdrop);

  // HALF-TILTED HORIZONTAL VENETIAN BLINDS (24 curved 25mm aluminum slats + headrail + ladder cords)
  const blindGroup = new THREE.Group();
  blindGroup.position.set(minX + 0.015, 0, winMidZ);
  root.add(blindGroup);

  const headrail = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.036, 0.038, winW - 0.06)),
    palette.anodizedAluminum,
  );
  headrail.position.set(0, winY1 - 0.032, 0);
  headrail.castShadow = true;
  blindGroup.add(headrail);

  const slatCount = 24;
  const slatGeo = trackGeo(createCurvedBlindSlatGeometry(winW - 0.07));
  const slatSpacing = (winH - 0.14) / slatCount;
  for (let i = 0; i < slatCount; i++) {
    const slat = new THREE.Mesh(slatGeo, palette.blindSlatAluminum);
    const sy = winY1 - 0.08 - i * slatSpacing;
    slat.position.set(0, sy, 0);
    // Tilt 28° downward toward interior so dawn light slices diagonally across back wall & desk
    slat.rotation.z = THREE.MathUtils.degToRad(-28);
    slat.castShadow = true;
    slat.receiveShadow = true;
    blindGroup.add(slat);
  }

  // Bottom weighted blind rail + thin vertical ladder cords + acrylic tilt wand
  const bottomRail = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.026, 0.016, winW - 0.07)),
    palette.anodizedAluminum,
  );
  bottomRail.position.set(0, winY0 + 0.055, 0);
  blindGroup.add(bottomRail);

  const cordMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#9ba3ad', roughness: 0.78, metalness: 0.05 }),
  );
  for (const cz of [-0.72, 0, 0.72]) {
    const cord = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.0014, 0.0014, winH - 0.10, 5)),
      cordMat,
    );
    cord.position.set(0.008, winMidY, cz);
    blindGroup.add(cord);
  }
  const tiltWand = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.003, 0.003, 0.72, 8)),
    palette.brushedSteel,
  );
  tiltWand.position.set(0.024, winY1 - 0.42, winW * 0.44);
  blindGroup.add(tiltWand);

  // RIGHT INTERIOR FROSTED-GLASS OFFICE PARTITION (X = +1.60m) + Soft Cubicle Silhouettes Beyond
  const partLower = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.055, 0.96, roomD)),
    palette.deskEdgeBand,
  );
  partLower.position.set(maxX, 0.48, 0);
  partLower.receiveShadow = true;
  root.add(partLower);

  const partTopBeam = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.06, 0.30, roomD)),
    palette.plasterWall,
  );
  partTopBeam.position.set(maxX, maxY - 0.15, 0);
  root.add(partTopBeam);

  for (const pz of [-1.46, -0.48, 0.48, 1.46]) {
    const post = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.065, maxY, 0.045)),
      palette.anodizedAluminum,
    );
    post.position.set(maxX, maxY / 2, pz);
    root.add(post);
  }

  const frostedGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#8896a4',
      roughness: 0.48,
      metalness: 0.05,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    }),
  );
  const frostedPane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(roomD - 0.08, 1.49)),
    frostedGlassMat,
  );
  frostedPane.rotation.y = -Math.PI / 2;
  frostedPane.position.set(maxX - 0.01, 0.96 + 0.745, 0);
  root.add(frostedPane);

  // Adjacent empty office enclosure & dark muted cubicle silhouettes beyond frosted partition
  const adjWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#1b212a', roughness: 0.9, metalness: 0.02 }),
  );
  const adjBack = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(3.4, 2.75)), adjWallMat);
  adjBack.rotation.y = -Math.PI / 2;
  adjBack.position.set(maxX + 1.35, 1.375, 0);
  root.add(adjBack);

  const adjCubicleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#12161c', roughness: 0.85, metalness: 0.05 }),
  );
  for (const cz of [-0.75, 0.35]) {
    const divider = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.9, 1.32, 0.05)),
      adjCubicleMat,
    );
    divider.position.set(maxX + 0.65, 0.66, cz);
    root.add(divider);

    const ghostMon = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.05, 0.30, 0.48)),
      adjCubicleMat,
    );
    ghostMon.position.set(maxX + 0.55, 1.05, cz - 0.32);
    root.add(ghostMon);
  }

  // =========================================================================
  // 2. BACK WALL DETAILS: 09:14 QUARTZ CLOCK, RESTRICTED PLACARD, PVC TRUNKING & CABLES
  // =========================================================================
  const clockGroup = new THREE.Group();
  clockGroup.position.set(
    OFFICE_ANCHORS.wallClockPos[0],
    OFFICE_ANCHORS.wallClockPos[1],
    OFFICE_ANCHORS.wallClockPos[2],
  );
  root.add(clockGroup);

  const clockRim = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.036, 36)),
    palette.anodizedAluminum,
  );
  clockRim.rotation.x = Math.PI / 2;
  clockRim.castShadow = true;
  clockGroup.add(clockRim);

  const clockDial = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.146, 36)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.clockDialTex,
        roughness: 0.72,
        metalness: 0.02,
      }),
    ),
  );
  clockDial.position.z = 0.019;
  clockGroup.add(clockDial);

  const handMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#14171c', roughness: 0.42, metalness: 0.3 }),
  );
  const secHandMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#b8241a', roughness: 0.42, metalness: 0.2 }),
  );

  // Set accurately to 09:14 AM (hour = 9 + 14/60 = 9.233h, minute = 14m)
  const hourAngle = -((9 + 14 / 60) / 12) * Math.PI * 2;
  const minAngle = -(14 / 60) * Math.PI * 2;

  const hourPivot = new THREE.Group();
  hourPivot.position.z = 0.022;
  hourPivot.rotation.z = hourAngle;
  const hourHand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.008, 0.082, 0.002)), handMat);
  hourHand.position.y = 0.034;
  hourPivot.add(hourHand);
  clockGroup.add(hourPivot);

  const minPivot = new THREE.Group();
  minPivot.position.z = 0.024;
  minPivot.rotation.z = minAngle;
  const minHand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.0055, 0.118, 0.002)), handMat);
  minHand.position.y = 0.050;
  minPivot.add(minHand);
  clockGroup.add(minPivot);

  const secPivot = new THREE.Group();
  secPivot.position.z = 0.026;
  const secHand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.0024, 0.132, 0.002)), secHandMat);
  secHand.position.y = 0.044;
  secPivot.add(secHand);
  clockGroup.add(secPivot);

  const centerPin = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.008, 12)),
    palette.brassAccent,
  );
  centerPin.rotation.x = Math.PI / 2;
  centerPin.position.z = 0.027;
  clockGroup.add(centerPin);

  const clockGlass = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.148, 36)),
    trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        roughness: 0.08,
        metalness: 0.0,
        transparent: true,
        opacity: 0.16,
        clearcoat: 1.0,
        depthWrite: false,
      }),
    ),
  );
  clockGlass.position.z = 0.030;
  clockGroup.add(clockGlass);

  // Mounted Acrylic Wall Placard beside the 09:14 clock in CAM_01 upper sightline
  const placardGroup = new THREE.Group();
  placardGroup.position.set(0.42, 1.66, minZ + 0.016);
  root.add(placardGroup);

  const placardPlate = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.46, 0.155, 0.010, 0.002)),
    palette.anodizedAluminum,
  );
  placardPlate.castShadow = true;
  placardGroup.add(placardPlate);

  const placardFace = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.448, 0.144)),
    trackMat(
      new THREE.MeshPhysicalMaterial({
        map: textures.wallPlacardTex,
        roughness: 0.34,
        metalness: 0.06,
        clearcoat: 0.42,
        clearcoatRoughness: 0.24,
      }),
    ),
  );
  placardFace.position.z = 0.0056;
  placardGroup.add(placardFace);

  for (const [sx, sy] of [
    [-0.20, 0.055],
    [0.20, 0.055],
    [-0.20, -0.055],
    [0.20, -0.055],
  ]) {
    const stud = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.018, 10)),
      palette.brushedSteel,
    );
    stud.rotation.x = Math.PI / 2;
    stud.position.set(sx, sy, 0.002);
    placardGroup.add(stud);
  }

  // White/Grey Surface-Mounted PVC Electrical Trunking + Wall Sockets + Drooping Cat6 & Power Cables
  const pvcMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#9ea3ab', roughness: 0.66, metalness: 0.04 }),
  );
  const trunking = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.65, 0.065, 0.028)),
    pvcMat,
  );
  trunking.position.set(0, 0.52, minZ + 0.014);
  root.add(trunking);

  const socketPlate = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.18, 0.09, 0.022)),
    pvcMat,
  );
  socketPlate.position.set(0.18, 0.52, minZ + 0.026);
  root.add(socketPlate);

  const cat6BlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#274264', roughness: 0.58, metalness: 0.06 }),
  );
  const wallCableCurves: Array<{ pts: THREE.Vector3[]; mat: THREE.Material; r: number }> = [
    {
      pts: [
        new THREE.Vector3(0.13, 0.52, minZ + 0.04),
        new THREE.Vector3(0.11, 0.44, minZ + 0.14),
        new THREE.Vector3(0.06, 0.58, -1.16),
        new THREE.Vector3(0.04, 0.74, -1.12),
      ],
      mat: cat6BlueMat,
      r: 0.0032,
    },
    {
      pts: [
        new THREE.Vector3(0.22, 0.52, minZ + 0.04),
        new THREE.Vector3(0.24, 0.39, minZ + 0.15),
        new THREE.Vector3(0.16, 0.55, -1.18),
        new THREE.Vector3(0.10, 0.74, -1.12),
      ],
      mat: palette.cableJacket,
      r: 0.0042,
    },
  ];
  for (const cfg of wallCableCurves) {
    const curve = new THREE.CatmullRomCurve3(cfg.pts);
    const tube = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(curve, 24, cfg.r, 6, false)),
      cfg.mat,
    );
    root.add(tube);
  }

  // =========================================================================
  // 3. HERO WORKSTATION DESK (1.65m W x 0.85m D x 0.75m H, Matte Dark Teak/Walnut Laminate)
  // =========================================================================
  const deskGroup = new THREE.Group();
  deskGroup.position.set(0, 0, OFFICE_ANCHORS.deskCenterZ);
  root.add(deskGroup);

  const D_W = OFFICE_ANCHORS.deskWidth; // 1.65m
  const D_D = OFFICE_ANCHORS.deskDepth; // 0.85m
  const D_Y = OFFICE_ANCHORS.deskTopY; // 0.75m
  const topThick = 0.034;

  // Beveled dark walnut/teak laminate tabletop (top surface at exact Y = 0.750m)
  const tabletop = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(D_W, topThick, D_D, 0.004)),
    palette.deskWood,
  );
  tabletop.position.set(0, D_Y - topThick / 2, 0);
  tabletop.castShadow = true;
  tabletop.receiveShadow = true;
  deskGroup.add(tabletop);

  // Brushed-steel under-frame rails & C-legs grounded to Y = 0.000m
  const legH = D_Y - topThick;
  for (const lx of [-D_W / 2 + 0.06, D_W / 2 - 0.06]) {
    const legCol = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.048, legH, 0.056)),
      palette.brushedSteel,
    );
    legCol.position.set(lx, legH / 2, -0.04);
    legCol.castShadow = true;
    legCol.receiveShadow = true;
    deskGroup.add(legCol);

    const footBar = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.056, 0.026, D_D - 0.14, 0.004)),
      palette.anodizedAluminum,
    );
    footBar.position.set(lx, 0.013, 0);
    footBar.receiveShadow = true;
    deskGroup.add(footBar);
  }

  // Modesty panel & cable grommet
  const modesty = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(D_W - 0.18, 0.36, 0.018)),
    palette.anodizedAluminum,
  );
  modesty.position.set(0, D_Y - 0.22, -D_D / 2 + 0.09);
  modesty.receiveShadow = true;
  deskGroup.add(modesty);

  const grommet = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.004, 20)),
    palette.monitorPlastic,
  );
  grommet.position.set(0.06, D_Y + 0.001, -0.27);
  deskGroup.add(grommet);

  // Under-desk enterprise Dell OptiPlex workstation tower (grounded on Y=0)
  const pcTower = new THREE.Group();
  const pcBody = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.175, 0.41, 0.42, 0.004)),
    palette.monitorPlastic,
  );
  pcBody.castShadow = true;
  pcBody.receiveShadow = true;
  pcTower.add(pcBody);
  const pcLed = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.008, 0.004, 0.004)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: '#88b4e0',
        emissive: new THREE.Color('#6ca4d8'),
        emissiveIntensity: 0.9,
      }),
    ),
  );
  pcLed.position.set(-0.04, 0.14, 0.212);
  pcTower.add(pcLed);
  pcTower.position.set(0.56, 0.205, -0.14);
  groundToY(pcTower, 0);
  deskGroup.add(pcTower);

  // Worn dark-grey woven desk mat resting flush on desk (Y = 0.750m)
  const deskMatMesh = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.86, 0.003, 0.36, 0.001)),
    palette.deskMat,
  );
  deskMatMesh.position.set(0.02, D_Y + 0.0015, -0.64);
  deskMatMesh.receiveShadow = true;
  root.add(deskMatMesh);

  // =========================================================================
  // 4. DUAL 2018 ENTERPRISE MONITORS (24" PRIMARY SWIFT + 22" SECONDARY AUDIT)
  // =========================================================================
  const primaryScreenMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: textures.primarySwiftTex,
      emissiveMap: textures.primarySwiftTex,
      emissive: new THREE.Color('#dde4ee'),
      emissiveIntensity: 0.62,
      roughness: 0.36,
      metalness: 0.0,
      clearcoat: 0.12,
      clearcoatRoughness: 0.32,
    }),
  );

  const secondaryScreenMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: textures.secondaryAuditTex,
      emissiveMap: textures.secondaryAuditTex,
      emissive: new THREE.Color('#cfd8e4'),
      emissiveIntensity: 0.56,
      roughness: 0.38,
      metalness: 0.0,
      clearcoat: 0.10,
      clearcoatRoughness: 0.34,
    }),
  );

  const buildMonitor = (
    screenW: number,
    screenH: number,
    screenMat: THREE.Material,
    pos: readonly [number, number, number],
    rotY: number,
  ): THREE.Group => {
    const mon = new THREE.Group();
    const bezelT = 0.015;
    const bodyW = screenW + bezelT * 2;
    const bodyH = screenH + bezelT * 2 + 0.008;

    // Stand base & column grounded cleanly on Y = 0.750m
    const base = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.24, 0.012, 0.19, 0.003)),
      palette.anodizedAluminum,
    );
    base.position.set(0, 0.006, 0.01);
    base.castShadow = true;
    base.receiveShadow = true;
    mon.add(base);

    const neck = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.068, 0.31, 0.026, 0.003)),
      palette.brushedSteel,
    );
    neck.position.set(0, 0.165, -0.055);
    neck.castShadow = true;
    mon.add(neck);

    const headY = pos[1] - D_Y;
    const housing = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(bodyW, bodyH, 0.032, 0.004)),
      palette.monitorPlastic,
    );
    housing.position.set(0, headY, 0);
    housing.castShadow = true;
    housing.receiveShadow = true;
    mon.add(housing);

    // Subtle silver Dell-style bottom chin badge
    const logoPip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.024, 0.006, 0.002)),
      palette.brushedSteel,
    );
    logoPip.position.set(0, headY - bodyH / 2 + 0.009, 0.017);
    mon.add(logoPip);

    // Tiny white power LED on lower-right bezel
    const pwrLed = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.005, 0.0025, 0.002)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: '#dce6f2',
          emissive: new THREE.Color('#c8daf0'),
          emissiveIntensity: 0.9,
        }),
      ),
    );
    pwrLed.position.set(bodyW / 2 - 0.028, headY - bodyH / 2 + 0.009, 0.017);
    mon.add(pwrLed);

    // Anti-glare matte LCD plane recessed slightly inside bezel lip
    const lcd = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(screenW, screenH)), screenMat);
    lcd.position.set(0, headY + 0.003, 0.0168);
    mon.add(lcd);

    mon.position.set(pos[0], D_Y, pos[2]);
    mon.rotation.y = rotY;
    groundToY(mon, D_Y);
    return mon;
  };

  root.add(buildMonitor(0.535, 0.302, primaryScreenMat, OFFICE_ANCHORS.primaryMonitorPos, 0.08));
  root.add(buildMonitor(0.475, 0.268, secondaryScreenMat, OFFICE_ANCHORS.secondaryMonitorPos, -0.34));

  // =========================================================================
  // 5. HERO HARDWARE SECURITY PROP: DESKTOP USB HUB + PHYSICAL USB HSM TOKEN DONGLE
  // =========================================================================
  const hubGroup = new THREE.Group();
  hubGroup.position.set(
    OFFICE_ANCHORS.usbHubPos[0],
    D_Y,
    OFFICE_ANCHORS.usbHubPos[2],
  );
  hubGroup.rotation.y = 0.22;
  root.add(hubGroup);

  const hubBody = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.094, 0.018, 0.044, 0.003)),
    palette.monitorPlastic,
  );
  hubBody.position.set(0, 0.009, 0);
  hubBody.castShadow = true;
  hubBody.receiveShadow = true;
  hubGroup.add(hubBody);

  // Subtle brushed aluminum front port bezel on hub
  const hubFrontPlate = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.084, 0.010, 0.002)),
    palette.brushedSteel,
  );
  hubFrontPlate.position.set(0, 0.009, 0.0225);
  hubGroup.add(hubFrontPlate);

  // Physical USB Smart-Card / SWIFT PKI HSM Token Dongle plugged into front-right port
  const tokenGroup = new THREE.Group();
  tokenGroup.position.set(0.022, 0.009, 0.056);
  hubGroup.add(tokenGroup);

  // Brushed stainless USB-A metal collar
  const usbCollar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.014, 0.006, 0.012)),
    palette.brushedSteel,
  );
  usbCollar.position.set(0, 0, -0.032);
  tokenGroup.add(usbCollar);

  // Two-tone charcoal polycarbonate body + brushed metal security cap
  const tokenBody = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.022, 0.010, 0.054, 0.0022)),
    trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#20242c',
        roughness: 0.42,
        metalness: 0.16,
        clearcoat: 0.24,
        clearcoatRoughness: 0.30,
      }),
    ),
  );
  tokenBody.castShadow = true;
  tokenBody.receiveShadow = true;
  tokenGroup.add(tokenBody);

  // Engraved top badge (SWIFT PKI // HSM-04)
  const tokenTopLabel = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.018, 0.044)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.usbTokenTopTex,
        roughness: 0.46,
        metalness: 0.24,
      }),
    ),
  );
  tokenTopLabel.rotation.x = -Math.PI / 2;
  tokenTopLabel.position.set(0, 0.0054, 0.001);
  tokenGroup.add(tokenTopLabel);

  // Brushed stainless rear lanyard collar
  const tokenCap = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.023, 0.0108, 0.012, 0.0018)),
    palette.brushedSteel,
  );
  tokenCap.position.set(0, 0, 0.024);
  tokenGroup.add(tokenCap);

  // Recessed 2.5mm physical status LED on USB HSM token (calm green idle -> sharp Stamp Vermilion)
  const tokenLedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#2bc46e',
      emissive: new THREE.Color('#2bc46e'),
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.0,
    }),
  );
  const tokenLed = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0024, 0.0024, 0.0022, 12)),
    tokenLedMat,
  );
  tokenLed.position.set(0, 0.0054, 0.014);
  tokenGroup.add(tokenLed);

  groundToY(hubGroup, D_Y);

  // Hub braided USB cord curving back to grommet
  const hubCordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.35, D_Y + 0.008, -0.80),
    new THREE.Vector3(-0.30, D_Y + 0.004, -0.96),
    new THREE.Vector3(-0.14, D_Y + 0.004, -1.10),
    new THREE.Vector3(0.04, D_Y + 0.003, -1.12),
  ]);
  root.add(
    new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(hubCordCurve, 20, 0.0024, 6, false)),
      palette.cableJacket,
    ),
  );

  // =========================================================================
  // 6. HERO MECHANICAL PROP: COMPACT WIRE CONFIRMATION PRINTER + 36-SEG CURLING SLIP
  // =========================================================================
  const printerGroup = new THREE.Group();
  printerGroup.position.set(
    OFFICE_ANCHORS.printerPos[0],
    D_Y,
    OFFICE_ANCHORS.printerPos[2],
  );
  printerGroup.rotation.y = 0.28;
  root.add(printerGroup);

  // Main beveled industrial housing (220mm W x 145mm H x 260mm D)
  const prMain = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.220, 0.132, 0.256, 0.008)),
    palette.printerHousing,
  );
  prMain.position.set(0, 0.072, 0);
  prMain.castShadow = true;
  prMain.receiveShadow = true;
  printerGroup.add(prMain);

  // Rubber anti-vibration feet
  for (const [fx, fz] of [
    [-0.088, -0.10],
    [0.088, -0.10],
    [-0.088, 0.10],
    [0.088, 0.10],
  ]) {
    const foot = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.010, 0.011, 0.008, 12)),
      palette.cableJacket,
    );
    foot.position.set(fx, 0.004, fz);
    printerGroup.add(foot);
  }

  // Dark recessed front bezel & paper exit throat
  const prFrontBezel = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.204, 0.078, 0.018, 0.003)),
    palette.printerAccent,
  );
  prFrontBezel.position.set(0, 0.082, 0.124);
  printerGroup.add(prFrontBezel);

  const prSlotDark = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.118, 0.010, 0.012)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#050608', roughness: 0.9 })),
  );
  prSlotDark.position.set(-0.016, 0.106, 0.131);
  printerGroup.add(prSlotDark);

  // Chrome serrated tear-bar above paper exit slot
  const tearBar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.116, 0.004, 0.006)),
    palette.brushedSteel,
  );
  tearBar.position.set(-0.016, 0.113, 0.134);
  printerGroup.add(tearBar);

  // Smoked translucent top paper-roll inspection cover + internal white roll
  const internalRoll = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.102, 20)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#ded8ca', roughness: 0.88 })),
  );
  internalRoll.rotation.z = Math.PI / 2;
  internalRoll.position.set(-0.016, 0.118, -0.025);
  printerGroup.add(internalRoll);

  const smokedLid = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.168, 0.022, 0.148, 0.004)),
    trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#22262e',
        roughness: 0.18,
        metalness: 0.05,
        transparent: true,
        opacity: 0.56,
        clearcoat: 0.8,
      }),
    ),
  );
  smokedLid.position.set(-0.012, 0.142, -0.022);
  printerGroup.add(smokedLid);

  // Tactile feed/power buttons + tiny green power LED + amber/red data LED
  const prPwrLed = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0026, 0.0026, 0.004, 10)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: '#2cc86e',
        emissive: new THREE.Color('#2cc86e'),
        emissiveIntensity: 1.1,
      }),
    ),
  );
  prPwrLed.rotation.x = Math.PI / 2;
  prPwrLed.position.set(0.072, 0.104, 0.134);
  printerGroup.add(prPwrLed);

  const prDataLedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#e82418',
      emissive: new THREE.Color('#e82418'),
      emissiveIntensity: 0.05,
    }),
  );
  const prDataLed = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0026, 0.0026, 0.004, 10)),
    prDataLedMat,
  );
  prDataLed.rotation.x = Math.PI / 2;
  prDataLed.position.set(0.084, 0.104, 0.134);
  printerGroup.add(prDataLed);

  // 36-SEGMENT DYNAMIC GRAVITY-CURLED MT103 PAPER SLIP (feeds 0mm -> 88mm across f100..204)
  const SLIP_W = 0.098;
  const SLIP_SEGS = 36;
  const slipGeo = trackGeo(new THREE.PlaneGeometry(SLIP_W, 0.001, 2, SLIP_SEGS));
  const slipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.paperSlipTex,
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );
  const slipMesh = new THREE.Mesh(slipGeo, slipMat);
  slipMesh.position.set(-0.016, 0.106, 0.132);
  slipMesh.castShadow = true;
  slipMesh.receiveShadow = true;
  slipMesh.visible = false;
  printerGroup.add(slipMesh);

  const updatePaperSlipGeometry = (feedMeters: number) => {
    if (feedMeters <= 0.0015) {
      slipMesh.visible = false;
      return;
    }
    slipMesh.visible = true;
    const posAttr = slipGeo.attributes.position as THREE.BufferAttribute;
    const uvAttr = slipGeo.attributes.uv as THREE.BufferAttribute;
    const cols = 3; // widthSegments=2 -> 3 vertices per row

    // Row 0 = leading edge (furthest out), Row SLIP_SEGS = inside slot (s=0)
    // Paper emerges horizontally forward (+Z), then gracefully curls downward under gravity over the front lip
    for (let r = 0; r <= SLIP_SEGS; r++) {
      const uFromSlot = 1 - r / SLIP_SEGS; // 0 at slot, 1 at leading edge
      const s = uFromSlot * feedMeters; // arc distance out of throat (0..0.088m)

      // Realistic cantilever-gravity paper curl curve:
      // Smoothly bends from horizontal (+Z) downward (-Y) and curls gently back toward desk mat
      const bendAngle = Math.min(1.42, s * 15.2 + Math.pow(s / 0.088, 2.2) * 0.48);
      // Integrate approximate arc coordinates cleanly
      const zOut = s * Math.cos(bendAngle * 0.56);
      const yDrop = -s * Math.sin(bendAngle * 0.58) - Math.pow(s, 2.0) * 1.45;
      // Subtle transverse paper cup across width
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const xNorm = c / (cols - 1) - 0.5; // -0.5, 0, +0.5
        const x = xNorm * SLIP_W;
        const cupY = -Math.abs(xNorm) * 0.0022 * uFromSlot;
        posAttr.setXYZ(idx, x, yDrop + cupY, zOut);

        // Upright left-to-right UV mapping: v=0.99 at slot (top) decreasing downward along curl
        const vCoord = 0.99 - s / 0.098;
        uvAttr.setXY(idx, c / (cols - 1), THREE.MathUtils.clamp(vCoord, 0.01, 0.99));
      }
    }
    posAttr.needsUpdate = true;
    uvAttr.needsUpdate = true;
    slipGeo.computeVertexNormals();
  };

  groundToY(printerGroup, D_Y);

  // =========================================================================
  // 7. MATTE-BLACK ARTICULATED ARCHITECT DESK LAMP (Back-Left Clamp -> Over Printer & Token)
  // =========================================================================
  const lampGroup = new THREE.Group();
  lampGroup.position.set(
    OFFICE_ANCHORS.lampClampPos[0],
    D_Y,
    OFFICE_ANCHORS.lampClampPos[2],
  );
  root.add(lampGroup);

  const clampBase = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.068, 0.044, 0.068, 0.004)),
    palette.lampMatteBlack,
  );
  clampBase.position.set(0, 0.022, 0);
  clampBase.castShadow = true;
  lampGroup.add(clampBase);

  const lowerArmCurve = new THREE.LineCurve3(
    new THREE.Vector3(0, 0.044, 0),
    new THREE.Vector3(-0.04, 0.34, 0.10),
  );
  const upperArmCurve = new THREE.LineCurve3(
    new THREE.Vector3(-0.04, 0.34, 0.10),
    new THREE.Vector3(0.26, 0.52, 0.34),
  );
  for (const offset of [-0.011, 0.011]) {
    const lArm = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(lowerArmCurve, 6, 0.0055, 8, false)),
      palette.lampMatteBlack,
    );
    lArm.position.x = offset;
    lArm.castShadow = true;
    lampGroup.add(lArm);

    const uArm = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(upperArmCurve, 6, 0.005, 8, false)),
      palette.lampMatteBlack,
    );
    uArm.position.x = offset;
    uArm.castShadow = true;
    lampGroup.add(uArm);
  }

  const elbowJoint = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.036, 14)),
    palette.brushedSteel,
  );
  elbowJoint.rotation.z = Math.PI / 2;
  elbowJoint.position.set(-0.04, 0.34, 0.10);
  lampGroup.add(elbowJoint);

  // Spun-metal conical lamp shade aimed downward over printer & USB token
  const shadeGroup = new THREE.Group();
  shadeGroup.position.set(0.28, 0.49, 0.36);
  shadeGroup.rotation.set(0.18, 0.10, -0.22);
  lampGroup.add(shadeGroup);

  const shadeCone = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.088, 0.12, 24, 1, true)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: '#171a20',
        roughness: 0.42,
        metalness: 0.44,
        side: THREE.DoubleSide,
      }),
    ),
  );
  shadeCone.castShadow = true;
  shadeGroup.add(shadeCone);

  const shadeCap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.024, 0.028, 0.036, 16)),
    palette.lampMatteBlack,
  );
  shadeCap.position.y = 0.068;
  shadeGroup.add(shadeCap);

  // Warm 2900K frosted tungsten bulb tucked inside shade (mild emissive, won't clip)
  const lampBulb = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.024, 14, 12)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffe0b2',
        emissive: new THREE.Color('#ffbe74'),
        emissiveIntensity: 2.2,
        roughness: 0.3,
      }),
    ),
  );
  lampBulb.position.y = -0.018;
  shadeGroup.add(lampBulb);

  groundToY(lampGroup, D_Y);

  // =========================================================================
  // 8. KEYBOARD, WIRED MOUSE, CISCO DESK PHONE (COILED CORD + ALERT LED), KRAFT FOLDER & NAMEPLATE
  // =========================================================================
  const keyboardGroup = new THREE.Group();
  keyboardGroup.position.set(
    OFFICE_ANCHORS.keyboardPos[0],
    D_Y + 0.003,
    OFFICE_ANCHORS.keyboardPos[2],
  );
  root.add(keyboardGroup);

  const kbChassis = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.435, 0.016, 0.145, 0.003)),
    palette.monitorPlastic,
  );
  kbChassis.position.set(0, 0.008, 0);
  kbChassis.rotation.x = 0.045;
  kbChassis.castShadow = true;
  kbChassis.receiveShadow = true;
  keyboardGroup.add(kbChassis);

  const kbKeysPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.415, 0.128)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.keyboardTopTex,
        roughnessMap: textures.keyboardRoughTex,
        roughness: 0.72,
        metalness: 0.06,
      }),
    ),
  );
  kbKeysPlane.rotation.x = -Math.PI / 2 + 0.045;
  kbKeysPlane.position.set(0, 0.0172, 0);
  kbKeysPlane.receiveShadow = true;
  keyboardGroup.add(kbKeysPlane);
  groundToY(keyboardGroup, D_Y + 0.003);

  // Wired optical office mouse
  const mouseGroup = new THREE.Group();
  mouseGroup.position.set(OFFICE_ANCHORS.mousePos[0], D_Y + 0.003, OFFICE_ANCHORS.mousePos[2]);
  mouseGroup.rotation.y = -0.08;
  const mouseBody = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.034, 18, 12)),
    palette.monitorPlastic,
  );
  mouseBody.scale.set(0.88, 0.44, 1.56);
  mouseBody.position.y = 0.012;
  mouseBody.castShadow = true;
  mouseBody.receiveShadow = true;
  mouseGroup.add(mouseBody);
  const scrollWheel = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.004, 0.004, 0.006, 10)),
    palette.brushedSteel,
  );
  scrollWheel.rotation.z = Math.PI / 2;
  scrollWheel.position.set(0, 0.024, -0.022);
  mouseGroup.add(scrollWheel);
  groundToY(mouseGroup, D_Y + 0.003);
  root.add(mouseGroup);

  // Keyboard & mouse USB cables curving to desk grommet
  const kbCord = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.04, D_Y + 0.008, -0.69),
    new THREE.Vector3(-0.02, D_Y + 0.004, -0.88),
    new THREE.Vector3(0.05, D_Y + 0.003, -1.12),
  ]);
  root.add(
    new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(kbCord, 18, 0.002, 5, false)),
      palette.cableJacket,
    ),
  );

  // CISCO / AVAYA ENTERPRISE DESK PHONE (Grounded at right desk, coiled cord, red alert LED at f216..288)
  const phoneGroup = new THREE.Group();
  phoneGroup.position.set(
    OFFICE_ANCHORS.deskPhonePos[0],
    D_Y,
    OFFICE_ANCHORS.deskPhonePos[2],
  );
  phoneGroup.rotation.y = -0.34;
  root.add(phoneGroup);

  // Sculpted angled enterprise base
  const phoneBase = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.195, 0.042, 0.185, 0.006)),
    palette.monitorPlastic,
  );
  phoneBase.position.set(0, 0.036, 0);
  phoneBase.rotation.x = 0.24;
  phoneBase.castShadow = true;
  phoneBase.receiveShadow = true;
  phoneGroup.add(phoneBase);

  const phoneWedge = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.182, 0.054, 0.095, 0.005)),
    palette.monitorPlastic,
  );
  phoneWedge.position.set(0, 0.030, -0.046);
  phoneWedge.castShadow = true;
  phoneGroup.add(phoneWedge);

  // Monochrome backlit LCD on right side of phone face
  const phoneLcd = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.088, 0.046)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.phoneLcdTex,
        emissiveMap: textures.phoneLcdTex,
        emissive: new THREE.Color('#86a2a8'),
        emissiveIntensity: 0.34,
        roughness: 0.32,
      }),
    ),
  );
  phoneLcd.rotation.x = -Math.PI / 2 + 0.24;
  phoneLcd.position.set(0.032, 0.068, -0.034);
  phoneGroup.add(phoneLcd);

  // 3x4 keypad buttons on lower-right phone face
  const keyCapGeo = trackGeo(new THREE.BoxGeometry(0.013, 0.005, 0.009));
  const keyCapMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#2b303a', roughness: 0.52, metalness: 0.12 }),
  );
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 3; c++) {
      const k = new THREE.Mesh(keyCapGeo, keyCapMat);
      k.position.set(0.010 + c * 0.022, 0.054 - r * 0.0045, 0.012 + r * 0.017);
      k.rotation.x = 0.24;
      phoneGroup.add(k);
    }
  }

  // Contoured handset resting solidly on left cradle
  const handsetGroup = new THREE.Group();
  handsetGroup.position.set(-0.058, 0.072, 0.002);
  handsetGroup.rotation.x = 0.24;
  phoneGroup.add(handsetGroup);

  const handsetHandle = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.032, 0.022, 0.168, 0.007)),
    palette.monitorPlastic,
  );
  handsetHandle.castShadow = true;
  handsetGroup.add(handsetHandle);

  for (const hz of [-0.070, 0.070]) {
    const earCup = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.044, 0.028, 0.046, 0.008)),
      palette.monitorPlastic,
    );
    earCup.position.set(0, -0.006, hz);
    earCup.castShadow = true;
    handsetGroup.add(earCup);
  }

  // True 3D helical coiled handset cord
  const coiledCord = new THREE.Mesh(
    trackGeo(createCoiledPhoneCordGeometry()),
    palette.cableJacket,
  );
  coiledCord.castShadow = !isSoftwareGl;
  phoneGroup.add(coiledCord);

  // BRIGHT RED MESSAGE-WAITING / INCOMING ALERT LED BAR on upper-right chassis corner
  const phoneAlertLedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#4a1010',
      emissive: new THREE.Color('#ff1c14'),
      emissiveIntensity: 0.0,
      roughness: 0.20,
      metalness: 0.04,
    }),
  );
  const phoneAlertLed = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.032, 0.010, 0.013, 0.0025)),
    phoneAlertLedMat,
  );
  // Placed cleanly on upper-right corner of the Cisco phone bezel so CAM_04 sees it unobstructed
  phoneAlertLed.position.set(0.068, 0.080, -0.064);
  phoneAlertLed.rotation.x = 0.24;
  phoneGroup.add(phoneAlertLed);

  groundToY(phoneGroup, D_Y);

  // MANILA KRAFT REGISTER FILE (FOREX / SWIFT LOG) resting cleanly beside phone with crisp 0..1 UV cover decal
  const folderGroup = new THREE.Group();
  const kraftEdgeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#9c8360', roughness: 0.88, metalness: 0.0 }),
  );
  const folderCover = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.22, 0.018, 0.28, 0.002)),
    kraftEdgeMat,
  );
  folderCover.castShadow = true;
  folderCover.receiveShadow = true;
  folderGroup.add(folderCover);

  // Crisp 0..1 UV top cover plane displaying weathered manila kraft + FOREX / SWIFT LOG + red CONFIDENTIAL stamp
  const folderTopDecal = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.214, 0.274)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.kraftFolderTex,
        roughness: 0.88,
        metalness: 0.0,
      }),
    ),
  );
  folderTopDecal.rotation.x = -Math.PI / 2;
  folderTopDecal.position.y = 0.0094;
  folderTopDecal.receiveShadow = true;
  folderGroup.add(folderTopDecal);

  // Stacked white paper edge sheets visible along folder sides
  const pagesEdge = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.214, 0.012, 0.272)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#dcd5c6', roughness: 0.9 })),
  );
  folderGroup.add(pagesEdge);

  folderGroup.position.set(
    OFFICE_ANCHORS.kraftFolderPos[0],
    D_Y,
    OFFICE_ANCHORS.kraftFolderPos[2],
  );
  folderGroup.rotation.y = -0.22;
  groundToY(folderGroup, D_Y);
  root.add(folderGroup);

  // Small Angled Brass & Acrylic Desk Nameplate (SWIFT TERMINAL TR-04) with crisp 0..1 UV front decal
  const nameplateGroup = new THREE.Group();
  const npBase = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.165, 0.010, 0.044, 0.002)),
    palette.brassAccent,
  );
  npBase.castShadow = true;
  nameplateGroup.add(npBase);
  const npFace = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.158, 0.044, 0.006, 0.0015)),
    palette.anodizedAluminum,
  );
  npFace.position.set(0, 0.022, 0);
  npFace.rotation.x = -0.34;
  npFace.castShadow = true;
  nameplateGroup.add(npFace);

  const npLabel = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.152, 0.039)),
    trackMat(
      new THREE.MeshPhysicalMaterial({
        map: textures.deskNameplateTex,
        roughness: 0.42,
        metalness: 0.14,
        clearcoat: 0.28,
      }),
    ),
  );
  npLabel.position.set(0, 0.0232, 0.0034);
  npLabel.rotation.x = -0.34;
  nameplateGroup.add(npLabel);

  nameplateGroup.position.set(0.22, D_Y, -0.82);
  nameplateGroup.rotation.y = -0.16;
  groundToY(nameplateGroup, D_Y);
  root.add(nameplateGroup);

  // Rubber bank stamp & ceramic pen holder tucked near back-right corner
  const penCup = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.032, 0.029, 0.088, 16)),
    palette.anodizedAluminum,
  );
  penCup.position.set(0.73, D_Y + 0.044, -1.04);
  penCup.castShadow = true;
  root.add(penCup);

  const penBodyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#1b2c4a', roughness: 0.42, metalness: 0.15 }),
  );
  for (const [px, pz, rx, rz] of [
    [0.725, -1.038, 0.14, -0.12],
    [0.738, -1.044, -0.10, 0.16],
  ]) {
    const pen = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.0038, 0.0032, 0.135, 8)),
      penBodyMat,
    );
    pen.position.set(px, D_Y + 0.072, pz);
    pen.rotation.set(rx, 0, rz);
    root.add(pen);
  }

  // =========================================================================
  // 9. EMPTY ERGONOMIC OFFICE CHAIR (Pushed Back & Angled Out of Camera Sightlines)
  // =========================================================================
  const chairGroup = new THREE.Group();
  chairGroup.position.set(-0.68, 0, 0.36);
  chairGroup.rotation.y = 0.56;
  root.add(chairGroup);

  const chairFabricMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#1b1f26', roughness: 0.88, metalness: 0.04 }),
  );
  // 5-star caster base
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const arm = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.032, 0.024, 0.28)),
      palette.anodizedAluminum,
    );
    arm.position.set(Math.sin(a) * 0.14, 0.052, Math.cos(a) * 0.14);
    arm.rotation.y = a;
    chairGroup.add(arm);

    const wheel = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.028, 12)),
      palette.cableJacket,
    );
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(Math.sin(a) * 0.26, 0.022, Math.cos(a) * 0.26);
    chairGroup.add(wheel);
  }
  const gasLift = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.026, 0.030, 0.38, 14)),
    palette.brushedSteel,
  );
  gasLift.position.y = 0.24;
  chairGroup.add(gasLift);

  const seatCushion = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.47, 0.062, 0.45, 0.016)),
    chairFabricMat,
  );
  seatCushion.position.set(0, 0.45, 0);
  seatCushion.castShadow = true;
  seatCushion.receiveShadow = true;
  chairGroup.add(seatCushion);

  const backRest = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.44, 0.52, 0.042, 0.014)),
    chairFabricMat,
  );
  backRest.position.set(0, 0.74, 0.22);
  backRest.rotation.x = 0.10;
  backRest.castShadow = true;
  backRest.receiveShadow = true;
  chairGroup.add(backRest);

  groundToY(chairGroup, 0);

  // =========================================================================
  // 10. DETERMINISTIC PER-FRAME UPDATE (ZERO ALLOCATIONS)
  // =========================================================================
  const idleGreenColor = new THREE.Color('#2bc46e');
  const vermilionColor = new THREE.Color('#e82418');

  const update = (state: Sc04FrameState) => {
    // 1. Update dual institutional SWIFT screens (cached dirty-checked)
    textures.updatePrimarySwift(state);
    textures.updateSecondaryAudit(state);

    // 2. Wall clock discrete second tick (1 tick per 24 frames starting 09:14:00)
    secPivot.rotation.z = -(state.clockSecondTick / 60) * Math.PI * 2;

    // 3. Subtle monsoon raindrop drift on windowpane
    textures.rainWindowBumpTex.offset.y = -state.rainDrift;
    textures.rainWindowRoughTex.offset.y = -state.rainDrift;

    // 4. Physical USB HSM token recessed LED (idle green f1..71 -> sharp Stamp Vermilion f72..210)
    if (state.tokenIdleGreen > 0.01) {
      tokenLedMat.color.copy(idleGreenColor);
      tokenLedMat.emissive.copy(idleGreenColor);
      tokenLedMat.emissiveIntensity = 0.8 + state.tokenIdleGreen * 1.1;
    } else {
      tokenLedMat.color.copy(vermilionColor);
      tokenLedMat.emissive.copy(vermilionColor);
      tokenLedMat.emissiveIntensity = 0.4 + state.tokenVermilionPulse * 3.4;
    }

    // 5. Printer data LED + 36-segment gravity-curled MT103 confirmation slip (0mm -> 88mm)
    prDataLedMat.emissiveIntensity =
      state.printerBusy > 0.05
        ? 0.6 + 1.8 * Math.abs(Math.sin(state.frameFloat * 0.55))
        : state.paperFeedProgress > 0.9
          ? 0.35
          : 0.05;
    updatePaperSlipGeometry(state.paperFeedMeters);

    // 6. Cisco desk phone urgent red Message-Waiting / Alert LED (f216..288)
    phoneAlertLedMat.emissiveIntensity = state.phoneAlertPulse * 3.8;
    phoneAlertLedMat.color.setHex(state.phoneAlertPulse > 0.25 ? 0xd92018 : 0x3a0f0f);
  };

  const dispose = () => {
    ownedGeos.forEach((g) => g.dispose());
    ownedMats.forEach((m) => m.dispose());
  };

  return { group: root, update, dispose };
}
