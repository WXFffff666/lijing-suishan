import React, { useEffect, useMemo, useRef } from 'react';
import {
  computeClusters,
  deriveStats,
  evaluatePlacement,
  getValidPlacements,
} from '@/engine/game';
import { axialToPixel, keyOf, pixelToAxial } from '@/engine/hex';
import { SEASON_META } from '@/engine/poems';
import { hashFloat } from '@/engine/rng';
import type { AxialCoord, GameState, PlacementPreview } from '@/engine/types';
import {
  drawHexTile,
  drawLandmark,
  drawPlacementEdgeFeedback,
  drawQuestSeal,
  getNeighborEdgeTerrains,
  getPaperPatternCanvas,
  traceHexPath,
} from './tilePainter';

export interface CameraHandle {
  resetView: () => void;
  zoomBy: (factor: number) => void;
  focusCoord: (coord: AxialCoord) => void;
}

interface BoardCanvasProps {
  state: GameState;
  showValidHints: boolean;
  selectedKey: string | null;
  onPlace: (coord: AxialCoord) => void;
  onRotate: (delta: number) => void;
  onSelectTile: (key: string | null) => void;
  onHoverPreviewChange?: (preview: PlacementPreview | null) => void;
  cameraRef?: React.MutableRefObject<CameraHandle | null>;
}

interface FloatingNotice {
  id: number;
  wx: number;
  wy: number;
  text: string;
  subtext?: string;
  accent: boolean;
  bornAt: number;
}

interface InkRipple {
  wx: number;
  wy: number;
  bornAt: number;
  golden: boolean;
}

const BASE_HEX_RADIUS = 56;
const MIN_ZOOM = 0.42;
const MAX_ZOOM = 2.15;

