import {
  HEX_DIRS,
  keyOf,
  neighborOf,
  normalizeRotation,
  oppositeDir,
  parseKey,
  rotateEdges,
} from './hex';
import {
  FEATURED_TERRAINS,
  LANDMARK_RULES,
  TILE_EPITHETS,
  resolveSpecialSeed,
} from './poems';
import { SeededRng } from './rng';
import type {
  AxialCoord,
  DerivedStats,
  EdgeEval,
  EdgeMatchKind,
  FeaturedTerrain,
  GameMode,
  GameState,
  HexEdges,
  Landmark,
  MoveFeedback,
  PlacedTile,
  PlacementPreview,
  QuestDelta,
  SeasonId,
  SpecialSeedProfile,
  Terrain,
  TerrainCluster,
  TileDraft,
  TileQuest,
  UndoSnapshot,
} from './types';

export const STATE_VERSION = 1;
export const CLASSIC_STARTING_TILES = 36;
export const QUEUE_PREVIEW_LENGTH = 3;
export const MAX_ACTIVE_QUESTS = 4;
export const MAX_UNDO_STEPS = 20;

const SCORE_FEATURED_MATCH = 15;
const SCORE_MEADOW_MATCH = 6;
const SCORE_SOFT_BORDER = 2;
const SCORE_HARMONY_BONUS = 25;
const SCORE_PERFECT_FIT = 120;
const REWARD_PERFECT_TILES = 1;

export function evaluateEdge(a: Terrain, b: Terrain): { kind: EdgeMatchKind; score: number } {
  if (a === b) {
    if (a === 'meadow') {
      return { kind: 'meadow_match', score: SCORE_MEADOW_MATCH };
    }
    return { kind: 'featured_match', score: SCORE_FEATURED_MATCH };
  }
  if (a === 'meadow' || b === 'meadow') {
    return { kind: 'soft_border', score: SCORE_SOFT_BORDER };
  }
  return { kind: 'mismatch', score: 0 };
}

function getTileFeaturedTerrains(edges: HexEdges): FeaturedTerrain[] {
  const set = new Set<FeaturedTerrain>();
  for (const e of edges) {
    if (e !== 'meadow') set.add(e);
  }
  return Array.from(set);
}

function pickTerrainWeighted(
  rng: SeededRng,
  profile: SpecialSeedProfile | null,
  allowMeadow: boolean,
  exclude?: Terrain,
): Terrain {
  const baseWeights: Record<Terrain, number> = {
    meadow: allowMeadow ? 1.15 : 0,
    peak: 1.35 * (profile?.terrainBoost?.peak ?? 1),
    river: 1.1 * (profile?.terrainBoost?.river ?? 1),
    bamboo: 1.15 * (profile?.terrainBoost?.bamboo ?? 1),
    village: 1.05 * (profile?.terrainBoost?.village ?? 1),
    terrace: 1.05 * (profile?.terrainBoost?.terrace ?? 1),
  };
  const entries = (Object.keys(baseWeights) as Terrain[])
    .filter((t) => t !== exclude && baseWeights[t] > 0)
    .map((item) => ({ item, weight: baseWeights[item] }));
  return rng.weightedPick(entries);
}

function dominantTerrain(edges: HexEdges): Terrain {
  const counts: Record<Terrain, number> = {
    meadow: 0,
    peak: 0,
    river: 0,
    bamboo: 0,
    village: 0,
    terrace: 0,
  };
  for (const e of edges) counts[e]++;
  let best: Terrain = 'meadow';
  let bestCount = -1;
  for (const t of FEATURED_TERRAINS) {
    if (counts[t] > bestCount) {
      bestCount = counts[t];
      best = t;
    }
  }
  if (counts.meadow > bestCount) return 'meadow';
  return best;
}

