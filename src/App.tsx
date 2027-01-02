import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '@/audio/soundEngine';
import {
  BookIcon,
  CenterIcon,
  EyeIcon,
  GalleryIcon,
  GridHintIcon,
  HelpIcon,
  RotateLeftIcon,
  RotateRightIcon,
  ScrollIcon,
  SeedIcon,
  SoundOffIcon,
  SoundOnIcon,
  TerrainIcon,
  UndoIcon,
  WindIcon,
} from '@/components/Icons';
import {
  GalleryModal,
  GameOverModal,
  HelpModal,
  NewGameModal,
  ScrollExportModal,
} from '@/components/Modals';
import { TilePreviewCanvas } from '@/components/TilePreviewCanvas';
import {
  computeClusters,
  continueInZenMode,
  createInitialState,
  deriveStats,
  placeTile,
  rotateHand,
  setSeason,
  undoLastMove,
} from '@/engine/game';
import { parseKey } from '@/engine/hex';
import {
  FEATURED_TERRAINS,
  LANDMARK_RULES,
  SEASON_META,
  SEASON_ORDER,
  TERRAIN_META,
  getTodaySeedString,
} from '@/engine/poems';
import {
  deleteGalleryEntry,
  loadGallery,
  loadGameState,
  loadPrefs,
  saveGameState,
  savePrefs,
  saveToGallery,
} from '@/engine/storage';
import type {
  AxialCoord,
  GalleryEntry,
  GameMode,
  GameState,
  PlacementPreview,
  SeasonId,
} from '@/engine/types';
import { BoardCanvas, type CameraHandle } from '@/render/BoardCanvas';

type ActiveModal = 'none' | 'new' | 'export' | 'gallery' | 'help' | 'gameover';

function bootInitialState(): GameState {
  // 1. Respect shared URL parameters (?seed=...&mode=...). Matching saves resume rather than reset.
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const urlSeed = params.get('seed')?.trim();
    const urlMode = params.get('mode');
    if (urlSeed) {
      const mode: GameMode =
        urlMode === 'daily' || urlMode === 'zen' || urlMode === 'classic'
          ? urlMode
          : 'classic';
      const saved = loadGameState();
      if (saved?.seed === urlSeed && saved.mode === mode) return saved;
      return createInitialState({ seed: urlSeed, mode });
    }
  }

  // 2. Restore saved local session if present
  const saved = loadGameState();
  if (saved) return saved;

  // 3. First-time boot: today's deterministic seed (2027-01-01 New Year opener!)
  return createInitialState({
    seed: getTodaySeedString(),
    mode: 'daily',
  });
}

