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
 * Сид словаря: при первом запуске (таблица words пуста) заливает
 * 60 слов A1/A2 из src/data/words.ts.
 * Идемпотентна, включая параллельные вызовы: count + insert атомарны
 * внутри транзакции Dexie (второй вызов увидит уже залитые слова).
 */
export async function seedWordsIfEmpty(): Promise<void> {
  await db.transaction('rw', db.words, async () => {
    const count = await db.words.count();
    if (count === 0) {
      const now = Date.now();
      await db.words.bulkAdd(SEED_WORDS.map((w) => ({ ...w, created_at: now })));
    }
  });
}
