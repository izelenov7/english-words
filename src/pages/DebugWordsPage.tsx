import { useEffect, useState } from 'react';
import { db, seedWordsIfEmpty } from '@/db/database';
import type { Word, WordLevel } from '@/types';

/**
 * ВРЕМЕННАЯ страница отладки (Шаг 1): показывает словарь из IndexedDB.
 * Проверяем: 270 слов (90 A1 + 90 A2 + 90 B1), у каждого — пример,
 * перевод и ассоциация.
 */
export default function DebugWordsPage() {
  const [words, setWords] = useState<Word[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await seedWordsIfEmpty();
      const all = await db.words.toArray();
      if (!cancelled) {
        setWords(all.sort((a, b) => a.id - b.id));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (words === null) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-8">
        <p className="text-muted-foreground">Загрузка словаря из IndexedDB…</p>
      </main>
    );
  }

  const LEVEL_ORDER: WordLevel[] = ['A1', 'A2', 'B1'];
  const byLevel = LEVEL_ORDER.map((lvl) => [lvl, words.filter((w) => w.level === lvl)] as const);
  const withExample = words.filter((w) => w.example_en.trim() && w.example_ru.trim()).length;
  const withRussian = words.filter((w) => w.russian.trim()).length;
  const withAssociation = words.filter((w) => w.association.trim()).length;
  const ok = (n: number) => (n === words.length ? '✅' : '❌');

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="mb-2 text-2xl font-bold">Отладка: словарь (временная страница)</h1>
      <p className="text-muted-foreground mb-4">
        Всего слов: <b>{words.length}</b> —{' '}
        {byLevel.map(([lvl, list]) => (
          <span key={lvl}>
            {lvl}: <b>{list.length}</b>{' '}
          </span>
        ))}
        | Пример: {ok(withExample)} {withExample}/{words.length} | Перевод: {ok(withRussian)}{' '}
        {withRussian}/{words.length} | Ассоциация: {ok(withAssociation)} {withAssociation}/
        {words.length}
      </p>

      {byLevel.map(([level, list]) => (
        <section key={level} className="mb-8">
          <h2 className="mb-3 text-xl font-semibold">
            {level} ({list.length})
          </h2>
          <ul className="space-y-3">
            {list.map((w) => (
              <li key={w.id} className="rounded-lg border border-border p-3">
                <div className="mb-1 flex flex-wrap items-baseline gap-2">
                  <span className="text-muted-foreground text-sm">#{w.id}</span>
                  <span className="font-semibold">{w.english_primary}</span>
                  {w.english_alternatives.length > 0 && (
                    <span className="text-muted-foreground text-sm">
                      / {w.english_alternatives.join(' / ')}
                    </span>
                  )}
                  <span className="text-muted-foreground">— {w.russian}</span>
                  <span className="ml-auto rounded bg-secondary px-1.5 py-0.5 text-xs">
                    {w.level}
                  </span>
                </div>
                <p className="mb-1 text-sm">
                  {w.example_en} <span className="text-muted-foreground">— {w.example_ru}</span>
                </p>
                <p className="text-muted-foreground text-sm italic">{w.association}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