export const BoardCanvas: React.FC<BoardCanvasProps> = ({
  state,
  showValidHints,
  selectedKey,
  onPlace,
  onRotate,
  onSelectTile,
  onHoverPreviewChange,
  cameraRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(state);
  const showHintsRef = useRef(showValidHints);
  const selectedKeyRef = useRef(selectedKey);
  stateRef.current = state;
  showHintsRef.current = showValidHints;
  selectedKeyRef.current = selectedKey;

  const cam = useRef({
    x: 0,
    y: 0,
    zoom: 1.05,
    targetX: 0,
    targetY: 0,
    targetZoom: 1.05,
  });

  const hoverCoordRef = useRef<AxialCoord | null>(null);
  const lastReportedHoverKey = useRef<string>('');
  const ripplesRef = useRef<InkRipple[]>([]);
  const noticesRef = useRef<FloatingNotice[]>([]);
  const lastFeedbackTurnRef = useRef<number>(0);

  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    camStartX: number;
    camStartY: number;
    moved: boolean;
    button: number;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    camStartX: 0,
    camStartY: 0,
    moved: false,
    button: 0,
  });

  const validCoords = useMemo(() => getValidPlacements(state.board), [state.board]);
  const validKeySet = useMemo(
    () => new Set(validCoords.map((c) => keyOf(c.q, c.r))),
    [validCoords],
  );
  const derived = useMemo(() => deriveStats(state.board), [state.board]);
  const clusterMap = useMemo(
    () => computeClusters(state.board).clusterByTileAndTerrain,
    [state.board],
  );

  const validCoordsRef = useRef(validCoords);
  const validKeySetRef = useRef(validKeySet);
  const derivedRef = useRef(derived);
  const clusterMapRef = useRef(clusterMap);
  validCoordsRef.current = validCoords;
  validKeySetRef.current = validKeySet;
  derivedRef.current = derived;
  clusterMapRef.current = clusterMap;

  // Trigger ink ripples and floating notices on new placement feedback
  useEffect(() => {
    const fb = state.lastFeedback;
    if (!fb || fb.turn === lastFeedbackTurnRef.current) return;
    lastFeedbackTurnRef.current = fb.turn;

    const now = performance.now() / 1000;
    const p = axialToPixel(fb.coord, BASE_HEX_RADIUS);
    const isGolden = fb.perfectKeys.length > 0 || fb.completedQuests.length > 0;
    ripplesRef.current.push({ wx: p.x, wy: p.y, bornAt: now, golden: isGolden });

    const tags: string[] = [];
    if (fb.perfectKeys.length > 0) tags.push('天衣无缝');
    else if (fb.harmonyTriggered) tags.push('佳构');
    if (fb.completedQuests.length > 0) tags.push('雅题成章');
    if (fb.newLandmarks.length > 0) tags.push(fb.newLandmarks[0]!.title);

    const tileBonus = fb.tileReward > 0 ? ` · +${fb.tileReward} 画片` : '';
    noticesRef.current.push({
      id: fb.turn,
      wx: p.x,
      wy: p.y - 18,
      text: `+${fb.scoreGain}${tileBonus}`,
      subtext: tags.length > 0 ? tags.join(' · ') : undefined,
      accent: isGolden,
      bornAt: now,
    });
  }, [state.lastFeedback]);

  // Expose camera actions to parent HUD
  useEffect(() => {
    if (!cameraRef) return;
    cameraRef.current = {
      resetView: () => {
        const tiles = Object.values(stateRef.current.board);
        if (tiles.length === 0) {
          cam.current.targetX = 0;
          cam.current.targetY = 0;
          cam.current.targetZoom = 1.05;
          return;
        }
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        for (const t of tiles) {
          const p = axialToPixel({ q: t.q, r: t.r }, BASE_HEX_RADIUS);
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
        }
        const canvas = canvasRef.current;
        const vw = canvas ? canvas.clientWidth : 1000;
        const vh = canvas ? canvas.clientHeight : 700;
        const spanW = Math.max(360, maxX - minX + BASE_HEX_RADIUS * 5);
        const spanH = Math.max(300, maxY - minY + BASE_HEX_RADIUS * 5);
        const fitZoom = Math.min(1.2, Math.max(MIN_ZOOM, Math.min(vw / spanW, vh / spanH)));
        cam.current.targetX = (minX + maxX) / 2;
        cam.current.targetY = (minY + maxY) / 2;
        cam.current.targetZoom = fitZoom;
      },
      zoomBy: (factor: number) => {
        cam.current.targetZoom = Math.min(
          MAX_ZOOM,
          Math.max(MIN_ZOOM, cam.current.targetZoom * factor),
        );
      },
      focusCoord: (coord: AxialCoord) => {
        const p = axialToPixel(coord, BASE_HEX_RADIUS);
        cam.current.targetX = p.x;
        cam.current.targetY = p.y;
        cam.current.targetZoom = Math.max(cam.current.targetZoom, 1.05);
      },
    };
  }, [cameraRef]);

  // Re-notify hover preview if rotation or board changed while mouse stays still
  useEffect(() => {
    const hc = hoverCoordRef.current;
    if (!onHoverPreviewChange) return;
    if (!hc || state.gameOver || !validKeySet.has(keyOf(hc.q, hc.r))) {
      onHoverPreviewChange(null);
      return;
    }
    onHoverPreviewChange(evaluatePlacement(state, hc, state.rotation));
  }, [state, validKeySet, onHoverPreviewChange]);

  // Single RAF render loop with clamped dt and capped DPR
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const draw = (ts: number) => {
      const rawDt = (ts - lastTs) / 1000;
      lastTs = ts;
      const dt = Math.min(rawDt, 0.05);
      const time = ts / 1000;

      // Smooth camera interpolation
      const lerp = 1 - Math.exp(-12 * dt);
      const c = cam.current;
      c.x += (c.targetX - c.x) * lerp;
      c.y += (c.targetY - c.y) * lerp;
      c.zoom += (c.targetZoom - c.zoom) * lerp;

      const curState = stateRef.current;
      const sm = SEASON_META[curState.season];
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const viewW = canvas.width / dpr;
      const viewH = canvas.height / dpr;

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Paper background
      const paperCanvas = getPaperPatternCanvas(curState.season);
      if (paperCanvas) {
        const pat = ctx.createPattern(paperCanvas, 'repeat');
        if (pat) {
          ctx.fillStyle = pat;
          ctx.fillRect(0, 0, viewW, viewH);
        }
      } else {
        ctx.fillStyle = sm.paperBg;
        ctx.fillRect(0, 0, viewW, viewH);
      }

      // Soft ambient radial paper vignette
      const vig = ctx.createRadialGradient(
        viewW * 0.5,
        viewH * 0.45,
        Math.min(viewW, viewH) * 0.16,
        viewW * 0.5,
        viewH * 0.5,
        Math.max(viewW, viewH) * 0.72,
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, sm.isDark ? 'rgba(4, 8, 15, 0.55)' : 'rgba(104, 88, 62, 0.14)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, viewW, viewH);

      // 2. World transform
      ctx.save();
      ctx.translate(viewW / 2, viewH / 2);
      ctx.scale(c.zoom, c.zoom);
      ctx.translate(-c.x, -c.y);

      // Viewport culling bounds in world coordinates
      const halfW = viewW / (2 * c.zoom) + BASE_HEX_RADIUS * 2.5;
      const halfH = viewH / (2 * c.zoom) + BASE_HEX_RADIUS * 2.5;

      // 2a. Valid empty placement slots
      const hc = hoverCoordRef.current;
      const hoverKey = hc ? keyOf(hc.q, hc.r) : null;
      const activePreview: PlacementPreview | null =
        hc && !curState.gameOver && validKeySetRef.current.has(hoverKey!)
          ? evaluatePlacement(curState, hc, curState.rotation)
          : null;

      if (showHintsRef.current && !curState.gameOver) {
        const pulse = 0.78 + Math.sin(time * 2.4) * 0.22;
        for (const vc of validCoordsRef.current) {
          const p = axialToPixel(vc, BASE_HEX_RADIUS);
          if (
            p.x < c.x - halfW ||
            p.x > c.x + halfW ||
            p.y < c.y - halfH ||
            p.y > c.y + halfH
          ) {
            continue;
          }
          const vk = keyOf(vc.q, vc.r);
          const isHovered = vk === hoverKey;

          traceHexPath(ctx, p.x, p.y, BASE_HEX_RADIUS * 0.94);
          ctx.fillStyle = sm.validFill;
          ctx.fill();
          ctx.strokeStyle = sm.validStroke;
          ctx.globalAlpha = isHovered ? 0.95 : 0.65 * pulse;
          ctx.lineWidth = isHovered ? 2 : 1.25;
          ctx.setLineDash(isHovered ? [] : [5, 5]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = 1;
        }
      }

      // 2b. Placed tiles
      const board = curState.board;
      const selKey = selectedKeyRef.current;
      for (const [tKey, tile] of Object.entries(board)) {
        const p = axialToPixel({ q: tile.q, r: tile.r }, BASE_HEX_RADIUS);
        if (
          p.x < c.x - halfW ||
          p.x > c.x + halfW ||
          p.y < c.y - halfH ||
          p.y > c.y + halfH
        ) {
          continue;
        }
        drawHexTile(ctx, {
          cx: p.x,
          cy: p.y,
          radius: BASE_HEX_RADIUS,
          edges: tile.edges,
          artSeed: tile.artSeed,
          season: curState.season,
          time,
          perfected: tile.perfected,
          neighborEdges: getNeighborEdgeTerrains(board, tile),
          isSelected: selKey === tKey,
        });
      }

      // 2c. Hovered ghost tile + edge match indicators
      const handTile = curState.queue[0];
      if (activePreview && activePreview.valid && handTile) {
        const hp = axialToPixel(activePreview.coord, BASE_HEX_RADIUS);
        drawHexTile(ctx, {
          cx: hp.x,
          cy: hp.y,
          radius: BASE_HEX_RADIUS,
          edges: activePreview.edges,
          artSeed: handTile.artSeed,
          season: curState.season,
          time,
          ghostAlpha: 0.86,
        });
        drawPlacementEdgeFeedback(
          ctx,
          hp.x,
          hp.y,
          BASE_HEX_RADIUS,
          activePreview.edgeEvals,
          activePreview.selfPerfect,
        );

        // Compact floating score badge above hover hex
        const badgeText =
          activePreview.perfectCount > 0
            ? `+${activePreview.totalScoreGain} · 天衣无缝`
            : activePreview.completedQuests.length > 0
              ? `+${activePreview.totalScoreGain} · 成章`
              : activePreview.harmonyBonus > 0
                ? `+${activePreview.totalScoreGain} · 佳构`
                : `+${activePreview.totalScoreGain}`;

        ctx.save();
        ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
        const bw = ctx.measureText(badgeText).width + 18;
        const bh = 24;
        const bx = hp.x;
        const by = hp.y - BASE_HEX_RADIUS * 0.98;
        ctx.fillStyle =
          activePreview.perfectCount > 0 || activePreview.completedQuests.length > 0
            ? '#b83b2c'
            : sm.isDark
              ? 'rgba(18, 26, 37, 0.94)'
              : 'rgba(34, 43, 40, 0.9)';
        ctx.beginPath();
        ctx.roundRect(bx - bw / 2, by - bh / 2, bw, bh, 12);
        ctx.fill();
        ctx.fillStyle = '#faf3e4';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeText, bx, by + 0.5);
        ctx.restore();
      }

      // 2d. Landmarks
      const showLandmarkLabels = c.zoom >= 0.78;
      for (const lm of derivedRef.current.landmarks) {
        const p = axialToPixel({ q: lm.q, r: lm.r }, BASE_HEX_RADIUS);
        if (
          p.x < c.x - halfW ||
          p.x > c.x + halfW ||
          p.y < c.y - halfH ||
          p.y > c.y + halfH
        ) {
          continue;
        }
        drawLandmark(
          ctx,
          p.x,
          p.y,
          BASE_HEX_RADIUS,
          lm,
          curState.season,
          time,
          showLandmarkLabels,
        );
      }

      // 2e. Active vermilion quest seals
      const previewOutcomeByTile = new Map<string, 'progress' | 'complete' | 'fail'>();
      if (activePreview) {
        for (const qd of activePreview.questDeltas) {
          if (qd.outcome !== 'unchanged') {
            previewOutcomeByTile.set(qd.tileKey, qd.outcome);
          }
        }
      }

      for (const [tKey, tile] of Object.entries(board)) {
        if (!tile.quest || tile.quest.status !== 'active') continue;
        const p = axialToPixel({ q: tile.q, r: tile.r }, BASE_HEX_RADIUS);
        const cluster = clusterMapRef.current.get(`${tKey}|${tile.quest.terrain}`);
        drawQuestSeal(ctx, {
          cx: p.x,
          cy: p.y,
          radius: BASE_HEX_RADIUS,
          quest: tile.quest,
          currentCount: cluster ? cluster.size : 1,
          openEdges: cluster ? cluster.openEdges : 0,
          season: curState.season,
          time,
          previewOutcome: previewOutcomeByTile.get(tKey),
        });
      }

      // 2f. Ink placement ripples
      const activeRipples: InkRipple[] = [];
      for (const rip of ripplesRef.current) {
        const age = time - rip.bornAt;
        if (age > 1.15) continue;
        activeRipples.push(rip);
        const prog = age / 1.15;
        const r = BASE_HEX_RADIUS * (0.75 + prog * 1.15);
        traceHexPath(ctx, rip.wx, rip.wy, r);
        ctx.strokeStyle = rip.golden
          ? `rgba(227, 167, 52, ${(1 - prog) * 0.85})`
          : `rgba(52, 107, 95, ${(1 - prog) * 0.65})`;
        ctx.lineWidth = (1 - prog) * 3.5 + 0.5;
        ctx.stroke();
      }
      ripplesRef.current = activeRipples;

      // 2g. Floating score / milestone notices
      const activeNotices: FloatingNotice[] = [];
      for (const notice of noticesRef.current) {
        const age = time - notice.bornAt;
        if (age > 1.8) continue;
        activeNotices.push(notice);
        const prog = age / 1.8;
        const alpha = prog < 0.2 ? prog / 0.2 : 1 - (prog - 0.2) / 0.8;
        const ny = notice.wy - prog * 44;

        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 16px ui-sans-serif, system-ui, sans-serif';
        ctx.fillStyle = notice.accent ? '#c93c2b' : sm.inkPrimary;
        ctx.fillText(notice.text, notice.wx, ny);
        if (notice.subtext) {
          ctx.font = '600 13px "STKaiti", "Songti SC", serif';
          ctx.fillStyle = notice.accent ? '#b87c1e' : sm.inkMuted;
          ctx.fillText(notice.subtext, notice.wx, ny - 18);
        }
        ctx.restore();
      }
      noticesRef.current = activeNotices;

      ctx.restore(); // end world transform

      // 3. Deterministic seasonal atmospheric particles (screen-space, subtle & serene)
      const particleCount = curState.season === 'winter' ? 28 : 18;
      for (let i = 0; i < particleCount; i++) {
        const baseX = hashFloat(4049, i * 4);
        const baseY = hashFloat(4049, i * 4 + 1);
        const speed = 0.012 + hashFloat(4049, i * 4 + 2) * 0.018;
        const size = 1.6 + hashFloat(4049, i * 4 + 3) * 2.4;

        const isLantern = curState.season === 'lantern';
        const px =
          ((baseX + time * (isLantern ? 0.004 : 0.012) + Math.sin(time * 0.7 + i) * 0.015) % 1 +
            1) %
          1;
        const py =
          ((baseY + (isLantern ? -time * speed : time * speed)) % 1 + 1) % 1;

        const sx = px * viewW;
        const sy = py * viewH;

        ctx.save();
        if (curState.season === 'lantern') {
          ctx.fillStyle = 'rgba(255, 206, 112, 0.55)';
          ctx.shadowColor = 'rgba(255, 186, 80, 0.8)';
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.arc(sx, sy, size * 0.85, 0, Math.PI * 2);
          ctx.fill();
        } else if (curState.season === 'autumn') {
          ctx.translate(sx, sy);
          ctx.rotate(time + i);
          ctx.fillStyle = i % 2 === 0 ? 'rgba(196, 114, 44, 0.36)' : 'rgba(218, 162, 62, 0.34)';
          ctx.beginPath();
          ctx.ellipse(0, 0, size * 1.4, size * 0.7, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (curState.season === 'winter') {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
          ctx.beginPath();
          ctx.arc(sx, sy, size * 0.9, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(72, 128, 108, 0.16)';
          ctx.beginPath();
          ctx.arc(sx, sy, size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const screenToWorld = (clientX: number, clientY: number): { x: number; y: number } => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const c = cam.current;
    return {
      x: (sx - rect.width / 2) / c.zoom + c.x,
      y: (sy - rect.height / 2) / c.zoom + c.y,
    };
  };

  const updateHover = (clientX: number, clientY: number) => {
    const w = screenToWorld(clientX, clientY);
    const coord = pixelToAxial(w.x, w.y, BASE_HEX_RADIUS);
    hoverCoordRef.current = coord;
    const k = `${coord.q},${coord.r}:${stateRef.current.rotation}`;
    if (k !== lastReportedHoverKey.current) {
      lastReportedHoverKey.current = k;
      if (onHoverPreviewChange) {
        if (!stateRef.current.gameOver && validKeySetRef.current.has(keyOf(coord.q, coord.r))) {
          onHoverPreviewChange(evaluatePlacement(stateRef.current, coord, stateRef.current.rotation));
        } else {
          onHoverPreviewChange(null);
        }
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      camStartX: cam.current.targetX,
      camStartY: cam.current.targetY,
      moved: false,
      button: e.button,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current.active && dragRef.current.pointerId === e.pointerId) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 6) {
        dragRef.current.moved = true;
      }
      if (dragRef.current.moved) {
        cam.current.targetX = dragRef.current.camStartX - dx / cam.current.zoom;
        cam.current.targetY = dragRef.current.camStartY - dy / cam.current.zoom;
        return;
      }
    }
    updateHover(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;
    drag.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (drag.moved) return;

    // Right click (without drag) rotates tile clockwise
    if (drag.button === 2) {
      onRotate(1);
      return;
    }

    if (drag.button !== 0) return;

    const w = screenToWorld(e.clientX, e.clientY);
    const coord = pixelToAxial(w.x, w.y, BASE_HEX_RADIUS);
    const k = keyOf(coord.q, coord.r);

    if (!stateRef.current.gameOver && validKeySetRef.current.has(k)) {
      onSelectTile(null);
      onPlace(coord);
    } else if (stateRef.current.board[k]) {
      onSelectTile(selectedKeyRef.current === k ? null : k);
    } else {
      onSelectTile(null);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (e.shiftKey) {
      onRotate(e.deltaY > 0 ? 1 : -1);
      return;
    }
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    const before = screenToWorld(e.clientX, e.clientY);
    const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, cam.current.targetZoom * factor));
    const ratio = nextZoom / cam.current.targetZoom;
    cam.current.targetZoom = nextZoom;
    cam.current.targetX = before.x - (before.x - cam.current.targetX) / ratio;
    cam.current.targetY = before.y - (before.y - cam.current.targetY) / ratio;
  };

  return (
    <canvas
      ref={canvasRef}
      className="block h-full w-full cursor-grab touch-none active:cursor-grabbing"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={(e) => {
        if (dragRef.current.pointerId === e.pointerId) dragRef.current.active = false;
      }}
      onPointerLeave={() => {
        hoverCoordRef.current = null;
        lastReportedHoverKey.current = '';
        onHoverPreviewChange?.(null);
      }}
      onWheel={handleWheel}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="漓境岁山山水画卷棋盘"
    />
  );
};
