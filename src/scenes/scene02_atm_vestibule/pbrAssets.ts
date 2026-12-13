import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

export interface LoadedPbrSet {
  map: THREE.Texture | null;
  normalMap: THREE.Texture | null;
  roughnessMap: THREE.Texture | null;
  aoMap?: THREE.Texture | null;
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
  tex.flipY = true;
  tex.needsUpdate = true;
  return tex;
}

function decodeBlobToImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Image decode failed'));
    };
    img.src = objectUrl;
  });
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function loadTexResilient(
  url: string,
  rx: number,
  ry: number,
  isColor: boolean,
  maxAniso: number,
  signal?: AbortSignal,
): Promise<THREE.Texture | null> {
  const retryDelays = [0, 250, 650];

  for (let attempt = 0; attempt < retryDelays.length; attempt++) {
    if (signal?.aborted) return null;
    if (retryDelays[attempt] > 0) {
      try {
        await sleep(retryDelays[attempt], signal);
      } catch {
        return null;
      }
    }

    try {
      const response = await fetch(url, {
        credentials: 'same-origin',
        cache: 'force-cache',
        signal,
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} for ${url}`);
      }
      const blob = await response.blob();
      if (signal?.aborted) return null;

      const img = await decodeBlobToImage(blob);
      if (signal?.aborted) return null;

      const tex = new THREE.Texture(img);
      return configureTexture(tex, rx, ry, isColor, maxAniso);
    } catch (err) {
      if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        return null;
      }
    }
  }

  return null;
}

async function loadPbrSet(
  urls: { map?: string; normalMap?: string; roughnessMap?: string; aoMap?: string },
  rx: number,
  ry: number,
  maxAniso: number,
  signal?: AbortSignal,
): Promise<LoadedPbrSet> {
  if (signal?.aborted) return { map: null, normalMap: null, roughnessMap: null, aoMap: null };

  const [map, normalMap, roughnessMap, aoMap] = await Promise.all([
    urls.map ? loadTexResilient(urls.map, rx, ry, true, maxAniso, signal) : Promise.resolve(null),
    urls.normalMap
      ? loadTexResilient(urls.normalMap, rx, ry, false, maxAniso, signal)
      : Promise.resolve(null),
    urls.roughnessMap
      ? loadTexResilient(urls.roughnessMap, rx, ry, false, maxAniso, signal)
      : Promise.resolve(null),
    urls.aoMap ? loadTexResilient(urls.aoMap, rx, ry, false, maxAniso, signal) : Promise.resolve(null),
  ]);

  return { map, normalMap, roughnessMap, aoMap };
}

/**
 * Loads real Poly Haven 2K CC0 photoscanned PBR textures & unclipped 2K night HDRI:
 * - interior_tiles (2K diffuse/normal/roughness) -> scuffed 600x600mm Indian vitrified floor tiles
 * - plastered_wall (2K diffuse/normal/roughness) -> authentic painted Maharashtra booth plaster walls
 * - granite_tile_03 -> lower wall dado tile skirting
 * - concrete_tunnel_2k.hdr (fallback modern_buildings_night_2k.hdr / studio_night.hdr) -> enclosed cabin PMREM env
 */
export async function loadSc02ExternalPbrAssets(
  renderer: THREE.WebGLRenderer,
  signal?: AbortSignal,
): Promise<Sc02ExternalPbrAssets> {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const allTextures: THREE.Texture[] = [];

  const trackSet = (set: LoadedPbrSet): LoadedPbrSet => {
    if (set.map) allTextures.push(set.map);
    if (set.normalMap) allTextures.push(set.normalMap);
    if (set.roughnessMap) allTextures.push(set.roughnessMap);
    if (set.aoMap) allTextures.push(set.aoMap);
    return set;
  };

  const interiorTiles = trackSet(
    await loadPbrSet(
      {
        map: '/assets/pbr/interior_tiles_diff_2k.jpg',
        normalMap: '/assets/pbr/interior_tiles_nor_gl_2k.jpg',
        roughnessMap: '/assets/pbr/interior_tiles_rough_2k.jpg',
      },
      2.0,
      2.0,
      maxAniso,
      signal,
    ),
  );

  const plasteredWall = trackSet(
    await loadPbrSet(
      {
        map: '/assets/pbr/plastered_wall_diff_2k.jpg',
        normalMap: '/assets/pbr/plastered_wall_nor_gl_2k.jpg',
        roughnessMap: '/assets/pbr/plastered_wall_rough_2k.jpg',
      },
      2.4,
      1.6,
      maxAniso,
      signal,
    ),
  );

  const dadoGranite = trackSet(
    await loadPbrSet(
      {
        map: '/assets/pbr/granite_tile_03_diffuse.jpg',
        normalMap: '/assets/pbr/granite_tile_03_nor_gl.jpg',
        roughnessMap: '/assets/pbr/granite_tile_03_rough.jpg',
        aoMap: '/assets/pbr/granite_tile_03_ao.jpg',
      },
      3.0,
      1.2,
      maxAniso,
      signal,
    ),
  );

  let envMap: THREE.Texture | null = null;
  if (!signal?.aborted) {
    const hdrLoader = new HDRLoader();
    hdrLoader.setWithCredentials(true);
    for (const hdrPath of [
      '/assets/hdri/concrete_tunnel_2k.hdr', // photoreal: enclosed cabin reflects an interior, not an open city
      '/assets/hdri/modern_buildings_night_2k.hdr',
      '/assets/pbr/studio_night.hdr',
    ]) {
      if (signal?.aborted) break;
      try {
        const hdrTex = await hdrLoader.loadAsync(hdrPath);
        if (signal?.aborted) {
          hdrTex.dispose();
          break;
        }
        const pmrem = new THREE.PMREMGenerator(renderer);
        pmrem.compileEquirectangularShader();
        envMap = pmrem.fromEquirectangular(hdrTex).texture;
        hdrTex.dispose();
        pmrem.dispose();
        allTextures.push(envMap);
        break;
      } catch {
        // try next fallback HDRI
      }
    }
  }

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
