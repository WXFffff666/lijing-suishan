import type { FeaturedTerrain, LandmarkKind, SeasonId, SpecialSeedProfile, Terrain } from './types';

export interface TerrainMeta {
  id: Terrain;
  name: string;
  shortName: string;
  poetry: string;
  swatch: string;
}

export const TERRAIN_META: Record<Terrain, TerrainMeta> = {
  meadow: {
    id: 'meadow',
    name: '云汀素野',
    shortName: '素野',
    poetry: '计白当黑，清风徐来',
    swatch: '#c8cfba',
  },
  peak: {
    id: 'peak',
    name: '漓江青峰',
    shortName: '青峰',
    poetry: '千峰环野立，一水抱城流',
    swatch: '#2e6459',
  },
  river: {
    id: 'river',
    name: '碧波漓水',
    shortName: '漓水',
    poetry: '江作青罗带，山如碧玉簪',
    swatch: '#3a7d8c',
  },
  bamboo: {
    id: 'bamboo',
    name: '烟雨翠竹',
    shortName: '翠竹',
    poetry: '修竹生微雨，清阴满石阶',
    swatch: '#4a7c59',
  },
  village: {
    id: 'village',
    name: '青瓦村舍',
    shortName: '村舍',
    poetry: '白墙浮远岫，灯火入炊烟',
    swatch: '#b8563c',
  },
  terrace: {
    id: 'terrace',
    name: '龙脊梯田',
    shortName: '梯田',
    poetry: '云梯千级稻，风过起金波',
    swatch: '#c49442',
  },
};

export const FEATURED_TERRAINS: readonly FeaturedTerrain[] = [
  'peak',
  'river',
  'bamboo',
  'village',
  'terrace',
] as const;

export interface SeasonMeta {
  id: SeasonId;
  name: string;
  subtitle: string;
  paperBg: string;
  paperShade: string;
  paperGrain: string;
  inkPrimary: string;
  inkMuted: string;
  accent: string;
  gridStroke: string;
  validFill: string;
  validStroke: string;
  isDark: boolean;
  palette: Record<Terrain, { base: string; deep: string; highlight: string; detail: string }>;
}

