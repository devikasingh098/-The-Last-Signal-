import { LevelId, SaveState } from './types';

export const SAVE_STORAGE_KEY = 'the_last_signal_save_v1';
export const SAVE_VERSION = 1;

export function createDefaultSave(keepSound?: { music: boolean; sfx: boolean }): SaveState {
  return {
    version: SAVE_VERSION,
    hasSave: false,
    currentLevel: 1,
    playerPos: { x: 420, y: 470 },
    facing: 'right',
    health: 100,
    maxHealth: 100,
    score: 0,
    inventory: {},
    collectedIds: [],
    scoredIds: [],
    flags: [],
    completedMissions: [],
    completedLevels: [],
    unlockedLevels: [1],
    visitedLevels: [1],
    achievements: [],
    puzzlesSolved: [],
    sound: keepSound ?? { music: true, sfx: true },
    gameFinished: false,
    updatedAt: Date.now(),
  };
}

export function loadSaveState(): SaveState | null {
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    if (!parsed || typeof parsed !== 'object' || parsed.version !== SAVE_VERSION) {
      return null;
    }
    const base = createDefaultSave();
    const validLevel = (v: unknown): v is LevelId =>
      typeof v === 'number' && v >= 1 && v <= 5;
    return {
      ...base,
      ...parsed,
      currentLevel: validLevel(parsed.currentLevel) ? parsed.currentLevel : 1,
      playerPos:
        parsed.playerPos &&
        typeof parsed.playerPos.x === 'number' &&
        typeof parsed.playerPos.y === 'number'
          ? parsed.playerPos
          : base.playerPos,
      inventory: parsed.inventory && typeof parsed.inventory === 'object' ? parsed.inventory : {},
      collectedIds: Array.isArray(parsed.collectedIds) ? parsed.collectedIds : [],
      scoredIds: Array.isArray(parsed.scoredIds) ? parsed.scoredIds : [],
      flags: Array.isArray(parsed.flags) ? parsed.flags : [],
      completedMissions: Array.isArray(parsed.completedMissions) ? parsed.completedMissions : [],
      completedLevels: Array.isArray(parsed.completedLevels) ? parsed.completedLevels.filter(validLevel) : [],
      unlockedLevels: Array.isArray(parsed.unlockedLevels) && parsed.unlockedLevels.length > 0
        ? Array.from(new Set([1, ...parsed.unlockedLevels.filter(validLevel)])) as LevelId[]
        : [1],
      visitedLevels: Array.isArray(parsed.visitedLevels) && parsed.visitedLevels.length > 0
        ? Array.from(new Set([1, ...parsed.visitedLevels.filter(validLevel)])) as LevelId[]
        : [1],
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      puzzlesSolved: Array.isArray(parsed.puzzlesSolved) ? parsed.puzzlesSolved : [],
      sound:
        parsed.sound && typeof parsed.sound.music === 'boolean' && typeof parsed.sound.sfx === 'boolean'
          ? parsed.sound
          : base.sound,
      hasSave: Boolean(parsed.hasSave),
    };
  } catch {
    return null;
  }
}

export function persistSaveState(state: SaveState): void {
  try {
    const payload: SaveState = { ...state, updatedAt: Date.now() };
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private browsing errors gracefully
  }
}

export function clearSaveState(): void {
  try {
    window.localStorage.removeItem(SAVE_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
