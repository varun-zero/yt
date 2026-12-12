import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

export interface Sc04PbrSet {
  map?: THREE.Texture;
  normalMap?: THREE.Texture;
  roughnessMap?: THREE.Texture;
}

export interface Sc04ExternalPbrAssets {
  envMap: THREE.Texture | null;
  darkWoodDesk?: Sc04PbrSet;
  officeFloor?: Sc04PbrSet;
  plasteredWall?: Sc04PbrSet;
  deskMatFabric?: Sc04PbrSet;
  brushedMetal?: Sc04PbrSet;
  disposeAll: () => void;
}

function configureTex(
  tex: THREE.Texture,
  rx: number,
  ry: number,
  isColor: boolean,
  maxAniso: number,
): THREE.Texture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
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
): Promise<THREE.Texture | undefined> {
  const retryDelays = [0, 250, 650];

  for (let attempt = 0; attempt < retryDelays.length; attempt++) {
    if (signal?.aborted) return undefined;
    if (retryDelays[attempt] > 0) {
      try {
        await sleep(retryDelays[attempt], signal);
      } catch {
        return undefined;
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
      if (signal?.aborted) return undefined;

      const img = await decodeBlobToImage(blob);
      if (signal?.aborted) return undefined;

      return configureTex(new THREE.Texture(img), rx, ry, isColor, maxAniso);
    } catch (err) {
      if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        return undefined;
      }
    }
  }

  return undefined;
}

async function loadPbrSet(
  urls: { map?: string; normalMap?: string; roughnessMap?: string },
  rx: number,
  ry: number,
  maxAniso: number,
  signal?: AbortSignal,
): Promise<Sc04PbrSet | undefined> {
  if (signal?.aborted) return undefined;
  const [map, normalMap, roughnessMap] = await Promise.all([
    urls.map ? loadTexResilient(urls.map, rx, ry, true, maxAniso, signal) : Promise.resolve(undefined),
    urls.normalMap
      ? loadTexResilient(urls.normalMap, rx, ry, false, maxAniso, signal)
      : Promise.resolve(undefined),
    urls.roughnessMap
      ? loadTexResilient(urls.roughnessMap, rx, ry, false, maxAniso, signal)
      : Promise.resolve(undefined),
  ]);
  if (!map && !normalMap && !roughnessMap) return undefined;
  return { map, normalMap, roughnessMap };
}

/**
 * Loads local Poly Haven 2K CC0 PBR textures & HDRI sequentially per material set
 * with same-origin credentials, retries, and AbortSignal support.
 */
export async function loadSc04ExternalPbrAssets(
  renderer: THREE.WebGLRenderer,
  signal?: AbortSignal,
): Promise<Sc04ExternalPbrAssets> {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const all: THREE.Texture[] = [];

  const trackSet = (set?: Sc04PbrSet): Sc04PbrSet | undefined => {
    if (!set) return undefined;
    if (set.map) all.push(set.map);
    if (set.normalMap) all.push(set.normalMap);
    if (set.roughnessMap) all.push(set.roughnessMap);
    return set;
  };

  const darkWoodDesk = trackSet(
    await loadPbrSet(
      {
        map: '/assets/pbr/dark_wood_diff_2k.jpg',
        normalMap: '/assets/pbr/dark_wood_nor_gl_2k.jpg',
        roughnessMap: '/assets/pbr/dark_wood_rough_2k.jpg',
      },
      1.8,
      1.1,
      maxAniso,
      signal,
    ),
  );

  const deskMatFabric = trackSet(
    await loadPbrSet(
      {
        normalMap: '/assets/pbr/rough_linen_nor_gl.jpg',
        roughnessMap: '/assets/pbr/rough_linen_rough.jpg',
      },
      4.5,
      2.2,
      maxAniso,
      signal,
    ),
  );

  const brushedMetal = trackSet(
    await loadPbrSet(
      {
        normalMap: '/assets/pbr/metal_plate_02_nor_gl.jpg',
        roughnessMap: '/assets/pbr/metal_plate_02_rough.jpg',
      },
      1.6,
      1.6,
      maxAniso,
      signal,
    ),
  );

  const officeFloor = trackSet(
    await loadPbrSet(
      {
        map: '/assets/pbr/interior_tiles_diff_2k.jpg',
        normalMap: '/assets/pbr/interior_tiles_nor_gl_2k.jpg',
        roughnessMap: '/assets/pbr/interior_tiles_rough_2k.jpg',
      },
      2.8,
      2.6,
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
      2.6,
      1.8,
      maxAniso,
      signal,
    ),
  );

  let envMap: THREE.Texture | null = null;
  if (!signal?.aborted) {
    const hdrLoader = new HDRLoader();
    hdrLoader.setWithCredentials(true);
    for (const hdrPath of [
      '/assets/hdri/modern_buildings_night_2k.hdr',
      '/assets/hdri/concrete_tunnel_2k.hdr',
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
        all.push(envMap);
        break;
      } catch {
        // try next fallback HDRI
      }
    }
  }

  return {
    envMap,
    darkWoodDesk,
    officeFloor,
    plasteredWall,
    deskMatFabric,
    brushedMetal,
    disposeAll: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
