import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AppHeader from '@/components/AppHeader';
import { Button } from '@/components/ui/button';
import { seedWordsIfEmpty } from '@/db/database';
import { getAllWords, getSettings } from '@/db/persistence';
import { getNextDueWords, gradeFromAttempts, reviewWord } from '@/lib/srs';
import { buildEnglishVariants, buildRussianVariants } from '@/lib/variants';
import type { Word } from '@/types';

export type ExerciseDirection = 'ru-en' | 'en-ru';

type Status = 'answering' | 'correct' | 'revealed';
const MAX_ATTEMPTS = 3;

interface SessionItem {
  word: Word;
  variants: string[];
}

interface ExerciseFlowProps {
  direction: ExerciseDirection;
}

/** Текст-стимул для направления */
function promptOf(word: Word, direction: ExerciseDirection): string {
  return direction === 'ru-en' ? word.russian : word.english_primary;
}

/** Строка 1 карточки раскрытия — формат из ТЗ (адаптированный под направление) */
function revealLine1(word: Word, direction: ExerciseDirection): string {
  if (direction === 'ru-en') {
    const alts =
      word.english_alternatives.length > 0 ? ` / ${word.english_alternatives.join(' / ')}` : '';
    return `1. ${word.russian} — ${word.english_primary}${alts}`;
  }
  return `1. ${word.english_primary} — ${word.russian}`;
}

/**
 * Тренировочный поток (Шаги 4–5): 3 попытки, после ЛЮБОГО исхода —
 * карточка с примером и ассоциацией, результат уходит в планировщик FSRS.
 * Направление: 'ru-en' — русское слово → английский (Шаг 4),
 * 'en-ru' — английское слово → русский (Шаг 5).
 */
export default function ExerciseFlow({ direction }: ExerciseFlowProps) {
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
    const build = direction === 'ru-en' ? buildEnglishVariants : buildRussianVariants;
    setSession(words.map((word) => ({ word, variants: build(word, allWords) })));
    setIndex(0);
    setStatus('answering');
  }, [direction]);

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

  const handlePick = (variant: string) => {
    if (!current || status !== 'answering') return;

    const correctValue = direction === 'ru-en' ? current.english_primary : current.russian;
    if (variant === correctValue) {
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
      <div className="min-h-svh">
        <AppHeader />
        <main className="mx-auto max-w-2xl px-4 py-8">
          <p className="text-muted-foreground">Подбираем слова на тренировку…</p>
        </main>
      </div>
    );
  }

  if (finished) {
    return (
      <div className="min-h-svh">
        <AppHeader />
        <main className="mx-auto flex max-w-2xl flex-col items-center justify-center gap-4 px-4 py-20 text-center">
          <p className="text-4xl">✅</p>
          <h1 className="text-2xl font-bold">Тренировка завершена</h1>
          <p className="text-muted-foreground">
            Все слова отработаны, результаты сохранены в браузере.
          </p>
          <Button asChild>
            <Link to="/">На главную</Link>
          </Button>
        </main>
      </div>
    );
  }

  if (!current) return null;

  const correctValue = direction === 'ru-en' ? current.english_primary : current.russian;
  const completed = index + (status !== 'answering' ? 1 : 0);
  const progressPercent = Math.round((completed / session.length) * 100);
  const showCard = status === 'correct' || status === 'revealed';

  return (
    <div className="min-h-svh">
      <AppHeader />
      <main className="mx-auto max-w-2xl px-4 py-6">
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

        {/* Стимул крупно */}
        <p className="mb-2 text-center text-sm text-muted-foreground">
          {direction === 'ru-en' ? 'Как по-английски?' : 'Как по-русски?'}
        </p>
        <h1 className="mb-8 text-center text-4xl font-bold tracking-tight sm:text-5xl">
          {promptOf(current, direction)}
        </h1>

        {/* Варианты ответа */}
        <div className="grid gap-3 sm:grid-cols-2">
          {variants.map((variant) => {
            const isWrong = wrongPicks.includes(variant);
            const isCorrectValue = variant === correctValue;
            const showAsCorrect = showCard && isCorrectValue;

            let classes =
              'w-full rounded-lg border border-input bg-background px-4 py-4 text-left text-lg font-medium transition-colors';
            if (isWrong) {
              classes += ' border-destructive text-destructive line-through opacity-60';
            } else if (showAsCorrect) {
              classes += ' border-primary bg-accent text-foreground';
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

        {/* Карточка ответа: пример и ассоциация — всегда, и при верном ответе, и после 3 ошибок */}
        {showCard && current && (
          <div className="mt-6 rounded-lg border border-border bg-card p-4 shadow-xs">
            <p
              className={
                status === 'correct'
                  ? 'mb-3 font-bold text-primary'
                  : 'mb-3 font-bold text-destructive'
              }
            >
              {status === 'correct' ? 'Верно! ✓' : 'Правильный ответ:'}
            </p>
            <ol className="space-y-2 text-sm">
              <li>{revealLine1(current, direction)}</li>
              <li>
                2. {current.example_en} — {current.example_ru}
              </li>
              <li>3. Ассоциация: {current.association}</li>
            </ol>
            <Button className="mt-4 w-full" onClick={resetForNextWord}>
              Дальше
            </Button>
          </div>
        )}
      </main>
    </div>
  );
}
