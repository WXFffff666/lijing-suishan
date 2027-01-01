import { describe, expect, it } from 'vitest';
import {
  CLASSIC_STARTING_TILES,
  computeClusters,
  continueInZenMode,
  createInitialState,
  deriveStats,
  evaluateEdge,
  evaluatePlacement,
  getValidPlacements,
  placeTile,
  rotateHand,
  setSeason,
  undoLastMove,
} from '@/engine/game';
import {
  HEX_DIRS,
  axialToPixel,
  keyOf,
  neighborOf,
  oppositeDir,
  pixelToAxial,
  rotateEdges,
} from '@/engine/hex';
import { resolveSpecialSeed } from '@/engine/poems';
import { SeededRng, cyrb128 } from '@/engine/rng';
import type { GameState, HexEdges, PlacedTile } from '@/engine/types';

describe('Deterministic PRNG (cyrb128 + xoshiro128**)', () => {
  it('produces identical sequences for identical seeds and state snapshots', () => {
    const a = new SeededRng('2027-01-01');
    const b = new SeededRng('2027-01-01');
    for (let i = 0; i < 64; i++) {
      expect(a.nextUint32()).toBe(b.nextUint32());
    }
    const snap = a.getState();
    const c = new SeededRng(snap);
    for (let i = 0; i < 32; i++) {
      expect(a.nextUint32()).toBe(c.nextUint32());
    }
  });

  it('diverges for distinct seeds and never yields all-zero state', () => {
    const s1 = cyrb128('GUILIN');
    const s2 = cyrb128('SHANSHAN');
    expect(s1).not.toEqual(s2);
    const empty = cyrb128('');
    expect(empty.s0 | empty.s1 | empty.s2 | empty.s3).not.toBe(0);
  });
});

describe('Hex geometry & rotation', () => {
  it('round-trips axialToPixel and pixelToAxial across a wide grid', () => {
    for (let q = -8; q <= 8; q++) {
      for (let r = -8; r <= 8; r++) {
        const px = axialToPixel({ q, r }, 56);
        const back = pixelToAxial(px.x, px.y, 56);
        expect(back).toEqual({ q, r });
      }
    }
  });

  it('maintains symmetric opposite neighbor relations', () => {
    for (let dir = 0; dir < HEX_DIRS.length; dir++) {
      const origin = { q: 2, r: -3 };
      const n = neighborOf(origin, dir);
      const back = neighborOf(n, oppositeDir(dir));
      expect(back).toEqual(origin);
    }
  });

  it('rotates edges clockwise and returns to original after 6 steps', () => {
    const edges: HexEdges = ['peak', 'river', 'bamboo', 'village', 'terrace', 'meadow'];
    expect(rotateEdges(edges, 1)).toEqual(['meadow', 'peak', 'river', 'bamboo', 'village', 'terrace']);
    expect(rotateEdges(edges, 6)).toEqual(edges);
    expect(rotateEdges(edges, -1)).toEqual(['river', 'bamboo', 'village', 'terrace', 'meadow', 'peak']);
  });
});

