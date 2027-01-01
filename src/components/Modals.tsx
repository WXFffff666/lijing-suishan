import React, { useEffect, useState } from 'react';
import { deriveStats } from '@/engine/game';
import {
  FEATURED_TERRAINS,
  SEASON_META,
  TERRAIN_META,
  generateRandomSeedString,
  getTodaySeedString,
} from '@/engine/poems';
import type { GalleryEntry, GameMode, GameState } from '@/engine/types';
import { downloadScrollPng, renderScrollCanvas } from '@/render/scrollExporter';
import { CloseIcon, TerrainIcon } from './Icons';

interface ModalShellProps {
  title: string;
  subtitle?: string;
  isDark: boolean;
  onClose: () => void;
  maxWidthClass?: string;
  children: React.ReactNode;
}

const ModalShell: React.FC<ModalShellProps> = ({
  title,
  subtitle,
  isDark,
  onClose,
  maxWidthClass = 'max-w-xl',
  children,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`relative flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-2xl ${maxWidthClass} ${
          isDark ? 'paper-panel-dark' : 'paper-panel'
        }`}
      >
        <div
          className={`flex items-start justify-between border-b px-5 py-4 ${
            isDark ? 'border-amber-200/15' : 'border-stone-800/10'
          }`}
        >
          <div>
            <h2 className="font-brush text-xl font-semibold tracking-wider">{title}</h2>
            {subtitle && (
              <p className={`mt-0.5 text-xs ${isDark ? 'text-stone-400' : 'text-stone-600'}`}>
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`rounded-lg p-1.5 transition ${
              isDark ? 'hover:bg-white/10' : 'hover:bg-stone-800/10'
            }`}
            aria-label="关闭窗口"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
        <div className="ink-scroll overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
};

/* ---------------- New Game / Seed Modal ---------------- */

interface NewGameModalProps {
  currentSeed: string;
  currentMode: GameMode;
  isDark: boolean;
  onStart: (options: { seed: string; mode: GameMode }) => void;
  onClose: () => void;
}

const CURATED_SEEDS: Array<{ seed: string; label: string; desc: string; mode: GameMode }> = [
  { seed: '2027-01-01', label: '元旦启岁 · 2027', desc: '丁未新岁第一卷，元夜灯火', mode: 'daily' },
  { seed: 'GUILIN', label: '桂林山水', desc: '千峰环野立，一水抱城流', mode: 'classic' },
  { seed: 'SHANSHAN', label: '山山 · 全是山山', desc: '青峰连绵入画，翠竹相映', mode: 'classic' },
  { seed: 'XFFFFF', label: '致 XFffff 的新岁卷', desc: '2027 专属贺岁彩蛋种子', mode: 'classic' },
];

export const NewGameModal: React.FC<NewGameModalProps> = ({
  currentSeed,
  currentMode,
  isDark,
  onStart,
  onClose,
}) => {
  const [mode, setMode] = useState<GameMode>(currentMode);
  const [seedInput, setSeedInput] = useState<string>(currentSeed);

  const todaySeed = getTodaySeedString();

  const handleModeSelect = (nextMode: GameMode) => {
    setMode(nextMode);
    if (nextMode === 'daily') {
      setSeedInput(todaySeed);
    }
  };

  return (
    <ModalShell
      title="展卷开新局"
      subtitle="同一种子必得同一副画片顺序 · 可复现、可分享、断网可玩"
      isDark={isDark}
      onClose={onClose}
    >
      <div className="space-y-5">
        <div>
          <div className="mb-2 text-xs font-medium opacity-75">选择弈局模式</div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {(
              [
                {
                  id: 'classic',
                  title: '岁时弈局',
                  desc: '36 枚起手，靠雅题与天衣无缝续牌冲高分',
                },
                {
                  id: 'daily',
                  title: '每日一画',
                  desc: `以今日日期 ${todaySeed} 为共同种子`,
                },
                {
                  id: 'zen',
                  title: '无尽卧游',
                  desc: '无限画片、无雅题压力，自在山水绘景',
                },
              ] as const
            ).map((item) => {
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleModeSelect(item.id)}
                  className={`rounded-xl border p-3 text-left transition ${
                    active
                      ? isDark
                        ? 'border-amber-300/70 bg-amber-300/12'
                        : 'border-emerald-800/60 bg-emerald-900/8'
                      : isDark
                        ? 'border-white/10 hover:border-white/25'
                        : 'border-stone-800/12 hover:border-stone-800/30'
                  }`}
                >
                  <div className="font-brush text-base font-semibold">{item.title}</div>
                  <div className="mt-1 text-xs leading-relaxed opacity-75">{item.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label htmlFor="seed-input" className="mb-2 block text-xs font-medium opacity-75">
            画卷种子码（输入任意字母、数字或日期）
          </label>
          <div className="flex gap-2">
            <input
              id="seed-input"
              type="text"
              value={seedInput}
              onChange={(e) => setSeedInput(e.target.value)}
              maxLength={32}
              placeholder="例如 2027-01-01 或 GUILIN"
              className={`flex-1 rounded-xl border px-3.5 py-2 text-sm outline-none transition ${
                isDark
                  ? 'border-amber-200/20 bg-black/25 text-amber-50 focus:border-amber-300/60'
                  : 'border-stone-800/18 bg-white/70 text-stone-900 focus:border-emerald-800/60'
              }`}
            />
            <button
              type="button"
              onClick={() => setSeedInput(generateRandomSeedString())}
              className={`rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
                isDark
                  ? 'border-white/15 hover:bg-white/10'
                  : 'border-stone-800/15 hover:bg-stone-800/8'
              }`}
            >
              换一签
            </button>
          </div>
        </div>

        <div>
          <div className="mb-2 text-xs font-medium opacity-75">风物秘钥（点选即填）</div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {CURATED_SEEDS.map((preset) => (
              <button
                key={preset.seed}
                type="button"
                onClick={() => {
                  setSeedInput(preset.seed);
                  setMode(preset.mode);
                }}
                className={`flex flex-col rounded-xl border px-3 py-2 text-left transition ${
                  seedInput.trim().toUpperCase() === preset.seed
                    ? 'border-[#b83b2c]/70 bg-[#b83b2c]/10'
                    : isDark
                      ? 'border-white/10 hover:bg-white/5'
                      : 'border-stone-800/10 hover:bg-stone-800/5'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-brush text-sm font-semibold">{preset.label}</span>
                  <span className="font-mono text-[11px] opacity-65">{preset.seed}</span>
                </div>
                <span className="mt-0.5 text-[11px] opacity-70">{preset.desc}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className={`rounded-xl px-4 py-2 text-sm transition ${
              isDark ? 'hover:bg-white/10' : 'hover:bg-stone-800/10'
            }`}
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => {
              onStart({ seed: seedInput.trim() || todaySeed, mode });
              onClose();
            }}
            className="vermilion-seal rounded-xl px-5 py-2 font-brush text-sm font-semibold tracking-wider transition hover:brightness-110"
          >
            落笔开卷
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

/* ---------------- Scroll Export Modal ---------------- */

interface ScrollExportModalProps {
  state: GameState;
  signature: string;
  onSignatureChange: (sig: string) => void;
  onSaveGallery: () => void;
  onClose: () => void;
}

export const ScrollExportModal: React.FC<ScrollExportModalProps> = ({
  state,
  signature,
  onSignatureChange,
  onSaveGallery,
  onClose,
}) => {
  const isDark = SEASON_META[state.season].isDark;
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [copiedSeed, setCopiedSeed] = useState(false);

  useEffect(() => {
    const canvas = renderScrollCanvas({
      state,
      signature,
      width: 1200,
      height: 800,
    });
    setPreviewUrl(canvas.toDataURL('image/png'));
  }, [state, signature]);

  const handleDownload = () => {
    downloadScrollPng({ state, signature, width: 1800, height: 1200 });
    onSaveGallery();
  };

  const handleCopyShareLink = async () => {
    const url = new URL(window.location.href);
    url.searchParams.set('seed', state.seed);
    url.searchParams.set('mode', state.mode);
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopiedSeed(true);
      setTimeout(() => setCopiedSeed(false), 1800);
    } catch {
      // Clipboard may be unavailable on non-secure origins
    }
  };

  return (
    <ModalShell
      title="落款成画 · 宣纸长卷"
      subtitle="高清 1800×1200 宣纸装裱画卷，附二〇二七启岁朱砂闲章与真实山水题跋"
      isDark={isDark}
      onClose={onClose}
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        <div
          className={`overflow-hidden rounded-xl border ${
            isDark ? 'border-amber-200/20 bg-black/40' : 'border-stone-800/15 bg-stone-900/5'
          }`}
        >
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="漓境岁山宣纸长卷预览"
              className="block h-auto w-full object-contain"
            />
          ) : (
            <div className="flex h-64 items-center justify-center text-sm opacity-60">
              正在装裱宣纸画卷…
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex-1">
            <label htmlFor="sig-input" className="mb-1 block text-xs opacity-75">
              画卷落款署名（仅留存本地，不上传任何服务器）
            </label>
            <input
              id="sig-input"
              type="text"
              value={signature}
              onChange={(e) => onSignatureChange(e.target.value.slice(0, 18))}
              maxLength={18}
              placeholder="XFffff"
              className={`w-full max-w-xs rounded-xl border px-3 py-1.5 font-brush text-sm outline-none ${
                isDark
                  ? 'border-amber-200/20 bg-black/25 text-amber-50'
                  : 'border-stone-800/20 bg-white/75 text-stone-900'
              }`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyShareLink}
              className={`rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
                isDark
                  ? 'border-white/15 hover:bg-white/10'
                  : 'border-stone-800/15 hover:bg-stone-800/8'
              }`}
            >
              {copiedSeed ? '已复制同种子链接' : '复制同种子链接'}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="vermilion-seal rounded-xl px-5 py-2 font-brush text-sm font-semibold tracking-wider transition hover:brightness-110"
            >
              下载高清长卷 PNG
            </button>
          </div>
        </div>
      </div>
    </ModalShell>
  );
};

/* ---------------- Gallery Modal ---------------- */

interface GalleryModalProps {
  entries: GalleryEntry[];
  isDark: boolean;
  onReplaySeed: (seed: string, mode: GameMode) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export const GalleryModal: React.FC<GalleryModalProps> = ({
  entries,
  isDark,
  onReplaySeed,
  onDelete,
  onClose,
}) => {
  return (
    <ModalShell
      title="藏画书匣"
      subtitle="本地珍藏的过往佳作与种子纪录 · 随时重开同种子再弈"
      isDark={isDark}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
    >
      {entries.length === 0 ? (
        <div className="py-12 text-center">
          <p className="font-brush text-lg opacity-80">书匣尚空</p>
          <p className="mt-1 text-xs opacity-60">
            终局成卷或点击「落款成画」后，你的山水佳作会自动收存于此。
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {entries.map((item) => (
            <div
              key={item.id}
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
                isDark ? 'border-white/10 bg-white/4' : 'border-stone-800/10 bg-white/55'
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-brush text-base font-semibold">
                    气韵 {item.score}
                  </span>
                  <span className="rounded-full bg-[#b83b2c]/15 px-2 py-0.5 text-[11px] font-medium text-[#b83b2c]">
                    {item.mode === 'daily'
                      ? '每日一画'
                      : item.mode === 'zen'
                        ? '无尽卧游'
                        : '岁时弈局'}
                  </span>
                  <span className="font-mono text-xs opacity-70">{item.seed}</span>
                </div>
                <div className="mt-1 text-xs opacity-70">
                  共绘 {item.tileCount} 景 · 天衣无缝 {item.perfectCount} · 雅题{' '}
                  {item.completedQuests} · 青峰最连 {item.largestPeak} · 漓水最连{' '}
                  {item.largestRiver} · {item.signature}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onReplaySeed(item.seed, item.mode);
                    onClose();
                  }}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    isDark
                      ? 'border-amber-200/25 hover:bg-amber-200/12'
                      : 'border-emerald-900/25 hover:bg-emerald-900/10'
                  }`}
                >
                  重开同种子
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(item.id)}
                  className="rounded-lg px-2 py-1.5 text-xs opacity-55 transition hover:text-[#b83b2c] hover:opacity-100"
                >
                  移除
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </ModalShell>
  );
};

/* ---------------- Help / Rules Modal ---------------- */

interface HelpModalProps {
  isDark: boolean;
  onClose: () => void;
}

export const HelpModal: React.FC<HelpModalProps> = ({ isDark, onClose }) => {
  return (
    <ModalShell
      title="山水雅鉴 · 玩法与快捷键"
      subtitle="一卷桂林青绿山水，六角相接，气韵自生"
      isDark={isDark}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4 text-sm leading-relaxed">
        <section>
          <h3 className="font-brush text-base font-semibold">一 · 执片落子</h3>
          <p className="mt-1 text-xs leading-relaxed opacity-85">
            每枚六角画片有 6 条边，分属「云汀素野」与五种桂林山水风物。将手中画片落于高亮虚线格上，
            让相同风物首尾相接即可连山成脉、汇水成江并获得气韵分；「素野」作为中国画的留白，可与任意风物温和收边而不致错位。
          </p>
        </section>

        <section>
          <h3 className="font-brush text-base font-semibold">二 · 佳构、天衣无缝与朱砂雅题</h3>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-xs opacity-85">
            <li>
              <strong>佳构（+25 分）</strong>：落子与 3–5 块邻片相接且无一错位。
            </li>
            <li>
              <strong>天衣无缝（+120 分，额外 +1 画片）</strong>：任意画片四周 6 边被邻片填满且无一错位。
            </li>
            <li>
              <strong>朱砂雅题（+4 或 +6 画片）</strong>：延展题（如 <code>3/5</code>）连成目标片数即成章；圆满题（如 <code>=4/4</code>）须恰好达到目标片数并将同色外缘全部收口封闭。
            </li>
            <li>
              <strong>桂林风物奇观</strong>：青峰、漓水、翠竹、梯田连成 5 片（村舍连成 4 片），画卷会自动生长出「象鼻奇峰」「漓江渔火」「烟雨竹亭」「岁华牌坊」「龙脊观台」。
            </li>
          </ul>
        </section>

        <section>
          <h3 className="font-brush text-base font-semibold">三 · 六境风物图例</h3>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {(['meadow', ...FEATURED_TERRAINS] as const).map((t) => {
              const meta = TERRAIN_META[t];
              return (
                <div
                  key={t}
                  className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 ${
                    isDark ? 'border-white/10 bg-white/4' : 'border-stone-800/10 bg-white/60'
                  }`}
                >
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white"
                    style={{ backgroundColor: meta.swatch }}
                  >
                    <TerrainIcon terrain={t} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">{meta.name}</div>
                    <div className="truncate text-[10px] opacity-65">{meta.poetry}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section>
          <h3 className="font-brush text-base font-semibold">四 · 键鼠操作</h3>
          <div className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs opacity-85">
            <div><code>左键点击</code>：落子 / 选中赏景</div>
            <div><code>右键 / R / E / Q</code>：旋转画片 60°</div>
            <div><code>拖拽画布</code>：平移画卷</div>
            <div><code>滚轮</code>：缩放画卷（Shift+滚轮旋转）</div>
            <div><code>Space</code>：全景归位居中</div>
            <div><code>Z</code>：撤回上一步（最多 20 步）</div>
            <div><code>1 – 5</code>：切换四季与元夜画境</div>
            <div><code>H / M</code>：沉浸观画 / 静音切换</div>
          </div>
        </section>
      </div>
    </ModalShell>
  );
};

/* ---------------- Game Over / Scroll Complete Modal ---------------- */

interface GameOverModalProps {
  state: GameState;
  onExportScroll: () => void;
  onContinueZen: () => void;
  onOpenNewGame: () => void;
  onClose: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  state,
  onExportScroll,
  onContinueZen,
  onOpenNewGame,
  onClose,
}) => {
  const isDark = SEASON_META[state.season].isDark;
  const stats = deriveStats(state.board);

  return (
    <ModalShell
      title="画卷已成"
      subtitle={`种子 ${state.seed} · 所有画片均已入画，可将此卷装裱珍藏，或转入无尽卧游继续添笔`}
      isDark={isDark}
      onClose={onClose}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[
            { label: '终局气韵', value: state.score },
            { label: '共绘景片', value: stats.tileCount },
            { label: '天衣无缝', value: stats.perfectCount },
            { label: '雅题成章', value: stats.completedQuestCount },
          ].map((m) => (
            <div
              key={m.label}
              className={`rounded-xl border px-3 py-2.5 text-center ${
                isDark ? 'border-white/10 bg-white/4' : 'border-stone-800/10 bg-white/60'
              }`}
            >
              <div className="font-brush text-xl font-bold">{m.value}</div>
              <div className="mt-0.5 text-[11px] opacity-70">{m.label}</div>
            </div>
          ))}
        </div>

        {stats.landmarks.length > 0 && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs ${
              isDark ? 'border-amber-200/20 bg-amber-300/8' : 'border-emerald-900/15 bg-emerald-900/6'
            }`}
          >
            <div className="font-semibold">本卷解锁桂林奇观（{stats.landmarks.length}）</div>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {stats.landmarks.map((lm) => (
                <span
                  key={lm.id}
                  className="rounded-full bg-[#b83b2c]/15 px-2.5 py-0.5 font-brush text-[#b83b2c]"
                >
                  {lm.title}（{lm.clusterSize}景）
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onContinueZen}
            className={`rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
              isDark
                ? 'border-white/15 hover:bg-white/10'
                : 'border-stone-800/15 hover:bg-stone-800/8'
            }`}
          >
            续入无尽卧游
          </button>
          <button
            type="button"
            onClick={onOpenNewGame}
            className={`rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
              isDark
                ? 'border-white/15 hover:bg-white/10'
                : 'border-stone-800/15 hover:bg-stone-800/8'
            }`}
          >
            展新卷
          </button>
          <button
            type="button"
            onClick={onExportScroll}
            className="vermilion-seal rounded-xl px-5 py-2 font-brush text-sm font-semibold tracking-wider transition hover:brightness-110"
          >
            落款成画 PNG
          </button>
        </div>
      </div>
    </ModalShell>
  );
};