export function generateTileDraft(
  rng: SeededRng,
  tileId: number,
  turn: number,
  activeQuestCount: number,
  mode: GameMode,
  profile: SpecialSeedProfile | null,
): TileDraft {
  const artSeed = rng.nextUint32();
  const pattern = rng.weightedPick<
    'pure' | 'river_crossing' | 'two_tone' | 'three_tone'
  >([
    { item: 'pure', weight: 13 },
    { item: 'river_crossing', weight: 18 },
    { item: 'two_tone', weight: 42 },
    { item: 'three_tone', weight: 27 },
  ]);

  let rawEdges: Terrain[] = ['meadow', 'meadow', 'meadow', 'meadow', 'meadow', 'meadow'];
  let center: Terrain = 'meadow';
  let riverThrough = false;

  if (pattern === 'pure') {
    const t = pickTerrainWeighted(rng, profile, true);
    rawEdges = [t, t, t, t, t, t];
    center = t;
  } else if (pattern === 'river_crossing') {
    const bankA = pickTerrainWeighted(rng, profile, true, 'river');
    const bankB =
      rng.next() < 0.45 ? bankA : pickTerrainWeighted(rng, profile, true, 'river');
    const straight = rng.next() < 0.55;
    if (straight) {
      // River passes 0 <-> 3
      rawEdges = ['river', bankA, bankA, 'river', bankB, bankB];
    } else {
      // Curved river 0 <-> 2
      rawEdges = ['river', bankA, 'river', bankB, bankB, bankB];
    }
    center = 'river';
    riverThrough = true;
  } else if (pattern === 'two_tone') {
    const primary = pickTerrainWeighted(rng, profile, false);
    const secondary = pickTerrainWeighted(rng, profile, true, primary);
    const primaryCount = rng.pick([2, 3, 3, 4]);
    rawEdges = [];
    for (let i = 0; i < 6; i++) {
      rawEdges.push(i < primaryCount ? primary : secondary);
    }
    center = primaryCount >= 3 ? primary : secondary;
  } else {
    const a = pickTerrainWeighted(rng, profile, false);
    const b = pickTerrainWeighted(rng, profile, true, a);
    const c = pickTerrainWeighted(rng, profile, true, b);
    const split = rng.pick<readonly [number, number, number]>([
      [2, 2, 2],
      [3, 2, 1],
      [3, 1, 2],
    ]);
    rawEdges = [];
    for (let i = 0; i < split[0]; i++) rawEdges.push(a);
    for (let i = 0; i < split[1]; i++) rawEdges.push(b);
    for (let i = 0; i < split[2]; i++) rawEdges.push(c);
    center = a;
  }

  // Deterministic initial orientation
  const initialRot = rng.int(0, 5);
  const edges = rotateEdges(rawEdges as unknown as HexEdges, initialRot);
  const dom = dominantTerrain(edges);
  const epithet = rng.pick(TILE_EPITHETS[dom]);

  // Optionally attach a vermilion quest seal in Classic / Daily modes
  let quest: TileDraft['quest'];
  const featured = getTileFeaturedTerrains(edges);
  const shouldSpawnQuest =
    mode !== 'zen' &&
    featured.length > 0 &&
    activeQuestCount < MAX_ACTIVE_QUESTS &&
    (tileId === 2 || tileId === 4 || (tileId > 4 && rng.next() < 0.34));

  if (shouldSpawnQuest) {
    const questTerrain = rng.pick(featured);
    const progression = Math.min(4, Math.floor(turn / 12));
    const isExact = tileId > 5 && rng.next() < 0.25;
    const target = isExact
      ? rng.int(3, 5 + Math.min(2, progression))
      : rng.int(3 + progression, 5 + progression);
    const rewardTiles = isExact ? 6 : 4;
    const rewardScore = isExact ? 140 + target * 15 : 80 + target * 10;

    quest = {
      id: `q-${tileId}`,
      terrain: questTerrain,
      kind: isExact ? 'exact' : 'at_least',
      target,
      rewardTiles,
      rewardScore,
    };
  }

  return {
    id: tileId,
    edges,
    center,
    artSeed,
    quest,
    epithet,
    riverThrough,
  };
}

