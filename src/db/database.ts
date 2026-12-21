import Dexie, { type EntityTable } from 'dexie';
import type { Progress, Word } from '@/types';
import { SEED_WORDS } from '@/data/words';

/**
 * IndexedDB через Dexie.js: словарь и прогресс интервального повторения.
 * Прогресс живёт только в браузере пользователя — серверной части нет.
 */
export const db = new Dexie('english-words') as Dexie & {
  words: EntityTable<Word, 'id'>;
  progress: EntityTable<Progress, 'word_id'>;
};

db.version(1).stores({
  words: 'id, level',
  progress: 'word_id, due_at',
});

/**
 * Сид словаря: доливает недостающие слова из src/data/words.ts
 * (180 слов: 90 A1 + 90 A2). При первом запуске заливает всё;
 * при обновлении приложения — только id, которых ещё нет в базе
 * (миграция 60 → 180, существующий прогресс не затрагивается).
 * Идемпотентна, включая параллельные вызовы: выборка + insert атомарны
 * внутри транзакции Dexie (второй вызов увидит уже залитые слова).
 */
export async function seedWordsIfEmpty(): Promise<void> {
  await db.transaction('rw', db.words, async () => {
    const existingIds = await db.words.toCollection().primaryKeys();
    const present = new Set(existingIds);
    const missing = SEED_WORDS.filter((w) => !present.has(w.id));
    if (missing.length > 0) {
      const now = Date.now();
      await db.words.bulkAdd(missing.map((w) => ({ ...w, created_at: now })));
    }
  });
}
