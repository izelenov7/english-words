import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { seedWordsIfEmpty } from '@/db/database';
import { getAllWords, getSettings } from '@/db/persistence';
import { getNextDueWords, gradeFromAttempts, reviewWord } from '@/lib/srs';
import { buildVariants } from '@/lib/variants';
import type { Word } from '@/types';

type Status = 'answering' | 'correct' | 'revealed';
const MAX_ATTEMPTS = 3;

interface SessionItem {
  word: Word;
  variants: string[];
}

/**
 * Режим 1 (Шаг 4): русское слово → английский вариант, 3 попытки.
 * После 3-й неправильной попытки — строгий блок раскрытия ответа.
 * Результат передаётся в планировщик FSRS (gradeFromAttempts → reviewWord).
 */
export default function LearnPage() {
  const [session, setSession] = useState<SessionItem[] | null>(null);
  const [index, setIndex] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [wrongPicks, setWrongPicks] = useState<string[]>([]);
  const [status, setStatus] = useState<Status>('answering');

  const item = session && index < session.length ? session[index] : null;
  const current = item?.word ?? null;
  const variants = item?.variants ?? [];
  const finished = session !== null && index >= session.length;

  const loadSession = useCallback(async () => {
    await seedWordsIfEmpty();
    const settings = getSettings();
    const [words, allWords] = await Promise.all([
      getNextDueWords(settings.sessionSize),
      getAllWords(),
    ]);
    // варианты ответа строятся один раз на весь состав сессии
    setSession(words.map((word) => ({ word, variants: buildVariants(word, allWords) })));
    setIndex(0);
    setStatus('answering');
  }, []);

  useEffect(() => {
    void (async () => {
      await loadSession();
    })();
  }, [loadSession]);

  const resetForNextWord = () => {
    setIndex((i) => i + 1);
    setAttempts(0);
    setWrongPicks([]);
    setStatus('answering');
  };

  // Авто-переход к следующему слову после верного ответа
  useEffect(() => {
    if (status !== 'correct') return;
    const timer = setTimeout(() => {
      resetForNextWord();
    }, 900);
    return () => clearTimeout(timer);
  }, [status]);

  const handlePick = (variant: string) => {
    if (!current || status !== 'answering') return;

    if (variant === current.english_primary) {
      // угадал с attempts+1-й попытки
      void reviewWord(current.id, gradeFromAttempts(attempts + 1)).then(() => {
        setStatus('correct');
      });
      return;
    }

    // попытка сгорает
    const wrong = [...wrongPicks, variant];
    setWrongPicks(wrong);
    setAttempts(attempts + 1);

    if (wrong.length >= MAX_ATTEMPTS) {
      void reviewWord(current.id, gradeFromAttempts(0)).then(() => {
        setStatus('revealed');
      });
    }
  };

  if (session === null) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-8">
        <p className="text-muted-foreground">Подбираем слова на тренировку…</p>
      </main>
    );
  }

  if (finished) {
    return (
      <main className="mx-auto flex min-h-svh max-w-2xl flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="text-4xl">✅</p>
        <h1 className="text-2xl font-bold">Тренировка завершена</h1>
        <p className="text-muted-foreground">
          Все слова отработаны, результаты сохранены в браузере.
        </p>
        <Link
          to="/"
          className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90"
        >
          На главную
        </Link>
      </main>
    );
  }

  if (!current) return null;

  const completed = index + (status !== 'answering' ? 1 : 0);
  const progressPercent = Math.round((completed / session.length) * 100);

  return (
    <main className="mx-auto flex min-h-svh max-w-2xl flex-col px-4 py-6">
      {/* Прогресс-бар сессии */}
      <div className="mb-1 flex items-center justify-between text-sm text-muted-foreground">
        <span>
          Слово {index + 1} из {session.length}
        </span>
        <span>
          Попытки: {MAX_ATTEMPTS - attempts}/{MAX_ATTEMPTS}
        </span>
      </div>
      <div className="mb-8 h-2 w-full overflow-hidden rounded-full bg-secondary">
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Русское слово крупно */}
      <h1 className="mb-8 text-center text-4xl font-bold tracking-tight sm:text-5xl">
        {current.russian}
      </h1>

      {/* Варианты ответа */}
      <div className="grid gap-3 sm:grid-cols-2">
        {variants.map((variant) => {
          const isWrong = wrongPicks.includes(variant);
          const isPrimary = variant === current.english_primary;
          const showAsCorrect = status === 'correct' && isPrimary;
          const revealedCorrect = status === 'revealed' && isPrimary;

          let classes =
            'w-full rounded-lg border border-input bg-background px-4 py-4 text-left text-lg font-medium transition-colors';
          if (isWrong) {
            classes += ' border-destructive text-destructive line-through opacity-60';
          } else if (showAsCorrect || revealedCorrect) {
            classes += ' border-green-500 bg-green-50 text-green-800';
          } else if (status === 'answering') {
            classes += ' hover:bg-accent';
          } else {
            classes += ' opacity-60';
          }

          return (
            <button
              key={variant}
              type="button"
              className={classes}
              disabled={status !== 'answering' || isWrong}
              onClick={() => handlePick(variant)}
            >
              {variant}
            </button>
          );
        })}
      </div>

      {/* Экран «Верно» */}
      {status === 'correct' && (
        <p className="mt-6 text-center text-lg font-semibold text-green-700">
          Верно! ✓ Следующее слово…
        </p>
      )}

      {/* Блок раскрытия ответа — строгий формат из ТЗ */}
      {status === 'revealed' && (
        <div className="mt-6 rounded-lg border border-border bg-card p-4">
          <p className="mb-3 text-center font-semibold">Правильный ответ:</p>
          <ol className="space-y-2 text-sm">
            <li>
              1. {current.russian} — {current.english_primary}
              {current.english_alternatives.length > 0 &&
                ` / ${current.english_alternatives.join(' / ')}`}
            </li>
            <li>
              2. {current.example_en} — {current.example_ru}
            </li>
            <li>3. Ассоциация: {current.association}</li>
          </ol>
          <button
            type="button"
            className="mt-4 w-full rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90"
            onClick={resetForNextWord}
          >
            Дальше
          </button>
        </div>
      )}
    </main>
  );
}