function createOriginTile(rng: SeededRng, profile: SpecialSeedProfile | null): PlacedTile {
  const artSeed = rng.nextUint32();
  const edges: HexEdges = profile?.isNewYearSpecial
    ? ['peak', 'peak', 'river', 'river', 'village', 'village']
    : ['peak', 'peak', 'river', 'meadow', 'village', 'bamboo'];
  return {
    id: 1,
    q: 0,
    r: 0,
    edges,
    center: 'river',
    rotation: 0,
    artSeed,
    placedAtTurn: 0,
    epithet: profile ? profile.title : '卷首起笔',
    perfected: false,
  };
}

export function createInitialState(options: {
  seed: string;
  mode: GameMode;
  season?: SeasonId;
}): GameState {
  const cleanSeed = options.seed.trim() || '2027-01-01';
  const profile = resolveSpecialSeed(cleanSeed);
  const season: SeasonId = options.season ?? profile?.defaultSeason ?? 'spring';
  const rng = new SeededRng(`${cleanSeed}::${options.mode}`);

  const origin = createOriginTile(rng, profile);
  const board: Record<string, PlacedTile> = {
    [keyOf(0, 0)]: origin,
  };

  let nextTileId = 2;
  const queue: TileDraft[] = [];
  let pendingQuests = 0;

  for (let i = 0; i < QUEUE_PREVIEW_LENGTH; i++) {
    const draft = generateTileDraft(rng, nextTileId, 0, pendingQuests, options.mode, profile);
    if (draft.quest) pendingQuests++;
    queue.push(draft);
    nextTileId++;
  }

  return {
    version: STATE_VERSION,
    seed: cleanSeed,
    mode: options.mode,
    season,
    board,
    score: 0,
    turn: 0,
    remainingTiles: options.mode === 'zen' ? -1 : CLASSIC_STARTING_TILES,
    queue,
    rotation: 0,
    nextTileId,
    rngState: rng.getState(),
    gameOver: false,
    undoStack: [],
    lastFeedback: null,
    specialProfile: profile,
  };
}

/** Returns all empty hex coordinates adjacent to at least one placed tile. */
export function getValidPlacements(board: Record<string, PlacedTile>): AxialCoord[] {
  const seen = new Set<string>();
  const coords: AxialCoord[] = [];
  for (const tile of Object.values(board)) {
    for (let dir = 0; dir < 6; dir++) {
      const n = neighborOf({ q: tile.q, r: tile.r }, dir);
      const k = keyOf(n.q, n.r);
      if (!board[k] && !seen.has(k)) {
        seen.add(k);
        coords.push(n);
      }
    }
  }
  return coords;
}

/** Checks if a placed tile on `board` has all 6 neighbors present and zero mismatched edges. */
export function isTileSixSidedPerfect(
  board: Record<string, PlacedTile>,
  tile: PlacedTile,
): boolean {
  let strictMatches = 0;
  for (let dir = 0; dir < 6; dir++) {
    const n = neighborOf({ q: tile.q, r: tile.r }, dir);
    const neighbor = board[keyOf(n.q, n.r)];
    if (!neighbor) return false;
    const ev = evaluateEdge(tile.edges[dir]!, neighbor.edges[oppositeDir(dir)]!);
    if (ev.kind === 'mismatch') return false;
    if (ev.kind === 'featured_match' || ev.kind === 'meadow_match') {
      strictMatches++;
    }
  }
  return strictMatches >= 2;
}

/**
 * Computes connected terrain clusters across the board for all 5 featured terrains.
 * Pure derived calculation — never stored redundantly.
 */
