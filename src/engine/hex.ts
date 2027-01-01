import type { AxialCoord, HexEdges, Terrain } from './types';

/**
 * Pointy-top axial directions clockwise starting from NE (index 0):
 * 0: NE (+1, -1)
 * 1: E  (+1,  0)
 * 2: SE ( 0, +1)
 * 3: SW (-1, +1)
 * 4: W  (-1,  0)
 * 5: NW ( 0, -1)
 */
export const HEX_DIRS: readonly AxialCoord[] = [
  { q: 1, r: -1 },
  { q: 1, r: 0 },
  { q: 0, r: 1 },
  { q: -1, r: 1 },
  { q: -1, r: 0 },
  { q: 0, r: -1 },
] as const;

export const SQRT3 = Math.sqrt(3);

export function keyOf(q: number, r: number): string {
  return `${q},${r}`;
}

export function parseKey(key: string): AxialCoord {
  const parts = key.split(',');
  return {
    q: Number(parts[0] ?? 0),
    r: Number(parts[1] ?? 0),
  };
}

export function oppositeDir(dir: number): number {
  return (dir + 3) % 6;
}

export function normalizeRotation(rot: number): number {
  return ((rot % 6) + 6) % 6;
}

export function neighborOf(coord: AxialCoord, dir: number): AxialCoord {
  const d = HEX_DIRS[normalizeRotation(dir)]!;
  return { q: coord.q + d.q, r: coord.r + d.r };
}

export function neighborsOf(coord: AxialCoord): AxialCoord[] {
  return HEX_DIRS.map((d) => ({ q: coord.q + d.q, r: coord.r + d.r }));
}

export function hexDistance(a: AxialCoord, b: AxialCoord): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  const ds = -a.q - a.r - (-b.q - b.r);
  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(ds));
}

/** Rotate edges clockwise by `steps` (each step = 60 degrees clockwise). */
export function rotateEdges(edges: HexEdges, steps: number): HexEdges {
  const s = normalizeRotation(steps);
  if (s === 0) return edges;
  const out: Terrain[] = new Array<Terrain>(6);
  for (let i = 0; i < 6; i++) {
    out[(i + s) % 6] = edges[i]!;
  }
  return out as unknown as HexEdges;
}

/** Pointy-top hex axial -> 2D world pixel center. */
export function axialToPixel(coord: AxialCoord, radius: number): { x: number; y: number } {
  const x = radius * SQRT3 * (coord.q + coord.r / 2);
  const y = radius * 1.5 * coord.r;
  return { x, y };
}

/** 2D world pixel -> nearest pointy-top axial hex coordinate (cube rounding). */
export function pixelToAxial(x: number, y: number, radius: number): AxialCoord {
  const qf = ((SQRT3 / 3) * x - (1 / 3) * y) / radius;
  const rf = ((2 / 3) * y) / radius;
  const sf = -qf - rf;

  let q = Math.round(qf);
  let r = Math.round(rf);
  const s = Math.round(sf);

  const qDiff = Math.abs(q - qf);
  const rDiff = Math.abs(r - rf);
  const sDiff = Math.abs(s - sf);

  if (qDiff > rDiff && qDiff > sDiff) {
    q = -r - s;
  } else if (rDiff > sDiff) {
    r = -q - s;
  }

  return { q: q === 0 ? 0 : q, r: r === 0 ? 0 : r };
}

/**
 * Returns the 6 corner points of a pointy-top hex centered at (cx, cy).
 * Corner 0 is top (-90 deg), proceeding clockwise so edge `i` connects corner `i` -> corner `(i+1)%6`.
 * Verify:
 * - Edge 0 (top -> top-right, normal at -60 deg = NE) -> matches HEX_DIRS[0] = (+1, -1) NE!
 * - Edge 1 (top-right -> bottom-right, normal at 0 deg = E) -> matches HEX_DIRS[1] = (+1, 0) E!
 * - Edge 2 (bottom-right -> bottom, normal at +60 deg = SE) -> matches HEX_DIRS[2] = (0, +1) SE!
 * - Edge 3 (bottom -> bottom-left, normal at +120 deg = SW) -> matches HEX_DIRS[3] = (-1, +1) SW!
 * - Edge 4 (bottom-left -> top-left, normal at 180 deg = W) -> matches HEX_DIRS[4] = (-1, 0) W!
 * - Edge 5 (top-left -> top, normal at -120 deg = NW) -> matches HEX_DIRS[5] = (0, -1) NW!
 */
export function hexCorners(cx: number, cy: number, radius: number): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 90);
    pts.push({
      x: cx + radius * Math.cos(angle),
      y: cy + radius * Math.sin(angle),
    });
  }
  return pts;
}

/** Midpoint of edge `dir` (0..5) on a pointy-top hex. */
export function hexEdgeMidpoint(
  cx: number,
  cy: number,
  radius: number,
  dir: number,
): { x: number; y: number } {
  const angle = (Math.PI / 180) * (60 * normalizeRotation(dir) - 60);
  const apothem = (radius * SQRT3) / 2;
  return {
    x: cx + apothem * Math.cos(angle),
    y: cy + apothem * Math.sin(angle),
  };
}
