import { useCallback, useEffect, useState } from 'react';
import { seedWordsIfEmpty } from '@/db/database';
import { getDueWords, getProgress } from '@/db/persistence';
import { getNextDueWords, reviewWord, type SrsGrade } from '@/lib/srs';
import type { Progress, Word } from '@/types';

const STATE_NAMES = ['New', 'Learning', 'Review', 'Relearning'];
const GRADES: SrsGrade[] = ['Again', 'Hard', 'Good', 'Easy'];

const GRADE_CLASSES: Record<SrsGrade, string> = {
  Again: 'border-destructive text-destructive hover:bg-destructive/10',
  Hard: 'border-orange-400 text-orange-600 hover:bg-orange-100',
  Good: 'border-green-500 text-green-700 hover:bg-green-100',
  Easy: 'border-blue-500 text-blue-700 hover:bg-blue-100',
};

function fmt(ts: number | null): string {
  if (ts === null) return '—';
  return new Date(ts).toLocaleString('ru-RU');
}

interface Row {
  word: Word;
  progress: Progress | undefined;
}

/**
 * ВРЕМЕННАЯ страница отладки (Шаг 3): вручную «прощёлкать» слова
 * на шкале FSRS и увидеть, как меняются due_at и поля FSRS.
 */
export default function DebugReviewPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [dueCount, setDueCount] = useState(0);
  // «Текущий момент» страницы: обновляется только в loadSession (useCallback → effect)
  const [now, setNow] = useState(() => Date.now());

  const loadSession = useCallback(async () => {
    await seedWordsIfEmpty();
    const session = await getNextDueWords(10);
    const list: Row[] = [];
    for (const word of session) {
      list.push({ word, progress: await getProgress(word.id) });
    }
    setRows(list);
    setNow(Date.now());
    setDueCount((await getDueWords(Date.now())).length);
  }, []);

  useEffect(() => {
    void (async () => {
      await loadSession();
    })();
  }, [loadSession]);

  const grade = async (wordId: number, g: SrsGrade) => {
    await reviewWord(wordId, g);
    const progress = await getProgress(wordId);
    setRows((prev) => prev?.map((r) => (r.word.id === wordId ? { ...r, progress } : r)) ?? null);
    setDueCount((await getDueWords(now)).length);
  };

  if (rows === null) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-8">
        <p className="text-muted-foreground">Загрузка сессии…</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="mb-2 text-2xl font-bold">Отладка: повторение FSRS (временная страница)</h1>
      <p className="text-muted-foreground mb-1">
        К повторению сейчас: <b>{dueCount}</b> | Слово на сессию: <b>{rows.length}</b>
      </p>
      <p className="text-muted-foreground mb-4 text-sm">
        Маппинг 3 попыток (Шаг 4): с 1-й → <b>Easy</b>, со 2-й → <b>Good</b>, с 3-й → <b>Hard</b>,
        мимо → <b>Again</b>. Нажмите оценку и смотрите, как меняются due_at, S, D, R.
      </p>

      <div className="mb-4">
        <button
          type="button"
          className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90"
          onClick={() => void loadSession()}
        >
          Обновить список сессии
        </button>
      </div>

      <ul className="space-y-3">
        {rows.map(({ word, progress }) => (
          <li key={word.id} className="rounded-lg border border-border p-3">
            <div className="mb-2 flex flex-wrap items-baseline gap-2">
              <span className="font-semibold">{word.english_primary}</span>
              <span className="text-muted-foreground">— {word.russian}</span>
              <span className="rounded bg-secondary px-1.5 py-0.5 text-xs">
                {progress ? (STATE_NAMES[progress.state] ?? progress.state) : 'New'}
              </span>
              <span className="text-muted-foreground ml-auto text-xs">
                due: {fmt(progress?.due_at ?? null)}
                {progress?.due_at != null && progress.due_at <= now && ' 🔴'}
              </span>
            </div>
            <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span>S: {progress?.stability?.toFixed(2) ?? '—'}</span>
              <span>D: {progress?.difficulty?.toFixed(2) ?? '—'}</span>
              <span>R@due: {progress ? progress.retrievability.toFixed(3) : '—'}</span>
              <span>interval: {progress ? `${progress.interval_days.toFixed(3)} дн.` : '—'}</span>
              <span>reps: {progress?.repetitions ?? '—'}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {GRADES.map((g) => (
                <button
                  key={g}
                  type="button"
                  className={`rounded-md border px-3 py-1 text-sm font-medium ${GRADE_CLASSES[g]}`}
                  onClick={() => void grade(word.id, g)}
                >
                  {g}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
