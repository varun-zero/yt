import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  RACK_ANCHORS,
  SC03_ROOM_BOUNDS,
  deterministicHash,
  type Sc03FrameState,
} from './timeline';
import type { Sc03Textures } from './textures';
import type { Sc03ExternalPbrAssets } from './pbrAssets';

/**
 * Deterministic dirty/frosted partition-glass mask (R = roughness, also used as alpha):
 * vertical cleaning streaks, palm/finger smears at hand height, dust settling toward the sill.
 */
function createPartitionGrimeTexture(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgb(92,92,92)';
  ctx.fillRect(0, 0, S, S);
  // dust gradient: heavier near the bottom sill
  const dust = ctx.createLinearGradient(0, 0, 0, S);
  dust.addColorStop(0, 'rgba(255,255,255,0.0)');
  dust.addColorStop(0.7, 'rgba(255,255,255,0.08)');
  dust.addColorStop(1, 'rgba(255,255,255,0.30)');
  ctx.fillStyle = dust;
  ctx.fillRect(0, 0, S, S);
  // vertical squeegee / cleaning streaks
  for (let i = 0; i < 70; i++) {
    const x = deterministicHash(i * 3.17) * S;
    const w = 2 + deterministicHash(i * 7.31) * 14;
    const y0 = deterministicHash(i * 1.91) * S * 0.5;
    const len = S * (0.25 + deterministicHash(i * 5.03) * 0.7);
    const a = 0.03 + deterministicHash(i * 9.7) * 0.09;
    const g = ctx.createLinearGradient(0, y0, 0, y0 + len);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, `rgba(255,255,255,${a.toFixed(3)})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y0, w, len);
  }
  // palm / finger smears around 0.9�1.4 m (UV y ~0.45�0.65 from top)
  for (let i = 0; i < 26; i++) {
    const x = deterministicHash(i * 11.3 + 2) * S;
    const y = S * (0.42 + deterministicHash(i * 4.7 + 1) * 0.24);
    const r = 8 + deterministicHash(i * 2.3) * 26;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.16)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.needsUpdate = true;
  return tex;
}

export interface Sc03MaterialPalette {
  rackFrameCharcoal: THREE.MeshPhysicalMaterial;
  rackBodyMatte: THREE.MeshStandardMaterial;
  brushedSteel: THREE.MeshPhysicalMaterial;
  bezelLouvers: THREE.MeshStandardMaterial;
  galvanizedTray: THREE.MeshStandardMaterial;
  raisedFloorSolid: THREE.MeshPhysicalMaterial;
  raisedFloorGrate: THREE.MeshStandardMaterial;
  concreteCeiling: THREE.MeshStandardMaterial;
  wallPlaster: THREE.MeshStandardMaterial;
  cat6DarkGrey: THREE.MeshStandardMaterial;
  cat6MutedBlue: THREE.MeshStandardMaterial;
  yellowFiberSheath: THREE.MeshPhysicalMaterial;
  brassAccent: THREE.MeshPhysicalMaterial;
  applyExternalPbr: (pbr: Sc03ExternalPbrAssets) => void;
  disposeAll: () => void;
}

export interface Sc03RigHandle {
  group: THREE.Group;
  update: (state: Sc03FrameState) => void;
  dispose: () => void;
}

/** Mathematically grounds any Object3D so its Box3 min.y sits flush on targetY */
function groundToY(obj: THREE.Object3D, targetY = 0): void {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (Number.isFinite(box.min.y)) {
    obj.position.y += targetY - box.min.y;
    obj.updateMatrixWorld(true);
  }
}

export function createSc03MaterialPalette(
  textures: Sc03Textures,
): Sc03MaterialPalette {
  const rackFrameCharcoal = new THREE.MeshPhysicalMaterial({
    color: '#20262e',
    roughness: 0.38,
    metalness: 0.62,
    clearcoat: 0.14,
    clearcoatRoughness: 0.48,
    bumpMap: textures.brushedSteelBump,
    bumpScale: 0.002,
  });

  const rackBodyMatte = new THREE.MeshStandardMaterial({
    color: '#14181e',
    roughness: 0.68,
    metalness: 0.35,
  });

  const brushedSteel = new THREE.MeshPhysicalMaterial({
    color: '#8f98a6',
    map: textures.brushedSteelMap,
    roughnessMap: textures.brushedSteelRough,
    bumpMap: textures.brushedSteelBump,
    bumpScale: 0.0028,
    roughness: 0.36,
    metalness: 0.86,
    clearcoat: 0.10,
    clearcoatRoughness: 0.28,
  });

  const bezelLouvers = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: textures.bezelLouversMap,
    bumpMap: textures.bezelLouversBump,
    bumpScale: 0.005,
    roughness: 0.52,
    metalness: 0.48,
  });

  const galvanizedTray = new THREE.MeshStandardMaterial({
    color: '#6d7582',
    roughness: 0.46,
    metalness: 0.78,
    bumpMap: textures.brushedSteelBump,
    bumpScale: 0.002,
  });

  const raisedFloorSolid = new THREE.MeshPhysicalMaterial({
    color: '#343942',
    roughness: 0.48,
    metalness: 0.06,
    clearcoat: 0.18,
    clearcoatRoughness: 0.36,
  });

  const raisedFloorGrate = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: textures.floorGrateMap,
    alphaMap: textures.floorGrateAlpha,
    bumpMap: textures.floorGrateBump,
    bumpScale: 0.004,
    alphaTest: 0.45,
    roughness: 0.46,
    metalness: 0.58,
  });

  const concreteCeiling = new THREE.MeshStandardMaterial({
    color: '#2b3038',
    roughness: 0.88,
    metalness: 0.04,
  });

  const wallPlaster = new THREE.MeshStandardMaterial({
    color: '#2a3038',
    roughness: 0.82,
    metalness: 0.04,
  });

  const cat6DarkGrey = new THREE.MeshStandardMaterial({
    color: '#262b33',
    roughness: 0.62,
    metalness: 0.06,
  });

  const cat6MutedBlue = new THREE.MeshStandardMaterial({
    color: '#263b56',
    roughness: 0.58,
    metalness: 0.08,
  });

  // Translucent-sheathed yellow armored LC-duplex fiber optic trunk (CBS UPLINK)
  const yellowFiberSheath = new THREE.MeshPhysicalMaterial({
    color: '#dfb329',
    roughness: 0.30,
    metalness: 0.05,
    clearcoat: 0.55,
    clearcoatRoughness: 0.20,
    emissive: new THREE.Color('#c89214'),
    emissiveIntensity: 0.06,
  });

  const brassAccent = new THREE.MeshPhysicalMaterial({
    color: '#a88a4c',
    roughness: 0.32,
    metalness: 0.88,
    clearcoat: 0.12,
    clearcoatRoughness: 0.26,
  });

  const allMats: THREE.Material[] = [
    rackFrameCharcoal,
    rackBodyMatte,
    brushedSteel,
    bezelLouvers,
    galvanizedTray,
    raisedFloorSolid,
    raisedFloorGrate,
    concreteCeiling,
    wallPlaster,
    cat6DarkGrey,
    cat6MutedBlue,
    yellowFiberSheath,
    brassAccent,
  ];

  const applyExternalPbr = (pbr: Sc03ExternalPbrAssets) => {
    // 1. Concrete painted ceiling slab
    if (pbr.concreteCeiling) {
      if (pbr.concreteCeiling.map) {
        concreteCeiling.map = pbr.concreteCeiling.map;
        concreteCeiling.color.set('#3f454f');
      }
      if (pbr.concreteCeiling.normalMap) {
        concreteCeiling.normalMap = pbr.concreteCeiling.normalMap;
        concreteCeiling.normalScale = new THREE.Vector2(0.55, 0.55);
      }
      if (pbr.concreteCeiling.roughnessMap) {
        concreteCeiling.roughnessMap = pbr.concreteCeiling.roughnessMap;
      }
      concreteCeiling.needsUpdate = true;
    }

    // 2. Anti-static raised floor matte tiles
    if (pbr.antiStaticFloor) {
      if (pbr.antiStaticFloor.map) {
        raisedFloorSolid.map = pbr.antiStaticFloor.map;
        raisedFloorSolid.color.set('#464d58');
      }
      if (pbr.antiStaticFloor.normalMap) {
        raisedFloorSolid.normalMap = pbr.antiStaticFloor.normalMap;
        raisedFloorSolid.normalScale = new THREE.Vector2(0.28, 0.28);
      }
      if (pbr.antiStaticFloor.roughnessMap) {
        raisedFloorSolid.roughnessMap = pbr.antiStaticFloor.roughnessMap;
      }
      raisedFloorSolid.needsUpdate = true;
    }

    // 3. Powder-coated industrial steel rack frames
    if (pbr.industrialMetal) {
      if (pbr.industrialMetal.normalMap) {
        rackFrameCharcoal.normalMap = pbr.industrialMetal.normalMap;
        rackFrameCharcoal.normalScale = new THREE.Vector2(0.24, 0.24);
      }
      if (pbr.industrialMetal.roughnessMap) {
        rackFrameCharcoal.roughnessMap = pbr.industrialMetal.roughnessMap;
      }
      rackFrameCharcoal.needsUpdate = true;
    }

    // 4. Painted data center perimeter walls
    if (pbr.wallPlaster) {
      if (pbr.wallPlaster.map) {
        wallPlaster.map = pbr.wallPlaster.map;
        wallPlaster.color.set('#444b55');
      }
      if (pbr.wallPlaster.normalMap) {
        wallPlaster.normalMap = pbr.wallPlaster.normalMap;
        wallPlaster.normalScale = new THREE.Vector2(0.35, 0.35);
      }
      if (pbr.wallPlaster.roughnessMap) {
        wallPlaster.roughnessMap = pbr.wallPlaster.roughnessMap;
      }
      wallPlaster.needsUpdate = true;
    }
  };

  return {
    rackFrameCharcoal,
    rackBodyMatte,
    brushedSteel,
    bezelLouvers,
    galvanizedTray,
    raisedFloorSolid,
    raisedFloorGrate,
    concreteCeiling,
    wallPlaster,
    cat6DarkGrey,
    cat6MutedBlue,
    yellowFiberSheath,
    brassAccent,
    applyExternalPbr,
    disposeAll: () => {
      allMats.forEach((m) => m.dispose());
    },
  };
}

/** Helper: builds a 42U beveled enterprise rack skeleton (0.60m W along Z, 0.80m D along X, 2.08m H) */
function createRackCabinetFrame(
  palette: Sc03MaterialPalette,
  openFront: boolean,
  textures: Sc03Textures,
): THREE.Group {
  const g = new THREE.Group();
  const W = RACK_ANCHORS.rackWidth; // 0.60m along Z
  const D = RACK_ANCHORS.rackDepth; // 0.80m along X
  const H = RACK_ANCHORS.rackHeight; // 2.08m along Y
  const postT = 0.042;

  // Base plinth (grounded at Y = 0)
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(D, 0.06, W),
    palette.rackBodyMatte,
  );
  plinth.position.set(0, 0.03, 0);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  // Top roof plate with cable grommet cutout flange
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(D, 0.045, W),
    palette.rackFrameCharcoal,
  );
  roof.position.set(0, H - 0.0225, 0);
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  // Top header bezel bar (front face +X)
  const topHeader = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 0.08, W - 0.01),
    palette.rackFrameCharcoal,
  );
  topHeader.position.set(D / 2 - 0.015, H - 0.06, 0);
  g.add(topHeader);

  // 4 vertical extruded corner posts
  // 2.5mm rolled-edge chamfer on the 42U uprights so the overhead strips draw a thin metallic edge catch
  const postGeo = new RoundedBoxGeometry(postT, H - 0.08, postT, 2, 0.0025);
  const postOffsets: [number, number][] = [
    [D / 2 - postT / 2, W / 2 - postT / 2],
    [D / 2 - postT / 2, -W / 2 + postT / 2],
    [-D / 2 + postT / 2, W / 2 - postT / 2],
    [-D / 2 + postT / 2, -W / 2 + postT / 2],
  ];
  for (const [px, pz] of postOffsets) {
    const post = new THREE.Mesh(postGeo, palette.rackFrameCharcoal);
    post.position.set(px, H / 2, pz);
    post.castShadow = true;
    post.receiveShadow = true;
    g.add(post);
  }

  // Side panels & back panel (recessed slightly for authentic industrial panel seams)
  const sideGeo = new THREE.BoxGeometry(D - 0.05, H - 0.10, 0.014);
  for (const sz of [-W / 2 + 0.012, W / 2 - 0.012]) {
    const side = new THREE.Mesh(sideGeo, palette.rackBodyMatte);
    side.position.set(0, H / 2, sz);
    side.receiveShadow = true;
    g.add(side);
  }
  const back = new THREE.Mesh(
    new THREE.BoxGeometry(0.018, H - 0.10, W - 0.04),
    palette.rackBodyMatte,
  );
  back.position.set(-D / 2 + 0.015, H / 2, 0);
  g.add(back);

  // Interior vertical 19" mounting rails (brushed zinc-steel)
  const railGeo = new THREE.BoxGeometry(0.016, H - 0.18, 0.022);
  for (const rz of [-0.242, 0.242]) {
    const rail = new THREE.Mesh(railGeo, palette.brushedSteel);
    rail.position.set(D / 2 - 0.052, H / 2 - 0.01, rz);
    g.add(rail);
  }

  // If closed background rack, add perforated hex-mesh front door + recessed handle
  if (!openFront) {
    const doorMat = new THREE.MeshStandardMaterial({
      color: '#171b22',
      alphaMap: textures.rackMeshAlpha,
      bumpMap: textures.rackMeshBump,
      bumpScale: 0.004,
      transparent: true,
      roughness: 0.56,
      metalness: 0.45,
    });
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, H - 0.16, W - 0.06),
      doorMat,
    );
    door.position.set(D / 2 - 0.012, H / 2 - 0.01, 0);
    door.castShadow = true;
    door.receiveShadow = true;
    g.add(door);

    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.026, 0.14, 0.028),
      palette.brushedSteel,
    );
    handle.position.set(D / 2 + 0.005, 1.12, -W / 2 + 0.07);
    g.add(handle);
  }

  return g;
}

/**
 * Builds the complete Episode 1 — Scene 03 Bank Data Center Cold Aisle,
 * Hero Rack A (AIX Payment Switch), Hero Rack B (Core Banking System),
 * Translucent Yellow CBS UPLINK Fiber Bridge, 1U Pull-Out KVM Console,
 * Overhead Cable Trays, Raised Anti-Static + Perforated Grate Floor, and
 * Warm-Amber Far UPS Corridor Partition.
 */
export function buildPaymentSwitchScene(
  textures: Sc03Textures,
  palette: Sc03MaterialPalette,
  isSoftwareGl: boolean,
): Sc03RigHandle {
  const root = new THREE.Group();
  root.name = 'SC03_DataCenter_Root';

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

  // =========================================================================
  // 1. ARCHITECTURAL SHELL: RAISED FLOOR (SOLID + PERFORATED GRATES) + PLENUM
  // =========================================================================
  const roomW = SC03_ROOM_BOUNDS.maxX - SC03_ROOM_BOUNDS.minX; // 3.40m
  const roomD = SC03_ROOM_BOUNDS.maxZ - SC03_ROOM_BOUNDS.minZ; // 5.20m
  const roomH = SC03_ROOM_BOUNDS.maxY; // 2.85m
  const roomCenterZ = (SC03_ROOM_BOUNDS.minZ + SC03_ROOM_BOUNDS.maxZ) / 2; // -0.60m

  // Sub-floor concrete plenum slab at Y = -0.18m (visible beneath perforated airflow grates!)
  const plenumMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#0d1015', roughness: 0.92, metalness: 0.08 }),
  );
  const plenumSlab = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(roomW + 0.4, roomD + 0.4)),
    plenumMat,
  );
  plenumSlab.rotation.x = -Math.PI / 2;
  plenumSlab.position.set(0, -0.18, roomCenterZ);
  root.add(plenumSlab);

  // Visible sub-floor galvanized cooling pipes & under-floor power conduits
  const pipeGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.032, roomD, 10));
  for (const px of [-0.26, 0.24]) {
    const pipe = new THREE.Mesh(pipeGeo, palette.galvanizedTray);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(px, -0.11, roomCenterZ);
    root.add(pipe);
  }

  // Dark 2mm tile-seam substrate plane just 3mm below tile tops
  const seamSub = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(roomW, roomD)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#090b0f', roughness: 0.95 })),
  );
  seamSub.rotation.x = -Math.PI / 2;
  seamSub.position.set(0, -0.008, roomCenterZ);
  root.add(seamSub);

  // Raised 600x600mm anti-static tiles (with real 4mm seams) + perforated airflow grates in cold aisle
  const tileSize = 0.594; // 6mm seam reveal
  const tileStep = 0.60;
  const solidTileGeo = trackGeo(new THREE.BoxGeometry(tileSize, 0.022, tileSize));
  const grateTileGeo = trackGeo(new THREE.PlaneGeometry(tileSize, tileSize));

  const solidTransforms: THREE.Matrix4[] = [];
  const gratePositions: [number, number][] = [];

  for (let gx = -1.5; gx <= 1.55; gx += tileStep) {
    for (let gz = -3.0; gz <= 1.9; gz += tileStep) {
      // Directly in front of hero racks & down the cold aisle center (X in [-0.45..+0.45]) -> perforated airflow grates!
      const isColdAisleGrate = gx >= -0.45 && gx <= 0.45 && gz >= -2.5 && gz <= 1.3;
      if (isColdAisleGrate) {
        gratePositions.push([gx, gz]);
      } else {
        const m = new THREE.Matrix4().makeTranslation(gx, -0.011, gz);
        solidTransforms.push(m);
      }
    }
  }

  const solidInst = new THREE.InstancedMesh(
    solidTileGeo,
    palette.raisedFloorSolid,
    solidTransforms.length,
  );
  solidInst.receiveShadow = true;
  solidTransforms.forEach((mat, i) => solidInst.setMatrixAt(i, mat));
  solidInst.instanceMatrix.needsUpdate = true;
  solidInst.computeBoundingSphere();
  root.add(solidInst);

  // Perforated airflow grates with dark recessed metal lip frame
  const grateFrameGeo = trackGeo(new THREE.BoxGeometry(tileSize, 0.018, 0.018));
  for (const [gx, gz] of gratePositions) {
    const grate = new THREE.Mesh(grateTileGeo, palette.raisedFloorGrate);
    grate.rotation.x = -Math.PI / 2;
    grate.position.set(gx, 0.0005, gz);
    grate.receiveShadow = true;
    root.add(grate);

    // Subtle steel edge trim along Z
    const trim = new THREE.Mesh(grateFrameGeo, palette.rackBodyMatte);
    trim.position.set(gx, -0.009, gz + tileSize / 2);
    root.add(trim);
  }

  // Exposed dark painted concrete ceiling slab (Y = 2.85m)
  const ceiling = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(roomW + 0.2, roomD + 0.2)),
    palette.concreteCeiling,
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, roomH, roomCenterZ);
  root.add(ceiling);

  // Concrete structural ceiling beams (running across X every 1.4m)
  const beamGeo = trackGeo(new THREE.BoxGeometry(roomW, 0.14, 0.16));
  for (let bz = -2.8; bz <= 1.6; bz += 1.4) {
    const beam = new THREE.Mesh(beamGeo, palette.concreteCeiling);
    beam.position.set(0, roomH - 0.07, bz);
    root.add(beam);
  }

  // Side & rear walls
  const leftWall = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(roomD, roomH)),
    palette.wallPlaster,
  );
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(SC03_ROOM_BOUNDS.minX, roomH / 2, roomCenterZ);
  leftWall.receiveShadow = true;
  root.add(leftWall);

  const rightWall = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(roomD, roomH)),
    palette.wallPlaster,
  );
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(SC03_ROOM_BOUNDS.maxX, roomH / 2, roomCenterZ);
  rightWall.receiveShadow = true;
  root.add(rightWall);

  const behindCamWall = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(roomW, roomH)),
    palette.wallPlaster,
  );
  behindCamWall.rotation.y = Math.PI;
  behindCamWall.position.set(0, roomH / 2, SC03_ROOM_BOUNDS.maxZ);
  root.add(behindCamWall);

  // =========================================================================
  // 2. FAR-END GLASS PARTITION & WARM 2700K AMBER UPS / MAINTENANCE CORRIDOR
  // =========================================================================
  const farZ = SC03_ROOM_BOUNDS.minZ; // -3.20m
  // Warm maintenance corridor back wall behind the glass partition (Z = -4.15m)
  const upsBackWall = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(roomW + 0.6, roomH)),
    trackMat(
      new THREE.MeshStandardMaterial({
        name: 'sc03_ups_corridor_plaster',
        color: '#6a5440',
        roughness: 0.9,
        metalness: 0.0,
        emissive: new THREE.Color('#7a4518'),
        emissiveIntensity: 0.08,
      }),
    ),
  );
  upsBackWall.position.set(0, roomH / 2, farZ - 0.92);
  root.add(upsBackWall);

  // Corridor ceiling fixture raking down the plaster: gives the far room a real top-to-floor falloff,
  // plaster relief and cabinet shadows instead of a flat self-lit amber card.
  const corridorWash = new THREE.SpotLight('#ffa65a', 7.5, 3.4, THREE.MathUtils.degToRad(62), 0.85, 2.0);
  corridorWash.position.set(0.2, roomH - 0.12, farZ - 0.25);
  corridorWash.target.position.set(0.0, 0.2, farZ - 0.92);
  root.add(corridorWash, corridorWash.target);

  // Subtle silhouetted UPS battery cabinet in the warm corridor behind the glass
  const upsCabinet = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.95, 1.95, 0.55)),
    palette.rackBodyMatte,
  );
  upsCabinet.position.set(0.68, 0.975, farZ - 0.56);
  root.add(upsCabinet);

  // Depth layers behind the glass: second battery string cabinet + wall-mounted distribution board + conduit
  const upsCabinet2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, 1.8, 0.5)), palette.rackBodyMatte);
  upsCabinet2.position.set(-0.05, 0.9, farZ - 0.6);
  root.add(upsCabinet2);
  const distBoard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.62, 0.12)), palette.rackFrameCharcoal);
  distBoard.position.set(-0.95, 1.45, farZ - 0.86);
  root.add(distBoard);
  const conduitGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.012, roomH - 1.76, 10));
  for (const cxo of [-0.86, -1.02]) {
    const conduit = new THREE.Mesh(conduitGeo, palette.brushedSteel);
    conduit.position.set(cxo, 1.76 + (roomH - 1.76) / 2, farZ - 0.88);
    root.add(conduit);
  }

  // Brushed aluminum glass partition mullions at Z = -3.18m
  const mullionGeoV = trackGeo(new THREE.BoxGeometry(0.065, roomH, 0.065));
  for (const mx of [-1.66, -0.58, 0.58, 1.66]) {
    const m = new THREE.Mesh(mullionGeoV, palette.brushedSteel);
    m.position.set(mx, roomH / 2, farZ + 0.03);
    root.add(m);
  }
  const mullionGeoH = trackGeo(new THREE.BoxGeometry(roomW, 0.065, 0.065));
  for (const my of [0.04, 1.12, 2.22, roomH - 0.04]) {
    const m = new THREE.Mesh(mullionGeoH, palette.brushedSteel);
    m.position.set(0, my, farZ + 0.03);
    root.add(m);
  }

  // Dark-tinted tempered safety glass panels (translucent warm amber pass-through)
  const partitionGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#e8d2b4',
      roughness: 0.55,
      roughnessMap: createPartitionGrimeTexture(),
      alphaMap: null,
      metalness: 0.0,
      transparent: true,
      opacity: 0.3,
      clearcoat: 0.35,
      clearcoatRoughness: 0.3,
      depthWrite: false,
    }),
  );
  const partitionGlass = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(roomW - 0.1, roomH - 0.1)),
    partitionGlassMat,
  );
  partitionGlass.position.set(0, roomH / 2, farZ + 0.03);
  root.add(partitionGlass);

  // =========================================================================
  // 3. OVERHEAD GALVANIZED CABLE LADDER TRAYS, BUNDLED TRUNKS, CRAC & FM-200
  // =========================================================================
  const trayY = 2.38;
  const trayGroup = new THREE.Group();
  // Two longitudinal cable ladders running above both rack rows + cross-aisle bridge
  for (const tx of [-0.72, 0.86]) {
    // Side stringer rails
    for (const dx of [-0.15, 0.15]) {
      const rail = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.018, 0.055, roomD - 0.3)),
        palette.galvanizedTray,
      );
      rail.position.set(tx + dx, trayY, roomCenterZ);
      trayGroup.add(rail);
    }
    // Cross rungs every 0.28m
    const rungGeo = trackGeo(new THREE.BoxGeometry(0.30, 0.012, 0.016));
    for (let rz = -3.0; rz <= 1.75; rz += 0.28) {
      const rung = new THREE.Mesh(rungGeo, palette.galvanizedTray);
      rung.position.set(tx, trayY - 0.018, rz);
      trayGroup.add(rung);
    }
    // Threaded ceiling drop rods
    const rodGeo = trackGeo(new THREE.CylinderGeometry(0.006, 0.006, roomH - trayY, 6));
    for (const rz of [-2.4, -0.9, 0.6]) {
      for (const dx of [-0.15, 0.15]) {
        const rod = new THREE.Mesh(rodGeo, palette.galvanizedTray);
        rod.position.set(tx + dx, (roomH + trayY) / 2, rz);
        trayGroup.add(rod);
      }
    }
  }

  // Bundled overhead Cat6 & yellow fiber trunk harnesses resting inside the left cable ladder
  const overheadBundleBlue = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.022, 0.022, roomD - 0.5, 8)),
    palette.cat6MutedBlue,
  );
  overheadBundleBlue.rotation.x = Math.PI / 2;
  overheadBundleBlue.position.set(-0.77, trayY + 0.008, roomCenterZ);
  trayGroup.add(overheadBundleBlue);

  const overheadBundleGrey = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.024, 0.024, roomD - 0.5, 8)),
    palette.cat6DarkGrey,
  );
  overheadBundleGrey.rotation.x = Math.PI / 2;
  overheadBundleGrey.position.set(-0.71, trayY + 0.01, roomCenterZ);
  trayGroup.add(overheadBundleGrey);

  const overheadBundleYellow = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.015, 0.015, roomD - 0.5, 8)),
    palette.yellowFiberSheath,
  );
  overheadBundleYellow.rotation.x = Math.PI / 2;
  overheadBundleYellow.position.set(-0.64, trayY + 0.006, roomCenterZ);
  trayGroup.add(overheadBundleYellow);

  root.add(trayGroup);

  // Two caged overhead 5200K cold-aisle industrial LED strip fixtures (physical housing + emissive diffuser)
  const fixtureHousingMat = palette.rackFrameCharcoal;
  const tubeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#eaf3ff',
      emissive: new THREE.Color('#dceaff'),
      emissiveIntensity: 2.4,
      roughness: 0.25,
    }),
  );
  const ceilingTubes: THREE.MeshStandardMaterial[] = [tubeMat];

  for (const lz of [0.35, -1.55]) {
    const housing = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.22, 0.065, 1.18)),
      fixtureHousingMat,
    );
    housing.position.set(0.04, roomH - 0.16, lz);
    root.add(housing);

    const diffuser = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.14, 0.024, 1.10)),
      tubeMat,
    );
    diffuser.position.set(0.04, roomH - 0.195, lz);
    root.add(diffuser);
  }

  // Ceiling-mounted Precision CRAC / Cold-Aisle Diffuser Duct
  const cracDuct = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.58, 0.14, 0.58)),
    palette.galvanizedTray,
  );
  cracDuct.position.set(0.04, roomH - 0.07, -0.60);
  root.add(cracDuct);
  const cracGrille = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.48, 0.02, 0.48)),
    palette.bezelLouvers,
  );
  cracGrille.position.set(0.04, roomH - 0.145, -0.60);
  root.add(cracGrille);

  // Wall-mounted FM-200 Fire Suppression Beacon (unlit dark crimson glass dome in standby) + Placard
  // Mounted on right wall (X = +1.68m, Z = -0.35m) & visible in Aisle Dolly shot
  const fm200Group = new THREE.Group();
  const beaconBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.055, 0.14, 0.10)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#8f1e18', roughness: 0.45, metalness: 0.25 })),
  );
  fm200Group.add(beaconBase);
  const beaconGlass = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.032, 0.036, 0.072, 16)),
    trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#5a1210',
        roughness: 0.18,
        metalness: 0.1,
        clearcoat: 0.9,
        transparent: true,
        opacity: 0.82,
      }),
    ),
  );
  beaconGlass.rotation.z = Math.PI / 2;
  beaconGlass.position.set(-0.048, 0.015, 0);
  fm200Group.add(beaconGlass);
  fm200Group.position.set(SC03_ROOM_BOUNDS.maxX - 0.03, 2.08, -0.18);
  root.add(fm200Group);

  const fm200Placard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.012, 0.20, 0.40)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: textures.fm200Sign,
        roughness: 0.55,
        metalness: 0.08,
      }),
    ),
  );
  fm200Placard.position.set(SC03_ROOM_BOUNDS.maxX - 0.01, 1.82, -0.18);
  root.add(fm200Placard);

  // =========================================================================
  // 4. HERO RACK A (LEFT): SYS-01 // ATM PAYMENT SWITCH (AIX)
  // =========================================================================
  const rackA = createRackCabinetFrame(palette, true, textures);
  rackA.name = 'RACK_A_PaymentSwitch_AIX';
  rackA.position.set(RACK_ANCHORS.heroCenterX, 0, RACK_ANCHORS.rackAZ);
  groundToY(rackA, 0);

  const frontLocalX = RACK_ANCHORS.rackDepth / 2; // +0.40m -> world X = -0.55m

  // Top riveted asset tag plate: SYS-01 // ATM PAYMENT SWITCH (AIX) mounted prominently at Y = 1.84m
  const tagAMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.assetTagRackA,
      roughness: 0.38,
      metalness: 0.52,
    }),
  );
  const tagA = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.012, 0.082, 0.46)), tagAMat);
  tagA.position.set(frontLocalX + 0.004, 1.84, 0);
  rackA.add(tagA);

  // Side vertical D-ring cable management hooks along the +Z and -Z front rails
  const dringGeo = trackGeo(new THREE.TorusGeometry(0.022, 0.004, 6, 12, Math.PI * 1.4));
  for (const dy of [1.74, 1.56, 1.36, 1.16, 0.94]) {
    for (const dz of [-0.268, 0.268]) {
      const ring = new THREE.Mesh(dringGeo, palette.rackFrameCharcoal);
      ring.position.set(frontLocalX + 0.012, dy, dz);
      ring.rotation.y = Math.PI / 2;
      rackA.add(ring);
    }
  }

  // Dense solid interior chassis back-baffle so zero empty wall shows through Rack A slots
  const rackABaffle = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.02, RACK_ANCHORS.rackHeight - 0.16, 0.484)),
    palette.rackBodyMatte,
  );
  rackABaffle.position.set(frontLocalX - 0.12, RACK_ANCHORS.rackHeight / 2 - 0.01, 0);
  rackA.add(rackABaffle);

  // Upper 2U passive louver & steel blanking bays above the switch (Y = 1.72..2.00)
  const upperHeaderPlateA = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.016, 0.14, 0.482)),
    palette.rackFrameCharcoal,
  );
  upperHeaderPlateA.position.set(frontLocalX - 0.016, 1.84, 0);
  rackA.add(upperHeaderPlateA);

  const upperLouverA = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.56, 0.095, 0.478)),
    palette.bezelLouvers,
  );
  upperLouverA.position.set(0.08, 1.96, 0);
  rackA.add(upperLouverA);

  const midBlankA = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.016, 0.088, 0.482)),
    palette.rackBodyMatte,
  );
  midBlankA.position.set(frontLocalX - 0.016, 1.72, 0);
  rackA.add(midBlankA);

  // ---- 24-PORT 1U NETWORK PATCH PANEL & SFP+ FIBER SWITCH (Y = 1.62m) ----
  const switchBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.56, 0.074, 0.482)),
    palette.rackBodyMatte,
  );
  switchBody.position.set(0.08, RACK_ANCHORS.switchBayY, 0);
  rackA.add(switchBody);

  // Brushed-steel front bezel plate
  const switchFace = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.014, 0.070, 0.482)),
    palette.brushedSteel,
  );
  switchFace.position.set(frontLocalX - 0.018, RACK_ANCHORS.switchBayY, 0);
  rackA.add(switchFace);

  // 20 RJ45 ports (Ports 01..20 -> EXT NETWORK // VISA · NPCI) + individual 1.8mm physical LEDs
  const portHousingGeo = trackGeo(new THREE.BoxGeometry(0.014, 0.017, 0.015));
  const ledGeo = trackGeo(new THREE.BoxGeometry(0.006, 0.0045, 0.0055));
  const darkRecessMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#07090d', roughness: 0.65, metalness: 0.4 }),
  );

  const outboundLedMats: THREE.MeshStandardMaterial[] = [];
  const outboundPortWorldPositions: THREE.Vector3[] = [];

  for (let i = 0; i < 20; i++) {
    // 2 rows x 10 columns on the left/center of Rack A (+Z = +0.20 down to -0.10)
    const col = i % 10;
    const row = Math.floor(i / 10);
    const localZ = 0.205 - col * 0.031 - (col >= 5 ? 0.012 : 0);
    const localY = RACK_ANCHORS.switchBayY + (row === 0 ? 0.011 : -0.014);

    const jack = new THREE.Mesh(portHousingGeo, darkRecessMat);
    jack.position.set(frontLocalX - 0.010, localY, localZ);
    rackA.add(jack);

    const ledMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#22362a',
        emissive: new THREE.Color('#28b864'),
        emissiveIntensity: 0.9,
        roughness: 0.25,
      }),
    );
    outboundLedMats.push(ledMat);

    const led = new THREE.Mesh(ledGeo, ledMat);
    led.position.set(frontLocalX - 0.008, localY + (row === 0 ? 0.012 : -0.012), localZ);
    rackA.add(led);

    outboundPortWorldPositions.push(
      new THREE.Vector3(
        RACK_ANCHORS.heroCenterX + frontLocalX - 0.004,
        localY,
        RACK_ANCHORS.rackAZ + localZ,
      ),
    );
  }

  // 4 SFP+ Optical Cages on right side (Ports 21..24, with Port 24 = CBS LEDGER UPLINK at localZ = -0.235)
  const sfpCageGeo = trackGeo(new THREE.BoxGeometry(0.018, 0.018, 0.022));
  for (let s = 0; s < 4; s++) {
    const localZ = -0.150 - s * 0.028;
    const cage = new THREE.Mesh(sfpCageGeo, palette.brushedSteel);
    cage.position.set(frontLocalX - 0.011, RACK_ANCHORS.switchBayY - 0.004, localZ);
    rackA.add(cage);

    const hole = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.010, 0.011, 0.014)),
      darkRecessMat,
    );
    hole.position.set(frontLocalX - 0.005, RACK_ANCHORS.switchBayY - 0.004, localZ);
    rackA.add(hole);
  }

  // Dedicated SFP-24 (CBS UPLINK) status LED right above Port 24 (localZ = -0.235 -> worldZ = -0.215)
  const sfp24LedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1e3528',
      emissive: new THREE.Color('#2ec970'),
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
  );
  const sfp24Led = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.007, 0.006, 0.012)),
    sfp24LedMat,
  );
  sfp24Led.position.set(frontLocalX - 0.008, RACK_ANCHORS.switchBayY + 0.015, -0.235);
  rackA.add(sfp24Led);

  // LC-duplex yellow boot + metallic release bail plugged tightly into SFP-24 on Rack A
  const lcBootGeo = trackGeo(new THREE.BoxGeometry(0.036, 0.014, 0.016));
  const lcBootA = new THREE.Mesh(lcBootGeo, palette.yellowFiberSheath);
  lcBootA.position.set(frontLocalX + 0.008, RACK_ANCHORS.switchBayY - 0.004, -0.235);
  rackA.add(lcBootA);

  // Engraved Matte Metal Port Strip directly below the 24-port switch (Y = 1.558m)
  const portStrip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.010, 0.044, 0.480)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: textures.portStripRackA,
        roughness: 0.44,
        metalness: 0.42,
      }),
    ),
  );
  portStrip.position.set(frontLocalX - 0.014, RACK_ANCHORS.switchBayY - 0.062, 0);
  rackA.add(portStrip);

  // Solid 2U enterprise brushed-metal blanking/patch-organizer panel between Port Strip (1.53m) and KVM (1.14m)
  for (const fillerY of [1.45, 1.32]) {
    const filler = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.018, 0.118, 0.480)),
      palette.bezelLouvers,
    );
    filler.position.set(frontLocalX - 0.018, fillerY, 0);
    rackA.add(filler);
  }

  // ---- 10 PHYSICAL DROOPING BRAIDED CAT6 PATCH CABLES (Ports 01..20 -> Side Rings) ----
  const bootGeo = trackGeo(new THREE.BoxGeometry(0.024, 0.011, 0.011));
  const pluggedPorts = [0, 1, 2, 4, 5, 7, 9, 11, 14, 17];
  pluggedPorts.forEach((pIdx, cIdx) => {
    const startW = outboundPortWorldPositions[pIdx];
    const startL = new THREE.Vector3(
      startW.x - RACK_ANCHORS.heroCenterX,
      startW.y,
      startW.z - RACK_ANCHORS.rackAZ,
    );
    const cableMat = cIdx % 3 === 0 ? palette.cat6MutedBlue : palette.cat6DarkGrey;

    // Molded RJ45 plug boot
    const boot = new THREE.Mesh(bootGeo, cableMat);
    boot.position.set(startL.x + 0.012, startL.y, startL.z);
    rackA.add(boot);

    // Droop organically outward (+X) and sweep cleanly into the +Z vertical cable-management ring (clear of KVM LCD!)
    const sag = 0.042 + deterministicHash(cIdx * 9.7) * 0.052;
    const outX = 0.054 + deterministicHash(cIdx * 5.1) * 0.032;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(startL.x + 0.022, startL.y, startL.z),
      new THREE.Vector3(startL.x + outX, startL.y - sag * 0.42, startL.z + 0.045),
      new THREE.Vector3(startL.x + outX * 0.72, startL.y - sag, 0.258),
      new THREE.Vector3(frontLocalX + 0.012, startL.y - sag - 0.14, 0.268),
      new THREE.Vector3(frontLocalX - 0.008, startL.y - sag - 0.28, 0.266),
    ]);
    const tube = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(curve, 18, 0.0038, 6, false)),
      cableMat,
    );
    tube.castShadow = !isSoftwareGl;
    rackA.add(tube);
  });

  // ---- 1U PULL-OUT RACKMOUNT KVM DIAGNOSTIC CONSOLE (Y = 1.14m — 11cm clear below port strip!) ----
  const kvmGroup = new THREE.Group();
  kvmGroup.position.set(frontLocalX, RACK_ANCHORS.kvmY, 0);

  // Dual telescoping brushed-steel slide rails extending +0.38m into the cold aisle
  const railSlideGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.012, 0.008));
  for (const rz of [-0.228, 0.228]) {
    const slide = new THREE.Mesh(railSlideGeo, palette.brushedSteel);
    slide.position.set(0.16, 0, rz);
    slide.castShadow = true;
    kvmGroup.add(slide);
  }

  // Main 1U pull-out steel keyboard tray deck
  const kvmTray = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.38, 0.014, 0.44)),
    palette.rackFrameCharcoal,
  );
  kvmTray.position.set(0.18, -0.002, 0);
  // Slim brushed-steel side lips along the tray edges (real 1U consoles fold the steel up 6mm)
  const trayLipGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.008, 0.003));
  for (const lz of [-0.2205, 0.2205]) {
    const lip = new THREE.Mesh(trayLipGeo, palette.brushedSteel);
    lip.position.set(0.18, 0.009, lz);
    kvmGroup.add(lip);
  }
  kvmTray.castShadow = true;
  kvmTray.receiveShadow = true;
  kvmGroup.add(kvmTray);

  // Front chrome pull-handle bar on KVM tray
  const kvmHandle = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.014, 0.014, 0.16)),
    palette.brushedSteel,
  );
  kvmHandle.position.set(0.38, -0.002, 0);
  kvmGroup.add(kvmHandle);

  // Low-profile dark scissor-key keyboard & trackpad surface on top of tray
  const kbMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.24, 0.39)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: textures.kvmKeyboard,
        roughness: 0.68,
        metalness: 0.08,
      }),
    ),
  );
  kbMesh.rotation.x = -Math.PI / 2;
  kbMesh.rotation.z = Math.PI / 2;
  kbMesh.position.set(0.22, 0.0055, 0);
  kvmGroup.add(kbMesh);

  // Hinged 15" Matte Anti-Glare LCD Display Lid (hinge cleanly forward at X=+0.055, angled 105° -> top reaches Y=1.40m, completely clear of Y=1.53m port strip!)
  const lcdPivot = new THREE.Group();
  lcdPivot.position.set(0.055, 0.006, 0);
  lcdPivot.rotation.z = THREE.MathUtils.degToRad(14);

  const lcdShell = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.020, 0.258, 0.388)),
    palette.rackFrameCharcoal,
  );
  lcdShell.position.set(0, 0.132, 0);
  lcdShell.castShadow = true;
  lcdPivot.add(lcdShell);

  // Anodized bezel trim lip
  const lcdBezel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.006, 0.244, 0.372)),
    palette.rackBodyMatte,
  );
  lcdBezel.position.set(0.011, 0.132, 0);
  lcdPivot.add(lcdBezel);

  // Matte Anti-Glare 15" LCD optical display panel (roughness 0.56, metalness 0.0 -> zero pink specular hotspot!)
  const kvmLcdMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#06080b',
      map: textures.kvmScreen,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: textures.kvmScreen,
      emissiveIntensity: 1.12,
      roughness: 0.56,
      metalness: 0.0,
    }),
  );
  const lcdPanel = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.328, 0.218)),
    kvmLcdMat,
  );
  lcdPanel.rotation.y = Math.PI / 2;
  lcdPanel.position.set(0.0152, 0.132, 0);
  lcdPivot.add(lcdPanel);

  kvmGroup.add(lcdPivot);
  rackA.add(kvmGroup);

  // ---- 4U IBM POWER / AIX ENTERPRISE HOST CHASSIS (Y = 0.88m) ----
  const aixChassis = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.64, 0.175, 0.482)),
    palette.rackBodyMatte,
  );
  aixChassis.position.set(0.04, RACK_ANCHORS.aixChassisY, 0);
  rackA.add(aixChassis);

  // Brushed stainless steel top/bottom fascia frame bars & side rack ears
  for (const dy of [-0.082, 0.082]) {
    const trimBar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.018, 0.012, 0.486)),
      palette.brushedSteel,
    );
    trimBar.position.set(frontLocalX - 0.016, RACK_ANCHORS.aixChassisY + dy, 0);
    rackA.add(trimBar);
  }
  for (const dz of [-0.236, 0.236]) {
    const ear = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.032, 0.168, 0.018)),
      palette.brushedSteel,
    );
    ear.position.set(frontLocalX - 0.006, RACK_ANCHORS.aixChassisY, dz);
    rackA.add(ear);
  }

  // Left half of 4U AIX host: 8 hot-swap SAS drive caddies with 1.8mm activity LEDs
  const aixDriveLedMats: THREE.MeshStandardMaterial[] = [];
  const caddyGeo = trackGeo(new THREE.BoxGeometry(0.022, 0.068, 0.026));
  for (let d = 0; d < 8; d++) {
    const col = d % 4;
    const row = Math.floor(d / 4);
    const cz = 0.195 - col * 0.032;
    const cy = RACK_ANCHORS.aixChassisY + (row === 0 ? 0.038 : -0.038);
    const caddy = new THREE.Mesh(caddyGeo, palette.rackFrameCharcoal);
    caddy.position.set(frontLocalX - 0.012, cy, cz);
    rackA.add(caddy);

    const latch = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.008, 0.014, 0.022)),
      palette.brushedSteel,
    );
    latch.position.set(frontLocalX, cy - 0.022, cz);
    rackA.add(latch);

    const dLedMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#1b2d22',
        emissive: new THREE.Color('#2cb867'),
        emissiveIntensity: 0.8,
        roughness: 0.25,
      }),
    );
    aixDriveLedMats.push(dLedMat);
    const dLed = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.006, 0.004, 0.005)),
      dLedMat,
    );
    dLed.position.set(frontLocalX, cy + 0.024, cz);
    rackA.add(dLed);
  }

  // Right half of 4U AIX host: anodized dark cooling louvers + IBM-style brushed steel pull bezel
  const aixLouver = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.016, 0.146, 0.265)),
    palette.bezelLouvers,
  );
  aixLouver.position.set(frontLocalX - 0.014, RACK_ANCHORS.aixChassisY, -0.088);
  rackA.add(aixLouver);

  // Lower 4U enterprise power & redundant storage bays on Rack A (Y = 0.12..0.72)
  for (const ly of [0.68, 0.50, 0.32, 0.14]) {
    const lowerBay = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.58, 0.162, 0.478)),
      palette.bezelLouvers,
    );
    lowerBay.position.set(0.06, ly, 0);
    rackA.add(lowerBay);
  }

  root.add(rackA);

  // =========================================================================
  // 5. HERO RACK B (RIGHT): SYS-02 // CORE BANKING SYSTEM (CBS LEDGER)
  // =========================================================================
  const rackB = createRackCabinetFrame(palette, true, textures);
  rackB.name = 'RACK_B_CoreBanking_CBS';
  rackB.position.set(RACK_ANCHORS.heroCenterX, 0, RACK_ANCHORS.rackBZ);
  groundToY(rackB, 0);

  // Dense solid interior back-baffle so zero empty wall shows through Rack B slots
  const rackBBaffle = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.02, RACK_ANCHORS.rackHeight - 0.16, 0.484)),
    palette.rackBodyMatte,
  );
  rackBBaffle.position.set(frontLocalX - 0.12, RACK_ANCHORS.rackHeight / 2 - 0.01, 0);
  rackB.add(rackBBaffle);

  // Top riveted asset tag plate: SYS-02 // CORE BANKING (CBS) mounted prominently at Y = 1.84m
  const tagBMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.assetTagRackB,
      roughness: 0.38,
      metalness: 0.52,
    }),
  );
  const tagB = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.012, 0.082, 0.46)), tagBMat);
  tagB.position.set(frontLocalX + 0.004, 1.84, 0);
  rackB.add(tagB);

  const upperHeaderPlateB = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.016, 0.14, 0.482)),
    palette.rackFrameCharcoal,
  );
  upperHeaderPlateB.position.set(frontLocalX - 0.016, 1.84, 0);
  rackB.add(upperHeaderPlateB);

  const upperLouverB = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.56, 0.095, 0.478)),
    palette.bezelLouvers,
  );
  upperLouverB.position.set(0.08, 1.96, 0);
  rackB.add(upperLouverB);

  const midBlankB = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.016, 0.088, 0.482)),
    palette.rackBodyMatte,
  );
  midBlankB.position.set(frontLocalX - 0.016, 1.72, 0);
  rackB.add(midBlankB);

  // ---- CBS UPLINK RECEIVER BAY (PORT IN-01) + TELEMETRY BAR (Y = 1.495m) ----
  const cbsBayBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.56, 0.082, 0.482)),
    palette.rackBodyMatte,
  );
  cbsBayBody.position.set(0.08, RACK_ANCHORS.switchBayY, 0);
  rackB.add(cbsBayBody);

  const cbsFace = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.014, 0.076, 0.482)),
    palette.brushedSteel,
  );
  cbsFace.position.set(frontLocalX - 0.018, RACK_ANCHORS.switchBayY, 0);
  rackB.add(cbsFace);

  // Port IN-01 SFP+ cage on the gap-facing side (+Z = +0.235 -> worldZ = -0.525)
  const in01Cage = new THREE.Mesh(sfpCageGeo, palette.brushedSteel);
  in01Cage.position.set(frontLocalX - 0.011, RACK_ANCHORS.switchBayY - 0.004, 0.235);
  rackB.add(in01Cage);

  const lcBootB = new THREE.Mesh(lcBootGeo, palette.yellowFiberSheath);
  lcBootB.position.set(frontLocalX + 0.008, RACK_ANCHORS.switchBayY - 0.004, 0.235);
  rackB.add(lcBootB);

  // Port IN-01 receive LED (healthy muted green f1..111 -> dead dark f112..288)
  const cbsInLedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1b2b22',
      emissive: new THREE.Color('#2bb867'),
      emissiveIntensity: 1.35,
      roughness: 0.22,
    }),
  );
  const cbsInLed = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.007, 0.006, 0.012)),
    cbsInLedMat,
  );
  cbsInLed.position.set(frontLocalX - 0.008, RACK_ANCHORS.switchBayY + 0.016, 0.235);
  rackB.add(cbsInLed);

  // Recessed CBS Telemetry Bar (horizontally segmented green health bar -> dark standby at f112)
  const cbsBarLedMats: THREE.MeshStandardMaterial[] = [];
  for (let b = 0; b < 12; b++) {
    const bMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#152019',
        emissive: new THREE.Color('#2ba862'),
        emissiveIntensity: 1.0,
        roughness: 0.26,
      }),
    );
    cbsBarLedMats.push(bMat);
    const barSeg = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.006, 0.009, 0.022)),
      bMat,
    );
    barSeg.position.set(frontLocalX - 0.009, RACK_ANCHORS.switchBayY, 0.14 - b * 0.032);
    rackB.add(barSeg);
  }

  // Engraved CBS LEDGER // AUTH ENGINE nameplate directly below
  const cbsLabel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.010, 0.044, 0.480)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: textures.cbsTelemetryLabel,
        roughness: 0.42,
        metalness: 0.45,
      }),
    ),
  );
  cbsLabel.position.set(frontLocalX - 0.014, RACK_ANCHORS.switchBayY - 0.062, 0);
  rackB.add(cbsLabel);

  // ---- 8 MIRRORED ENTERPRISE CBS STORAGE / AUTH BLADES (Y = 0.26..1.45, flush below CBS nameplate) ----
  const cbsBladeLedMats: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 8; i++) {
    const by = 1.45 - i * 0.165;
    const blade = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.60, 0.140, 0.478)),
      palette.bezelLouvers,
    );
    blade.position.set(0.05, by, 0);
    rackB.add(blade);

    // Brushed steel horizontal trim bezel
    const trim = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.014, 0.012, 0.480)),
      palette.brushedSteel,
    );
    trim.position.set(frontLocalX - 0.014, by + 0.062, 0);
    rackB.add(trim);

    // Dual tiny 1.8mm blade status LEDs (extinguish cleanly to dark dead standby at f112..118)
    const ledMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#17231c',
        emissive: new THREE.Color('#2eb86a'),
        emissiveIntensity: 1.0,
        roughness: 0.25,
      }),
    );
    cbsBladeLedMats.push(ledMat);
    for (const lz of [0.19, 0.165]) {
      const bLed = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.006, 0.0045, 0.006)),
        ledMat,
      );
      bLed.position.set(frontLocalX - 0.006, by + 0.032, lz);
      rackB.add(bLed);
    }
  }

  root.add(rackB);

  // =========================================================================
  // 6. THE PHYSICAL BRIDGE: TRANSLUCENT YELLOW CBS UPLINK FIBER TRUNK
  //    Bridging Rack A Port SFP-24 -> 0.18m Gap -> Rack B Port IN-01
  // =========================================================================
  const pA = new THREE.Vector3(...RACK_ANCHORS.sfp24Pos);
  const pB = new THREE.Vector3(...RACK_ANCHORS.cbsInPos);
  const fiberBridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(pA.x + 0.022, pA.y - 0.004, pA.z),
    new THREE.Vector3(pA.x + 0.082, pA.y - 0.036, pA.z - 0.045),
    new THREE.Vector3(pA.x + 0.098, pA.y - 0.096, RACK_ANCHORS.gapCenterZ),
    new THREE.Vector3(pB.x + 0.082, pB.y - 0.036, pB.z + 0.045),
    new THREE.Vector3(pB.x + 0.022, pB.y - 0.004, pB.z),
  ]);

  // Primary translucent-sheathed yellow armored jumper across the gap (diameter 11mm so clearly readable in wide & split shots!)
  const fiberBridgeMesh = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(fiberBridgeCurve, 44, 0.0062, 10, false)),
    palette.yellowFiberSheath,
  );
  fiberBridgeMesh.castShadow = true;
  root.add(fiberBridgeMesh);

  // Secondary parallel duplex fiber strand (authentic LC-duplex yellow pair)
  const fiberBridgeCurve2 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(pA.x + 0.022, pA.y - 0.009, pA.z - 0.004),
    new THREE.Vector3(pA.x + 0.079, pA.y - 0.044, pA.z - 0.048),
    new THREE.Vector3(pA.x + 0.095, pA.y - 0.106, RACK_ANCHORS.gapCenterZ),
    new THREE.Vector3(pB.x + 0.079, pB.y - 0.044, pB.z + 0.048),
    new THREE.Vector3(pB.x + 0.022, pB.y - 0.009, pB.z + 0.004),
  ]);
  const fiberBridgeMesh2 = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(fiberBridgeCurve2, 44, 0.0042, 8, false)),
    palette.yellowFiberSheath,
  );
  root.add(fiberBridgeMesh2);

  // Overhead armored yellow uplink trunk looping from Rack A top grommet across gap to Rack B top grommet
  const overheadFiberCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(RACK_ANCHORS.heroCenterX + 0.14, RACK_ANCHORS.rackHeight - 0.02, RACK_ANCHORS.rackAZ - 0.18),
    new THREE.Vector3(RACK_ANCHORS.heroCenterX + 0.18, trayY - 0.02, RACK_ANCHORS.rackAZ - 0.22),
    new THREE.Vector3(RACK_ANCHORS.heroCenterX + 0.20, trayY + 0.01, RACK_ANCHORS.gapCenterZ),
    new THREE.Vector3(RACK_ANCHORS.heroCenterX + 0.18, trayY - 0.02, RACK_ANCHORS.rackBZ + 0.22),
    new THREE.Vector3(RACK_ANCHORS.heroCenterX + 0.14, RACK_ANCHORS.rackHeight - 0.02, RACK_ANCHORS.rackBZ + 0.18),
  ]);
  const overheadFiberMesh = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(overheadFiberCurve, 32, 0.011, 8, false)),
    palette.yellowFiberSheath,
  );
  root.add(overheadFiberMesh);

  // Subtle physical optical pulse beads traveling along the yellow jumper (f1..111 -> 0 at f112!)
  const pulseBeadMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#a8ffbc',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const pulseBeads: THREE.Mesh[] = [];
  const beadGeo = trackGeo(new THREE.SphereGeometry(0.0095, 10, 10));
  for (let b = 0; b < 3; b++) {
    const bead = new THREE.Mesh(beadGeo, pulseBeadMat);
    root.add(bead);
    pulseBeads.push(bead);
  }

  // =========================================================================
  // 7. BACKGROUND DEPTH RACKS (RACKS C, D LEFT + OPPOSITE AISLE RACKS E, F, G)
  //    Receding into optical bokeh — zero black void behind sightlines
  // =========================================================================
  const bgRackConfigs: { x: number; z: number; rotY: number; name: string }[] = [
    // Left wall continuing down -Z behind Rack B
    { x: RACK_ANCHORS.heroCenterX, z: -1.52, rotY: 0, name: 'RACK_C_DepthLeft' },
    { x: RACK_ANCHORS.heroCenterX, z: -2.28, rotY: 0, name: 'RACK_D_DepthLeft' },
    // Right wall facing -X (positioned down-aisle at Z <= -1.25 so CAM_04 at Z=-0.37, X=+1.18 is 100% clear!)
    { x: 1.24, z: -1.42, rotY: Math.PI, name: 'RACK_E_DepthRight' },
    { x: 1.24, z: -2.18, rotY: Math.PI, name: 'RACK_F_DepthRight' },
    // Foreground right rack behind CAM_04's left shoulder (Z = +1.18) for authentic aisle enclosure
    { x: 1.24, z: 1.22, rotY: Math.PI, name: 'RACK_G_ForeRight' },
  ];

  const bgLedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1b2c22',
      emissive: new THREE.Color('#2ba060'),
      emissiveIntensity: 0.75,
      roughness: 0.3,
    }),
  );

  for (const cfg of bgRackConfigs) {
    const bgRack = createRackCabinetFrame(palette, false, textures);
    bgRack.name = cfg.name;
    bgRack.position.set(cfg.x, 0, cfg.z);
    bgRack.rotation.y = cfg.rotY;
    groundToY(bgRack, 0);

    // Subtle tiny distant status pinpoints behind the perforated door
    for (let k = 0; k < 5; k++) {
      const pin = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.008, 0.005, 0.008)),
        bgLedMat,
      );
      pin.position.set(
        frontLocalX - 0.04,
        0.55 + k * 0.28 + deterministicHash(k + cfg.z) * 0.08,
        -0.16 + deterministicHash(k * 3.1 + cfg.x) * 0.32,
      );
      bgRack.add(pin);
    }
    root.add(bgRack);
  }

  // Reusable colors (zero per-frame allocations)
  const greenCol = new THREE.Color('#2ec970');
  const vermilionCol = new THREE.Color('#e82418');
  const amberFaultCol = new THREE.Color('#ff9d1c');
  const deadCol = new THREE.Color('#07090d');
  const tempPos = new THREE.Vector3();

  const update = (state: Sc03FrameState) => {
    // 1. Update 1U KVM Diagnostic Console CanvasTexture
    textures.updateKvmScreen(state);

    // 2. Update overhead caged LED ballast shimmer
    ceilingTubes[0].emissiveIntensity = 2.35 * state.overheadShimmer;

    // 3. Update Rack A Outbound Ports 01..20 (muted green f1..155 -> cascading Stamp Vermilion f156..288)
    const flood = state.outboundFloodLevel;
    for (let i = 0; i < outboundLedMats.length; i++) {
      const lvl = state.outboundPortLevels[i] ?? 0.2;
      const mat = outboundLedMats[i];
      if (flood > 0.02) {
        mat.emissive.copy(greenCol).lerp(vermilionCol, flood);
        mat.emissiveIntensity = 0.4 + lvl * (1.2 + flood * 2.4);
      } else {
        mat.emissive.copy(greenCol);
        mat.emissiveIntensity = 0.25 + lvl * 1.15;
      }
    }

    // 4. Update Rack A 4U AIX Host drive-bay LEDs
    for (let i = 0; i < aixDriveLedMats.length; i++) {
      const lvl = state.aixDriveLevels[i] ?? 0.3;
      const mat = aixDriveLedMats[i];
      if (flood > 0.05) {
        mat.emissive.copy(greenCol).lerp(vermilionCol, flood * 0.85);
        mat.emissiveIntensity = 0.35 + lvl * 1.85;
      } else {
        mat.emissive.copy(greenCol);
        mat.emissiveIntensity = 0.25 + lvl * 1.05;
      }
    }

    // 5. Update Rack A Port SFP-24 (CBS UPLINK) LED: green f1..111 -> brief amber fault f112..120 -> dead dark
    if (state.cbsAlive) {
      sfp24LedMat.emissive.copy(greenCol);
      sfp24LedMat.emissiveIntensity = 1.2 + 0.6 * state.fiberPulseIntensity;
    } else if (state.sfp24FaultFlash > 0.02) {
      sfp24LedMat.emissive.copy(amberFaultCol);
      sfp24LedMat.emissiveIntensity = state.sfp24FaultFlash * 3.2;
    } else {
      sfp24LedMat.emissive.copy(deadCol);
      sfp24LedMat.emissiveIntensity = 0.0;
    }

    // 6. Update Yellow CBS UPLINK Fiber Optical Pulses (travel Rack A -> Rack B pre-112, dead at f112)
    const fiberActive = state.fiberPulseIntensity > 0.01;
    palette.yellowFiberSheath.emissiveIntensity = fiberActive
      ? 0.08 + state.fiberPulseIntensity * 0.14
      : 0.01;
    pulseBeadMat.opacity = fiberActive ? 0.55 + state.fiberPulseIntensity * 0.35 : 0.0;

    for (let b = 0; b < pulseBeads.length; b++) {
      const bead = pulseBeads[b];
      bead.visible = fiberActive;
      if (fiberActive) {
        const u = (state.fiberPulseU + b / pulseBeads.length) % 1.0;
        fiberBridgeCurve.getPointAt(u, tempPos);
        bead.position.copy(tempPos);
        const edgeFade = Math.sin(u * Math.PI);
        bead.scale.setScalar(0.6 + 0.6 * edgeFade);
      }
    }

    // 7. Update Rack B (CORE BANKING CBS): healthy green f1..111 -> completely silent & dark f118..288
    const cbsPow = state.cbsPowerLevel;
    cbsInLedMat.emissiveIntensity = cbsPow * 1.45;
    for (let b = 0; b < cbsBarLedMats.length; b++) {
      const wave = 0.6 + 0.4 * Math.sin(state.timeSec * 4.2 - b * 0.55);
      cbsBarLedMats[b].emissiveIntensity = cbsPow * (0.45 + 0.75 * wave);
    }
    for (let i = 0; i < cbsBladeLedMats.length; i++) {
      const lvl = state.cbsBladeLevels[i] ?? 0;
      cbsBladeLedMats[i].emissiveIntensity = lvl * 1.35;
    }
  };

  return {
    group: root,
    update,
    dispose: () => {
      ownedGeos.forEach((g) => g.dispose());
      ownedMats.forEach((m) => m.dispose());
    },
  };
}
