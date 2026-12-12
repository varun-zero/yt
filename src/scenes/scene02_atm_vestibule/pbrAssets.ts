import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

export interface LoadedPbrSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  aoMap?: THREE.Texture;
}

export type LoadedPbrTextureSet = LoadedPbrSet;

export interface Sc02ExternalPbrAssets {
  envMap: THREE.Texture | null;
  interiorTiles: LoadedPbrSet;
  plasteredWall: LoadedPbrSet;
  dadoGranite: LoadedPbrSet;
  disposeAll: () => void;
}

function configureTexture(
  tex: THREE.Texture,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  maxAniso: number,
): THREE.Texture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAniso);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function loadTex(
  loader: THREE.TextureLoader,
  url: string,
  rx: number,
  ry: number,
  isColor: boolean,
  maxAniso: number,
): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (tex) => resolve(configureTexture(tex, rx, ry, isColor, maxAniso)),
      undefined,
      (err) => reject(err),
    );
  });
}

async function loadPbrSet(
  loader: THREE.TextureLoader,
  urls: { map: string; normalMap: string; roughnessMap: string; aoMap?: string },
  rx: number,
  ry: number,
  maxAniso: number,
): Promise<LoadedPbrSet> {
  const [map, normalMap, roughnessMap, aoMap] = await Promise.all([
    loadTex(loader, urls.map, rx, ry, true, maxAniso),
    loadTex(loader, urls.normalMap, rx, ry, false, maxAniso),
    loadTex(loader, urls.roughnessMap, rx, ry, false, maxAniso),
    urls.aoMap ? loadTex(loader, urls.aoMap, rx, ry, false, maxAniso) : Promise.resolve(undefined),
  ]);
  return { map, normalMap, roughnessMap, aoMap };
}

/**
 * Loads real Poly Haven 2K CC0 photoscanned PBR textures & unclipped 2K night HDRI:
 * - interior_tiles (2K diffuse/normal/roughness) -> scuffed 600x600mm Indian vitrified floor tiles
 * - plastered_wall (2K diffuse/normal/roughness) -> authentic painted Maharashtra booth plaster walls
 * - granite_tile_03 -> lower wall dado tile skirting
 * - modern_buildings_night_2k.hdr (fallback concrete_tunnel_2k.hdr) -> unclipped PMREM specular reflection env
 */
export async function loadSc02ExternalPbrAssets(
  renderer: THREE.WebGLRenderer,
): Promise<Sc02ExternalPbrAssets> {
  const loader = new THREE.TextureLoader();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const [interiorTiles, plasteredWall, dadoGranite] = await Promise.all([
    loadPbrSet(
      loader,
      {
        map: '/assets/pbr/interior_tiles_diff_2k.jpg',
        normalMap: '/assets/pbr/interior_tiles_nor_gl_2k.jpg',
        roughnessMap: '/assets/pbr/interior_tiles_rough_2k.jpg',
      },
      2.0,
      2.0,
      maxAniso,
    ),
    loadPbrSet(
      loader,
      {
        map: '/assets/pbr/plastered_wall_diff_2k.jpg',
        normalMap: '/assets/pbr/plastered_wall_nor_gl_2k.jpg',
        roughnessMap: '/assets/pbr/plastered_wall_rough_2k.jpg',
      },
      2.4,
      1.6,
      maxAniso,
    ),
    loadPbrSet(
      loader,
      {
        map: '/assets/pbr/granite_tile_03_diffuse.jpg',
        normalMap: '/assets/pbr/granite_tile_03_nor_gl.jpg',
        roughnessMap: '/assets/pbr/granite_tile_03_rough.jpg',
        aoMap: '/assets/pbr/granite_tile_03_ao.jpg',
      },
      3.0,
      1.2,
      maxAniso,
    ),
  ]);

  let envMap: THREE.Texture | null = null;
  const hdrLoader = new HDRLoader();
  for (const hdrPath of [
    '/assets/hdri/concrete_tunnel_2k.hdr', // photoreal: enclosed cabin reflects an interior, not an open city
    '/assets/hdri/modern_buildings_night_2k.hdr',
    '/assets/pbr/studio_night.hdr',
  ]) {
    try {
      const hdrTex = await hdrLoader.loadAsync(hdrPath);
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      envMap = pmrem.fromEquirectangular(hdrTex).texture;
      hdrTex.dispose();
      pmrem.dispose();
      break;
    } catch {
      // try next fallback HDRI
    }
  }

  const allTextures: THREE.Texture[] = [
    interiorTiles.map,
    interiorTiles.normalMap,
    interiorTiles.roughnessMap,
    plasteredWall.map,
    plasteredWall.normalMap,
    plasteredWall.roughnessMap,
    dadoGranite.map,
    dadoGranite.normalMap,
    dadoGranite.roughnessMap,
  ];
  if (dadoGranite.aoMap) allTextures.push(dadoGranite.aoMap);
  if (envMap) allTextures.push(envMap);

  return {
    envMap,
    interiorTiles,
    plasteredWall,
    dadoGranite,
    disposeAll: () => {
      allTextures.forEach((t) => t.dispose());
    },
  };
}
