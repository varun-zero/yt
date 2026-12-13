import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createBloodSpreadWorldMap, type BloodSpreadMapHandle } from './mapShader';
import type { Sc05Textures } from './textures';
import type { Sc05FrameState, Sc05ShotId } from './timeline';

export interface Sc05DeskRig {
  root: THREE.Group;
  slateMaterial: THREE.MeshStandardMaterial;
  setActiveShot: (shotId: Sc05ShotId) => void;
  update: (state: Sc05FrameState) => void;
  applySlatePbr: (normalMap: THREE.Texture | null, roughnessMap: THREE.Texture | null) => void;
  dispose: () => void;
}

/**
 * Generates a subtly curled 3D archival paper plane resting at Y = 0 on the desk,
 * lifting 1.5–3.5mm near corners so raking 2900K light & N8AO carve real contact shadows.
 */
function createCurledPaperGeometry(
  width: number,
  depth: number,
  curlLift = 0.0024,
  segX = 24,
  segZ = 24,
  seedPhase = 0.0,
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const nx = x / (width * 0.5); // -1..+1
    const nz = z / (depth * 0.5); // -1..+1
    // Gentle organic corner lift + subtle wave across sheet
    const cornerMask = Math.pow(Math.max(0, Math.abs(nx) - 0.35) / 0.65, 2.2)
      * Math.pow(Math.max(0, Math.abs(nz) - 0.35) / 0.65, 2.2);
    const edgeLift = Math.pow(Math.max(0, Math.abs(nx) - 0.6) / 0.4, 2.0) * 0.25;
    const asym = 0.65 + 0.35 * Math.sin(nx * 1.9 + nz * 1.3 + seedPhase);
    const ripple = Math.sin(nx * 2.4 + seedPhase) * Math.cos(nz * 2.1 - seedPhase) * 0.00035;
    const lift = Math.max(0, (cornerMask + edgeLift) * curlLift * asym + ripple);
    pos.setY(i, lift);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a turned brushed-brass cylindrical archival paperweight via LatheGeometry
 * with chamfered shoulder and knurled-feeling satin finish.
 */
function createBrassWeight(brassMat: THREE.Material): THREE.Mesh {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.025, 0.0),
    new THREE.Vector2(0.026, 0.0018),
    new THREE.Vector2(0.026, 0.0115),
    new THREE.Vector2(0.024, 0.0142),
    new THREE.Vector2(0.014, 0.0148),
    new THREE.Vector2(0.012, 0.0185),
    new THREE.Vector2(0.0095, 0.0205),
    new THREE.Vector2(0.0, 0.0208),
  ];
  const geo = new THREE.LatheGeometry(pts, 36);
  const mesh = new THREE.Mesh(geo, brassMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds a physical kraft clasp envelope with beveled thickness, brass clasp prongs,
 * and a dark fiber reinforcement washer.
 */
function createKraftEnvelopeProp(
  kraftMat: THREE.Material,
  brassMat: THREE.Material,
  washerMat: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.0062, 0.36, 2, 0.0014), kraftMat);
  body.position.y = 0.0031;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Subtle folded top flap lip
  const flap = new THREE.Mesh(new RoundedBoxGeometry(0.276, 0.0014, 0.068, 2, 0.0005), kraftMat);
  flap.position.set(0, 0.0068, -0.144);
  flap.castShadow = true;
  flap.receiveShadow = true;
  group.add(flap);

  // Red-brown reinforcement washer under brass clasp
  const washer = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.0012, 24), washerMat);
  washer.position.set(0, 0.0078, -0.118);
  washer.castShadow = true;
  group.add(washer);

  // Brass clasp head + twin folded prongs
  const claspRing = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0062, 0.0022, 20), brassMat);
  claspRing.position.set(0, 0.0088, -0.118);
  claspRing.castShadow = true;
  group.add(claspRing);

  const prongL = new THREE.Mesh(new RoundedBoxGeometry(0.015, 0.0012, 0.0042, 2, 0.0003), brassMat);
  prongL.position.set(-0.009, 0.0092, -0.118);
  prongL.rotation.y = 0.08;
  prongL.castShadow = true;
  group.add(prongL);

  const prongR = new THREE.Mesh(new RoundedBoxGeometry(0.015, 0.0012, 0.0042, 2, 0.0003), brassMat);
  prongR.position.set(0.009, 0.0092, -0.118);
  prongR.rotation.y = -0.08;
  prongR.castShadow = true;
  group.add(prongR);

  return group;
}

