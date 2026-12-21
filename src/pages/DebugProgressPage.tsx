import { useCallback, useEffect, useState } from 'react';
import { seedWordsIfEmpty } from '@/db/database';
import { getAllWords, getProgress, updateProgress } from '@/db/persistence';
import type { Progress, Word } from '@/types';

interface Row {
  word: Word;
  progress: Progress | undefined;
}

/** Timestamp → значение для <input type="datetime-local"> (локальная зона) */
function toLocalInput(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fmt(ts: number | null): string {
  if (ts === null) return '—';
  return new Date(ts).toLocaleString('ru-RU');
}

/**
 * ВРЕМЕННАЯ страница отладки (Шаг 2): состояние прогресса всех слов.
 * Можно вручную изменить due_at у нескольких слов и увидеть изменение
 * после перезагрузки — данные сохраняются в IndexedDB.
 */
export default function DebugProgressPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [now, setNow] = useState(() => Date.now());

  /** Чистая загрузка без setState — годится и для эффекта, и для обработчиков */
  const load = useCallback(async (): Promise<Row[]> => {
    await seedWordsIfEmpty();
    const words = await getAllWords();
    const list: Row[] = [];
    for (const word of words) {
      list.push({ word, progress: await getProgress(word.id) });
    }
    return list.sort((a, b) => a.word.id - b.word.id);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const list = await load();
      if (!cancelled) {
        setRows(list);
        setNow(Date.now());
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  const setDue = async (wordId: number, dueAt: number | null) => {
    await updateProgress(wordId, { due_at: dueAt });
    setRows(await load());
  };

  if (rows === null) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-8">
        <p className="text-muted-foreground">Загрузка прогресса из IndexedDB…</p>
      </main>
    );
  }

  const withRecord = rows.filter((r) => r.progress !== undefined).length;
  const dueNow = rows.filter((r) => r.progress?.due_at != null && r.progress.due_at <= now).length;
  const fresh = rows.length - withRecord;

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="mb-2 text-2xl font-bold">Отладка: прогресс (временная страница)</h1>
      <p className="text-muted-foreground mb-1">
        Записей прогресса: <b>{withRecord}</b>/{rows.length} | Новых (без записи): <b>{fresh}</b> |
        К повторению прямо сейчас: <b>{dueNow}</b>
      </p>
      <p className="text-muted-foreground mb-4 text-sm">
        Измените <code>due_at</code> у нескольких слов через поле ниже и обновите страницу (F5) —
        данные сохраняются в IndexedDB.
      </p>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              <th className="py-2 pr-3">#</th>
              <th className="py-2 pr-3">Слово</th>
              <th className="py-2 pr-3">due_at</th>
              <th className="py-2 pr-3">Установить дату</th>
              <th className="py-2 pr-3">rep</th>
              <th className="py-2 pr-3">interval</th>
              <th className="py-2 pr-3">S</th>
              <th className="py-2 pr-3">D</th>
              <th className="py-2 pr-3">R</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ word, progress }) => {
              const due = progress?.due_at ?? null;
              const isDue = due !== null && due <= now;
              return (
                <tr key={word.id} className="border-b border-border/50">
                  <td className="py-1.5 pr-3 text-muted-foreground">{word.id}</td>
                  <td className="py-1.5 pr-3 font-medium">
                    {word.english_primary}{' '}
                    <span className="text-muted-foreground">— {word.russian}</span>
                  </td>
                  <td className={`py-1.5 pr-3 ${isDue ? 'font-semibold' : ''}`}>
                    {due === null ? (
                      <span className="text-muted-foreground">— новое</span>
                    ) : (
                      <>
                        {fmt(due)} {isDue && '🔴'}
                      </>
                    )}
                  </td>
                  <td className="py-1.5 pr-3">
                    <span className="flex items-center gap-1">
                      <input
                        type="datetime-local"
                        className="h-7 rounded border border-input bg-background px-1 text-xs"
                        defaultValue={due !== null ? toLocalInput(due) : ''}
                        key={`${word.id}-${due ?? 'new'}`}
                        onChange={(e) => {
                          if (e.target.value) {
                            void setDue(word.id, new Date(e.target.value).getTime());
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="h-7 rounded border border-input bg-background px-2 text-xs hover:bg-accent"
                        onClick={() => void setDue(word.id, null)}
                        title="Сбросить в «новое»"
                      >
                        сброс
                      </button>
                    </span>
                  </td>
                  <td className="py-1.5 pr-3">{progress?.repetitions ?? '—'}</td>
                  <td className="py-1.5 pr-3">{progress?.interval_days ?? '—'}</td>
                  <td className="py-1.5 pr-3">{progress?.stability ?? '—'}</td>
                  <td className="py-1.5 pr-3">{progress?.difficulty ?? '—'}</td>
                  <td className="py-1.5 pr-3">{progress?.retrievability ?? '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </main>
  );
}
