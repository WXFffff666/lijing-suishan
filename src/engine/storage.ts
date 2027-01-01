import { STATE_VERSION, deriveStats } from './game';
import type { GalleryEntry, GameState } from './types';

const CURRENT_SAVE_KEY = 'lijing-suishan:save:v1';
const GALLERY_KEY = 'lijing-suishan:gallery:v1';
const PREFS_KEY = 'lijing-suishan:prefs:v1';
const MAX_GALLERY_ITEMS = 24;

export interface UserPrefs {
  soundEnabled: boolean;
  ambienceEnabled: boolean;
  showValidHints: boolean;
  signature: string;
}

export const DEFAULT_PREFS: UserPrefs = {
  soundEnabled: true,
  ambienceEnabled: false,
  showValidHints: true,
  signature: 'XFffff',
};

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function saveGameState(state: GameState): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    // Strip heavy undo snapshots beyond last 8 when persisting to stay light
    const compact: GameState = {
      ...state,
      undoStack: state.undoStack.slice(-8),
    };
    storage.setItem(CURRENT_SAVE_KEY, JSON.stringify(compact));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadGameState(): GameState | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(CURRENT_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (
      !parsed ||
      parsed.version !== STATE_VERSION ||
      typeof parsed.seed !== 'string' ||
      !parsed.board ||
      !Array.isArray(parsed.queue) ||
      !parsed.rngState
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function loadGallery(): GalleryEntry[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(GALLERY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as GalleryEntry[];
  } catch {
    return [];
  }
}

export function saveToGallery(state: GameState, signature: string): GalleryEntry[] {
  const storage = getStorage();
  const stats = deriveStats(state.board);
  const entry: GalleryEntry = {
    id: `${state.seed}-${Date.now()}`,
    seed: state.seed,
    mode: state.mode,
    season: state.season,
    score: state.score,
    tileCount: stats.tileCount,
    perfectCount: stats.perfectCount,
    completedQuests: stats.completedQuestCount,
    largestPeak: stats.largestByTerrain.peak,
    largestRiver: stats.largestByTerrain.river,
    savedAt: new Date().toISOString(),
    signature: signature.trim() || 'XFffff',
  };

  const existing = loadGallery();
  const deduped = existing.filter(
    (item) => !(item.seed === entry.seed && item.mode === entry.mode && item.score === entry.score),
  );
  const next = [entry, ...deduped]
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_GALLERY_ITEMS);

  if (storage) {
    try {
      storage.setItem(GALLERY_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }
  return next;
}

export function deleteGalleryEntry(id: string): GalleryEntry[] {
  const storage = getStorage();
  const next = loadGallery().filter((item) => item.id !== id);
  if (storage) {
    try {
      storage.setItem(GALLERY_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  }
  return next;
}

export function loadPrefs(): UserPrefs {
  const storage = getStorage();
  if (!storage) return { ...DEFAULT_PREFS };
  try {
    const raw = storage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<UserPrefs>;
    return {
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : DEFAULT_PREFS.soundEnabled,
      ambienceEnabled:
        typeof parsed.ambienceEnabled === 'boolean'
          ? parsed.ambienceEnabled
          : DEFAULT_PREFS.ambienceEnabled,
      showValidHints:
        typeof parsed.showValidHints === 'boolean'
          ? parsed.showValidHints
          : DEFAULT_PREFS.showValidHints,
      signature:
        typeof parsed.signature === 'string' && parsed.signature.trim().length > 0
          ? parsed.signature.trim().slice(0, 18)
          : DEFAULT_PREFS.signature,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(prefs: UserPrefs): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore
  }
}