export const SEASON_META: Record<SeasonId, SeasonMeta> = {
  spring: {
    id: 'spring',
    name: '春烟青绿',
    subtitle: '石青石绿，宣纸初润',
    paperBg: '#f3ede0',
    paperShade: '#e5dcc8',
    paperGrain: 'rgba(116, 98, 70, 0.045)',
    inkPrimary: '#242b28',
    inkMuted: '#636c66',
    accent: '#b83b2c',
    gridStroke: 'rgba(62, 82, 74, 0.14)',
    validFill: 'rgba(46, 100, 89, 0.075)',
    validStroke: 'rgba(46, 100, 89, 0.34)',
    isDark: false,
    palette: {
      meadow: { base: '#e9e4d3', deep: '#d5cfb8', highlight: '#f5f1e4', detail: '#a5b092' },
      peak: { base: '#346b5f', deep: '#1e423b', highlight: '#71a896', detail: '#d6e3d8' },
      river: { base: '#4a8e9c', deep: '#2b6170', highlight: '#a4d4db', detail: '#e2f2f3' },
      bamboo: { base: '#578b63', deep: '#2e573b', highlight: '#92be96', detail: '#1f3f2b' },
      village: { base: '#dfd4be', deep: '#b85038', highlight: '#f7f2e8', detail: '#40484b' },
      terrace: { base: '#d6b365', deep: '#9c7830', highlight: '#efe0a8', detail: '#7a6331' },
    },
  },
  summer: {
    id: 'summer',
    name: '夏漓翠碧',
    subtitle: '碧水连山，浓荫清暑',
    paperBg: '#eef1e8',
    paperShade: '#dce3d4',
    paperGrain: 'rgba(54, 82, 68, 0.04)',
    inkPrimary: '#1d2b27',
    inkMuted: '#536862',
    accent: '#be402f',
    gridStroke: 'rgba(42, 88, 76, 0.14)',
    validFill: 'rgba(34, 110, 96, 0.08)',
    validStroke: 'rgba(34, 110, 96, 0.36)',
    isDark: false,
    palette: {
      meadow: { base: '#e0e7d6', deep: '#c5d3b8', highlight: '#eff4e8', detail: '#82a37a' },
      peak: { base: '#24665c', deep: '#133d38', highlight: '#5ca394', detail: '#cde5dc' },
      river: { base: '#2d8499', deep: '#1a5469', highlight: '#8bd2de', detail: '#dcf5f8' },
      bamboo: { base: '#3d7d52', deep: '#1e4a2e', highlight: '#7ab889', detail: '#163822' },
      village: { base: '#e2d9c5', deep: '#b64b35', highlight: '#f8f5ee', detail: '#344147' },
      terrace: { base: '#8eb15d', deep: '#5c7c35', highlight: '#c4dc8d', detail: '#4a622a' },
    },
  },
  autumn: {
    id: 'autumn',
    name: '秋稻金赭',
    subtitle: '龙脊丰岁，层林尽染',
    paperBg: '#f4ebdc',
    paperShade: '#e4d3ba',
    paperGrain: 'rgba(130, 88, 46, 0.05)',
    inkPrimary: '#2e241d',
    inkMuted: '#756254',
    accent: '#b63925',
    gridStroke: 'rgba(115, 76, 44, 0.15)',
    validFill: 'rgba(176, 98, 42, 0.08)',
    validStroke: 'rgba(176, 98, 42, 0.36)',
    isDark: false,
    palette: {
      meadow: { base: '#ebe0cc', deep: '#d6c3a4', highlight: '#f7f0e2', detail: '#b6986d' },
      peak: { base: '#5a6354', deep: '#373e34', highlight: '#9c8f73', detail: '#e6d8be' },
      river: { base: '#497a87', deep: '#2c505c', highlight: '#9cc2ca', detail: '#e2eef0' },
      bamboo: { base: '#8a7a42', deep: '#594b22', highlight: '#c4ab63', detail: '#473a1b' },
      village: { base: '#e5d5bc', deep: '#b5452e', highlight: '#faf3e6', detail: '#463834' },
      terrace: { base: '#d99b3c', deep: '#9c5f19', highlight: '#f3cf7b', detail: '#7a4913' },
    },
  },
  winter: {
    id: 'winter',
    name: '冬雪素墨',
    subtitle: '寒江独钓，水墨清雅',
    paperBg: '#edf0f2',
    paperShade: '#dce2e7',
    paperGrain: 'rgba(50, 65, 78, 0.045)',
    inkPrimary: '#1e252b',
    inkMuted: '#5b6772',
    accent: '#b5352a',
    gridStroke: 'rgba(54, 72, 88, 0.14)',
    validFill: 'rgba(60, 88, 108, 0.075)',
    validStroke: 'rgba(60, 88, 108, 0.34)',
    isDark: false,
    palette: {
      meadow: { base: '#e7ecef', deep: '#cfd8df', highlight: '#f6f9fb', detail: '#9baab5' },
      peak: { base: '#586875', deep: '#2f3b45', highlight: '#d9e3ea', detail: '#f7fafc' },
      river: { base: '#5e8396', deep: '#355466', highlight: '#b4d0dc', detail: '#eaf4f8' },
      bamboo: { base: '#5a736e', deep: '#334844', highlight: '#a5bab4', detail: '#243633' },
      village: { base: '#e6e8ea', deep: '#a33d31', highlight: '#ffffff', detail: '#3a4650' },
      terrace: { base: '#c5bfb2', deep: '#8c8678', highlight: '#ebe7de', detail: '#6e685c' },
    },
  },
  lantern: {
    id: 'lantern',
    name: '元夜灯火',
    subtitle: '2027 新岁，万家星河',
    paperBg: '#131b26',
    paperShade: '#0b1119',
    paperGrain: 'rgba(235, 212, 162, 0.03)',
    inkPrimary: '#f2e8d4',
    inkMuted: '#9ea9b5',
    accent: '#e35d42',
    gridStroke: 'rgba(232, 206, 152, 0.12)',
    validFill: 'rgba(232, 184, 98, 0.085)',
    validStroke: 'rgba(232, 184, 98, 0.42)',
    isDark: true,
    palette: {
      meadow: { base: '#1c2734', deep: '#141d27', highlight: '#273545', detail: '#3b4e60' },
      peak: { base: '#21454a', deep: '#12272c', highlight: '#4b7e80', detail: '#9ec4be' },
      river: { base: '#1f4e68', deep: '#102d40', highlight: '#5293b0', detail: '#d4b472' },
      bamboo: { base: '#22473c', deep: '#122b24', highlight: '#467d6a', detail: '#10261f' },
      village: { base: '#28313f', deep: '#d6553b', highlight: '#ffdf9a', detail: '#f5be5b' },
      terrace: { base: '#6e5730', deep: '#45351b', highlight: '#c99f54', detail: '#f2cc7c' },
    },
  },
};

