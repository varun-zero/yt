import * as THREE from 'three';

/**
 * Shared loader for the local 2K CC0 Poly Haven PBR maps in /public/assets/pbr/.
 * Each returned texture is registered with the caller's track() helper for clean disposal.
 */
export interface PbrTriple {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

const loader = new THREE.TextureLoader();

export function loadLocalTex(
  url: string,
  srgb: boolean,
  rx: number,
  ry: number,
  aniso = 8,
): THREE.Texture {
  const tex = loader.load(url);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = Math.min(8, aniso);
  return tex;
}

export function loadPbrSet(
  baseName:
    | 'dark_wood'
    | 'plastered_wall'
    | 'interior_tiles'
    | 'concrete_floor_painted'
    | 'rubber_tiles'
    | 'asphalt_02',
  rx: number,
  ry: number,
  aniso: number,
  track: <T extends { dispose: () => void }>(x: T) => T,
): PbrTriple {
  const map = track(loadLocalTex(`/assets/pbr/${baseName}_diff_2k.jpg`, true, rx, ry, aniso));
  const normalMap = track(loadLocalTex(`/assets/pbr/${baseName}_nor_gl_2k.jpg`, false, rx, ry, aniso));
  const roughnessMap = track(loadLocalTex(`/assets/pbr/${baseName}_rough_2k.jpg`, false, rx, ry, aniso));
  return { map, normalMap, roughnessMap };
}

export function loadPbrLegacySet(
  baseName: 'granite_tile_03' | 'metal_plate_02' | 'rough_linen' | 'fabric_leather_02' | 'denim_fabric_04',
  rx: number,
  ry: number,
  aniso: number,
  track: <T extends { dispose: () => void }>(x: T) => T,
): PbrTriple {
  const map = track(loadLocalTex(`/assets/pbr/${baseName}_diffuse.jpg`, true, rx, ry, aniso));
  const normalMap = track(loadLocalTex(`/assets/pbr/${baseName}_nor_gl.jpg`, false, rx, ry, aniso));
  const roughnessMap = track(loadLocalTex(`/assets/pbr/${baseName}_rough.jpg`, false, rx, ry, aniso));
  return { map, normalMap, roughnessMap };
}