export const App: React.FC = () => {
  const [state, setState] = useState<GameState>(() => bootInitialState());
  const [prefs, setPrefs] = useState(() => loadPrefs());
  const [gallery, setGallery] = useState<GalleryEntry[]>(() => loadGallery());
  const [activeModal, setActiveModal] = useState<ActiveModal>('none');
  const [hoverPreview, setHoverPreview] = useState<PlacementPreview | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [immersive, setImmersive] = useState(false);
  const [ledgerOpen, setLedgerOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const cameraRef = useRef<CameraHandle | null>(null);
  const topHudRef = useRef<HTMLDivElement | null>(null);
  const handHudRef = useRef<HTMLElement | null>(null);
  const [hud, setHud] = useState({ top: 180, bottom: 130, compact: false });

  // Measure the actual wrapping toolbars instead of guessing fixed top offsets.
  // At 320px the two tool rows + season row otherwise sit underneath the ledger.
  useEffect(() => {
    if (immersive) return;
    const update = () => {
      const top = Math.ceil((topHudRef.current?.getBoundingClientRect().bottom ?? 172) + 8);
      const bottom = Math.ceil(window.innerHeight - (handHudRef.current?.getBoundingClientRect().top ?? window.innerHeight - 120) + 8);
      const compact = window.innerWidth < 1024;
      setHud(prev => prev.top === top && prev.bottom === bottom && prev.compact === compact ? prev : { top, bottom, compact });
    };
    const observer = new ResizeObserver(update);
    if (topHudRef.current) observer.observe(topHudRef.current);
    if (handHudRef.current) observer.observe(handHudRef.current);
    window.addEventListener('resize', update);
    update();
    return () => { observer.disconnect(); window.removeEventListener('resize', update); };
  }, [immersive]);
  const prevGameOverRef = useRef(state.gameOver);

  const seasonMeta = SEASON_META[state.season];
  const isDark = seasonMeta.isDark;
  const stats = useMemo(() => deriveStats(state.board), [state.board]);
  const clusterMap = useMemo(
    () => computeClusters(state.board).clusterByTileAndTerrain,
    [state.board],
  );

  // Sync audio preferences to soundEngine
  useEffect(() => {
    soundEngine.setEnabled(prefs.soundEnabled);
    soundEngine.setAmbience(prefs.ambienceEnabled);
    savePrefs(prefs);
  }, [prefs]);

  // Persist game state on changes
  useEffect(() => {
    saveGameState(state);
    // A shared seed is a one-time selection, not an instruction to wipe the
    // current session on every reload. Preserve unrelated query parameters.
    const url = new URL(window.location.href);
    if (url.searchParams.get('seed')?.trim()) {
      url.searchParams.delete('seed');
      url.searchParams.delete('mode');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    }
  }, [state]);

  // Open end-of-scroll celebration modal once when gameOver transitions false -> true
  useEffect(() => {
    if (state.gameOver && !prevGameOverRef.current) {
      setGallery(saveToGallery(state, prefs.signature));
      setActiveModal('gameover');
    }
    prevGameOverRef.current = state.gameOver;
  }, [state, prefs.signature]);

  // Sync document theme-color for polished browser chrome
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', seasonMeta.paperBg);
  }, [seasonMeta.paperBg]);

  const handlePlace = useCallback((coord: AxialCoord) => {
    setState((prev) => {
      const next = placeTile(prev, coord, prev.rotation);
      if (next === prev) return prev;
      const fb = next.lastFeedback;
      if (fb) {
        if (fb.perfectKeys.length > 0) {
          soundEngine.playPerfect();
        } else if (fb.completedQuests.length > 0) {
          soundEngine.playQuestComplete();
        } else {
          soundEngine.playPlace(fb.matchedCount, fb.matchedCount === 0);
        }
      }
      return next;
    });
  }, []);

  const handleRotate = useCallback((delta: number) => {
    soundEngine.playRotate();
    setState((prev) => rotateHand(prev, delta));
  }, []);

  const handleUndo = useCallback(() => {
    setState((prev) => {
      if (prev.undoStack.length === 0) return prev;
      soundEngine.playUndo();
      return undoLastMove(prev);
    });
    setSelectedKey(null);
  }, []);

  const handleSeasonChange = useCallback((season: SeasonId) => {
    soundEngine.playRotate();
    setState((prev) => setSeason(prev, season));
  }, []);

  const handleStartNewGame = useCallback((options: { seed: string; mode: GameMode }) => {
    const fresh = createInitialState(options);
    setState(fresh);
    setSelectedKey(null);
    setHoverPreview(null);
    setBannerDismissed(false);
    // Clear URL query so refresh persists cleanly
    if (typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    setTimeout(() => cameraRef.current?.resetView(), 30);
  }, []);

  const handleContinueZen = useCallback(() => {
    setState((prev) => continueInZenMode(prev));
    setActiveModal('none');
  }, []);

  const handleSaveGallery = useCallback(() => {
    setGallery(saveToGallery(state, prefs.signature));
  }, [state, prefs.signature]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (activeModal !== 'none') return;

      const key = e.key.toLowerCase();
      if (key === 'r' || key === 'e') {
        e.preventDefault();
        handleRotate(1);
      } else if (key === 'q') {
        e.preventDefault();
        handleRotate(-1);
      } else if (key === 'z') {
        e.preventDefault();
        handleUndo();
      } else if (e.code === 'Space') {
        e.preventDefault();
        cameraRef.current?.resetView();
      } else if (key === 'h') {
        e.preventDefault();
        setImmersive((v) => !v);
      } else if (key === 'm') {
        e.preventDefault();
        setPrefs((p) => ({ ...p, soundEnabled: !p.soundEnabled }));
      } else if (e.key === '?' || (key === '/' && e.shiftKey)) {
        e.preventDefault();
        setActiveModal('help');
      } else if (key >= '1' && key <= '5') {
        const idx = Number(key) - 1;
        const s = SEASON_ORDER[idx];
        if (s) handleSeasonChange(s);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal, handleRotate, handleUndo, handleSeasonChange]);

  const activeQuestTiles = useMemo(
    () =>
      Object.entries(state.board)
        .filter(([, t]) => t.quest?.status === 'active')
        .map(([k, t]) => {
          const cluster = clusterMap.get(`${k}|${t.quest!.terrain}`);
          return {
            key: k,
            tile: t,
            quest: t.quest!,
            currentCount: cluster ? cluster.size : 1,
            openEdges: cluster ? cluster.openEdges : 0,
          };
        }),
    [state.board, clusterMap],
  );

  const selectedTile = selectedKey ? state.board[selectedKey] ?? null : null;
  const currentDraft = state.queue[0] ?? null;
  const upcomingDrafts = state.queue.slice(1, 3);
  const panelClass = isDark ? 'paper-panel-dark' : 'paper-panel';

  return (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{ backgroundColor: seasonMeta.paperBg, color: seasonMeta.inkPrimary }}
    >
      {/* Full-viewport interactive landscape canvas */}
      <BoardCanvas
        state={state}
        showValidHints={prefs.showValidHints}
        selectedKey={selectedKey}
        onPlace={handlePlace}
        onRotate={handleRotate}
        onSelectTile={setSelectedKey}
        onHoverPreviewChange={setHoverPreview}
        cameraRef={cameraRef}
      />

      {/* Immersive restore pill */}
      {immersive && (
        <button
          type="button"
          onClick={() => setImmersive(false)}
          className={`${panelClass} fixed right-4 bottom-4 z-30 flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium transition hover:scale-[1.02]`}
        >
          <EyeIcon className="h-3.5 w-3.5" />
          <span>恢复卷面（H）</span>
        </button>
      )}

      {!immersive && (
        <>
          {/* UNIFIED RESPONSIVE TOP BAR: never collides at tablet or mobile widths */}
          <div ref={topHudRef} className="pointer-events-none fixed inset-x-3 top-3 z-20 flex flex-wrap items-start justify-between gap-2 sm:inset-x-4 sm:top-4">
            {/* TOP-LEFT: Title Cartouche & Live Derived Stats */}
            <header className="flex max-w-full flex-col gap-2">
              <div className={`${panelClass} pointer-events-auto flex flex-wrap items-center gap-3 rounded-2xl px-4 py-2.5`}>
                <div className="flex items-center gap-2.5">
                  <div className="vermilion-seal flex h-9 w-6 shrink-0 flex-col items-center justify-center rounded-sm font-brush text-[10px] leading-tight">
                    <span>岁</span>
                    <span>山</span>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h1 className="font-brush text-lg leading-none font-semibold tracking-wider sm:text-xl">
                        漓境 · 岁山
                      </h1>
                      <span
                        className={`max-w-[94px] truncate rounded-full px-2 py-0.5 font-mono text-[10px] sm:max-w-[160px] ${
                          isDark ? 'bg-amber-200/12 text-amber-200' : 'bg-emerald-950/8 text-emerald-950/80'
                        }`}
                      >
                        {state.seed}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] opacity-70">
                      {state.mode === 'daily'
                        ? '每日一画'
                        : state.mode === 'zen'
                          ? '无尽卧游'
                          : '岁时弈局'}
                      {' · '}
                      {seasonMeta.name}
                    </div>
                  </div>
                </div>

                <div
                  className={`hidden h-7 w-px sm:block ${
                    isDark ? 'bg-amber-200/15' : 'bg-stone-800/12'
                  }`}
                />

                {/* Honest derived metrics */}
                <div className="flex items-center gap-3.5 text-center sm:gap-4">
                  <div>
                    <div className="font-brush text-lg leading-none font-bold tabular-nums">
                      {state.score}
                    </div>
                    <div className="mt-0.5 text-[10px] opacity-65">气韵</div>
                  </div>
                  <div>
                    <div className="font-brush text-lg leading-none font-bold tabular-nums">
                      {state.mode === 'zen' ? '∞' : state.remainingTiles}
                    </div>
                    <div className="mt-0.5 text-[10px] opacity-65">余片</div>
                  </div>
                  <div>
                    <div className="font-brush text-lg leading-none font-bold tabular-nums">
                      {stats.completedQuestCount}
                    </div>
                    <div className="mt-0.5 text-[10px] opacity-65">成章</div>
                  </div>
                  <div>
                    <div className="font-brush text-lg leading-none font-bold tabular-nums">
                      {stats.perfectCount}
                    </div>
                    <div className="mt-0.5 text-[10px] opacity-65">无缝</div>
                  </div>
                </div>
              </div>

              {/* Special Seed / 2027 New Year Inscription Ribbon */}
              {state.specialProfile && !bannerDismissed && (
                <div
                  className={`${panelClass} pointer-events-auto flex items-center justify-between gap-3 rounded-xl px-3.5 py-2 text-xs`}
                >
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-[#b83b2c]" />
                    <span className="font-brush text-sm font-semibold">
                      {state.specialProfile.title}
                    </span>
                    <span className="hidden opacity-75 sm:inline">
                      {state.specialProfile.inscription}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBannerDismissed(true)}
                    className="text-[11px] opacity-55 transition hover:opacity-100"
                  >
                    收起
                  </button>
                </div>
              )}
            </header>

            {/* TOP-RIGHT: Season Selector & Action Toolbar */}
            <nav
              aria-label="画卷工具栏"
              className="flex flex-col items-end gap-2"
            >
              <div className={`${panelClass} pointer-events-auto flex flex-wrap items-center justify-end gap-1 rounded-2xl p-1.5`}>
                {/* Season switcher pills (1-5) */}
                <div
                  className={`mr-1 hidden items-center gap-0.5 rounded-xl p-0.5 xl:flex ${
                    isDark ? 'bg-white/6' : 'bg-stone-900/6'
                  }`}
                  role="group"
                  aria-label="切换岁时画境"
                >
                  {SEASON_ORDER.map((sid) => {
                    const active = state.season === sid;
                    const short = SEASON_META[sid].name.slice(0, 2);
                    return (
                      <button
                        key={sid}
                        type="button"
                        onClick={() => handleSeasonChange(sid)}
                        title={`${SEASON_META[sid].name} · ${SEASON_META[sid].subtitle}`}
                        className={`rounded-lg px-2.5 py-1 font-brush text-xs transition ${
                          active
                            ? 'vermilion-seal font-semibold'
                            : isDark
                              ? 'text-stone-300 hover:bg-white/10'
                              : 'text-stone-700 hover:bg-stone-900/8'
                        }`}
                      >
                        {short}
                      </button>
                    );
                  })}
                </div>

                <ToolButton
                  isDark={isDark}
                  label="新局 / 种子"
                  onClick={() => setActiveModal('new')}
                  icon={<SeedIcon />}
                  showText
                />
                <ToolButton
                  isDark={isDark}
                  label="落款成画"
                  onClick={() => setActiveModal('export')}
                  icon={<ScrollIcon />}
                  showText
                />
                <ToolButton
                  isDark={isDark}
                  label="书匣"
                  onClick={() => setActiveModal('gallery')}
                  icon={<GalleryIcon />}
                />
                <ToolButton
                  isDark={isDark}
                  label={prefs.soundEnabled ? '关闭琴音 (M)' : '开启琴音 (M)'}
                  active={prefs.soundEnabled}
                  onClick={() => setPrefs((p) => ({ ...p, soundEnabled: !p.soundEnabled }))}
                  icon={prefs.soundEnabled ? <SoundOnIcon /> : <SoundOffIcon />}
                />
                <ToolButton
                  isDark={isDark}
                  label={prefs.ambienceEnabled ? '关闭漓江微风' : '开启漓江微风'}
                  active={prefs.ambienceEnabled && prefs.soundEnabled}
                  onClick={() =>
                    setPrefs((p) => ({
                      ...p,
                      soundEnabled: !p.ambienceEnabled ? true : p.soundEnabled,
                      ambienceEnabled: !p.ambienceEnabled,
                    }))
                  }
                  icon={<WindIcon />}
                />
                <ToolButton
                  isDark={isDark}
                  label={prefs.showValidHints ? '隐藏落子虚线' : '显示落子虚线'}
                  active={prefs.showValidHints}
                  onClick={() => setPrefs((p) => ({ ...p, showValidHints: !p.showValidHints }))}
                  icon={<GridHintIcon />}
                />
                <ToolButton
                  isDark={isDark}
                  label="山水风物志"
                  active={ledgerOpen}
                  onClick={() => setLedgerOpen((v) => !v)}
                  icon={<BookIcon />}
                />
                <ToolButton
                  isDark={isDark}
                  label="沉浸观画 (H)"
                  onClick={() => setImmersive(true)}
                  icon={<EyeIcon />}
                />
                <ToolButton
                  isDark={isDark}
                  label="雅鉴与快捷键 (?)"
                  onClick={() => setActiveModal('help')}
                  icon={<HelpIcon />}
                />
              </div>

              {/* Compact season row on tablet / mobile */}
              <div className={`${panelClass} pointer-events-auto flex max-w-full flex-wrap items-center justify-end gap-0.5 rounded-xl p-1 xl:hidden`}>
                {SEASON_ORDER.map((sid) => {
                  const active = state.season === sid;
                  return (
                    <button
                      key={sid}
                      type="button"
                      onClick={() => handleSeasonChange(sid)}
                      className={`rounded-lg px-2 py-0.5 font-brush text-xs transition ${
                        active ? 'vermilion-seal font-semibold' : 'opacity-75'
                      }`}
                    >
                      {SEASON_META[sid].name.slice(0, 2)}
                    </button>
                  );
                })}
                <div className="ml-1 flex items-center gap-0.5 border-l border-current/15 pl-1 lg:hidden">
                  <button type="button" aria-label="放大画卷" onClick={() => cameraRef.current?.zoomBy(1.18)} className="rounded px-2 py-1 text-xs">+</button>
                  <button type="button" aria-label="缩小画卷" onClick={() => cameraRef.current?.zoomBy(1 / 1.18)} className="rounded px-2 py-1 text-xs">−</button>
                  <button type="button" aria-label="全景归位居中" onClick={() => cameraRef.current?.resetView()} className="rounded px-1.5 py-1"><CenterIcon className="h-3.5 w-3.5" /></button>
                </div>
              </div>
            </nav>
          </div>

          {/* RIGHT DRAWER: Scenic Ledger (Quests, Landmarks, Largest Clusters) */}
          {ledgerOpen && (
            <aside
              aria-label="山水风物志"
              className={`${panelClass} ink-scroll fixed right-3 z-20 w-64 max-w-[calc(100vw-24px)] overflow-y-auto rounded-2xl p-3.5 text-xs sm:right-4`}
              style={{ top: hud.top, maxHeight: `max(72px, calc(100dvh - ${hud.top + hud.bottom}px))` }}
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="font-brush text-sm font-semibold tracking-wider">山水风物志</span>
                <span className="opacity-60">共 {stats.tileCount} 景</span>
              </div>

              {/* Active Vermilion Quests */}
              <div className="mb-3">
                <div className="mb-1.5 text-[11px] font-medium opacity-70">
                  朱砂雅题（{activeQuestTiles.length}）
                </div>
                {state.mode === 'zen' ? (
                  <div className="rounded-xl border border-dashed border-current/15 px-2.5 py-2 text-[11px] opacity-65">
                    无尽卧游模式无雅题限制，可随心造山引水。
                  </div>
                ) : activeQuestTiles.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-current/15 px-2.5 py-2 text-[11px] opacity-65">
                    当前无待解雅题，新画片将续出题签。
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {activeQuestTiles.map((item) => {
                      const meta = TERRAIN_META[item.quest.terrain];
                      const pct = Math.min(100, Math.round((item.currentCount / item.quest.target) * 100));
                      return (
                        <button
                          key={item.quest.id}
                          type="button"
                          onClick={() =>
                            cameraRef.current?.focusCoord({ q: item.tile.q, r: item.tile.r })
                          }
                          className={`w-full rounded-xl border px-2.5 py-2 text-left transition ${
                            isDark
                              ? 'border-white/10 bg-white/4 hover:border-amber-200/35'
                              : 'border-stone-800/10 bg-white/55 hover:border-[#b83b2c]/45'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 font-medium">
                              <span
                                className="flex h-4 w-4 items-center justify-center rounded text-white"
                                style={{ backgroundColor: meta.swatch }}
                              >
                                <TerrainIcon terrain={item.quest.terrain} className="h-2.5 w-2.5" />
                              </span>
                              <span>
                                {meta.shortName}
                                {item.quest.kind === 'exact' ? ' · 圆满' : ' · 延展'}
                              </span>
                            </span>
                            <span className="font-mono font-semibold text-[#b83b2c]">
                              {item.quest.kind === 'exact' ? '=' : ''}
                              {item.currentCount}/{item.quest.target}
                            </span>
                          </div>
                          <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-current/10">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{ width: `${pct}%`, backgroundColor: meta.swatch }}
                            />
                          </div>
                          <div className="mt-1 flex justify-between text-[10px] opacity-65">
                            <span>
                              {item.quest.kind === 'exact'
                                ? `尚余 ${item.openEdges} 敞边`
                                : `奖 +${item.quest.rewardTiles} 画片`}
                            </span>
                            <span>点击定位</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Guilin Landmarks */}
              <div className="mb-3">
                <div className="mb-1.5 text-[11px] font-medium opacity-70">
                  桂林奇观（{stats.landmarks.length}）
                </div>
                {stats.landmarks.length > 0 ? (
                  <div className="space-y-1.5">
                    {stats.landmarks.map((lm) => (
                      <button
                        key={lm.id}
                        type="button"
                        onClick={() => cameraRef.current?.focusCoord(parseKey(lm.tileKey))}
                        className={`flex w-full items-center justify-between rounded-xl border px-2.5 py-1.5 text-left transition ${
                          isDark
                            ? 'border-amber-200/20 bg-amber-300/8 hover:bg-amber-300/14'
                            : 'border-emerald-900/15 bg-emerald-900/6 hover:bg-emerald-900/12'
                        }`}
                      >
                        <div>
                          <div className="font-brush text-xs font-semibold">{lm.title}</div>
                          <div className="text-[10px] opacity-70">{lm.subtitle}</div>
                        </div>
                        <span className="font-mono text-[11px] font-semibold">
                          {lm.clusterSize}景
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-current/15 px-2.5 py-2 text-[11px] opacity-65">
                    单种风物连成 4–5 景即生象鼻奇峰、漓江渔火等桂林奇观。
                  </div>
                )}
              </div>

              {/* Five Terrains Largest Clusters */}
              <div>
                <div className="mb-1.5 text-[11px] font-medium opacity-70">五境最大连脉</div>
                <div className="grid grid-cols-1 gap-1">
                  {FEATURED_TERRAINS.map((t) => {
                    const meta = TERRAIN_META[t];
                    const rule = LANDMARK_RULES[t];
                    const cur = stats.largestByTerrain[t];
                    return (
                      <div
                        key={t}
                        className="flex items-center justify-between rounded-lg px-2 py-1 text-[11px]"
                      >
                        <span className="flex items-center gap-1.5">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: meta.swatch }}
                          />
                          <span>{meta.name}</span>
                        </span>
                        <span className="font-mono opacity-80">
                          {cur}
                          <span className="opacity-50">/{rule.threshold}</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </aside>
          )}

          {/* BOTTOM-LEFT: Selected Tile Inspector Card & Camera Controls */}
          <div className="pointer-events-none fixed bottom-4 left-3 z-20 flex flex-col gap-2 sm:left-4" style={hud.compact ? { bottom: hud.bottom } : undefined}>
            {selectedTile && (
              <div className={`${panelClass} pointer-events-auto max-w-xs rounded-2xl px-3.5 py-2.5 text-xs`}>
                <div className="flex items-center justify-between gap-3">
                  <span className="font-brush text-sm font-semibold">{selectedTile.epithet}</span>
                  <span className="font-mono text-[10px] opacity-60">
                    ({selectedTile.q}, {selectedTile.r}) · 第 {selectedTile.placedAtTurn} 笔
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {Array.from(new Set(selectedTile.edges)).map((t) => (
                    <span
                      key={t}
                      className="rounded-full px-2 py-0.5 text-[10px] text-white"
                      style={{ backgroundColor: TERRAIN_META[t].swatch }}
                    >
                      {TERRAIN_META[t].shortName}
                    </span>
                  ))}
                  {selectedTile.perfected && (
                    <span className="rounded-full bg-amber-600/20 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                      天衣无缝
                    </span>
                  )}
                </div>
              </div>
            )}

            <div className={`${panelClass} pointer-events-auto hidden items-center gap-1 rounded-xl p-1 lg:flex`}>
              <button
                type="button"
                onClick={() => cameraRef.current?.zoomBy(1.18)}
                className="rounded-lg px-2 py-1 text-xs font-semibold transition hover:bg-current/10"
                title="放大画卷"
                aria-label="放大画卷"
              >
                +
              </button>
              <button
                type="button"
                onClick={() => cameraRef.current?.zoomBy(1 / 1.18)}
                className="rounded-lg px-2 py-1 text-xs font-semibold transition hover:bg-current/10"
                title="缩小画卷"
                aria-label="缩小画卷"
              >
                −
              </button>
              <button
                type="button"
                onClick={() => cameraRef.current?.resetView()}
                className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs transition hover:bg-current/10"
                title="全景归位居中 (Space)"
                aria-label="全景归位居中"
              >
                <CenterIcon className="h-3.5 w-3.5" />
                <span>归位</span>
              </button>
            </div>
          </div>

          {/* BOTTOM-CENTER: Hand Tray & Upcoming Queue */}
          <footer ref={handHudRef} className="pointer-events-none fixed inset-x-0 bottom-3 z-20 flex flex-col items-center gap-2 px-3 sm:bottom-4">
            {/* Live hover preview bar (identical math to actual move) */}
            {hoverPreview && hoverPreview.valid && (
              <div
                className={`${panelClass} pointer-events-none flex flex-wrap items-center justify-center gap-2 rounded-full px-3.5 py-1 text-xs`}
              >
                <span className="font-semibold text-[#b83b2c]">
                  +{hoverPreview.totalScoreGain} 气韵
                </span>
                <span className="opacity-65">·</span>
                <span>
                  契合 {hoverPreview.matchedCount} 边
                  {hoverPreview.mismatchedCount > 0 ? ` · 错位 ${hoverPreview.mismatchedCount}` : ''}
                </span>
                {hoverPreview.perfectCount > 0 && (
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 font-brush font-semibold text-amber-700">
                    天衣无缝 +{hoverPreview.perfectRewardTiles} 片
                  </span>
                )}
                {hoverPreview.completedQuests.length > 0 && (
                  <span className="rounded-full bg-[#b83b2c]/15 px-2 py-0.5 font-brush font-semibold text-[#b83b2c]">
                    雅题成章 +{hoverPreview.completedQuests.reduce((a, b) => a + b.rewardTiles, 0)} 片
                  </span>
                )}
                {hoverPreview.questDeltas.some((d) => d.outcome === 'fail') && (
                  <span className="rounded-full bg-red-600/20 px-2 py-0.5 font-semibold text-red-600">
                    注意：将致圆满题逾界
                  </span>
                )}
              </div>
            )}

            <div className={`${panelClass} pointer-events-auto flex items-center gap-3 rounded-2xl px-3.5 py-2 sm:gap-4 sm:px-4`}>
              {state.gameOver ? (
                <div className="flex flex-wrap items-center gap-3 py-1">
                  <span className="font-brush text-base font-semibold">画卷已成</span>
                  <button
                    type="button"
                    onClick={() => setActiveModal('export')}
                    className="vermilion-seal rounded-xl px-4 py-1.5 font-brush text-xs font-semibold"
                  >
                    落款成画 PNG
                  </button>
                  <button
                    type="button"
                    onClick={handleContinueZen}
                    className="rounded-xl border border-current/20 px-3 py-1.5 text-xs transition hover:bg-current/10"
                  >
                    续入无尽卧游
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveModal('new')}
                    className="rounded-xl border border-current/20 px-3 py-1.5 text-xs transition hover:bg-current/10"
                  >
                    展新卷
                  </button>
                </div>
              ) : (
                <>
                  {/* Rotate / Undo Controls */}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleRotate(-1)}
                      className="rounded-xl p-2 transition hover:bg-current/10"
                      title="逆时针旋转 60° (Q)"
                      aria-label="逆时针旋转"
                    >
                      <RotateLeftIcon className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRotate(1)}
                      className="rounded-xl p-2 transition hover:bg-current/10"
                      title="顺时针旋转 60° (R / 右键)"
                      aria-label="顺时针旋转"
                    >
                      <RotateRightIcon className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleUndo}
                      disabled={state.undoStack.length === 0}
                      className="flex items-center gap-1 rounded-xl px-2 py-2 text-xs transition hover:bg-current/10 disabled:opacity-30"
                      title="撤回上一步 (Z)"
                      aria-label="撤回上一步"
                    >
                      <UndoIcon className="h-4 w-4" />
                      {state.undoStack.length > 0 && (
                        <span className="font-mono text-[10px] opacity-70">
                          {state.undoStack.length}
                        </span>
                      )}
                    </button>
                  </div>

                  {/* Active Hand Tile */}
                  {currentDraft && (
                    <div
                      className="flex cursor-pointer items-center gap-2.5"
                      onClick={() => handleRotate(1)}
                      title="点击或右键旋转画片 60°"
                    >
                      <div
                        className={`rounded-2xl border p-1 ${
                          isDark
                            ? 'border-amber-200/25 bg-white/5'
                            : 'border-emerald-900/20 bg-white/60'
                        }`}
                      >
                        <TilePreviewCanvas
                          draft={currentDraft}
                          rotation={state.rotation}
                          season={state.season}
                          size={72}
                        />
                      </div>
                      <div className="hidden min-w-22 sm:block">
                        <div className="font-brush text-sm font-semibold">
                          {currentDraft.epithet}
                        </div>
                        <div className="mt-0.5 text-[11px] opacity-65">
                          {currentDraft.quest
                            ? `附雅题 · ${TERRAIN_META[currentDraft.quest.terrain].shortName}${
                                currentDraft.quest.kind === 'exact' ? '恰' : '≥'
                              }${currentDraft.quest.target}`
                            : '右键或按 R 旋转'}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Upcoming 2 Queue Previews */}
                  {upcomingDrafts.length > 0 && (
                    <>
                      <div
                        className={`hidden h-10 w-px sm:block ${
                          isDark ? 'bg-amber-200/15' : 'bg-stone-800/12'
                        }`}
                      />
                      <div className="hidden items-center gap-1.5 sm:flex" aria-label="下两枚画片预告">
                        <span className="mr-0.5 text-[10px] opacity-55">后续</span>
                        {upcomingDrafts.map((draft, idx) => (
                          <div
                            key={draft.id}
                            className={`rounded-xl border p-0.5 ${
                              idx === 0 ? 'opacity-90' : 'opacity-60'
                            } ${isDark ? 'border-white/10 bg-white/4' : 'border-stone-800/10 bg-white/45'}`}
                            title={`后续第 ${idx + 1} 枚：${draft.epithet}`}
                          >
                            <TilePreviewCanvas
                              draft={draft}
                              rotation={0}
                              season={state.season}
                              size={46}
                            />
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          </footer>
        </>
      )}

      {/* Modals */}
      {activeModal === 'new' && (
        <NewGameModal
          currentSeed={state.seed}
          currentMode={state.mode}
          isDark={isDark}
          onStart={handleStartNewGame}
          onClose={() => setActiveModal('none')}
        />
      )}

      {activeModal === 'export' && (
        <ScrollExportModal
          state={state}
          signature={prefs.signature}
          onSignatureChange={(sig) => setPrefs((p) => ({ ...p, signature: sig }))}
          onSaveGallery={handleSaveGallery}
          onClose={() => setActiveModal('none')}
        />
      )}

      {activeModal === 'gallery' && (
        <GalleryModal
          entries={gallery}
          isDark={isDark}
          onReplaySeed={(seed, mode) => handleStartNewGame({ seed, mode })}
          onDelete={(id) => setGallery(deleteGalleryEntry(id))}
          onClose={() => setActiveModal('none')}
        />
      )}

      {activeModal === 'help' && (
        <HelpModal isDark={isDark} onClose={() => setActiveModal('none')} />
      )}

      {activeModal === 'gameover' && (
        <GameOverModal
          state={state}
          onExportScroll={() => setActiveModal('export')}
          onContinueZen={handleContinueZen}
          onOpenNewGame={() => setActiveModal('new')}
          onClose={() => setActiveModal('none')}
        />
      )}
    </div>
  );
};

interface ToolButtonProps {
  isDark: boolean;
  label: string;
  icon: React.ReactNode;
  active?: boolean;
  showText?: boolean;
  onClick: () => void;
}

const ToolButton: React.FC<ToolButtonProps> = ({
  isDark,
  label,
  icon,
  active = false,
  showText = false,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    title={label}
    aria-label={label}
    aria-pressed={active}
    className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition ${
      active
        ? isDark
          ? 'bg-amber-300/18 text-amber-200'
          : 'bg-emerald-900/12 text-emerald-950'
        : isDark
          ? 'text-stone-200 hover:bg-white/10'
          : 'text-stone-700 hover:bg-stone-900/8'
    }`}
  >
    {icon}
    {showText && <span className="hidden lg:inline">{label}</span>}
  </button>
);

export default App;
