import {
  HEX_DIRS,
  hexCorners,
  hexEdgeMidpoint,
  keyOf,
  neighborOf,
  oppositeDir,
} from '@/engine/hex';
import { SEASON_META, TERRAIN_META } from '@/engine/poems';
import { hashFloat } from '@/engine/rng';
import type {
  EdgeEval,
  FeaturedTerrain,
  HexEdges,
  Landmark,
  PlacedTile,
  SeasonId,
  Terrain,
  TileQuest,
} from '@/engine/types';

const paperPatternCache = new Map<SeasonId, HTMLCanvasElement>();

/** Creates a subtle tileable rice-paper fiber texture per season. */
export function getPaperPatternCanvas(season: SeasonId): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cached = paperPatternCache.get(season);
  if (cached) return cached;

  const size = 240;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const meta = SEASON_META[season];
  ctx.fillStyle = meta.paperBg;
  ctx.fillRect(0, 0, size, size);

  // Subtle deterministic paper grain and organic fiber strokes
  const seedBase = season.charCodeAt(0) * 997 + season.charCodeAt(1) * 131;
  ctx.strokeStyle = meta.paperGrain;
  ctx.lineWidth = 1;
  for (let i = 0; i < 190; i++) {
    const x = hashFloat(seedBase, i * 4) * size;
    const y = hashFloat(seedBase, i * 4 + 1) * size;
    const len = 4 + hashFloat(seedBase, i * 4 + 2) * 16;
    const ang = hashFloat(seedBase, i * 4 + 3) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  for (let i = 0; i < 280; i++) {
    const x = hashFloat(seedBase + 77, i * 3) * size;
    const y = hashFloat(seedBase + 77, i * 3 + 1) * size;
    const r = 0.45 + hashFloat(seedBase + 77, i * 3 + 2) * 0.9;
    ctx.fillStyle = meta.paperGrain;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  paperPatternCache.set(season, canvas);
  return canvas;
}

export function traceHexPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
): void {
  const pts = hexCorners(cx, cy, radius);
  ctx.beginPath();
  ctx.moveTo(pts[0]!.x, pts[0]!.y);
  for (let i = 1; i < 6; i++) {
    ctx.lineTo(pts[i]!.x, pts[i]!.y);
  }
  ctx.closePath();
}

