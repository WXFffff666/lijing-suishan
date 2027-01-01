import React, { useEffect, useRef } from 'react';
import { rotateEdges } from '@/engine/hex';
import type { SeasonId, TileDraft } from '@/engine/types';
import { drawHexTile, drawQuestSeal } from '@/render/tilePainter';

interface TilePreviewCanvasProps {
  draft: TileDraft;
  rotation: number;
  season: SeasonId;
  size: number;
  className?: string;
}

/** Renders a hand or queue tile draft using the exact same canvas painter as the board. */
export const TilePreviewCanvas: React.FC<TilePreviewCanvasProps> = ({
  draft,
  rotation,
  season,
  size,
  className = '',
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size, size);

    const edges = rotateEdges(draft.edges, rotation);
    const radius = size * 0.44;
    drawHexTile(ctx, {
      cx: size / 2,
      cy: size / 2,
      radius,
      edges,
      artSeed: draft.artSeed,
      season,
      time: 0.4,
    });

    if (draft.quest) {
      if (size < 56) {
        // Minimalist vermilion corner dot on compact queue previews so terrain stays legible
        ctx.save();
        ctx.fillStyle = '#b83b2c';
        ctx.strokeStyle = '#f8ecd4';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(size - 9, 9, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else {
        drawQuestSeal(ctx, {
          cx: size / 2,
          cy: size / 2 - radius * 0.02,
          radius: radius * 0.82,
          quest: { ...draft.quest, status: 'active' },
          currentCount: 0,
          openEdges: 1,
          season,
          time: 0,
        });
      }
    }

    ctx.restore();
  }, [draft, rotation, season, size]);

  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size }}
      className={`block shrink-0 ${className}`}
      aria-label={`画片预览：${draft.epithet}`}
    />
  );
};
