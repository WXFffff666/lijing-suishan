import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  createInitialState,
  deriveStats,
  evaluatePlacement,
  getValidPlacements,
  placeTile,
} from '@/engine/game';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function walkFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('Engineering invariants (zero Math.random, zero lying counters, strict determinism)', () => {
  it('never calls Math.random() anywhere in src/', () => {
    const srcRoot = path.resolve(__dirname, '../src');
    const files = walkFiles(srcRoot);
    expect(files.length).toBeGreaterThan(5);

    const offenders: string[] = [];
    for (const file of files) {
      const raw = fs.readFileSync(file, 'utf8');
      // Strip single-line and block comments before checking executable code
      const codeOnly = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      if (/\bMath\.random\s*\(/.test(codeOnly)) {
        offenders.push(path.relative(srcRoot, file));
      }
    }
    expect(offenders).toEqual([]);
  });

  it('guarantees evaluatePlacement preview matches actual placeTile deltas 100% over 25 turns', () => {
    let state = createInitialState({ seed: '2027-01-01', mode: 'daily' });

    for (let step = 0; step < 25; step++) {
      if (state.gameOver) break;
      const valid = getValidPlacements(state.board);
      expect(valid.length).toBeGreaterThan(0);

      // Pick the highest-scoring placement across candidate coords & rotations
      let bestCoord = valid[0]!;
      let bestRot = 0;
      let bestScore = -1;
      for (const coord of valid.slice(0, 10)) {
        for (let rot = 0; rot < 6; rot++) {
          const ev = evaluatePlacement(state, coord, rot);
          if (ev.valid && ev.totalScoreGain > bestScore) {
            bestScore = ev.totalScoreGain;
            bestCoord = coord;
            bestRot = rot;
          }
        }
      }

      const preview = evaluatePlacement(state, bestCoord, bestRot);
      const prevScore = state.score;
      const prevTiles = state.remainingTiles;
      const prevStats = deriveStats(state.board);

      const next = placeTile(state, bestCoord, bestRot);
      const nextStats = deriveStats(next.board);

      // Counters never lie: preview === actual
      expect(next.score - prevScore).toBe(preview.totalScoreGain);
      expect(next.remainingTiles).toBe(Math.max(0, prevTiles - 1 + preview.totalTileReward));
      expect(nextStats.tileCount).toBe(prevStats.tileCount + 1);
      expect(nextStats.perfectCount - prevStats.perfectCount).toBe(preview.perfectCount);
      expect(nextStats.completedQuestCount - prevStats.completedQuestCount).toBe(
        preview.completedQuests.length,
      );

      state = next;
    }

    expect(deriveStats(state.board).tileCount).toBeGreaterThan(15);
  });

  it('reproduces byte-identical full runs from the same seed', () => {
    const run = () => {
      let st = createInitialState({ seed: 'XFFFFF', mode: 'classic' });
      for (let i = 0; i < 18; i++) {
        if (st.gameOver) break;
        const valid = getValidPlacements(st.board);
        const coord = valid[(i * 7) % valid.length]!;
        st = placeTile(st, coord, i % 6);
      }
      return st;
    };

    const runA = run();
    const runB = run();
    expect(runA).toEqual(runB);
  });
});