describe('Core rules: edge scoring, perfect fit, quests, and landmarks', () => {
  it('evaluates edge matches honestly (meadow as soft border)', () => {
    expect(evaluateEdge('peak', 'peak').kind).toBe('featured_match');
    expect(evaluateEdge('meadow', 'meadow').kind).toBe('meadow_match');
    expect(evaluateEdge('peak', 'meadow').kind).toBe('soft_border');
    expect(evaluateEdge('peak', 'village').kind).toBe('mismatch');
    expect(evaluateEdge('peak', 'village').score).toBe(0);
  });

  it('awards Perfect Fit (天衣无缝) and +1 tile when surrounding a center tile with 0 mismatches', () => {
    const base = createInitialState({ seed: 'PERFECT-TEST', mode: 'classic' });
    const purePeak: HexEdges = ['peak', 'peak', 'peak', 'peak', 'peak', 'peak'];
    const board: Record<string, PlacedTile> = {
      [keyOf(0, 0)]: {
        id: 1,
        q: 0,
        r: 0,
        edges: purePeak,
        center: 'peak',
        rotation: 0,
        artSeed: 1,
        placedAtTurn: 0,
        epithet: '中心青峰',
        perfected: false,
      },
    };
    // Place 5 of 6 neighbors around (0, 0)
    for (let dir = 0; dir < 5; dir++) {
      const n = neighborOf({ q: 0, r: 0 }, dir);
      board[keyOf(n.q, n.r)] = {
        id: dir + 2,
        q: n.q,
        r: n.r,
        edges: purePeak,
        center: 'peak',
        rotation: 0,
        artSeed: dir + 2,
        placedAtTurn: dir + 1,
        epithet: '邻峰',
        perfected: false,
      };
    }

    const sixth = neighborOf({ q: 0, r: 0 }, 5);
    const customState: GameState = {
      ...base,
      board,
      remainingTiles: 10,
      queue: [
        {
          id: 99,
          edges: purePeak,
          center: 'peak',
          artSeed: 99,
          epithet: '合围青峰',
        },
        ...base.queue.slice(1),
      ],
    };

    const preview = evaluatePlacement(customState, sixth, 0);
    expect(preview.valid).toBe(true);
    expect(preview.neighborPerfectKeys).toContain(keyOf(0, 0));
    expect(preview.perfectCount).toBe(1);
    expect(preview.perfectRewardTiles).toBe(1);

    const next = placeTile(customState, sixth, 0);
    expect(next.board[keyOf(0, 0)]?.perfected).toBe(true);
    expect(next.score).toBe(customState.score + preview.totalScoreGain);
    // 10 - 1 placed + 1 perfect reward = 10
    expect(next.remainingTiles).toBe(10);
    // 7 connected peaks >= 5 -> derives Elephant Trunk Hill landmark purely from board
    const stats = deriveStats(next.board);
    expect(stats.landmarks.some((l) => l.kind === 'elephant_peak')).toBe(true);
    expect(stats.perfectCount).toBe(1);
  });

  it('resolves exact quests honestly: completes on closed exact size and fails on overflow', () => {
    const base = createInitialState({ seed: 'EXACT-TEST', mode: 'classic' });
    const closedEdges: HexEdges = ['village', 'meadow', 'meadow', 'meadow', 'meadow', 'meadow'];
    const mirrorEdges: HexEdges = ['meadow', 'meadow', 'meadow', 'village', 'meadow', 'meadow'];

    const board: Record<string, PlacedTile> = {
      [keyOf(0, 0)]: {
        id: 1,
        q: 0,
        r: 0,
        edges: closedEdges,
        center: 'village',
        rotation: 0,
        artSeed: 1,
        placedAtTurn: 0,
        epithet: '村首',
        perfected: false,
        quest: {
          id: 'q-exact-1',
          terrain: 'village',
          kind: 'exact',
          target: 2,
          rewardTiles: 6,
          rewardScore: 170,
          status: 'active',
        },
      },
    };

    // Place a closing tile at NE (dir 0) whose SW (dir 3) is village and all other edges meadow -> size=2, openEdges=0
    const ne = neighborOf({ q: 0, r: 0 }, 0);
    const stateComplete: GameState = {
      ...base,
      board,
      remainingTiles: 10,
      queue: [
        { id: 2, edges: mirrorEdges, center: 'meadow', artSeed: 2, epithet: '村尾' },
        ...base.queue.slice(1),
      ],
    };

    const preview = evaluatePlacement(stateComplete, ne, 0);
    expect(preview.completedQuests).toHaveLength(1);
    const after = placeTile(stateComplete, ne, 0);
    expect(after.board[keyOf(0, 0)]?.quest?.status).toBe('completed');
    expect(after.remainingTiles).toBe(10 - 1 + 6);

    // Now test overflow (3 village tiles when exact target is 2) -> honestly marked failed
    const openEdges: HexEdges = ['village', 'meadow', 'meadow', 'village', 'meadow', 'meadow'];
    const stateOverflow: GameState = {
      ...stateComplete,
      queue: [
        { id: 2, edges: openEdges, center: 'village', artSeed: 2, epithet: '延村' },
        { id: 3, edges: mirrorEdges, center: 'village', artSeed: 3, epithet: '三村' },
        base.queue[2]!,
      ],
    };
    const mid = placeTile(stateOverflow, ne, 0);
    expect(mid.board[keyOf(0, 0)]?.quest?.status).toBe('active'); // size 2 but still 1 open edge
    const ne2 = neighborOf(ne, 0);
    const overflowed = placeTile(mid, ne2, 0);
    expect(overflowed.board[keyOf(0, 0)]?.quest?.status).toBe('failed');
  });

  it('supports deterministic undo and gameOver -> Zen mode continuation', () => {
    let st = createInitialState({ seed: 'UNDO-CHECK', mode: 'classic' });
    const startSnap = JSON.stringify({
      board: st.board,
      score: st.score,
      remainingTiles: st.remainingTiles,
      queue: st.queue,
      rngState: st.rngState,
    });

    const chosenMoves: Array<{ q: number; r: number; rot: number }> = [];
    for (let i = 0; i < 6; i++) {
      const valid = getValidPlacements(st.board);
      const pick = valid[i % valid.length]!;
      const rot = i % 6;
      chosenMoves.push({ q: pick.q, r: pick.r, rot });
      st = rotateHand(st, rot);
      st = placeTile(st, pick, st.rotation);
    }

    const afterSix = JSON.stringify({
      board: st.board,
      score: st.score,
      remainingTiles: st.remainingTiles,
      queue: st.queue,
      rngState: st.rngState,
    });

    for (let i = 0; i < 6; i++) {
      st = undoLastMove(st);
    }

    expect(
      JSON.stringify({
        board: st.board,
        score: st.score,
        remainingTiles: st.remainingTiles,
        queue: st.queue,
        rngState: st.rngState,
      }),
    ).toBe(startSnap);

    // Replaying exact same moves produces byte-identical state
    for (const m of chosenMoves) {
      st = placeTile(st, { q: m.q, r: m.r }, m.rot);
    }
    expect(
      JSON.stringify({
        board: st.board,
        score: st.score,
        remainingTiles: st.remainingTiles,
        queue: st.queue,
        rngState: st.rngState,
      }),
    ).toBe(afterSix);

    // GameOver transition to Zen mode
    const finished: GameState = { ...st, remainingTiles: 0, queue: [], gameOver: true };
    const zen = continueInZenMode(finished);
    expect(zen.mode).toBe('zen');
    expect(zen.gameOver).toBe(false);
    expect(zen.remainingTiles).toBe(-1);
    expect(zen.queue.length).toBe(3);
  });

  it('recognizes curated New Year and Guilin Easter-egg seeds', () => {
    expect(resolveSpecialSeed('2027-01-01')?.isNewYearSpecial).toBe(true);
    expect(resolveSpecialSeed('guilin')?.code).toBe('GUILIN');
    expect(resolveSpecialSeed('shanshan')?.terrainBoost?.peak).toBeGreaterThan(1.5);
    expect(resolveSpecialSeed('XFFFFF')?.isNewYearSpecial).toBe(true);

    const s = createInitialState({ seed: '2027-01-01', mode: 'daily' });
    expect(s.remainingTiles).toBe(CLASSIC_STARTING_TILES);
    const s2 = setSeason(s, 'lantern');
    expect(s2.season).toBe('lantern');
    expect(computeClusters(s2.board).clusters.length).toBeGreaterThan(0);
  });
});
