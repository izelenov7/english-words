import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, seedWordsIfEmpty } from './database';
import {
  DEFAULT_SETTINGS,
  SETTINGS_KEY,
  getAllWords,
  getDashboardCounts,
  getDueWords,
  getProgress,
  getSettings,
  getWordById,
  updateProgress,
  updateSettings,
} from './persistence';

/** Простая замена localStorage для тестов в Node */
function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => void map.delete(key),
    setItem: (key: string, value: string) => void map.set(key, value),
  } as Storage;
}

beforeEach(async () => {
  await db.words.clear();
  await db.progress.clear();
  globalThis.localStorage = createMemoryStorage();
});

describe('seed', () => {
  it('заливает 270 слов при пустой таблице (90 A1 + 90 A2 + 90 B1)', async () => {
    await seedWordsIfEmpty();
    expect(await db.words.count()).toBe(270);
    expect(await db.words.where('level').equals('A1').count()).toBe(90);
    expect(await db.words.where('level').equals('A2').count()).toBe(90);
    expect(await db.words.where('level').equals('B1').count()).toBe(90);
  });

  it('идемпотентен: повторный вызов не дублирует слова', async () => {
    await seedWordsIfEmpty();
    await seedWordsIfEmpty();
    expect(await db.words.count()).toBe(270);
  });

  it('параллельные вызовы не приводят к гонке и дублям', async () => {
    await Promise.all([seedWordsIfEmpty(), seedWordsIfEmpty()]);
    expect(await db.words.count()).toBe(270);
  });

  it('миграция: доливает недостающие id, существующий прогресс не трогает', async () => {
    await seedWordsIfEmpty();
    await updateProgress(1, { due_at: 12345 });
    // имитируем старую базу из 60 слов
    await db.words.where('id').above(60).delete();
    expect(await db.words.count()).toBe(60);

    await seedWordsIfEmpty();
    expect(await db.words.count()).toBe(270);
    expect((await getProgress(1))?.due_at).toBe(12345); // прогресс сохранён
  });

  it('синхронизация контента: старый формат перевода обновляется со сидом', async () => {
    await seedWordsIfEmpty();
    // имитируем строку со старым форматом «а, б, в»
    await db.words.update(61, { russian: 'деньги, деньги' });
    expect((await getWordById(61))?.russian).toBe('деньги, деньги');

    await seedWordsIfEmpty();
    expect((await getWordById(61))?.russian).toBe('деньги'); // восстановлено со сидом
  });
});

describe('слова', () => {
  beforeEach(() => seedWordsIfEmpty());

  it('getAllWords возвращает все 270 слов', async () => {
    expect(await getAllWords()).toHaveLength(270);
  });

  it('getWordById находит слово и отдаёт undefined для несуществующего', async () => {
    const word = await getWordById(1);
    expect(word?.english_primary).toBe('delay');
    expect(await getWordById(999)).toBeUndefined();
  });
});

describe('прогресс', () => {
  beforeEach(() => seedWordsIfEmpty());

  it('getProgress: записи нет до первого отзыва', async () => {
    expect(await getProgress(1)).toBeUndefined();
  });

  it('updateProgress создаёт запись с дефолтами и patch', async () => {
    const saved = await updateProgress(1, { due_at: 1000 });
    expect(saved.word_id).toBe(1);
    expect(saved.due_at).toBe(1000);
    expect(saved.repetitions).toBe(0);
    expect(saved.stability).toBe(0);

    const loaded = await getProgress(1);
    expect(loaded?.due_at).toBe(1000);
  });

  it('updateProgress сливает patch с текущим состоянием (upsert)', async () => {
    await updateProgress(1, { due_at: 1000, repetitions: 2 });
    const updated = await updateProgress(1, { repetitions: 3 });

    expect(updated.due_at).toBe(1000);
    expect(updated.repetitions).toBe(3);
    expect(updated.word_id).toBe(1);
    expect(await db.progress.count()).toBe(1);
  });

  it('getDueWords возвращает слова с due_at <= now, без новых, по порядку', async () => {
    await updateProgress(1, { due_at: 1000 });
    await updateProgress(2, { due_at: 500 });
    await updateProgress(3, { due_at: 9999 });
    await updateProgress(4, { due_at: null }); // новое слово

    const due = await getDueWords(2000);
    expect(due.map((w) => w.id)).toEqual([2, 1]);
    expect(due.every((w) => w.id !== 3 && w.id !== 4)).toBe(true);
  });

  it('getDueWords: если due-слов нет — пустой массив', async () => {
    await updateProgress(1, { due_at: 9999 });
    expect(await getDueWords(2000)).toEqual([]);
  });
});

describe('настройки (localStorage)', () => {
  it('getSettings возвращает настройки по умолчанию', () => {
    expect(getSettings()).toEqual(DEFAULT_SETTINGS);
    expect(getSettings().sessionSize).toBe(10);
    expect(getSettings().desiredRetention).toBe(0.9);
  });

  it('updateSettings сохраняет и читает изменения', () => {
    updateSettings({ sessionSize: 20 });
    expect(getSettings().sessionSize).toBe(20);
    expect(getSettings().defaultMode).toBe('ru-en');
    expect(getSettings().desiredRetention).toBe(0.9);
  });

  it('повторные обновления накапливаются', () => {
    updateSettings({ sessionSize: 15 });
    updateSettings({ defaultMode: 'mix' });
    expect(getSettings()).toEqual({ ...DEFAULT_SETTINGS, sessionSize: 15, defaultMode: 'mix' });
  });

  it('повреждённый JSON не роняет приложение — откат к дефолтам', () => {
    globalThis.localStorage.setItem(SETTINGS_KEY, '{oops');
    expect(getSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('без localStorage настройки живут в запасном хранилище', () => {
    delete (globalThis as { localStorage?: Storage }).localStorage;
    updateSettings({ sessionSize: 5 });
    expect(getSettings().sessionSize).toBe(5);
  });
});

describe('getDashboardCounts — счётчики дашборда', () => {
  it('на пустой базе: due=0, fresh=270 (слова залиты, записей прогресса нет)', async () => {
    await seedWordsIfEmpty();
    const counts = await getDashboardCounts(Date.now());
    expect(counts.due).toBe(0);
    expect(counts.fresh).toBe(270);
  });

  it('учитывает уровень: fresh по A1/A2/B1 = 90 на пустой базе', async () => {
    await seedWordsIfEmpty();
    for (const lvl of ['A1', 'A2', 'B1'] as const) {
      const counts = await getDashboardCounts(Date.now(), lvl);
      expect(counts.due).toBe(0);
      expect(counts.fresh).toBe(90);
    }
  });

  it('после ответа со словом: fresh уменьшается, due зависит от даты', async () => {
    await seedWordsIfEmpty();
    await updateProgress(1, { due_at: Date.now() + 60_000 });
    const counts = await getDashboardCounts(Date.now());
    expect(counts.due).toBe(0);
    expect(counts.fresh).toBe(269);
    const counts2 = await getDashboardCounts(Date.now() + 120_000);
    expect(counts2.due).toBe(1);
    expect(counts2.fresh).toBe(269);
  });
});