/**
 * Builds a physical matte-black folded-steel office binder clip with wire handles.
 */
function createBinderClipProp(blackMetalMat: THREE.Material, steelWireMat: THREE.Material): THREE.Group {
  const group = new THREE.Group();

  // Triangular spring steel jaw
  const jawShape = new THREE.Shape();
  jawShape.moveTo(0, 0);
  jawShape.lineTo(0.026, 0.003);
  jawShape.lineTo(0.024, 0.011);
  jawShape.lineTo(0.0, 0.009);
  jawShape.closePath();

  const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.0008,
    bevelSize: 0.0008,
    bevelSegments: 2,
  });
  jawGeo.center();
  const jaw = new THREE.Mesh(jawGeo, blackMetalMat);
  jaw.position.set(0, 0.0062, 0);
  jaw.castShadow = true;
  jaw.receiveShadow = true;
  group.add(jaw);

  // Twin folded chrome wire handles via TubeGeometry
  const makeWireLoop = (yOffset: number) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.011, yOffset, -0.010),
      new THREE.Vector3(-0.036, yOffset + 0.001, -0.014),
      new THREE.Vector3(-0.044, yOffset + 0.001, 0.0),
      new THREE.Vector3(-0.036, yOffset + 0.001, 0.014),
      new THREE.Vector3(-0.011, yOffset, 0.010),
    ]);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.00085, 8, false), steelWireMat);
    tube.castShadow = true;
    return tube;
  };
  group.add(makeWireLoop(0.0095));

  return group;
}

/**
 * Creates a translucent archival masking tape strip pinning a print/map corner to slate.
 */
function createTapeStrip(w: number, d: number, tapeMat: THREE.Material): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(w, d);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, tapeMat);
  mesh.receiveShadow = true;
  return mesh;
}