export function computeClusters(board: Record<string, PlacedTile>): {
  clusters: TerrainCluster[];
  clusterByTileAndTerrain: Map<string, TerrainCluster>;
} {
  const clusters: TerrainCluster[] = [];
  const clusterByTileAndTerrain = new Map<string, TerrainCluster>();

  const sortedKeys = Object.keys(board).sort();

  for (const terrain of FEATURED_TERRAINS) {
    const visited = new Set<string>();

    for (const startKey of sortedKeys) {
      if (visited.has(startKey)) continue;
      const startTile = board[startKey]!;
      if (!startTile.edges.includes(terrain)) continue;

      const component: string[] = [];
      const queue: string[] = [startKey];
      visited.add(startKey);
      let openEdges = 0;

      while (queue.length > 0) {
        const curKey = queue.shift()!;
        const curTile = board[curKey]!;
        component.push(curKey);

        for (let dir = 0; dir < 6; dir++) {
          if (curTile.edges[dir] !== terrain) continue;
          const nCoord = neighborOf({ q: curTile.q, r: curTile.r }, dir);
          const nKey = keyOf(nCoord.q, nCoord.r);
          const nTile = board[nKey];
          if (!nTile) {
            openEdges++;
            continue;
          }
          if (nTile.edges[oppositeDir(dir)] === terrain && !visited.has(nKey)) {
            visited.add(nKey);
            queue.push(nKey);
          }
        }
      }

      // Deterministic centroid anchor for landmarks
      let sumQ = 0;
      let sumR = 0;
      for (const k of component) {
        const c = parseKey(k);
        sumQ += c.q;
        sumR += c.r;
      }
      const avgQ = sumQ / component.length;
      const avgR = sumR / component.length;
      let anchorKey = component[0]!;
      let bestDist = Infinity;
      for (const k of component) {
        const c = parseKey(k);
        const d = (c.q - avgQ) ** 2 + (c.r - avgR) ** 2;
        if (d < bestDist || (d === bestDist && k < anchorKey)) {
          bestDist = d;
          anchorKey = k;
        }
      }

      const cluster: TerrainCluster = {
        id: `${terrain}:${anchorKey}`,
        terrain,
        tileKeys: component,
        size: component.length,
        openEdges,
        anchorKey,
      };
      clusters.push(cluster);
      for (const k of component) {
        clusterByTileAndTerrain.set(`${k}|${terrain}`, cluster);
      }
    }
  }

  return { clusters, clusterByTileAndTerrain };
}

/** Purely derives all board statistics, cluster records, and scenic landmarks. */
export function deriveStats(board: Record<string, PlacedTile>): DerivedStats {
  const tiles = Object.values(board);
  const { clusters } = computeClusters(board);

  const largestByTerrain: Record<FeaturedTerrain, number> = {
    peak: 0,
    river: 0,
    bamboo: 0,
    village: 0,
    terrace: 0,
  };
  const tileCountByTerrain: Record<FeaturedTerrain, number> = {
    peak: 0,
    river: 0,
    bamboo: 0,
    village: 0,
    terrace: 0,
  };

  let perfectCount = 0;
  let activeQuestCount = 0;
  let completedQuestCount = 0;
  let failedQuestCount = 0;

  let minQ = 0;
  let maxQ = 0;
  let minR = 0;
  let maxR = 0;

  for (const tile of tiles) {
    if (tile.perfected) perfectCount++;
    if (tile.quest) {
      if (tile.quest.status === 'active') activeQuestCount++;
      else if (tile.quest.status === 'completed') completedQuestCount++;
      else failedQuestCount++;
    }
    for (const t of FEATURED_TERRAINS) {
      if (tile.edges.includes(t)) tileCountByTerrain[t]++;
    }
    if (tile.q < minQ) minQ = tile.q;
    if (tile.q > maxQ) maxQ = tile.q;
    if (tile.r < minR) minR = tile.r;
    if (tile.r > maxR) maxR = tile.r;
  }

  const landmarks: Landmark[] = [];
  for (const cluster of clusters) {
    if (cluster.size > largestByTerrain[cluster.terrain]) {
      largestByTerrain[cluster.terrain] = cluster.size;
    }
    const rule = LANDMARK_RULES[cluster.terrain];
    if (cluster.size >= rule.threshold) {
      const coord = parseKey(cluster.anchorKey);
      landmarks.push({
        id: `lm:${cluster.id}`,
        kind: rule.kind,
        terrain: cluster.terrain,
        tileKey: cluster.anchorKey,
        q: coord.q,
        r: coord.r,
        clusterSize: cluster.size,
        title: rule.title,
        subtitle: rule.subtitle,
      });
    }
  }

  return {
    tileCount: tiles.length,
    perfectCount,
    activeQuestCount,
    completedQuestCount,
    failedQuestCount,
    clusters,
    largestByTerrain,
    tileCountByTerrain,
    landmarks,
    bounds: { minQ, maxQ, minR, maxR },
  };
}

