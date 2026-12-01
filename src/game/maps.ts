import type { TrackMapId } from '../shared/types';

export type TrackPropTheme = 'canyon' | 'glacier' | 'city' | 'volcano';

export interface TrackMapConfig {
  id: TrackMapId;
  name: string;
  shortName: string;
  subtitle: string;
  difficulty: 'Circuit' | 'Technical' | 'High Speed' | 'Extreme';
  lengthLabel: string;
  accentHex: string;
  skyHex: number;
  fogHex: number;
  fogDensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  sunHex: number;
  sunIntensity: number;
  rimHex: number;
  rimIntensity: number;
  roadHex: string;
  curbColorA: string;
  curbColorB: string;
  centerLineColor: string;
  wallColor: number;
  wallEmissive: number;
  pylonEmissive: number;
  pillarColor: number;
  groundBaseHex: string;
  groundAccentHex: string;
  groundShadowHex: string;
  rampEmissive: number;
  propTheme: TrackPropTheme;
  waypoints: ReadonlyArray<readonly [number, number, number]>;
}

export const DEFAULT_TRACK_MAP_ID: TrackMapId = 'canyon';

export const TRACK_MAPS: TrackMapConfig[] = [
  {
    id: 'canyon',
    name: 'Helios Gorge GP',
    shortName: 'Helios Gorge',
    subtitle: 'Crimson desert canyon with wide flowing sweepers.',
    difficulty: 'Circuit',
    lengthLabel: '1.15 km',
    accentHex: '#ff3b1f',
    skyHex: 0x131726,
    fogHex: 0x131726,
    fogDensity: 0.0021,
    hemiSkyHex: 0x88b4ff,
    hemiGroundHex: 0x4b261d,
    hemiIntensity: 0.72,
    sunHex: 0xffdfb8,
    sunIntensity: 1.85,
    rimHex: 0x38bdf8,
    rimIntensity: 0.65,
    roadHex: '#1b1f2a',
    curbColorA: '#00e5ff',
    curbColorB: '#ff2e55',
    centerLineColor: 'rgba(255, 198, 64, 0.72)',
    wallColor: 0x162033,
    wallEmissive: 0x0a2540,
    pylonEmissive: 0x00d2ff,
    pillarColor: 0x1e2536,
    groundBaseHex: '#3b2420',
    groundAccentHex: 'rgba(148, 78, 52, 0.24)',
    groundShadowHex: 'rgba(28, 18, 26, 0.28)',
    rampEmissive: 0xff2e55,
    propTheme: 'canyon',
    waypoints: [
      [0, 0.6, 140],
      [0, 0.6, 15],
      [24, 1.8, -108],
      [118, 5.2, -186],
      [236, 7.6, -158],
      [286, 3.8, -42],
      [230, 1.8, 66],
      [172, 3.4, 148],
      [212, 8.2, 246],
      [135, 5.0, 326],
      [8, 1.6, 320],
      [-88, 1.4, 260],
      [-68, 1.0, 186],
    ],
  },
  {
    id: 'glacier',
    name: 'Glacier Alpine Pass',
    shortName: 'Glacier Pass',
    subtitle: 'Frozen mountain switchbacks and aurora ice spires.',
    difficulty: 'Technical',
    lengthLabel: '1.28 km',
    accentHex: '#38bdf8',
    skyHex: 0x0b1929,
    fogHex: 0x0d2136,
    fogDensity: 0.0022,
    hemiSkyHex: 0xbfe8ff,
    hemiGroundHex: 0x1f3a52,
    hemiIntensity: 0.85,
    sunHex: 0xe6f4ff,
    sunIntensity: 1.75,
    rimHex: 0x2dd4bf,
    rimIntensity: 0.85,
    roadHex: '#182436',
    curbColorA: '#38bdf8',
    curbColorB: '#e2e8f0',
    centerLineColor: 'rgba(125, 211, 252, 0.78)',
    wallColor: 0x1e354d,
    wallEmissive: 0x0c4a6e,
    pylonEmissive: 0x2dd4bf,
    pillarColor: 0x26435e,
    groundBaseHex: '#1d3247',
    groundAccentHex: 'rgba(186, 230, 253, 0.25)',
    groundShadowHex: 'rgba(12, 24, 42, 0.34)',
    rampEmissive: 0x38bdf8,
    propTheme: 'glacier',
    waypoints: [
      [0, 0.8, 130],
      [0, 1.2, -10],
      [62, 5.4, -135],
      [175, 11.5, -172],
      [272, 13.0, -95],
      [255, 6.2, 14],
      [154, 4.0, 48],
      [196, 8.6, 152],
      [268, 10.5, 254],
      [164, 5.5, 342],
      [24, 2.2, 318],
      [-76, 3.0, 242],
      [-58, 1.4, 178],
    ],
  },
  {
    id: 'cybercity',
    name: 'Orbital Neon City',
    shortName: 'Neon City',
    subtitle: 'Midnight skyline expressway framed by towering holo-skyscrapers.',
    difficulty: 'High Speed',
    lengthLabel: '1.34 km',
    accentHex: '#c084fc',
    skyHex: 0x090817,
    fogHex: 0x0d0b22,
    fogDensity: 0.002,
    hemiSkyHex: 0xa855f7,
    hemiGroundHex: 0x12182b,
    hemiIntensity: 0.78,
    sunHex: 0xe9d5ff,
    sunIntensity: 1.55,
    rimHex: 0x00f0ff,
    rimIntensity: 0.95,
    roadHex: '#111522',
    curbColorA: '#e879f9',
    curbColorB: '#00f0ff',
    centerLineColor: 'rgba(232, 121, 249, 0.82)',
    wallColor: 0x181533,
    wallEmissive: 0x4c1d95,
    pylonEmissive: 0xe879f9,
    pillarColor: 0x1b2038,
    groundBaseHex: '#101423',
    groundAccentHex: 'rgba(139, 92, 246, 0.2)',
    groundShadowHex: 'rgba(6, 8, 18, 0.35)',
    rampEmissive: 0xe879f9,
    propTheme: 'city',
    waypoints: [
      [0, 0.7, 145],
      [0, 0.7, -25],
      [18, 2.5, -165],
      [142, 6.0, -210],
      [278, 6.2, -168],
      [304, 3.4, -30],
      [274, 4.8, 118],
      [226, 9.2, 232],
      [118, 7.6, 312],
      [28, 3.2, 256],
      [-52, 2.4, 294],
      [-94, 1.8, 212],
      [-46, 1.0, 178],
    ],
  },
  {
    id: 'caldera',
    name: 'Solar Caldera',
    shortName: 'Solar Caldera',
    subtitle: 'Volcanic obsidian rim with steep drops and magma chasms.',
    difficulty: 'Extreme',
    lengthLabel: '1.22 km',
    accentHex: '#f59e0b',
    skyHex: 0x1c0d0c,
    fogHex: 0x220f0d,
    fogDensity: 0.0022,
    hemiSkyHex: 0xffa96b,
    hemiGroundHex: 0x3b120e,
    hemiIntensity: 0.78,
    sunHex: 0xffc68a,
    sunIntensity: 1.95,
    rimHex: 0xff5a1f,
    rimIntensity: 0.9,
    roadHex: '#181417',
    curbColorA: '#f59e0b',
    curbColorB: '#ef4444',
    centerLineColor: 'rgba(251, 146, 60, 0.8)',
    wallColor: 0x27191a,
    wallEmissive: 0x7c2d12,
    pylonEmissive: 0xf97316,
    pillarColor: 0x2a1c1a,
    groundBaseHex: '#231312',
    groundAccentHex: 'rgba(249, 115, 22, 0.25)',
    groundShadowHex: 'rgba(15, 7, 7, 0.35)',
    rampEmissive: 0xf97316,
    propTheme: 'volcano',
    waypoints: [
      [0, 1.0, 138],
      [4, 1.2, 10],
      [56, 4.4, -112],
      [158, 9.8, -162],
      [252, 12.2, -104],
      [278, 7.2, 28],
      [204, 3.0, 118],
      [254, 6.4, 218],
      [182, 9.4, 314],
      [62, 4.0, 326],
      [-58, 2.8, 268],
      [-92, 2.0, 176],
      [-40, 1.2, 162],
    ],
  },
];

export const VALID_TRACK_MAP_IDS: ReadonlySet<string> = new Set<TrackMapId>(
  TRACK_MAPS.map((m) => m.id),
);

export function getTrackMapConfig(mapId?: string | null): TrackMapConfig {
  if (mapId) {
    const found = TRACK_MAPS.find((m) => m.id === mapId);
    if (found) return found;
  }
  return TRACK_MAPS[0];
}