export function buildForensicDeskScene(textures: Sc05Textures, maxAniso: number): Sc05DeskRig {
  const root = new THREE.Group();
  root.name = 'sc05_forensic_desk_root';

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

  // ---------------------------------------------------------------------------
  // Shared Physical Materials (Honed Slate, Brushed Brass, Archival Tape, Metals)
  // ---------------------------------------------------------------------------
  const slateMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1b1f25',
      roughness: 0.78,
      metalness: 0.0,
      bumpMap: textures.paperFiberBumpTex,
      bumpScale: 0.0014,
    }),
  );

  const brassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#b89858',
      roughness: 0.34,
      metalness: 0.92,
      clearcoat: 0.12,
      clearcoatRoughness: 0.38,
    }),
  );

  const blackSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#17191d',
      roughness: 0.44,
      metalness: 0.82,
    }),
  );

  const chromeWireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#b5bbc2',
      roughness: 0.24,
      metalness: 0.94,
    }),
  );

  const washerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#633426',
      roughness: 0.86,
      metalness: 0.0,
    }),
  );

  const tapeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#d4d3ce', // neutral archival tape (was cream)
      roughness: 0.72,
      metalness: 0.0,
      transparent: true,
      opacity: 0.64,
      depthWrite: false,
    }),
  );
  tapeMat.userData.photoreal = false;

  const kraftMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.kraftEnvelopeTex,
      bumpMap: textures.paperFiberBumpTex,
      bumpScale: 0.0012,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );

  // ---------------------------------------------------------------------------
  // Base Architecture: Single Honed-Slate Desk Tabletop (2.40m W x 1.60m D)
  // Top surface rests flush at Y = 0.000m (NO walls, NO windows, pure fast desk!)
  // ---------------------------------------------------------------------------
  const slabGeo = trackGeo(new RoundedBoxGeometry(2.40, 0.055, 1.60, 3, 0.006));
  const slabMesh = new THREE.Mesh(slabGeo, slateMaterial);
  slabMesh.name = 'honed_slate_tabletop';
  slabMesh.position.set(0, -0.0275, 0);
  slabMesh.receiveShadow = true;
  root.add(slabMesh);

  // Dark matte under-apron shadow skirt so oblique low angles never see empty void under the slab
  const apronMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#090b0e',
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const apronMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.26, 0.14, 1.46)), apronMat);
  apronMesh.position.set(0, -0.125, 0);
  root.add(apronMesh);

  // ---------------------------------------------------------------------------
  // 10 Cleanly Swappable Shot Groups (zero overlap, 1 active at any time)
  // ---------------------------------------------------------------------------
  const shotGroups = new Map<Sc05ShotId, THREE.Group>();
  const registerShot = (id: Sc05ShotId): THREE.Group => {
    const g = new THREE.Group();
    g.name = id;
    g.visible = id === 'shot_01_map_spread';
    root.add(g);
    shotGroups.set(id, g);
    return g;
  };

  // === SHOT 01: Reserved slot (rendered via orbitalEarth.ts) =================
  registerShot('shot_01_map_spread');

  // === SHOT 11: Cold Open GLSL Blood-Spread World Map (1.50m x 0.85m) ========
  const g11 = registerShot('shot_11_blood_map');
  const bloodMap: BloodSpreadMapHandle = createBloodSpreadWorldMap(maxAniso);
  const mapGeo = trackGeo(createCurledPaperGeometry(1.50, 0.85, 0.0018, 36, 22, 0.4));
  const mapMesh = new THREE.Mesh(mapGeo, bloodMap.material);
  mapMesh.name = 'blood_spread_world_map';
  mapMesh.position.set(0, 0.001, 0);
  mapMesh.castShadow = true;
  mapMesh.receiveShadow = true;
  g11.add(mapMesh);

  // Two turned-brass weights pinning the outer map corners
  const mapWeightTL = createBrassWeight(brassMat);
  mapWeightTL.position.set(-0.67, 0.0012, -0.355);
  g11.add(mapWeightTL);
  const mapWeightBR = createBrassWeight(brassMat);
  mapWeightBR.position.set(0.67, 0.0012, 0.355);
  g11.add(mapWeightBR);

  // Two archival tape strips on opposite diagonal corners
  const mapTapeTR = createTapeStrip(0.075, 0.018, tapeMat);
  mapTapeTR.position.set(0.735, 0.0024, -0.41);
  mapTapeTR.rotation.y = -0.68;
  g11.add(mapTapeTR);

  const mapTapeBL = createTapeStrip(0.075, 0.018, tapeMat);
  mapTapeBL.position.set(-0.735, 0.0024, 0.41);
  mapTapeBL.rotation.y = -0.74;
  g11.add(mapTapeBL);

  // === SHOT 02: FBI Confidential Alert & Kraft Clasp Envelope ================
  const g02 = registerShot('shot_02_fbi_alert');
  const env02 = createKraftEnvelopeProp(kraftMat, brassMat, washerMat);
  env02.position.set(-0.11, 0.0, -0.015);
  env02.rotation.y = 0.16;
  g02.add(env02);

  const fbiMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.fbiAlertTex,
      bumpMap: textures.paperFiberBumpTex,
      bumpScale: 0.0011,
      roughness: 0.86,
      metalness: 0.0,
    }),
  );
  const fbiSheet = new THREE.Mesh(trackGeo(createCurledPaperGeometry(0.255, 0.326, 0.0036, 24, 28, 1.1)), fbiMat);
  fbiSheet.position.set(0.055, 0.0085, 0.012);
  fbiSheet.rotation.y = -0.06;
  fbiSheet.castShadow = true;
  fbiSheet.receiveShadow = true;
  g02.add(fbiSheet);

  // === SHOT 03: Recessed Slate Title Card & Brushed Brass Ruler ==============
  const g03 = registerShot('shot_03_title_card');
  const titleMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.slateTitleTex,
      transparent: true,
      roughness: 0.72,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  titleMat.userData.photoreal = false;
  const titlePlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.54, 0.27)), titleMat);
  titlePlane.rotation.x = -Math.PI / 2;
  titlePlane.position.set(0, 0.0008, -0.015);
  titlePlane.receiveShadow = true;
  g03.add(titlePlane);

  // Physical beveled brushed-brass 30cm ruler bleeding off bottom foreground edge
  const rulerTopMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.brassRulerTex,
      roughness: 0.44,
      metalness: 0.84,
      clearcoat: 0.08,
      clearcoatRoughness: 0.48,
    }),
  );
  const rulerMats = [brassMat, brassMat, rulerTopMat, brassMat, brassMat, brassMat];
  const rulerMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.0036, 0.042)), rulerMats);
  rulerMesh.position.set(0.06, 0.0018, 0.168);
  rulerMesh.rotation.y = 0.032;
  rulerMesh.castShadow = true;
  rulerMesh.receiveShadow = true;
  g03.add(rulerMesh);

  // === SHOT 04: Physical Glossy Print of Unaltered Cosmos_Bank.JPG ===========
  const g04 = registerShot('shot_04_cosmos_photo');
  const photoMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.cosmosPhotoTex,
      roughness: 0.28,
      metalness: 0.0,
      clearcoat: 0.56,
      clearcoatRoughness: 0.18,
    }),
  );
  const photoSheet = new THREE.Mesh(trackGeo(createCurledPaperGeometry(0.30, 0.24, 0.0020, 24, 20, 2.0)), photoMat);
  photoSheet.position.set(0, 0.0012, 0);
  photoSheet.rotation.y = -0.035;
  photoSheet.castShadow = true;
  photoSheet.receiveShadow = true;
  g04.add(photoSheet);

  // Four translucent archival masking tape strips across the glossy photo print corners
  const photoTapes: ReadonlyArray<[number, number, number]> = [
    [-0.145, -0.115, 0.72],
    [0.145, -0.115, -0.78],
    [-0.145, 0.115, -0.76],
    [0.145, 0.115, 0.74],
  ];
  for (const [tx, tz, rot] of photoTapes) {
    const strip = createTapeStrip(0.052, 0.015, tapeMat);
    strip.position.set(tx, 0.0032, tz);
    strip.rotation.y = rot;
    g04.add(strip);
  }

  // === SHOT 05: ATM Cash-Out Ledger & Matte-Black Gold-Chip Debit Card =======
  const g05 = registerShot('shot_05_atm_ledger');
  const ledgerMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.atmLedgerTex,
      bumpMap: textures.paperFiberBumpTex,
      bumpScale: 0.001,
      roughness: 0.85,
      metalness: 0.0,
    }),
  );
  const ledgerSheet = new THREE.Mesh(trackGeo(createCurledPaperGeometry(0.27, 0.345, 0.0024, 24, 28, 0.6)), ledgerMat);
  ledgerSheet.position.set(0.055, 0.0014, 0.0);
  ledgerSheet.rotation.y = -0.04;
  ledgerSheet.castShadow = true;
  ledgerSheet.receiveShadow = true;
  g05.add(ledgerSheet);

  // Physical ISO-scale matte-black cloned debit card (85.6mm x 54.0mm x 1.2mm)
  const cardGroup = new THREE.Group();
  cardGroup.position.set(-0.132, 0.0007, 0.042);
  cardGroup.rotation.y = 0.28;
  const cardTopMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.debitCardTex,
      roughness: 0.42,
      metalness: 0.0,
      clearcoat: 0.18,
      clearcoatRoughness: 0.38,
    }),
  );
  const cardEdgeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#14161a', roughness: 0.55, metalness: 0.0 }),
  );
  const cardBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.0856, 0.0012, 0.054)),
    [cardEdgeMat, cardEdgeMat, cardTopMat, cardEdgeMat, cardEdgeMat, cardEdgeMat],
  );
  cardBody.castShadow = true;
  cardBody.receiveShadow = true;
  cardGroup.add(cardBody);

  // Metallic gold EMV chip recessed pad on card top
  const emvChipMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#cfa652',
      roughness: 0.24,
      metalness: 0.94,
    }),
  );
  const emvChip = new THREE.Mesh(trackGeo(new RoundedBoxGeometry(0.0135, 0.0004, 0.0108, 2, 0.00015)), emvChipMat);
  emvChip.position.set(-0.024, 0.0007, -0.004);
  cardGroup.add(emvChip);
  g05.add(cardGroup);

  const ledgerWeight = createBrassWeight(brassMat);
  ledgerWeight.position.set(-0.125, 0.0, -0.095);
  g05.add(ledgerWeight);

  // === SHOT 06: Cosmos AR 2018–19 Macro Sheet (85mm low-angle DoF) ===========
  const g06 = registerShot('shot_06_ar_macro');
  const arMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.arMacroTex,
      bumpMap: textures.paperFiberBumpTex,
      bumpScale: 0.0016,
      roughness: 0.87,
      metalness: 0.0,
    }),
  );
  const arSheet = new THREE.Mesh(trackGeo(createCurledPaperGeometry(0.23, 0.298, 0.0026, 28, 32, 1.4)), arMat);
  arSheet.position.set(0, 0.0014, 0.0);
  arSheet.rotation.y = 0.075;
  arSheet.castShadow = true;
  arSheet.receiveShadow = true;
  g06.add(arSheet);

  // Subtle brass paperweight in soft background bokeh corner
  const arWeight = createBrassWeight(brassMat);
  arWeight.position.set(-0.125, 0.0, -0.115);
  g06.add(arWeight);

  // === SHOT 07: Stacked Mules Dossier Cards -> Bombay HC Order Sheet =========
  const g07 = registerShot('shot_07_mules_dossier');
  const hcMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.bombayHcTex,
      bumpMap: textures.paperFiberBumpTex,
      bumpScale: 0.0012,
      roughness: 0.86,
      metalness: 0.0,
    }),
  );
  const hcSheet = new THREE.Mesh(trackGeo(createCurledPaperGeometry(0.22, 0.282, 0.0028, 24, 28, 2.2)), hcMat);
  hcSheet.position.set(0.088, 0.0024, -0.042);
  hcSheet.rotation.y = -0.10;
  hcSheet.castShadow = true;
  hcSheet.receiveShadow = true;
  g07.add(hcSheet);

  // Real matte-black metal binder clip pinning the top-right corner of the Bombay HC order
  const binderClip = createBinderClipProp(blackSteelMat, chromeWireMat);
  binderClip.position.set(0.165, 0.003, -0.172);
  binderClip.rotation.y = -1.67;
  g07.add(binderClip);

  // Underlying dark backing card for physical stack thickness
  const backingCardMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#14171c', roughness: 0.86, metalness: 0.0 }),
  );
  const backingCard = new THREE.Mesh(trackGeo(new RoundedBoxGeometry(0.214, 0.0016, 0.140, 2, 0.0004)), backingCardMat);
  backingCard.position.set(-0.068, 0.0009, 0.068);
  backingCard.rotation.y = 0.20;
  backingCard.castShadow = true;
  backingCard.receiveShadow = true;
  g07.add(backingCard);

  // Front dark-charcoal Mules Dossier Index Card
  const mulesMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.mulesCardTex,
      bumpMap: textures.paperFiberBumpTex,
      bumpScale: 0.001,
      roughness: 0.84,
      metalness: 0.0,
    }),
  );
  const mulesCard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.214, 0.0014, 0.140)),
    [backingCardMat, backingCardMat, mulesMat, backingCardMat, backingCardMat, backingCardMat],
  );
  mulesCard.position.set(-0.058, 0.0046, 0.062);
  mulesCard.rotation.y = 0.12;
  mulesCard.castShadow = true;
  mulesCard.receiveShadow = true;
  g07.add(mulesCard);

  // === SHOT 08: UN Security Council S/2019/171 p.51 Macro Sheet ==============
  const g08 = registerShot('shot_08_un_p51_macro');
  const unMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.unP51MacroTex,
      bumpMap: textures.paperFiberBumpTex,
      bumpScale: 0.0016,
      roughness: 0.87,
      metalness: 0.0,
    }),
  );
  const unSheet = new THREE.Mesh(trackGeo(createCurledPaperGeometry(0.23, 0.298, 0.0026, 28, 32, 0.9)), unMat);
  unSheet.position.set(0, 0.0014, 0.0);
  unSheet.rotation.y = -0.065;
  unSheet.castShadow = true;
  unSheet.receiveShadow = true;
  g08.add(unSheet);

  const unWeight = createBrassWeight(brassMat);
  unWeight.position.set(0.125, 0.0, -0.115);
  g08.add(unWeight);

  // === SHOT 09: Four Records Attribution Split Ledger ========================
  const g09 = registerShot('shot_09_four_records');
  const fourRecMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.fourRecordsTex,
      bumpMap: textures.paperFiberBumpTex,
      bumpScale: 0.001,
      roughness: 0.85,
      metalness: 0.0,
    }),
  );
  const fourRecSheet = new THREE.Mesh(trackGeo(createCurledPaperGeometry(0.42, 0.286, 0.0022, 28, 22, 1.7)), fourRecMat);
  fourRecSheet.position.set(0, 0.0014, 0);
  fourRecSheet.rotation.y = 0.02;
  fourRecSheet.castShadow = true;
  fourRecSheet.receiveShadow = true;
  g09.add(fourRecSheet);

  const frWeight = createBrassWeight(brassMat);
  frWeight.position.set(0.185, 0.0015, -0.118);
  g09.add(frWeight);

  // === SHOT 10: Verdict Fanned Bone-Paper Slips + Clasp Envelope =============
  const g10 = registerShot('shot_10_verdict');
  const env10 = createKraftEnvelopeProp(kraftMat, brassMat, washerMat);
  env10.position.set(-0.185, 0.0, -0.014);
  env10.rotation.y = 0.14;
  g10.add(env10);

  const slip1Mat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.verdictSlip1Tex,
      bumpMap: textures.paperFiberBumpTex,
      bumpScale: 0.0012,
      roughness: 0.86,
      metalness: 0.0,
    }),
  );
  const slip1 = new THREE.Mesh(trackGeo(createCurledPaperGeometry(0.255, 0.116, 0.0022, 22, 14, 0.5)), slip1Mat);
  slip1.position.set(0.082, 0.0085, -0.056);
  slip1.rotation.y = 0.075;
  slip1.castShadow = true;
  slip1.receiveShadow = true;
  g10.add(slip1);

  const slip2Mat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.verdictSlip2Tex,
      bumpMap: textures.paperFiberBumpTex,
      bumpScale: 0.0012,
      roughness: 0.86,
      metalness: 0.0,
    }),
  );
  const slip2 = new THREE.Mesh(trackGeo(createCurledPaperGeometry(0.255, 0.116, 0.0026, 22, 14, 2.1)), slip2Mat);
  slip2.position.set(0.095, 0.0115, 0.056);
  slip2.rotation.y = -0.065;
  slip2.castShadow = true;
  slip2.receiveShadow = true;
  g10.add(slip2);

  // ---------------------------------------------------------------------------
  // Active Shot Switcher & Frame Updater
  // ---------------------------------------------------------------------------
  let activeShotId: Sc05ShotId = 'shot_01_map_spread';

  const setActiveShot = (shotId: Sc05ShotId) => {
    activeShotId = shotId;
    shotGroups.forEach((grp, id) => {
      grp.visible = id === shotId;
    });
  };

  const update = (state: Sc05FrameState) => {
    if (state.shotId !== activeShotId) {
      setActiveShot(state.shotId);
    }
    if (state.shotId === 'shot_11_blood_map' || state.shotId === 'shot_01_map_spread') {
      bloodMap.update(state.mapSpread);
    } else if (state.shotId === 'shot_02_fbi_alert') {
      textures.updateFbiAlert(state.fbiStampProgress);
    } else if (state.shotId === 'shot_06_ar_macro') {
      textures.updateArMacro(state.arHighlightProgress);
    } else if (state.shotId === 'shot_08_un_p51_macro') {
      textures.updateUnP51Macro(state.unHighlight1Progress, state.unHighlight2Progress);
    }
  };

  const applySlatePbr = (normalMap: THREE.Texture | null, roughnessMap: THREE.Texture | null) => {
    if (normalMap) {
      normalMap.wrapS = THREE.RepeatWrapping;
      normalMap.wrapT = THREE.RepeatWrapping;
      normalMap.repeat.set(3.2, 2.2);
      slateMaterial.normalMap = normalMap;
      slateMaterial.normalScale.set(0.55, 0.55);
      slateMaterial.bumpMap = null;
    }
    if (roughnessMap) {
      roughnessMap.wrapS = THREE.RepeatWrapping;
      roughnessMap.wrapT = THREE.RepeatWrapping;
      roughnessMap.repeat.set(3.2, 2.2);
      slateMaterial.roughnessMap = roughnessMap;
      slateMaterial.roughness = 0.86;
    }
    slateMaterial.needsUpdate = true;
  };

  const dispose = () => {
    bloodMap.dispose();
    for (const g of ownedGeos) g.dispose();
    for (const m of ownedMats) m.dispose();
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && !ownedGeos.includes(mesh.geometry)) {
        mesh.geometry.dispose();
      }
    });
  };

  return {
    root,
    slateMaterial,
    setActiveShot,
    update,
    applySlatePbr,
    dispose,
  };
}
