import type { RngState } from './rng';

/** Six landscape terrains: 1 serene blank meadow + 5 iconic Guilin/Eastern terrains. */
export type Terrain = 'meadow' | 'peak' | 'river' | 'bamboo' | 'village' | 'terrace';

export type FeaturedTerrain = Exclude<Terrain, 'meadow'>;

/** 6 edges clockwise starting from NE (0:NE, 1:E, 2:SE, 3:SW, 4:W, 5:NW). */
export type HexEdges = readonly [Terrain, Terrain, Terrain, Terrain, Terrain, Terrain];

export interface AxialCoord {
  q: number;
  r: number;
}

export type GameMode = 'classic' | 'daily' | 'zen';

export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter' | 'lantern';

export type QuestKind = 'at_least' | 'exact';

export type QuestStatus = 'active' | 'completed' | 'failed';

export interface TileQuest {
  id: string;
  terrain: FeaturedTerrain;
  kind: QuestKind;
  target: number;
  rewardTiles: number;
  rewardScore: number;
  status: QuestStatus;
  completedAtTurn?: number;
}

export interface TileDraft {
  id: number;
  edges: HexEdges;
  center: Terrain;
  /** Deterministic visual seed for painting trees, peaks, ripples, roofs. */
  artSeed: number;
  /** Optional quest carried by this tile upon placement. */
  quest?: Omit<TileQuest, 'status' | 'completedAtTurn'>;
  /** Special flavor tag for milestone or New Year tiles. */
  epithet: string;
  /** True if river passes across non-adjacent sides. */
  riverThrough?: boolean;
}

export interface PlacedTile {
  id: number;
  q: number;
  r: number;
  edges: HexEdges;
  center: Terrain;
  rotation: number; // 0..5
  artSeed: number;
  placedAtTurn: number;
  quest?: TileQuest;
  epithet: string;
  riverThrough?: boolean;
  /** True once this tile has achieved a 6-sided perfect surround. */
  perfected: boolean;
}

export type EdgeMatchKind = 'featured_match' | 'meadow_match' | 'soft_border' | 'mismatch';

export interface EdgeEval {
  dir: number;
  neighborKey: string;
  myTerrain: Terrain;
  neighborTerrain: Terrain;
  kind: EdgeMatchKind;
  score: number;
}

export interface QuestDelta {
  questId: string;
  tileKey: string;
  terrain: FeaturedTerrain;
  kind: QuestKind;
  target: number;
  beforeCount: number;
  afterCount: number;
  afterOpenEdges: number;
  outcome: 'progress' | 'complete' | 'fail' | 'unchanged';
  rewardTiles: number;
  rewardScore: number;
}

export interface PlacementPreview {
  coord: AxialCoord;
  rotation: number;
  valid: boolean;
  edges: HexEdges;
  edgeEvals: EdgeEval[];
  matchedCount: number;
  mismatchedCount: number;
  adjacentCount: number;
  edgeScore: number;
  harmonyBonus: number; // 3-5 adjacent sides, all matching (no mismatch)
  selfPerfect: boolean; // 6 adjacent sides, 0 mismatch
  neighborPerfectKeys: string[]; // Existing neighbors that become 6-sided perfect
  perfectCount: number; // selfPerfect + neighborPerfectKeys.length
  perfectScore: number;
  perfectRewardTiles: number;
  questDeltas: QuestDelta[];
  completedQuests: QuestDelta[];
  totalScoreGain: number;
  totalTileReward: number;
}

export interface TerrainCluster {
  id: string;
  terrain: FeaturedTerrain;
  tileKeys: string[];
  size: number;
  openEdges: number;
  anchorKey: string;
}

export type LandmarkKind =
  | 'elephant_peak'
  | 'bamboo_raft'
  | 'mist_pavilion'
  | 'lantern_arch'
  | 'longji_terrace';

export interface Landmark {
  id: string;
  kind: LandmarkKind;
  terrain: FeaturedTerrain;
  tileKey: string;
  q: number;
  r: number;
  clusterSize: number;
  title: string;
  subtitle: string;
}

export interface DerivedStats {
  tileCount: number;
  perfectCount: number;
  activeQuestCount: number;
  completedQuestCount: number;
  failedQuestCount: number;
  clusters: TerrainCluster[];
  largestByTerrain: Record<FeaturedTerrain, number>;
  tileCountByTerrain: Record<FeaturedTerrain, number>;
  landmarks: Landmark[];
  bounds: {
    minQ: number;
    maxQ: number;
    minR: number;
    maxR: number;
  };
}

export interface SpecialSeedProfile {
  code: string;
  title: string;
  inscription: string;
  defaultSeason: SeasonId;
  terrainBoost?: Partial<Record<FeaturedTerrain, number>>;
  isNewYearSpecial?: boolean;
}

export interface MoveFeedback {
  turn: number;
  coord: AxialCoord;
  scoreGain: number;
  tileReward: number;
  matchedCount: number;
  perfectKeys: string[];
  completedQuests: Array<{
    tileKey: string;
    terrain: FeaturedTerrain;
    target: number;
    rewardTiles: number;
  }>;
  harmonyTriggered: boolean;
  newLandmarks: Landmark[];
}

export interface UndoSnapshot {
  board: Record<string, PlacedTile>;
  score: number;
  turn: number;
  remainingTiles: number;
  queue: TileDraft[];
  nextTileId: number;
  rngState: RngState;
  gameOver: boolean;
}

export interface GameState {
  version: number;
  seed: string;
  mode: GameMode;
  season: SeasonId;
  board: Record<string, PlacedTile>;
  score: number;
  turn: number;
  /** Remaining tiles including current hand tile (Infinity in zen mode represented as -1). */
  remainingTiles: number;
  /** Current tile at index 0, plus next 2 upcoming previews. */
  queue: TileDraft[];
  rotation: number;
  nextTileId: number;
  rngState: RngState;
  gameOver: boolean;
  undoStack: UndoSnapshot[];
  lastFeedback: MoveFeedback | null;
  specialProfile: SpecialSeedProfile | null;
}

export interface GalleryEntry {
  id: string;
  seed: string;
  mode: GameMode;
  season: SeasonId;
  score: number;
  tileCount: number;
  perfectCount: number;
  completedQuests: number;
  largestPeak: number;
  largestRiver: number;
  savedAt: string;
  signature: string;
}
