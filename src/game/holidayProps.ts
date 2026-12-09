import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * Small loader for the CC0 Kenney Holiday Kit props.
 * The GLBs point at Textures/colormap.png next to them, so the folder
 * public/assets/models/holiday/ keeps that layout.
 */
export type HolidayPropName =
  | 'tree-snow-a'
  | 'tree-snow-b'
  | 'tree-snow-c'
  | 'tree-decorated-snow'
  | 'snowman'
  | 'reindeer'
  | 'present-a-cube'
  | 'present-b-round'
  | 'candy-cane-red'
  | 'rocks-large'
  | 'snow-pile';

export const HOLIDAY_PROP_NAMES: readonly HolidayPropName[] = [
  'tree-snow-a',
  'snowman',
  'present-a-cube',
  'tree-snow-b',
  'reindeer',
  'candy-cane-red',
  'tree-snow-c',
  'present-b-round',
  'tree-decorated-snow',
  'snow-pile',
  'rocks-large',
];

/** Scale per prop, chosen so the low-poly models match the track scenery. */
export const HOLIDAY_PROP_SCALE: Record<HolidayPropName, number> = {
  'tree-snow-a': 2.8,
  'tree-snow-b': 2.75,
  'tree-snow-c': 2.8,
  'tree-decorated-snow': 2.4,
  snowman: 3.2,
  reindeer: 3.0,
  'present-a-cube': 5,
  'present-b-round': 5.5,
  'candy-cane-red': 6,
  'rocks-large': 2,
  'snow-pile': 3,
};

const PROP_BASE_URL = './assets/models/holiday/';
const loader = new GLTFLoader();
const sourceCache = new Map<HolidayPropName, Promise<THREE.Object3D | null>>();

function loadSource(name: HolidayPropName): Promise<THREE.Object3D | null> {
  const cached = sourceCache.get(name);
  if (cached)
    return cached;
  const pending = new Promise<THREE.Object3D | null>((resolve) => {
    loader.load(
      `${PROP_BASE_URL}${name}.glb`,
      (gltf) => {
        gltf.scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.castShadow = false;
            mesh.receiveShadow = true;
          }
        });
        resolve(gltf.scene);
      },
      undefined,
      () => resolve(null),
    );
  });
  sourceCache.set(name, pending);
  return pending;
}

/**
 * Returns a cloned prop that the caller can position, scale and rotate.
 * The clone shares geometry and materials with the cached source.
 * Returns null when the file is missing or fails to load, so the caller
 * can keep the current look. The load never blocks the first render.
 */
export function loadHolidayProp(name: HolidayPropName): Promise<THREE.Object3D | null> {
  return loadSource(name).then((source) => (source ? source.clone(true) : null));
}