function evaluateQuestStatus(
  quest: TileQuest,
  clusterSize: number,
  openEdges: number,
): QuestStatusResolution {
  if (quest.kind === 'at_least') {
    if (clusterSize >= quest.target) return 'complete';
    if (openEdges === 0) return 'fail';
    return 'active';
  }
  // exact
  if (clusterSize > quest.target) return 'fail';
  if (clusterSize === quest.target && openEdges === 0) return 'complete';
  if (clusterSize < quest.target && openEdges === 0) return 'fail';
  return 'active';
}

type QuestStatusResolution = 'active' | 'complete' | 'fail';

/**
 * Pure simulation of placing the current hand tile at `coord` with `rotation`.
 * Shared identically by both live hover preview and actual placement so numbers never lie.
 */
export function evaluatePlacement(
  state: GameState,
  coord: AxialCoord,
  rotation: number,
): PlacementPreview {
  const rot = normalizeRotation(rotation);
  const current = state.queue[0];
  const targetKey = keyOf(coord.q, coord.r);

  if (!current || state.gameOver || state.board[targetKey]) {
    return {
      coord,
      rotation: rot,
      valid: false,
      edges: current ? rotateEdges(current.edges, rot) : ['meadow', 'meadow', 'meadow', 'meadow', 'meadow', 'meadow'],
      edgeEvals: [],
      matchedCount: 0,
      mismatchedCount: 0,
      adjacentCount: 0,
      edgeScore: 0,
      harmonyBonus: 0,
      selfPerfect: false,
      neighborPerfectKeys: [],
      perfectCount: 0,
      perfectScore: 0,
      perfectRewardTiles: 0,
      questDeltas: [],
      completedQuests: [],
      totalScoreGain: 0,
      totalTileReward: 0,
    };
  }

  const rotatedEdges = rotateEdges(current.edges, rot);
  const edgeEvals: EdgeEval[] = [];
  let matchedCount = 0;
  let mismatchedCount = 0;
  let edgeScore = 0;

  for (let dir = 0; dir < 6; dir++) {
    const nCoord = neighborOf(coord, dir);
    const nKey = keyOf(nCoord.q, nCoord.r);
    const neighbor = state.board[nKey];
    if (!neighbor) continue;

    const myTerrain = rotatedEdges[dir]!;
    const neighborTerrain = neighbor.edges[oppositeDir(dir)]!;
    const ev = evaluateEdge(myTerrain, neighborTerrain);
    edgeEvals.push({
      dir,
      neighborKey: nKey,
      myTerrain,
      neighborTerrain,
      kind: ev.kind,
      score: ev.score,
    });
    edgeScore += ev.score;
    if (ev.kind === 'featured_match' || ev.kind === 'meadow_match') matchedCount++;
    if (ev.kind === 'mismatch') mismatchedCount++;
  }

  const adjacentCount = edgeEvals.length;
  if (adjacentCount === 0) {
    return {
      coord,
      rotation: rot,
      valid: false,
      edges: rotatedEdges,
      edgeEvals: [],
      matchedCount: 0,
      mismatchedCount: 0,
      adjacentCount: 0,
      edgeScore: 0,
      harmonyBonus: 0,
      selfPerfect: false,
      neighborPerfectKeys: [],
      perfectCount: 0,
      perfectScore: 0,
      perfectRewardTiles: 0,
      questDeltas: [],
      completedQuests: [],
      totalScoreGain: 0,
      totalTileReward: 0,
    };
  }

  const hypotheticalTile: PlacedTile = {
    id: current.id,
    q: coord.q,
    r: coord.r,
    edges: rotatedEdges,
    center: current.center,
    rotation: rot,
    artSeed: current.artSeed,
    placedAtTurn: state.turn + 1,
    quest: current.quest ? { ...current.quest, status: 'active' } : undefined,
    epithet: current.epithet,
    riverThrough: current.riverThrough,
    perfected: false,
  };

  const nextBoard: Record<string, PlacedTile> = {
    ...state.board,
    [targetKey]: hypotheticalTile,
  };

  const selfPerfect = isTileSixSidedPerfect(nextBoard, hypotheticalTile);
  const neighborPerfectKeys: string[] = [];
  for (let dir = 0; dir < 6; dir++) {
    const nCoord = neighborOf(coord, dir);
    const nKey = keyOf(nCoord.q, nCoord.r);
    const neighbor = state.board[nKey];
    if (neighbor && !neighbor.perfected && isTileSixSidedPerfect(nextBoard, neighbor)) {
      neighborPerfectKeys.push(nKey);
    }
  }

  const harmonyBonus =
    !selfPerfect && adjacentCount >= 3 && mismatchedCount === 0 && matchedCount >= 2
      ? SCORE_HARMONY_BONUS
      : 0;

  const perfectCount = (selfPerfect ? 1 : 0) + neighborPerfectKeys.length;
  const perfectScore = perfectCount * SCORE_PERFECT_FIT;
  const perfectRewardTiles = state.mode === 'zen' ? 0 : perfectCount * REWARD_PERFECT_TILES;

  // Evaluate all active quests (both existing and newly placed)
  const beforeClusters = computeClusters(state.board).clusterByTileAndTerrain;
  const afterClusters = computeClusters(nextBoard).clusterByTileAndTerrain;

  const questDeltas: QuestDelta[] = [];
  const completedQuests: QuestDelta[] = [];

  for (const [tKey, tile] of Object.entries(nextBoard)) {
    if (!tile.quest || tile.quest.status !== 'active') continue;
    const beforeCluster = beforeClusters.get(`${tKey}|${tile.quest.terrain}`);
    const afterCluster = afterClusters.get(`${tKey}|${tile.quest.terrain}`);
    const beforeCount = beforeCluster ? beforeCluster.size : 0;
    const afterCount = afterCluster ? afterCluster.size : 1;
    const afterOpenEdges = afterCluster ? afterCluster.openEdges : 0;

    const resolution = evaluateQuestStatus(tile.quest, afterCount, afterOpenEdges);
    let outcome: QuestDelta['outcome'] = 'unchanged';
    if (resolution === 'complete') outcome = 'complete';
    else if (resolution === 'fail') outcome = 'fail';
    else if (afterCount !== beforeCount || tKey === targetKey) outcome = 'progress';

    if (outcome !== 'unchanged') {
      const delta: QuestDelta = {
        questId: tile.quest.id,
        tileKey: tKey,
        terrain: tile.quest.terrain,
        kind: tile.quest.kind,
        target: tile.quest.target,
        beforeCount,
        afterCount,
        afterOpenEdges,
        outcome,
        rewardTiles: outcome === 'complete' ? tile.quest.rewardTiles : 0,
        rewardScore: outcome === 'complete' ? tile.quest.rewardScore : 0,
      };
      questDeltas.push(delta);
      if (outcome === 'complete') completedQuests.push(delta);
    }
  }

  const questScore = completedQuests.reduce((acc, q) => acc + q.rewardScore, 0);
  const questTiles =
    state.mode === 'zen'
      ? 0
      : completedQuests.reduce((acc, q) => acc + q.rewardTiles, 0);

  return {
    coord,
    rotation: rot,
    valid: true,
    edges: rotatedEdges,
    edgeEvals,
    matchedCount,
    mismatchedCount,
    adjacentCount,
    edgeScore,
    harmonyBonus,
    selfPerfect,
    neighborPerfectKeys,
    perfectCount,
    perfectScore,
    perfectRewardTiles,
    questDeltas,
    completedQuests,
    totalScoreGain: edgeScore + harmonyBonus + perfectScore + questScore,
    totalTileReward: perfectRewardTiles + questTiles,
  };
}

