/**
 * Deterministic PRNG based on cyrb128 + xoshiro128**.
 * Zero Math.random() anywhere in the project — identical seed and actions
 * are guaranteed to reproduce the exact same tile sequence and landscape.
 */

export interface RngState {
  s0: number;
  s1: number;
  s2: number;
  s3: number;
}

export function cyrb128(seed: string): RngState {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < seed.length; i++) {
    const k = seed.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  const s0 = (h1 ^ h2 ^ h3 ^ h4) >>> 0;
  const s1 = (h2 ^ s0) >>> 0;
  const s2 = (h3 ^ s0) >>> 0;
  const s3 = (h4 ^ s0) >>> 0;
  // Guard against the degenerate all-zero xoshiro state.
  if ((s0 | s1 | s2 | s3) === 0) {
    return { s0: 0x9e3779b9, s1: 0x243f6a88, s2: 0xb7e15162, s3: 0x8aed2a6a };
  }
  return { s0, s1, s2, s3 };
}

function rotl(x: number, k: number): number {
  return ((x << k) | (x >>> (32 - k))) >>> 0;
}

export class SeededRng {
  private s0: number;
  private s1: number;
  private s2: number;
  private s3: number;

  constructor(seedOrState: string | RngState) {
    const st = typeof seedOrState === 'string' ? cyrb128(seedOrState) : seedOrState;
    this.s0 = st.s0 >>> 0;
    this.s1 = st.s1 >>> 0;
    this.s2 = st.s2 >>> 0;
    this.s3 = st.s3 >>> 0;
  }

  getState(): RngState {
    return { s0: this.s0, s1: this.s1, s2: this.s2, s3: this.s3 };
  }

  /** Returns a deterministic uint32. */
  nextUint32(): number {
    const result = Math.imul(rotl(Math.imul(this.s1, 5), 7), 9) >>> 0;
    const t = (this.s1 << 9) >>> 0;

    this.s2 ^= this.s0;
    this.s3 ^= this.s1;
    this.s1 ^= this.s2;
    this.s0 ^= this.s3;
    this.s2 ^= t;
    this.s3 = rotl(this.s3, 11);

    return result;
  }

  /** Returns a float in [0, 1). */
  next(): number {
    return this.nextUint32() / 4294967296;
  }

  /** Returns an integer in [min, max] inclusive. */
  int(min: number, max: number): number {
    if (max <= min) return min;
    return min + (this.nextUint32() % (max - min + 1));
  }

  /** Picks one element from a non-empty array. */
  pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new Error('SeededRng.pick called with empty array');
    }
    return items[this.nextUint32() % items.length]!;
  }

  /** Picks from weighted entries (positive weights). */
  weightedPick<T>(entries: readonly { item: T; weight: number }[]): T {
    let total = 0;
    for (const e of entries) {
      if (e.weight > 0) total += e.weight;
    }
    if (total <= 0) {
      throw new Error('SeededRng.weightedPick called with non-positive total weight');
    }
    let roll = this.next() * total;
    for (const e of entries) {
      if (e.weight <= 0) continue;
      roll -= e.weight;
      if (roll <= 0) return e.item;
    }
    return entries[entries.length - 1]!.item;
  }
}

/** Lightweight deterministic hash for visual scatter per tile (0..1). */
export function hashFloat(seed: number, salt: number): number {
  let x = (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 1, 0xc2b2ae35)) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b) >>> 0;
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}
