import { SAVE_KEY } from './content';
import { createInitialData } from './engine';
import type { GameData, PersistedUiState } from './types';

const PERSISTED_UI: PersistedUiState[] = ['title', 'playing', 'settlement', 'notebook', 'complete'];

/** 兼容旧存档/字段缺失：只接受 version 1，并补全所有默认字段。 */
export function mergeSave(raw: unknown): GameData | null {
  if (!raw || typeof raw !== 'object') return null;
  const input = raw as Partial<GameData> & Record<string, unknown>;
  if (input.version !== 1) return null;
  const base = createInitialData();
  const data: GameData = {
    ...base,
    ...(input as Partial<GameData>),
    stock: { ...base.stock, ...(input.stock ?? {}) },
    upgrades: { ...base.upgrades, ...(input.upgrades ?? {}) },
    jobs: { ...base.jobs, ...(input.jobs ?? {}) },
    daily: { ...base.daily, ...(input.daily ?? {}) },
    totals: { ...base.totals, ...(input.totals ?? {}) },
    settings: { ...base.settings, ...(input.settings ?? {}) },
    view: { ...base.view, ...(input.view ?? {}) },
  };
  if (!Array.isArray(data.queue)) data.queue = [];
  if (!Array.isArray(data.log)) data.log = [];
  if (!PERSISTED_UI.includes(data.uiState)) data.uiState = 'playing';
  if (data.uiState === 'title' && data.seenIntro) data.uiState = 'playing';
  if (typeof data.cash !== 'number' || !Number.isFinite(data.cash)) data.cash = base.cash;
  return data;
}

export function loadGameData(storage: Pick<Storage, 'getItem'> = window.localStorage): GameData | null {
  try {
    const raw = storage.getItem(SAVE_KEY);
    return raw ? mergeSave(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveGameData(data: GameData, storage: Pick<Storage, 'setItem'> = window.localStorage): boolean {
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function clearGameData(storage: Pick<Storage, 'removeItem'> = window.localStorage): void {
  try { storage.removeItem(SAVE_KEY); } catch { /* 隐私模式等场景忽略 */ }
}