function cloneBoard(board: Record<string, PlacedTile>): Record<string, PlacedTile> {
  const out: Record<string, PlacedTile> = {};
  for (const [k, v] of Object.entries(board)) {
    out[k] = {
      ...v,
      quest: v.quest ? { ...v.quest } : undefined,
    };
  }
  return out;
}

export function placeTile(
  state: GameState,
  coord: AxialCoord,
  rotation: number = state.rotation,
): GameState {
  const preview = evaluatePlacement(state, coord, rotation);
  if (!preview.valid) return state;

  const current = state.queue[0]!;
  const targetKey = keyOf(coord.q, coord.r);
  const prevLandmarks = new Set(deriveStats(state.board).landmarks.map((l) => l.id));

  // Push undo snapshot
  const snapshot: UndoSnapshot = {
    board: cloneBoard(state.board),
    score: state.score,
    turn: state.turn,
    remainingTiles: state.remainingTiles,
    queue: state.queue.map((q) => ({ ...q, quest: q.quest ? { ...q.quest } : undefined })),
    nextTileId: state.nextTileId,
    rngState: { ...state.rngState },
    gameOver: state.gameOver,
  };
  const undoStack = [...state.undoStack, snapshot].slice(-MAX_UNDO_STEPS);

  const nextBoard = cloneBoard(state.board);
  const nextTurn = state.turn + 1;

  nextBoard[targetKey] = {
    id: current.id,
    q: coord.q,
    r: coord.r,
    edges: preview.edges,
    center: current.center,
    rotation: preview.rotation,
    artSeed: current.artSeed,
    placedAtTurn: nextTurn,
    quest: current.quest ? { ...current.quest, status: 'active' } : undefined,
    epithet: current.epithet,
    riverThrough: current.riverThrough,
    perfected: preview.selfPerfect,
  };

  for (const nKey of preview.neighborPerfectKeys) {
    const nt = nextBoard[nKey];
    if (nt) nt.perfected = true;
  }

  // Apply quest outcomes
  for (const delta of preview.questDeltas) {
    const qt = nextBoard[delta.tileKey];
    if (!qt?.quest) continue;
    if (delta.outcome === 'complete') {
      qt.quest.status = 'completed';
      qt.quest.completedAtTurn = nextTurn;
    } else if (delta.outcome === 'fail') {
      qt.quest.status = 'failed';
    }
  }

  const nextScore = state.score + preview.totalScoreGain;
  const nextRemaining =
    state.mode === 'zen'
      ? -1
      : Math.max(0, state.remainingTiles - 1 + preview.totalTileReward);

  // Refill queue deterministically
  const rng = new SeededRng(state.rngState);
  let nextTileId = state.nextTileId;
  const nextQueue = state.queue.slice(1);

  const activeQuestsOnBoard = Object.values(nextBoard).filter(
    (t) => t.quest?.status === 'active',
  ).length;
  let queuedQuests = nextQueue.filter((d) => Boolean(d.quest)).length;

  const desiredQueueLen =
    state.mode === 'zen'
      ? QUEUE_PREVIEW_LENGTH
      : Math.min(QUEUE_PREVIEW_LENGTH, nextRemaining);

  while (nextQueue.length < desiredQueueLen) {
    const draft = generateTileDraft(
      rng,
      nextTileId,
      nextTurn,
      activeQuestsOnBoard + queuedQuests,
      state.mode,
      state.specialProfile,
    );
    if (draft.quest) queuedQuests++;
    nextQueue.push(draft);
    nextTileId++;
  }

  // Trim queue if remaining tiles shrank below preview length
  if (state.mode !== 'zen' && nextQueue.length > nextRemaining) {
    nextQueue.length = nextRemaining;
  }

  const nextStats = deriveStats(nextBoard);
  const newLandmarks = nextStats.landmarks.filter((l) => !prevLandmarks.has(l.id));
  const perfectKeys = [
    ...(preview.selfPerfect ? [targetKey] : []),
    ...preview.neighborPerfectKeys,
  ];

  const feedback: MoveFeedback = {
    turn: nextTurn,
    coord,
    scoreGain: preview.totalScoreGain,
    tileReward: preview.totalTileReward,
    matchedCount: preview.matchedCount,
    perfectKeys,
    completedQuests: preview.completedQuests.map((q) => ({
      tileKey: q.tileKey,
      terrain: q.terrain,
      target: q.target,
      rewardTiles: q.rewardTiles,
    })),
    harmonyTriggered: preview.harmonyBonus > 0,
    newLandmarks,
  };

  return {
    ...state,
    board: nextBoard,
    score: nextScore,
    turn: nextTurn,
    remainingTiles: nextRemaining,
    queue: nextQueue,
    rotation: 0,
    nextTileId,
    rngState: rng.getState(),
    gameOver: state.mode !== 'zen' && nextRemaining <= 0,
    undoStack,
    lastFeedback: feedback,
  };
}

