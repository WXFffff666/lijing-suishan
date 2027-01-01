import { deriveStats } from '@/engine/game';
import { axialToPixel } from '@/engine/hex';
import { SEASON_META } from '@/engine/poems';
import type { GameState } from '@/engine/types';
import {
  drawHexTile,
  drawLandmark,
  getNeighborEdgeTerrains,
  getPaperPatternCanvas,
} from './tilePainter';

export interface ScrollExportOptions {
  state: GameState;
  signature: string;
  width?: number;
  height?: number;
}

/**
 * Renders the current landscape onto a high-resolution mounted Chinese ink-scroll canvas
 * complete with paper fibers, silk brocade border, inscription, real stats, and 2027 vermilion seal.
 */
export function renderScrollCanvas(options: ScrollExportOptions): HTMLCanvasElement {
  const { state, signature, width = 1800, height = 1200 } = options;
  const sm = SEASON_META[state.season];
  const stats = deriveStats(state.board);
  const tiles = Object.values(state.board);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // 1. Outer silk mounting mat
  ctx.fillStyle = sm.isDark ? '#0b1018' : '#dfd5c0';
  ctx.fillRect(0, 0, width, height);

  const margin = 44;
  const innerX = margin;
  const innerY = margin;
  const innerW = width - margin * 2;
  const innerH = height - margin * 2;

  // 2. Inner rice paper ground
  const patternCanvas = getPaperPatternCanvas(state.season);
  if (patternCanvas) {
    const pat = ctx.createPattern(patternCanvas, 'repeat');
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(innerX, innerY, innerW, innerH);
    }
  } else {
    ctx.fillStyle = sm.paperBg;
    ctx.fillRect(innerX, innerY, innerW, innerH);
  }

  // Soft vignette
  const vig = ctx.createRadialGradient(
    width / 2,
    height * 0.45,
    innerW * 0.15,
    width / 2,
    height * 0.5,
    innerW * 0.72,
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, sm.isDark ? 'rgba(5, 8, 14, 0.48)' : 'rgba(92, 76, 52, 0.12)');
  ctx.fillStyle = vig;
  ctx.fillRect(innerX, innerY, innerW, innerH);

  // Double classic hairline mounting border
  ctx.strokeStyle = sm.isDark ? 'rgba(232, 206, 152, 0.35)' : 'rgba(72, 66, 56, 0.32)';
  ctx.lineWidth = 2;
  ctx.strokeRect(innerX, innerY, innerW, innerH);
  ctx.lineWidth = 1;
  ctx.strokeRect(innerX + 10, innerY + 10, innerW - 20, innerH - 20);

  // 3. Compute landscape bounding box in unit radius = 1 to fit comfortably in upper 78%
  const artAreaX = innerX + 60;
  const artAreaY = innerY + 56;
  const artAreaW = innerW - 120;
  const artAreaH = innerH - 235;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const t of tiles) {
    const p = axialToPixel({ q: t.q, r: t.r }, 1);
    if (p.x - 1.05 < minX) minX = p.x - 1.05;
    if (p.x + 1.05 > maxX) maxX = p.x + 1.05;
    if (p.y - 1.05 < minY) minY = p.y - 1.05;
    if (p.y + 1.05 > maxY) maxY = p.y + 1.05;
  }

  const spanX = Math.max(2.5, maxX - minX);
  const spanY = Math.max(2.5, maxY - minY);
  const radius = Math.min(84, Math.max(26, Math.min(artAreaW / spanX, artAreaH / spanY)));

  const centerWorldX = (minX + maxX) / 2;
  const centerWorldY = (minY + maxY) / 2;
  const offsetX = artAreaX + artAreaW / 2 - centerWorldX * radius;
  const offsetY = artAreaY + artAreaH / 2 - centerWorldY * radius;

  // Clip artwork neatly above the colophon band
  ctx.save();
  ctx.beginPath();
  ctx.rect(innerX + 18, innerY + 18, innerW - 36, innerH - 196);
  ctx.clip();

  // Draw tiles
  for (const tile of tiles) {
    const p = axialToPixel({ q: tile.q, r: tile.r }, radius);
    drawHexTile(ctx, {
      cx: offsetX + p.x,
      cy: offsetY + p.y,
      radius,
      edges: tile.edges,
      artSeed: tile.artSeed,
      season: state.season,
      time: 0.4,
      perfected: tile.perfected,
      neighborEdges: getNeighborEdgeTerrains(state.board, tile),
    });
  }

  // Draw landmarks
  for (const lm of stats.landmarks) {
    const p = axialToPixel({ q: lm.q, r: lm.r }, radius);
    drawLandmark(ctx, offsetX + p.x, offsetY + p.y, radius, lm, state.season, 0.4, radius >= 38);
  }

  ctx.restore();

  // 4. Colophon / Inscription strip at bottom
  const footerY = innerY + innerH - 166;
  ctx.strokeStyle = sm.isDark ? 'rgba(232, 206, 152, 0.22)' : 'rgba(84, 78, 66, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(innerX + 44, footerY);
  ctx.lineTo(innerX + innerW - 44, footerY);
  ctx.stroke();

  // Title + Inscription (Left)
  ctx.fillStyle = sm.inkPrimary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '600 42px "STKaiti", "KaiTi", "Songti SC", "Noto Serif SC", serif';
  ctx.fillText('漓境 · 岁山', innerX + 54, footerY + 62);

  const inscription =
    state.specialProfile?.inscription ??
    '千峰环野立，一水抱城流 · 岁启二〇二七，以画寄山河';
  ctx.fillStyle = sm.inkMuted;
  ctx.font = '400 22px "STKaiti", "Songti SC", "Noto Serif SC", serif';
  ctx.fillText(inscription, innerX + 56, footerY + 104);

  // Honest derived stats line
  const modeLabel =
    state.mode === 'daily' ? '每日一画' : state.mode === 'zen' ? '无尽卧游' : '岁时弈局';
  const statText = `${modeLabel}  ·  种子 ${state.seed}  ·  气韵 ${state.score}  ·  共绘 ${stats.tileCount} 景  ·  天衣无缝 ${stats.perfectCount}  ·  青峰最连 ${stats.largestByTerrain.peak}  ·  漓水最连 ${stats.largestByTerrain.river}`;
  ctx.font = '400 17px ui-sans-serif, system-ui, sans-serif';
  ctx.fillStyle = sm.inkMuted;
  ctx.fillText(statText, innerX + 56, footerY + 140);

  // Signature + Traditional Vermilion Seal (Right)
  const sealX = innerX + innerW - 118;
  const sealY = footerY + 32;
  const sealW = 64;
  const sealH = 98;

  // Vermilion seal stamp
  ctx.fillStyle = '#b83b2c';
  ctx.beginPath();
  ctx.roundRect(sealX, sealY, sealW, sealH, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 236, 198, 0.72)';
  ctx.lineWidth = 2;
  ctx.strokeRect(sealX + 5, sealY + 5, sealW - 10, sealH - 10);

  // Carved seal characters (2 columns vertical)
  ctx.fillStyle = '#f9ebd0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 22px "STKaiti", "KaiTi", "Songti SC", serif';
  const colRight = ['二', '〇', '二', '七'];
  const colLeft = ['岁', '山', '启', '卷'];
  for (let i = 0; i < 4; i++) {
    ctx.fillText(colRight[i]!, sealX + sealW * 0.68, sealY + 20 + i * 20);
    ctx.fillText(colLeft[i]!, sealX + sealW * 0.32, sealY + 20 + i * 20);
  }

  // Signature text to the left of the seal
  const cleanSig = signature.trim() || 'XFffff';
  ctx.textAlign = 'right';
  ctx.fillStyle = sm.inkPrimary;
  ctx.font = '600 28px "STKaiti", "KaiTi", "Songti SC", serif';
  ctx.fillText(`${cleanSig} 题绘`, sealX - 24, footerY + 68);

  const now = new Date();
  const dateLabel = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')} · ${sm.name}`;
  ctx.fillStyle = sm.inkMuted;
  ctx.font = '400 18px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText(dateLabel, sealX - 24, footerY + 104);

  return canvas;
}

export function downloadScrollPng(options: ScrollExportOptions): void {
  const canvas = renderScrollCanvas(options);
  const safeSeed = options.state.seed.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `lijing-suishan-${safeSeed}.png`;

  if (canvas.toBlob) {
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }, 'image/png');
  } else {
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = filename;
    a.click();
  }
}
