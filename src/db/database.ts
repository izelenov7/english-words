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
 * Сид словаря из src/data/words.ts (180 слов: 90 A1 + 90 A2):
 *  - доливает id, которых ещё нет в базе (миграция 60 → 180);
 *  - синхронизирует контент существующих строк со сидом
 *    (например, переформатирование переводов «а, б, в» → «а / б»);
 *  - существующий прогресс (таблица progress) не затрагивается.
 * Идемпотентна, включая параллельные вызовы: выборка + запись атомарны
 * внутри транзакции Dexie (второй вызов увидит актуальное состояние).
 */
export async function seedWordsIfEmpty(): Promise<void> {
  await db.transaction('rw', db.words, async () => {
    const rows = await db.words.toArray();
    const byId = new Map(rows.map((w) => [w.id, w]));
    const now = Date.now();

    const toAdd: Word[] = [];
    const toUpdate: Word[] = [];
    for (const seed of SEED_WORDS) {
      const existing = byId.get(seed.id);
      if (!existing) {
        toAdd.push({ ...seed, created_at: now });
        continue;
      }
      const same =
        existing.russian === seed.russian &&
        existing.english_primary === seed.english_primary &&
        existing.english_alternatives.join(' ') === seed.english_alternatives.join(' ') &&
        existing.example_en === seed.example_en &&
        existing.example_ru === seed.example_ru &&
        existing.association === seed.association &&
        existing.level === seed.level;
      if (!same) toUpdate.push({ ...seed, created_at: existing.created_at });
    }

    if (toAdd.length > 0) await db.words.bulkAdd(toAdd);
    if (toUpdate.length > 0) await db.words.bulkPut(toUpdate);
  });
}