export function undoLastMove(state: GameState): GameState {
  if (state.undoStack.length === 0) return state;
  const nextStack = state.undoStack.slice(0, -1);
  const snap = state.undoStack[state.undoStack.length - 1]!;
  return {
    ...state,
    board: cloneBoard(snap.board),
    score: snap.score,
    turn: snap.turn,
    remainingTiles: snap.remainingTiles,
    queue: snap.queue.map((q) => ({ ...q, quest: q.quest ? { ...q.quest } : undefined })),
    nextTileId: snap.nextTileId,
    rngState: { ...snap.rngState },
    gameOver: snap.gameOver,
    rotation: 0,
    undoStack: nextStack,
    lastFeedback: null,
  };
}

export function rotateHand(state: GameState, delta: number): GameState {
  return {
    ...state,
    rotation: normalizeRotation(state.rotation + delta),
  };
}

export function setSeason(state: GameState, season: SeasonId): GameState {
  if (state.season === season) return state;
  return {
    ...state,
    season,
  };
}

/** Converts a finished Classic/Daily run into Zen mode so the player can keep painting freely. */
export function continueInZenMode(state: GameState): GameState {
  const rng = new SeededRng(state.rngState);
  let nextTileId = state.nextTileId;
  const nextQueue = [...state.queue];
  while (nextQueue.length < QUEUE_PREVIEW_LENGTH) {
    nextQueue.push(
      generateTileDraft(rng, nextTileId, state.turn, 0, 'zen', state.specialProfile),
    );
    nextTileId++;
  }
  return {
    ...state,
    mode: 'zen',
    remainingTiles: -1,
    gameOver: false,
    queue: nextQueue,
    nextTileId,
    rngState: rng.getState(),
  };
}

/** Helper to check if a coordinate is an empty valid placement slot. */
export function isValidPlacementCoord(
  board: Record<string, PlacedTile>,
  coord: AxialCoord,
): boolean {
  if (board[keyOf(coord.q, coord.r)]) return false;
  for (let dir = 0; dir < HEX_DIRS.length; dir++) {
    const n = neighborOf(coord, dir);
    if (board[keyOf(n.q, n.r)]) return true;
  }
  return false;
}