export const SEASON_ORDER: readonly SeasonId[] = [
  'spring',
  'summer',
  'autumn',
  'winter',
  'lantern',
] as const;

export const LANDMARK_RULES: Record<
  FeaturedTerrain,
  { threshold: number; kind: LandmarkKind; title: string; subtitle: string }
> = {
  peak: {
    threshold: 5,
    kind: 'elephant_peak',
    title: '象鼻奇峰',
    subtitle: '水月洞天，孤峰凌江',
  },
  river: {
    threshold: 5,
    kind: 'bamboo_raft',
    title: '漓江渔火',
    subtitle: '一叶竹筏，半江星灯',
  },
  bamboo: {
    threshold: 5,
    kind: 'mist_pavilion',
    title: '烟雨竹亭',
    subtitle: '松风听雨，幽篁独坐',
  },
  village: {
    threshold: 4,
    kind: 'lantern_arch',
    title: '岁华牌坊',
    subtitle: '青瓦飞檐，红灯照岁',
  },
  terrace: {
    threshold: 5,
    kind: 'longji_terrace',
    title: '龙脊观台',
    subtitle: '云梯万顷，丰年入画',
  },
};

export const TILE_EPITHETS: Record<Terrain, readonly string[]> = {
  meadow: ['清风汀洲', '留白浅坡', '云影草岸', '疏林野径'],
  peak: ['独秀青峰', '叠彩重峦', '碧玉孤嶂', '烟岚远岫'],
  river: ['漓水清湾', '青罗碧流', '澄潭映月', '轻舟曲水'],
  bamboo: ['幽篁翠影', '疏竹含露', '清溪修竹', '风动竹海'],
  village: ['青瓦数椽', '白墙炊烟', '临水人家', '巷口灯笼'],
  terrace: ['龙脊曲田', '金波千阶', '云间禾垄', '春水梯坡'],
};

/**
 * Curated Easter-egg seeds tailored as a 2027 New Year surprise for XFffff.
 */
const SPECIAL_SEED_MAP: Record<string, SpecialSeedProfile> = {
  '2027-01-01': {
    code: '2027-01-01',
    title: '元旦启岁局',
    inscription: '二〇二七元旦 · 岁启新卷，万山青绿',
    defaultSeason: 'spring',
    isNewYearSpecial: true,
  },
  '2027': {
    code: '2027',
    title: '新岁长卷',
    inscription: '愿二〇二七，山川清朗，所念皆有回响',
    defaultSeason: 'lantern',
    isNewYearSpecial: true,
  },
  GUILIN: {
    code: 'GUILIN',
    title: '桂林山水甲天下',
    inscription: '千峰环野立，一水抱城流',
    defaultSeason: 'spring',
    terrainBoost: { peak: 1.45, river: 1.4 },
  },
  SHANSHAN: {
    code: 'SHANSHAN',
    title: '山山 · 全是山山',
    inscription: '远山连近岫，青绿入耳来',
    defaultSeason: 'spring',
    terrainBoost: { peak: 1.9, bamboo: 1.25 },
  },
  XFFFFF: {
    code: 'XFFFFF',
    title: '致 XFffff 的新年画卷',
    inscription: '从星域到万象，愿今年也有一卷安静的好山水',
    defaultSeason: 'spring',
    terrainBoost: { peak: 1.3, river: 1.3, village: 1.2 },
    isNewYearSpecial: true,
  },
};

export function resolveSpecialSeed(seed: string): SpecialSeedProfile | null {
  const normalized = seed.trim().toUpperCase();
  return SPECIAL_SEED_MAP[normalized] ?? null;
}

export function getTodaySeedString(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function generateRandomSeedString(): string {
  // Deterministic-looking memorable human seed derived from current timestamp.
  const words = ['LIJIANG', 'QINGFENG', 'LONGJI', 'SUISHAN', 'YANZHU', 'YUNSHUI', 'QINGWA', 'MOYU'];
  const t = Date.now();
  const word = words[t % words.length]!;
  const num = String((t % 8999) + 1000);
  return `${word}-${num}`;
}