function drawKarstPeak(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  pal: { base: string; deep: string; highlight: string; detail: string },
  isWinter: boolean,
  isLantern: boolean,
): void {
  const w = 18 * scale;
  const h = 23 * scale;

  ctx.save();
  ctx.translate(x, y);

  // Soft ink ground mist behind peak
  ctx.fillStyle = isLantern ? 'rgba(130, 178, 182, 0.12)' : 'rgba(255, 252, 244, 0.45)';
  ctx.beginPath();
  ctx.ellipse(0, h * 0.25, w * 0.9, h * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();

  // Main steep karst silhouette (Guilin dome-like steep hill)
  ctx.beginPath();
  ctx.moveTo(-w * 0.65, h * 0.22);
  ctx.bezierCurveTo(-w * 0.56, -h * 0.25, -w * 0.28, -h * 0.78, -w * 0.04, -h * 0.86);
  ctx.bezierCurveTo(w * 0.14, -h * 0.84, w * 0.42, -h * 0.35, w * 0.64, h * 0.22);
  ctx.closePath();
  ctx.fillStyle = pal.base;
  ctx.fill();

  // Shaded right flank
  ctx.beginPath();
  ctx.moveTo(-w * 0.04, -h * 0.86);
  ctx.bezierCurveTo(w * 0.14, -h * 0.84, w * 0.42, -h * 0.35, w * 0.64, h * 0.22);
  ctx.lineTo(w * 0.02, h * 0.22);
  ctx.bezierCurveTo(w * 0.04, -h * 0.2, -w * 0.02, -h * 0.56, -w * 0.04, -h * 0.86);
  ctx.closePath();
  ctx.fillStyle = pal.deep;
  ctx.globalAlpha = 0.58;
  ctx.fill();
  ctx.globalAlpha = 1;

  // Lit ridge highlight / winter snow cap
  ctx.beginPath();
  ctx.moveTo(-w * 0.04, -h * 0.84);
  ctx.bezierCurveTo(-w * 0.22, -h * 0.72, -w * 0.36, -h * 0.4, -w * 0.46, -h * 0.08);
  ctx.bezierCurveTo(-w * 0.24, -h * 0.22, -w * 0.1, -h * 0.42, 0, -h * 0.56);
  ctx.closePath();
  ctx.fillStyle = isWinter ? '#f7fafc' : pal.highlight;
  ctx.globalAlpha = isWinter ? 0.88 : 0.45;
  ctx.fill();
  ctx.globalAlpha = 1;

  // Ink contour line on top
  ctx.strokeStyle = pal.deep;
  ctx.lineWidth = Math.max(0.8, 1.15 * scale);
  ctx.beginPath();
  ctx.moveTo(-w * 0.58, h * 0.16);
  ctx.bezierCurveTo(-w * 0.46, -h * 0.32, -w * 0.24, -h * 0.78, -w * 0.04, -h * 0.86);
  ctx.bezierCurveTo(w * 0.14, -h * 0.82, w * 0.38, -h * 0.34, w * 0.58, h * 0.16);
  ctx.stroke();

  ctx.restore();
}

function drawBambooCluster(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  seed: number,
  time: number,
  pal: { base: string; deep: string; highlight: string; detail: string },
): void {
  ctx.save();
  ctx.translate(x, y);

  // Soft mossy ground blotch
  ctx.fillStyle = pal.base;
  ctx.globalAlpha = 0.32;
  ctx.beginPath();
  ctx.ellipse(0, 3 * scale, 11 * scale, 5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  const stalks = 3;
  for (let i = 0; i < stalks; i++) {
    const ox = (i - 1) * 4.4 * scale + (hashFloat(seed, i * 3) - 0.5) * 2.2 * scale;
    const h = (14 + hashFloat(seed, i * 3 + 1) * 8) * scale;
    const sway = Math.sin(time * 1.4 + seed * 0.001 + i) * 1.3 * scale;
    const lean = (hashFloat(seed, i * 3 + 2) - 0.5) * 3.5 * scale + sway;

    // Stalk
    ctx.strokeStyle = i === 1 ? pal.deep : pal.base;
    ctx.lineWidth = Math.max(1.1, 1.65 * scale);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ox, 3 * scale);
    ctx.quadraticCurveTo(ox + lean * 0.45, -h * 0.5, ox + lean, -h);
    ctx.stroke();

    // Bamboo nodes
    ctx.strokeStyle = pal.highlight;
    ctx.lineWidth = Math.max(0.7, 0.9 * scale);
    for (let n = 1; n <= 2; n++) {
      const t = n / 3;
      const nx = ox + lean * t * 0.72;
      const ny = 3 * scale - (h + 3 * scale) * t;
      ctx.beginPath();
      ctx.moveTo(nx - 1.5 * scale, ny);
      ctx.lineTo(nx + 1.5 * scale, ny);
      ctx.stroke();
    }

    // Classic Chinese ink bamboo leaves ("ge" shape)
    const tx = ox + lean;
    const ty = -h;
    ctx.fillStyle = i === 1 ? pal.deep : pal.detail;
    for (let lf = -1; lf <= 1; lf++) {
      ctx.save();
      ctx.translate(tx, ty + (lf === 0 ? 0 : 2 * scale));
      ctx.rotate(lf * 0.65 + sway * 0.04);
      ctx.beginPath();
      ctx.ellipse(lf * 2.2 * scale, -1.5 * scale, 4.2 * scale, 1.35 * scale, lf * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
}

function drawVillageHouse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  seed: number,
  time: number,
  pal: { base: string; deep: string; highlight: string; detail: string },
  isLantern: boolean,
): void {
  const w = 15 * scale;
  const h = 9.5 * scale;

  ctx.save();
  ctx.translate(x, y);

  // Subtle courtyard shadow
  ctx.fillStyle = isLantern ? 'rgba(0,0,0,0.35)' : 'rgba(65, 58, 46, 0.16)';
  ctx.beginPath();
  ctx.ellipse(0, h * 0.56, w * 0.72, h * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();

  // Whitewashed wall
  ctx.fillStyle = isLantern ? '#323d4e' : pal.highlight;
  ctx.strokeStyle = isLantern ? '#1d2633' : pal.detail;
  ctx.lineWidth = Math.max(0.7, 0.95 * scale);
  ctx.beginPath();
  ctx.rect(-w * 0.45, -h * 0.18, w * 0.9, h * 0.66);
  ctx.fill();
  ctx.stroke();

  // Sweeping eaves roof (black-tile Guilin/Jiangnan roof)
  ctx.fillStyle = isLantern ? '#1b2432' : pal.detail;
  ctx.beginPath();
  ctx.moveTo(-w * 0.62, -h * 0.1);
  ctx.quadraticCurveTo(-w * 0.2, -h * 0.65, 0, -h * 0.74);
  ctx.quadraticCurveTo(w * 0.2, -h * 0.65, w * 0.62, -h * 0.1);
  ctx.quadraticCurveTo(0, -h * 0.22, -w * 0.62, -h * 0.1);
  ctx.closePath();
  ctx.fill();

  // Vermilion roof ridge accent
  ctx.strokeStyle = pal.deep;
  ctx.lineWidth = Math.max(0.8, 1.2 * scale);
  ctx.beginPath();
  ctx.moveTo(-w * 0.26, -h * 0.56);
  ctx.lineTo(w * 0.26, -h * 0.56);
  ctx.stroke();

  // Door / glowing warm window
  if (isLantern) {
    ctx.fillStyle = '#ffcf70';
    ctx.shadowColor = 'rgba(255, 190, 82, 0.85)';
    ctx.shadowBlur = 7 * scale;
    ctx.fillRect(-w * 0.16, h * 0.04, w * 0.32, h * 0.28);
    ctx.shadowBlur = 0;

    // Tiny vermilion New Year lantern under eave
    const sway = Math.sin(time * 2.2 + seed) * 0.8 * scale;
    ctx.fillStyle = '#e35336';
    ctx.beginPath();
    ctx.ellipse(w * 0.44 + sway, h * 0.06, 2.2 * scale, 2.8 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = pal.deep;
    ctx.fillRect(-w * 0.13, h * 0.08, w * 0.26, h * 0.38);

    // Gentle rising chimney smoke wisp
    const drift = Math.sin(time * 1.1 + seed) * 1.6 * scale;
    ctx.strokeStyle = 'rgba(130, 128, 122, 0.32)';
    ctx.lineWidth = Math.max(0.8, 1.1 * scale);
    ctx.beginPath();
    ctx.moveTo(w * 0.24, -h * 0.56);
    ctx.quadraticCurveTo(w * 0.34 + drift, -h * 1.05, w * 0.18 + drift * 1.4, -h * 1.45);
    ctx.stroke();
  }

  ctx.restore();
}

function drawTerraceLines(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  dir: number,
  radius: number,
  pal: { base: string; deep: string; highlight: string; detail: string },
): void {
  const startAngle = (Math.PI / 180) * (60 * dir - 90);
  const endAngle = (Math.PI / 180) * (60 * dir - 30);

  ctx.save();
  ctx.lineCap = 'round';
  const rings = [0.28, 0.46, 0.64, 0.82];
  for (let i = 0; i < rings.length; i++) {
    const r = radius * rings[i]!;
    // Subtle sunlit terrace band
    ctx.strokeStyle = i % 2 === 0 ? pal.highlight : pal.deep;
    ctx.globalAlpha = i % 2 === 0 ? 0.62 : 0.44;
    ctx.lineWidth = Math.max(1.2, radius * 0.036);
    ctx.beginPath();
    ctx.arc(cx, cy, r, startAngle + 0.03, endAngle - 0.03);
    ctx.stroke();

    // Inner thin shadow ridge for 3D stepped rice paddies
    ctx.strokeStyle = pal.detail;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = Math.max(0.8, radius * 0.016);
    ctx.beginPath();
    ctx.arc(cx, cy, r + radius * 0.032, startAngle + 0.04, endAngle - 0.04);
    ctx.stroke();
  }
  ctx.restore();
}

/** Draws a single hand-painted hexagonal landscape tile. */
export function drawHexTile(
  ctx: CanvasRenderingContext2D,
  options: {
    cx: number;
    cy: number;
    radius: number;
    edges: HexEdges;
    artSeed: number;
    season: SeasonId;
    time: number;
    perfected?: boolean;
    ghostAlpha?: number;
    neighborEdges?: ReadonlyArray<Terrain | null>;
    isSelected?: boolean;
  },
): void {
  const {
    cx,
    cy,
    radius,
    edges,
    artSeed,
    season,
    time,
    perfected = false,
    ghostAlpha = 1,
    neighborEdges,
    isSelected = false,
  } = options;

  const sm = SEASON_META[season];
  const corners = hexCorners(cx, cy, radius);
  const drawR = radius + 0.45; // slight overlap avoids subpixel hairline seams

  ctx.save();
  ctx.globalAlpha = ghostAlpha;

  // Clip everything cleanly inside the hex
  traceHexPath(ctx, cx, cy, drawR);
  ctx.save();
  ctx.clip();

  // Base meadow wash
  ctx.fillStyle = sm.palette.meadow.base;
  ctx.fillRect(cx - radius - 2, cy - radius - 2, (radius + 2) * 2, (radius + 2) * 2);

  // Subtle radial shading for gentle ink depth
  const grad = ctx.createRadialGradient(cx - radius * 0.2, cy - radius * 0.25, radius * 0.1, cx, cy, radius);
  grad.addColorStop(0, sm.palette.meadow.highlight);
  grad.addColorStop(1, sm.palette.meadow.base);
  ctx.fillStyle = grad;
  ctx.fillRect(cx - radius - 2, cy - radius - 2, (radius + 2) * 2, (radius + 2) * 2);

  // 1. Paint non-river terrain wedges with organic curved boundaries
  for (let dir = 0; dir < 6; dir++) {
    const t = edges[dir]!;
    if (t === 'meadow' || t === 'river') continue;
    const c1 = corners[dir]!;
    const c2 = corners[(dir + 1) % 6]!;
    const pal = sm.palette[t];

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.quadraticCurveTo(
      (cx + c1.x) * 0.5 + (hashFloat(artSeed, dir * 5) - 0.5) * radius * 0.08,
      (cy + c1.y) * 0.5 + (hashFloat(artSeed, dir * 5 + 1) - 0.5) * radius * 0.08,
      c1.x,
      c1.y,
    );
    ctx.lineTo(c2.x, c2.y);
    ctx.quadraticCurveTo(
      (cx + c2.x) * 0.5,
      (cy + c2.y) * 0.5,
      cx,
      cy,
    );
    ctx.closePath();

    if (t === 'peak') {
      ctx.fillStyle = pal.highlight;
      ctx.globalAlpha = ghostAlpha * (sm.isDark ? 0.36 : 0.32);
      ctx.fill();
      ctx.globalAlpha = ghostAlpha;
    } else if (t === 'bamboo') {
      ctx.fillStyle = pal.highlight;
      ctx.globalAlpha = ghostAlpha * (sm.isDark ? 0.34 : 0.36);
      ctx.fill();
      ctx.globalAlpha = ghostAlpha;
    } else if (t === 'terrace') {
      ctx.fillStyle = pal.base;
      ctx.globalAlpha = ghostAlpha * (sm.isDark ? 0.52 : 0.58);
      ctx.fill();
      ctx.globalAlpha = ghostAlpha;
    } else if (t === 'village') {
      ctx.fillStyle = pal.base;
      ctx.globalAlpha = ghostAlpha * (sm.isDark ? 0.55 : 0.72);
      ctx.fill();
      ctx.globalAlpha = ghostAlpha;
    }
  }

  // 2. Paint flowing Li River ribbons smoothly connecting all river edges
  const riverDirs: number[] = [];
  for (let dir = 0; dir < 6; dir++) {
    if (edges[dir] === 'river') riverDirs.push(dir);
  }

  if (riverDirs.length > 0) {
    const rPal = sm.palette.river;
    const riverWidth = radius * (riverDirs.length >= 3 ? 0.38 : 0.35);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (riverDirs.length >= 4) {
      // Broad serene river basin / lake: paint unified water surface without radial spokes
      const traceBroadWater = () => {
        ctx.beginPath();
        for (const d of riverDirs) {
          const c1 = corners[d]!;
          const c2 = corners[(d + 1) % 6]!;
          ctx.moveTo(cx, cy);
          ctx.lineTo(c1.x, c1.y);
          ctx.lineTo(c2.x, c2.y);
          ctx.closePath();
        }
      };

      traceBroadWater();
      ctx.fillStyle = rPal.base;
      ctx.globalAlpha = ghostAlpha;
      ctx.fill();

      // Soft central basin blend when all 6 edges are water
      if (riverDirs.length === 6) {
        const lakeGrad = ctx.createRadialGradient(
          cx - radius * 0.16,
          cy - radius * 0.18,
          radius * 0.06,
          cx,
          cy,
          radius * 0.9,
        );
        lakeGrad.addColorStop(0, rPal.highlight);
        lakeGrad.addColorStop(0.55, 'rgba(0,0,0,0)');
        lakeGrad.addColorStop(1, rPal.deep);
        ctx.fillStyle = lakeGrad;
        ctx.globalAlpha = ghostAlpha * 0.28;
        traceBroadWater();
        ctx.fill();
        ctx.globalAlpha = ghostAlpha;
      } else {
        // Gentle curved shoreline transition for 4-5 edge bays
        ctx.save();
        traceBroadWater();
        ctx.clip();
        const bayGrad = ctx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius * 0.95);
        bayGrad.addColorStop(0, rPal.highlight);
        bayGrad.addColorStop(0.6, 'rgba(0,0,0,0)');
        bayGrad.addColorStop(1, rPal.deep);
        ctx.fillStyle = bayGrad;
        ctx.globalAlpha = ghostAlpha * 0.24;
        ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
        ctx.restore();
        ctx.globalAlpha = ghostAlpha;
      }

      // Gentle ink ripples across the broad water
      ctx.strokeStyle = rPal.detail;
      ctx.lineWidth = Math.max(0.85, radius * 0.022);
      ctx.globalAlpha = ghostAlpha * (sm.isDark ? 0.32 : 0.56);
      const waveShift = Math.sin(time * 1.5 + artSeed * 0.002) * radius * 0.045;
      for (let i = -1; i <= 1; i++) {
        const wy = cy + i * radius * 0.26;
        const wx = cx + (i % 2 === 0 ? 0 : radius * 0.14) + waveShift;
        ctx.beginPath();
        ctx.moveTo(wx - radius * 0.18, wy);
        ctx.quadraticCurveTo(wx, wy - radius * 0.04, wx + radius * 0.18, wy);
        ctx.stroke();
      }
      ctx.globalAlpha = ghostAlpha;
    } else {
      const traceRiverCourse = () => {
        ctx.beginPath();
        if (riverDirs.length === 1) {
          const m = hexEdgeMidpoint(cx, cy, radius * 1.05, riverDirs[0]!);
          ctx.moveTo(m.x, m.y);
          ctx.quadraticCurveTo((cx + m.x) * 0.5, (cy + m.y) * 0.5, cx, cy);
        } else if (riverDirs.length === 2) {
          const m1 = hexEdgeMidpoint(cx, cy, radius * 1.05, riverDirs[0]!);
          const m2 = hexEdgeMidpoint(cx, cy, radius * 1.05, riverDirs[1]!);
          const bendX = (hashFloat(artSeed, 91) - 0.5) * radius * 0.16;
          const bendY = (hashFloat(artSeed, 92) - 0.5) * radius * 0.16;
          ctx.moveTo(m1.x, m1.y);
          ctx.quadraticCurveTo(cx + bendX, cy + bendY, m2.x, m2.y);
        } else {
          // 3-way confluence: smooth curved arms joining cleanly at center
          for (const d of riverDirs) {
            const m = hexEdgeMidpoint(cx, cy, radius * 1.05, d);
            ctx.moveTo(cx, cy);
            ctx.lineTo(m.x, m.y);
          }
        }
      };

      // Pass 1: Unified outer dark ink riverbanks
      traceRiverCourse();
      ctx.strokeStyle = rPal.deep;
      ctx.lineWidth = riverWidth * 1.2;
      ctx.globalAlpha = ghostAlpha * 0.72;
      ctx.stroke();

      // Pass 2: Fully opaque main water body (cleanly fuses confluences with zero overlap seams)
      traceRiverCourse();
      ctx.strokeStyle = rPal.base;
      ctx.lineWidth = riverWidth;
      ctx.globalAlpha = ghostAlpha;
      ctx.stroke();
      if (riverDirs.length === 3) {
        ctx.beginPath();
        ctx.arc(cx, cy, riverWidth * 0.52, 0, Math.PI * 2);
        ctx.fillStyle = rPal.base;
        ctx.fill();
      }

      // Pass 3: Subtle sunlit center current
      traceRiverCourse();
      ctx.strokeStyle = rPal.highlight;
      ctx.lineWidth = riverWidth * 0.3;
      ctx.globalAlpha = ghostAlpha * 0.42;
      ctx.stroke();

      // Animated water shimmer ripples along each branch
      ctx.strokeStyle = rPal.detail;
      ctx.lineWidth = Math.max(0.8, radius * 0.021);
      ctx.globalAlpha = ghostAlpha * (sm.isDark ? 0.34 : 0.55);
      const waveShift = Math.sin(time * 1.8 + artSeed * 0.002) * radius * 0.04;
      for (const d of riverDirs) {
        const m = hexEdgeMidpoint(cx, cy, radius * 0.56, d);
        ctx.beginPath();
        ctx.moveTo(m.x - radius * 0.075 + waveShift, m.y);
        ctx.quadraticCurveTo(
          m.x + waveShift,
          m.y - radius * 0.03,
          m.x + radius * 0.075 + waveShift,
          m.y,
        );
        ctx.stroke();
      }
      ctx.globalAlpha = ghostAlpha;
    }
  }

  // 3. Draw rich terrain motifs per sector (sorted roughly by y for painter's depth)
  const motifs: Array<{ y: number; draw: () => void }> = [];

  for (let dir = 0; dir < 6; dir++) {
    const t = edges[dir]!;
    const mid = hexEdgeMidpoint(cx, cy, radius, dir);
    const sx = cx + (mid.x - cx) * 0.56;
    const sy = cy + (mid.y - cy) * 0.56;
    const scale = radius / 52;

    if (t === 'terrace') {
      drawTerraceLines(ctx, cx, cy, dir, radius, sm.palette.terrace);
    } else if (t === 'peak') {
      const jitterX = (hashFloat(artSeed, dir * 11 + 1) - 0.5) * radius * 0.14;
      const jitterY = (hashFloat(artSeed, dir * 11 + 2) - 0.5) * radius * 0.1;
      const pScale = scale * (0.85 + hashFloat(artSeed, dir * 11 + 3) * 0.32);
      const px = sx + jitterX;
      const py = sy + jitterY + 4 * scale;
      motifs.push({
        y: py,
        draw: () =>
          drawKarstPeak(
            ctx,
            px,
            py,
            pScale,
            sm.palette.peak,
            season === 'winter',
            sm.isDark,
          ),
      });
    } else if (t === 'bamboo') {
      const jx = (hashFloat(artSeed, dir * 13 + 1) - 0.5) * radius * 0.12;
      const jy = (hashFloat(artSeed, dir * 13 + 2) - 0.5) * radius * 0.12;
      const bx = sx + jx;
      const by = sy + jy + 4 * scale;
      motifs.push({
        y: by,
        draw: () =>
          drawBambooCluster(
            ctx,
            bx,
            by,
            scale * 0.95,
            artSeed + dir * 31,
            time,
            sm.palette.bamboo,
          ),
      });
    } else if (t === 'village') {
      const jx = (hashFloat(artSeed, dir * 17 + 1) - 0.5) * radius * 0.12;
      const jy = (hashFloat(artSeed, dir * 17 + 2) - 0.5) * radius * 0.1;
      const vx = sx + jx;
      const vy = sy + jy + 2 * scale;
      motifs.push({
        y: vy,
        draw: () =>
          drawVillageHouse(
            ctx,
            vx,
            vy,
            scale * 0.92,
            artSeed + dir * 47,
            time,
            sm.palette.village,
            sm.isDark,
          ),
      });
    } else if (t === 'meadow') {
      // Minimalist ink grass strokes
      if (hashFloat(artSeed, dir * 19) > 0.35) {
        const gx = sx + (hashFloat(artSeed, dir * 19 + 1) - 0.5) * radius * 0.14;
        const gy = sy + (hashFloat(artSeed, dir * 19 + 2) - 0.5) * radius * 0.12;
        motifs.push({
          y: gy,
          draw: () => {
            ctx.strokeStyle = sm.palette.meadow.detail;
            ctx.lineWidth = Math.max(0.8, 1.05 * scale);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(gx, gy + 2 * scale);
            ctx.quadraticCurveTo(gx - 2 * scale, gy - 2 * scale, gx - 4 * scale, gy - 3 * scale);
            ctx.moveTo(gx, gy + 2 * scale);
            ctx.quadraticCurveTo(gx + 1.5 * scale, gy - 2.5 * scale, gx + 3.5 * scale, gy - 4 * scale);
            ctx.stroke();
          },
        });
      }
    }
  }

  // Center focal accent if tile is predominantly peak
  const peakCount = edges.filter((e) => e === 'peak').length;
  if (peakCount >= 3 && riverDirs.length === 0) {
    const scale = radius / 52;
    motifs.push({
      y: cy + 5 * scale,
      draw: () =>
        drawKarstPeak(
          ctx,
          cx,
          cy + 5 * scale,
          scale * 1.18,
          sm.palette.peak,
          season === 'winter',
          sm.isDark,
        ),
    });
  }

  motifs.sort((a, b) => a.y - b.y);
  for (const m of motifs) m.draw();

  ctx.restore(); // end clip

  // 4. Subtle hex border — soften edges seamlessly where same terrain meets neighbor
  for (let dir = 0; dir < 6; dir++) {
    const c1 = corners[dir]!;
    const c2 = corners[(dir + 1) % 6]!;
    const nTerrain = neighborEdges ? neighborEdges[dir] : null;
    const isSeamless = nTerrain !== null && nTerrain === edges[dir];

    ctx.beginPath();
    ctx.moveTo(c1.x, c1.y);
    ctx.lineTo(c2.x, c2.y);

    if (perfected) {
      ctx.strokeStyle = sm.isDark ? 'rgba(240, 200, 112, 0.42)' : 'rgba(186, 142, 54, 0.42)';
      ctx.lineWidth = isSeamless ? 0.9 : 1.45;
    } else {
      ctx.strokeStyle = isSeamless
        ? sm.isDark
          ? 'rgba(255, 240, 205, 0.04)'
          : 'rgba(62, 74, 68, 0.05)'
        : sm.gridStroke;
      ctx.lineWidth = isSeamless ? 0.65 : 1.15;
    }
    ctx.stroke();
  }

  // Highlight ring if inspected/selected
  if (isSelected) {
    traceHexPath(ctx, cx, cy, radius * 0.95);
    ctx.strokeStyle = sm.accent;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.restore();
}

/** Draws a scenic Guilin landmark emblem on a milestone cluster anchor tile. */
export function drawLandmark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  landmark: Landmark,
  season: SeasonId,
  time: number,
  showLabel: boolean,
): void {
  const sm = SEASON_META[season];
  const s = radius / 52;

  ctx.save();
  ctx.translate(cx, cy);

  // Subtle aura under landmark
  const aura = ctx.createRadialGradient(0, 0, 2 * s, 0, 0, 26 * s);
  aura.addColorStop(0, sm.isDark ? 'rgba(247, 206, 118, 0.25)' : 'rgba(255, 248, 226, 0.72)');
  aura.addColorStop(1, 'rgba(255, 248, 226, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 26 * s, 0, Math.PI * 2);
  ctx.fill();

  if (landmark.kind === 'elephant_peak') {
    // Iconic Guilin Elephant Trunk Hill arch over water
    ctx.fillStyle = sm.palette.peak.deep;
    ctx.beginPath();
    ctx.moveTo(-20 * s, 10 * s);
    ctx.bezierCurveTo(-18 * s, -12 * s, -6 * s, -22 * s, 6 * s, -18 * s);
    ctx.bezierCurveTo(16 * s, -14 * s, 21 * s, -2 * s, 19 * s, 10 * s);
    ctx.lineTo(10 * s, 10 * s);
    ctx.arc(2 * s, 10 * s, 7 * s, 0, Math.PI, true);
    ctx.lineTo(-20 * s, 10 * s);
    ctx.closePath();
    ctx.fill();
    // Water-moon reflection inside arch
    ctx.fillStyle = sm.isDark ? '#ffe39c' : '#f7efd6';
    ctx.beginPath();
    ctx.arc(2 * s, 7.5 * s, 4.2 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (landmark.kind === 'bamboo_raft') {
    // Guilin fisherman's bamboo raft with warm lantern
    const bob = Math.sin(time * 2.1) * 1.4 * s;
    ctx.translate(0, bob);
    ctx.strokeStyle = '#c89b52';
    ctx.lineWidth = 2.6 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-14 * s, 4 * s);
    ctx.quadraticCurveTo(0, 7 * s, 15 * s, 2 * s);
    ctx.stroke();
    // Fisherman hat silhouette
    ctx.fillStyle = sm.isDark ? '#e6dcc5' : '#263332';
    ctx.beginPath();
    ctx.moveTo(-7 * s, -3 * s);
    ctx.lineTo(-2 * s, -7.5 * s);
    ctx.lineTo(3 * s, -3 * s);
    ctx.closePath();
    ctx.fill();
    // Warm fishing lamp at bow
    ctx.fillStyle = '#ffbe4f';
    ctx.shadowColor = 'rgba(255, 180, 56, 0.9)';
    ctx.shadowBlur = 9 * s;
    ctx.beginPath();
    ctx.arc(11 * s, -2 * s, 3 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  } else if (landmark.kind === 'mist_pavilion') {
    // Hexagonal pavilion in bamboo grove
    ctx.fillStyle = sm.palette.village.detail;
    ctx.beginPath();
    ctx.moveTo(-14 * s, 0);
    ctx.quadraticCurveTo(0, -14 * s, 14 * s, 0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-10 * s, -6 * s);
    ctx.quadraticCurveTo(0, -17 * s, 10 * s, -6 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#b83b2c';
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.moveTo(-7 * s, 0);
    ctx.lineTo(-7 * s, 9 * s);
    ctx.moveTo(7 * s, 0);
    ctx.lineTo(7 * s, 9 * s);
    ctx.stroke();
  } else if (landmark.kind === 'lantern_arch') {
    // Traditional vermilion ceremonial archway with twin lanterns
    ctx.strokeStyle = '#c43e2d';
    ctx.lineWidth = 2.1 * s;
    ctx.beginPath();
    ctx.moveTo(-10 * s, 10 * s);
    ctx.lineTo(-10 * s, -8 * s);
    ctx.moveTo(10 * s, 10 * s);
    ctx.lineTo(10 * s, -8 * s);
    ctx.moveTo(-14 * s, -5 * s);
    ctx.lineTo(14 * s, -5 * s);
    ctx.stroke();
    ctx.fillStyle = sm.isDark ? '#1c2635' : '#303a3e';
    ctx.beginPath();
    ctx.moveTo(-16 * s, -8 * s);
    ctx.quadraticCurveTo(0, -16 * s, 16 * s, -8 * s);
    ctx.closePath();
    ctx.fill();
    // Hanging glowing lanterns
    const sway = Math.sin(time * 2.4) * 1.1 * s;
    ctx.fillStyle = '#eb583c';
    ctx.beginPath();
    ctx.arc(-6 * s + sway, -1 * s, 2.6 * s, 0, Math.PI * 2);
    ctx.arc(6 * s + sway, -1 * s, 2.6 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (landmark.kind === 'longji_terrace') {
    // Wooden observation pavilion atop golden terrace rings
    ctx.strokeStyle = '#d49a3a';
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.arc(0, 8 * s, 13 * s, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 11 * s, 16 * s, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.fillStyle = '#8b4e2b';
    ctx.fillRect(-5 * s, -5 * s, 10 * s, 9 * s);
    ctx.fillStyle = '#3c312b';
    ctx.beginPath();
    ctx.moveTo(-10 * s, -5 * s);
    ctx.lineTo(0, -13 * s);
    ctx.lineTo(10 * s, -5 * s);
    ctx.closePath();
    ctx.fill();
  }

  if (showLabel) {
    const label = landmark.title;
    ctx.font = `600 ${Math.max(10, Math.round(11 * s))}px "STKaiti", "Songti SC", "Noto Serif SC", serif`;
    const w = ctx.measureText(label).width + 14 * s;
    const h = 18 * s;
    const ly = 16 * s;

    ctx.fillStyle = sm.isDark ? 'rgba(18, 26, 37, 0.9)' : 'rgba(248, 243, 232, 0.92)';
    ctx.strokeStyle = sm.accent;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(-w / 2, ly, w, h, 3 * s);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = sm.inkPrimary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, ly + h / 2 + 0.5);
  }

  ctx.restore();
}

/** Draws a tiny vector icon representing a featured terrain inside quest seals. */
function drawTerrainGlyph(
  ctx: CanvasRenderingContext2D,
  terrain: FeaturedTerrain,
  x: number,
  y: number,
  s: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.4 * s;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (terrain === 'peak') {
    ctx.beginPath();
    ctx.moveTo(-6 * s, 4 * s);
    ctx.lineTo(-1 * s, -5 * s);
    ctx.lineTo(2 * s, 0);
    ctx.lineTo(5 * s, -3.5 * s);
    ctx.lineTo(8 * s, 4 * s);
    ctx.closePath();
    ctx.fill();
  } else if (terrain === 'river') {
    ctx.beginPath();
    ctx.moveTo(-6.5 * s, -1.5 * s);
    ctx.quadraticCurveTo(-3 * s, -4.5 * s, 0, -1.5 * s);
    ctx.quadraticCurveTo(3 * s, 1.5 * s, 6.5 * s, -1.5 * s);
    ctx.moveTo(-6.5 * s, 3 * s);
    ctx.quadraticCurveTo(-3 * s, 0, 0, 3 * s);
    ctx.quadraticCurveTo(3 * s, 6 * s, 6.5 * s, 3 * s);
    ctx.stroke();
  } else if (terrain === 'bamboo') {
    ctx.beginPath();
    ctx.moveTo(-2.5 * s, 5 * s);
    ctx.lineTo(-1.5 * s, -5 * s);
    ctx.moveTo(2.5 * s, 5 * s);
    ctx.lineTo(3.2 * s, -3.5 * s);
    ctx.moveTo(-1.5 * s, -3 * s);
    ctx.lineTo(-5.5 * s, -4.5 * s);
    ctx.moveTo(3 * s, -1.5 * s);
    ctx.lineTo(6.5 * s, -3 * s);
    ctx.stroke();
  } else if (terrain === 'village') {
    ctx.beginPath();
    ctx.moveTo(-6.5 * s, 0);
    ctx.lineTo(0, -5.5 * s);
    ctx.lineTo(6.5 * s, 0);
    ctx.stroke();
    ctx.fillRect(-4 * s, 0, 8 * s, 5 * s);
  } else if (terrain === 'terrace') {
    ctx.beginPath();
    ctx.arc(0, 5 * s, 6.5 * s, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 8.5 * s, 9 * s, Math.PI * 1.2, Math.PI * 1.8);
    ctx.stroke();
  }

  ctx.restore();
}

/** Draws a floating vermilion quest seal over an active quest tile. */
export function drawQuestSeal(
  ctx: CanvasRenderingContext2D,
  options: {
    cx: number;
    cy: number;
    radius: number;
    quest: TileQuest;
    currentCount: number;
    openEdges: number;
    season: SeasonId;
    time: number;
    previewOutcome?: 'progress' | 'complete' | 'fail';
  },
): void {
  const { cx, cy, radius, quest, currentCount, season, time, previewOutcome } = options;
  if (quest.status !== 'active') return;

  const sm = SEASON_META[season];
  const s = radius / 52;
  const bob = Math.sin(time * 2.2 + cx * 0.03) * 2.2 * s;
  const bx = cx;
  const by = cy - radius * 0.32 + bob;

  ctx.save();
  ctx.translate(bx, by);

  // Highlight halo when hovered move will advance or finish this quest
  if (previewOutcome === 'complete') {
    ctx.fillStyle = 'rgba(218, 165, 58, 0.32)';
    ctx.beginPath();
    ctx.arc(0, 0, 22 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (previewOutcome === 'fail') {
    ctx.fillStyle = 'rgba(196, 54, 42, 0.32)';
    ctx.beginPath();
    ctx.arc(0, 0, 21 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Traditional seal pill body
  const pillW = 46 * s;
  const pillH = 24 * s;
  ctx.fillStyle =
    previewOutcome === 'complete'
      ? '#b83b2c'
      : previewOutcome === 'fail'
        ? '#5b2824'
        : sm.isDark
          ? 'rgba(20, 29, 41, 0.94)'
          : 'rgba(250, 245, 234, 0.95)';
  ctx.strokeStyle =
    previewOutcome === 'complete'
      ? '#f3cc73'
      : previewOutcome === 'fail'
        ? '#e86858'
        : '#b83b2c';
  ctx.lineWidth = Math.max(1.2, 1.65 * s);

  ctx.shadowColor = 'rgba(24, 20, 14, 0.22)';
  ctx.shadowBlur = 7 * s;
  ctx.shadowOffsetY = 2 * s;
  ctx.beginPath();
  ctx.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, 12 * s);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.stroke();

  const glyphColor =
    previewOutcome === 'complete' || previewOutcome === 'fail'
      ? '#fdf5e2'
      : TERRAIN_META[quest.terrain].swatch;
  drawTerrainGlyph(ctx, quest.terrain, -11.5 * s, 0, 0.9 * s, glyphColor);

  const label =
    quest.kind === 'exact'
      ? `=${currentCount}/${quest.target}`
      : `${currentCount}/${quest.target}`;
  ctx.font = `700 ${Math.max(10, Math.round(11 * s))}px ui-sans-serif, system-ui, sans-serif`;
  ctx.fillStyle =
    previewOutcome === 'complete' || previewOutcome === 'fail' ? '#fdf5e2' : sm.inkPrimary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, -1.5 * s, 0.5 * s);

  ctx.restore();
}

/** Draws edge match/mismatch feedback indicators when hovering a valid placement. */
export function drawPlacementEdgeFeedback(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  edgeEvals: readonly EdgeEval[],
  selfPerfect: boolean,
): void {
  const corners = hexCorners(cx, cy, radius * 0.96);

  ctx.save();
  ctx.lineCap = 'round';
  for (const ev of edgeEvals) {
    const c1 = corners[ev.dir]!;
    const c2 = corners[(ev.dir + 1) % 6]!;
    ctx.beginPath();
    ctx.moveTo(c1.x, c1.y);
    ctx.lineTo(c2.x, c2.y);

    if (ev.kind === 'featured_match') {
      ctx.strokeStyle = selfPerfect ? '#e3a734' : '#2d8a68';
      ctx.lineWidth = selfPerfect ? 4.2 : 3.4;
    } else if (ev.kind === 'meadow_match') {
      ctx.strokeStyle = selfPerfect ? '#e3a734' : '#5f9e7a';
      ctx.lineWidth = 2.6;
    } else if (ev.kind === 'soft_border') {
      ctx.strokeStyle = 'rgba(136, 152, 134, 0.55)';
      ctx.lineWidth = 1.8;
    } else {
      ctx.strokeStyle = '#c84b3c';
      ctx.lineWidth = 3.2;
      ctx.setLineDash([4, 4]);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

/** Helper to collect matching neighbor edge terrains for seamless seam softening. */
export function getNeighborEdgeTerrains(
  board: Record<string, PlacedTile>,
  tile: PlacedTile,
): Array<Terrain | null> {
  const out: Array<Terrain | null> = [];
  for (let dir = 0; dir < HEX_DIRS.length; dir++) {
    const n = neighborOf({ q: tile.q, r: tile.r }, dir);
    const neighbor = board[keyOf(n.q, n.r)];
    out.push(neighbor ? neighbor.edges[oppositeDir(dir)]! : null);
  }
  return out;
}
