import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

export interface Sc03PbrSet {
  map?: THREE.Texture;
  normalMap?: THREE.Texture;
  roughnessMap?: THREE.Texture;
  metalnessMap?: THREE.Texture;
  aoMap?: THREE.Texture;
}

export interface Sc03ExternalPbrAssets {
  envMap: THREE.Texture | null;
  concreteCeiling?: Sc03PbrSet;
  antiStaticFloor?: Sc03PbrSet;
  industrialMetal?: Sc03PbrSet;
  wallPlaster?: Sc03PbrSet;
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

      const tex = new THREE.Texture(img);
      return configureTex(tex, rx, ry, isColor, maxAniso);
    } catch (err) {
      if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        return undefined;
      }
      // Retry on transient proxy/network hiccups; fall back gracefully after final attempt.
    }
  }

  return undefined;
}

async function loadPbrSet(
  urls: {
    map?: string;
    normalMap?: string;
    roughnessMap?: string;
    metalnessMap?: string;
    aoMap?: string;
  },
  rx: number,
  ry: number,
  maxAniso: number,
  signal?: AbortSignal,
): Promise<Sc03PbrSet | undefined> {
  if (signal?.aborted) return undefined;

  const [map, normalMap, roughnessMap, metalnessMap, aoMap] = await Promise.all([
    urls.map ? loadTexResilient(urls.map, rx, ry, true, maxAniso, signal) : Promise.resolve(undefined),
    urls.normalMap
      ? loadTexResilient(urls.normalMap, rx, ry, false, maxAniso, signal)
      : Promise.resolve(undefined),
    urls.roughnessMap
      ? loadTexResilient(urls.roughnessMap, rx, ry, false, maxAniso, signal)
      : Promise.resolve(undefined),
    urls.metalnessMap
      ? loadTexResilient(urls.metalnessMap, rx, ry, false, maxAniso, signal)
      : Promise.resolve(undefined),
    urls.aoMap
      ? loadTexResilient(urls.aoMap, rx, ry, false, maxAniso, signal)
      : Promise.resolve(undefined),
  ]);

  if (!map && !normalMap && !roughnessMap && !metalnessMap && !aoMap) {
    return undefined;
  }
  return { map, normalMap, roughnessMap, metalnessMap, aoMap };
}

/**
 * Loads real local Poly Haven 2K CC0 textures & HDRI for the 2018 Bank Data Center Cold Aisle.
 * Loads sets sequentially (max 3 concurrent requests) using same-origin fetch + retry so
 * reverse-proxy connection limits or transient hiccups never reject the scene or emit errors.
 */
export async function loadSc03ExternalPbrAssets(
  renderer: THREE.WebGLRenderer,
  signal?: AbortSignal,
): Promise<Sc03ExternalPbrAssets> {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const all: THREE.Texture[] = [];

  const trackSet = (set?: Sc03PbrSet): Sc03PbrSet | undefined => {
    if (!set) return undefined;
    if (set.map) all.push(set.map);
    if (set.normalMap) all.push(set.normalMap);
    if (set.roughnessMap) all.push(set.roughnessMap);
    if (set.metalnessMap) all.push(set.metalnessMap);
    if (set.aoMap) all.push(set.aoMap);
    return set;
  };

  // Load each PBR material set sequentially to avoid blasting 14 multi-MB files at once.
  const industrialMetal = trackSet(
    await loadPbrSet(
      {
        normalMap: '/assets/pbr/metal_plate_02_nor_gl.jpg',
        roughnessMap: '/assets/pbr/metal_plate_02_rough.jpg',
      },
      1.5,
      2.5,
      maxAniso,
      signal,
    ),
  );

  const antiStaticFloor = trackSet(
    await loadPbrSet(
      {
        map: '/assets/pbr/rubber_tiles_diff_2k.jpg',
        normalMap: '/assets/pbr/rubber_tiles_nor_gl_2k.jpg',
        roughnessMap: '/assets/pbr/rubber_tiles_rough_2k.jpg',
      },
      1.0,
      1.0,
      maxAniso,
      signal,
    ),
  );

  const concreteCeiling = trackSet(
    await loadPbrSet(
      {
        map: '/assets/pbr/concrete_floor_painted_diff_2k.jpg',
        normalMap: '/assets/pbr/concrete_floor_painted_nor_gl_2k.jpg',
        roughnessMap: '/assets/pbr/concrete_floor_painted_rough_2k.jpg',
      },
      2.6,
      3.8,
      maxAniso,
      signal,
    ),
  );

  const wallPlaster = trackSet(
    await loadPbrSet(
      {
        map: '/assets/pbr/plastered_wall_diff_2k.jpg',
        normalMap: '/assets/pbr/plastered_wall_nor_gl_2k.jpg',
        roughnessMap: '/assets/pbr/plastered_wall_rough_2k.jpg',
      },
      3.2,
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
      '/assets/hdri/concrete_tunnel_2k.hdr',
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
        all.push(envMap);
        break;
      } catch {
        // try next fallback HDRI
      }
    }
  }

  return {
    envMap,
    concreteCeiling,
    antiStaticFloor,
    industrialMetal,
    wallPlaster,
    disposeAll: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
