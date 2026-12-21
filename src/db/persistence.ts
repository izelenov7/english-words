import { db } from './database';
import type { Progress, UserSettings, Word, WordLevel } from '@/types';

/**
 * Слой хранения (Шаг 2): доступ к словам и прогрессу в IndexedDB (Dexie)
 * и к настройкам пользователя в localStorage.
 * Прогресс живёт только в браузере — серверной части нет.
 */

// ─────────────────────────────── Слова ───────────────────────────────

export async function getAllWords(): Promise<Word[]> {
  return db.words.toArray();
}

export async function getWordById(id: number): Promise<Word | undefined> {
  return db.words.get(id);
}

// ─────────────────────────────── Прогресс ───────────────────────────────

/** Значения по умолчанию для записи прогресса нового слова */
export function defaultProgress(wordId: number): Progress {
  return {
    word_id: wordId,
    repetitions: 0,
    interval_days: 0,
    ease_factor: 2.5,
    due_at: null,
    last_reviewed_at: null,
    stability: 0,
    difficulty: 0,
    retrievability: 0,
    state: 0,
    learning_steps: 0,
    lapses: 0,
  };
}

export async function getProgress(wordId: number): Promise<Progress | undefined> {
  return db.progress.get(wordId);
}

/**
 * Обновляет (или создаёт) запись прогресса слова: слияет patch с текущим
 * состоянием (upsert). Слово с due_at = null считается новым.
 */
export async function updateProgress(wordId: number, patch: Partial<Progress>): Promise<Progress> {
  const existing = await db.progress.get(wordId);
  // default → existing → patch: подстраховка против записей без новых полей
  const next: Progress = { ...defaultProgress(wordId), ...existing, ...patch, word_id: wordId };
  await db.progress.put(next);
  return next;
}

/**
 * Слова, к которым пора повторяться: due_at <= now.
 * Новые слова (без записи или due_at = null) сюда не входят —
 * их добирает планировщик (Шаг 3). Порядок — по due_at (сначала самые просроченные).
 */
export async function getDueWords(now: number): Promise<Word[]> {
  const due = await db.progress
    .where('due_at')
    .belowOrEqual(now)
    .and((p) => p.due_at !== null)
    .toArray();
  if (due.length === 0) return [];
  const ids = due.map((p) => p.word_id);
  const words = await db.words.bulkGet(ids);
  return words.filter((w): w is Word => w !== undefined);
}

/**
 * Счётчики для дашборда главной страницы: сколько слов к повторению
 * сегодня (due) и сколько свежих (без записи прогресса — их доберёт
 * сессия, если due не хватит). Считается по выбранному уровню (A1/A2),
 * если он задан.
 */
export async function getDashboardCounts(
  now: number,
  level?: WordLevel,
): Promise<{ due: number; fresh: number }> {
  const [dueWords, levelWords] = await Promise.all([
    getDueWords(now),
    level ? db.words.where('level').equals(level).toArray() : db.words.toArray(),
  ]);
  const ids = levelWords.map((w) => w.id);
  const withRecord = ids.length > 0 ? await db.progress.where('word_id').anyOf(ids).count() : 0;
  const due = level ? dueWords.filter((w) => w.level === level).length : dueWords.length;
  return { due, fresh: Math.max(0, ids.length - withRecord) };
}

// ─────────────────────────────── Настройки ───────────────────────────────

export const SETTINGS_KEY = 'english-words/settings';

export const DEFAULT_SETTINGS: UserSettings = {
  desiredRetention: 0.9,
  sessionSize: 10,
  defaultMode: 'ru-en',
  level: 'A1',
};

/** Запасное хранилище, когда localStorage недоступен (приватный режим, тесты) */
const memoryStore = new Map<string, string>();

function readSetting(key: string): string | null {
  try {
    const storage = globalThis.localStorage;
    if (storage) return storage.getItem(key);
  } catch {
    // приватный режим — молча используем запасное хранилище
  }
  return memoryStore.has(key) ? memoryStore.get(key)! : null;
}

function writeSetting(key: string, value: string): void {
  try {
    const storage = globalThis.localStorage;
    if (storage) {
      storage.setItem(key, value);
      return;
    }
  } catch {
    // приватный режим — молча используем запасное хранилище
  }
  memoryStore.set(key, value);
}

export function getSettings(): UserSettings {
  const raw = readSetting(SETTINGS_KEY);
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function updateSettings(patch: Partial<UserSettings>): UserSettings {
  const next = { ...getSettings(), ...patch };
  writeSetting(SETTINGS_KEY, JSON.stringify(next));
  return next;
}
