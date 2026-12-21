import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AppHeader from '@/components/AppHeader';
import { Button } from '@/components/ui/button';
import { seedWordsIfEmpty } from '@/db/database';
import { getAllWords, getSettings } from '@/db/persistence';
import { getNextDueWords, gradeFromAttempts, reviewWord } from '@/lib/srs';
import { buildEnglishVariants, buildRussianVariants } from '@/lib/variants';
import type { Word } from '@/types';

/** Режим тренировки: два направления или микс (авто-чередование направлений) */
export type ExerciseMode = 'ru-en' | 'en-ru' | 'mix';
/** Направление конкретного слова */
export type WordDirection = 'ru-en' | 'en-ru';

type Status = 'answering' | 'correct' | 'revealed';
const MAX_ATTEMPTS = 3;

interface SessionItem {
  word: Word;
  variants: string[];
  direction: WordDirection;
}

/** Краткая статистика сессии (ТЗ Шаг 6) */
interface SessionStats {
  first: number;
  second: number;
  third: number;
  failed: number;
}

const EMPTY_STATS: SessionStats = { first: 0, second: 0, third: 0, failed: 0 };

interface ExerciseFlowProps {
  mode: ExerciseMode;
}

function promptOf(word: Word, direction: WordDirection): string {
  return direction === 'ru-en' ? word.russian : word.english_primary;
}

/** Строка 1 карточки раскрытия — формат из ТЗ, адаптированный под направление */
function revealLine1(word: Word, direction: WordDirection): string {
  if (direction === 'ru-en') {
    const alts =
      word.english_alternatives.length > 0 ? ` / ${word.english_alternatives.join(' / ')}` : '';
    return `1. ${word.russian} — ${word.english_primary}${alts}`;
  }
  return `1. ${word.english_primary} — ${word.russian}`;
}

function correctValueOf(word: Word, direction: WordDirection): string {
  return direction === 'ru-en' ? word.english_primary : word.russian;
}

/**
 * Тренировочный поток (Шаги 4–6): сессия из N слов, 3 попытки,
 * после ЛЮБОГО исхода — карточка с примером и ассоциацией, результат
 * уходит в планировщик FSRS. Режим 'mix' чередует направления по словам.
 */
export default function ExerciseFlow({ mode }: ExerciseFlowProps) {
  const [session, setSession] = useState<SessionItem[] | null>(null);
  const [index, setIndex] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [wrongPicks, setWrongPicks] = useState<string[]>([]);
  const [status, setStatus] = useState<Status>('answering');
  const [stats, setStats] = useState<SessionStats>(EMPTY_STATS);

  const item = session && index < session.length ? session[index] : null;
  const current = item?.word ?? null;
  const direction = item?.direction ?? 'ru-en';
  const variants = item?.variants ?? [];
  const finished = session !== null && index >= session.length;

  const loadSession = useCallback(async () => {
    await seedWordsIfEmpty();
    const settings = getSettings();
    const [words, allWords] = await Promise.all([
      getNextDueWords(settings.sessionSize),
      getAllWords(),
    ]);
    setSession(
      words.map((word, i) => {
        const dir: WordDirection = mode === 'mix' ? (i % 2 === 0 ? 'ru-en' : 'en-ru') : mode;
        const build = dir === 'ru-en' ? buildEnglishVariants : buildRussianVariants;
        return { word, variants: build(word, allWords), direction: dir };
      }),
    );
    setIndex(0);
    setStats(EMPTY_STATS);
    setStatus('answering');
  }, [mode]);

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

    if (variant === correctValueOf(current, direction)) {
      // угадал с attempts+1-й попытки → статистика сессии
      const attempt = attempts + 1;
      setStats((s) => ({
        ...s,
        first: s.first + (attempt === 1 ? 1 : 0),
        second: s.second + (attempt === 2 ? 1 : 0),
        third: s.third + (attempt === 3 ? 1 : 0),
      }));
      void reviewWord(current.id, gradeFromAttempts(attempt)).then(() => {
        setStatus('correct');
      });
      return;
    }

    // попытка сгорает
    const wrong = [...wrongPicks, variant];
    setWrongPicks(wrong);
    setAttempts(attempts + 1);

    if (wrong.length >= MAX_ATTEMPTS) {
      setStats((s) => ({ ...s, failed: s.failed + 1 }));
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

  // Повторять сегодня нечего: все слова распределены по будущим датам
  if (session.length === 0) {
    return (
      <div className="min-h-svh">
        <AppHeader />
        <main className="mx-auto flex max-w-2xl flex-col items-center justify-center gap-4 px-4 py-20 text-center">
          <p className="text-4xl">☕</p>
          <h1 className="text-2xl font-bold">На сегодня всё, возвращайтесь позже</h1>
          <p className="text-muted-foreground max-w-sm">
            Все запланированные повторения выполнены, даты следующих встреч рассчитаны.
          </p>
          <Button asChild>
            <Link to="/">На главную</Link>
          </Button>
        </main>
      </div>
    );
  }

  if (finished) {
    const total = stats.first + stats.second + stats.third + stats.failed;
    return (
      <div className="min-h-svh">
        <AppHeader />
        <main className="mx-auto max-w-2xl px-4 py-14">
          <div className="mb-6 text-center">
            <p className="mb-2 text-4xl">✅</p>
            <h1 className="text-2xl font-bold">Тренировка завершена</h1>
            <p className="text-muted-foreground mt-1">Обработано слов: {total}</p>
          </div>

          {/* Краткая статистика сессии (ТЗ Шаг 6) */}
          <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'С первой попытки', value: stats.first, accent: 'text-primary' },
              { label: 'Со второй', value: stats.second },
              { label: 'С третьей', value: stats.third },
              { label: 'Не угадал', value: stats.failed, accent: 'text-destructive' },
            ].map((cell) => (
              <div
                key={cell.label}
                className="rounded-xl border border-slate-200 bg-white p-3 text-center shadow-sm"
              >
                <p className={`text-2xl font-bold ${cell.accent ?? ''}`}>{cell.value}</p>
                <p className="text-muted-foreground mt-0.5 text-xs">{cell.label}</p>
              </div>
            ))}
          </div>

          <p className="text-muted-foreground mb-6 text-center text-sm">
            Даты следующих повторений рассчитаны и сохранены в браузере.
          </p>
          <div className="flex justify-center">
            <Button asChild size="lg">
              <Link to="/">На главную</Link>
            </Button>
          </div>
        </main>
      </div>
    );
  }

  if (!item || !current) return null;

  const completed = index + (status !== 'answering' ? 1 : 0);
  const progressPercent = Math.round((completed / session.length) * 100);
  const showCard = status === 'correct' || status === 'revealed';
  const correctValue = correctValueOf(current, direction);

  return (
    <div className="min-h-svh">
      <AppHeader />
      <main className="mx-auto max-w-2xl px-4 py-6">
        {/* Прогресс-бар сессии */}
        <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span>
            Слово {index + 1} из {session.length}
          </span>
          <span>
            {direction === 'ru-en' ? 'RU → EN' : 'EN → RU'} · Попытки: {MAX_ATTEMPTS - attempts}/
            {MAX_ATTEMPTS}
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
        <h1 className="mb-8 text-balance break-words px-1 text-center text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          {promptOf(current, direction)}
        </h1>

        {/* Варианты ответа */}
        <div className="grid gap-3 sm:grid-cols-2">
          {variants.map((variant) => {
            const isWrong = wrongPicks.includes(variant);
            const isCorrectValue = variant === correctValue;
            const showAsCorrect = showCard && isCorrectValue;

            let classes =
              'w-full break-words rounded-xl border border-slate-200 bg-white px-4 py-4 text-left text-lg font-medium shadow-sm transition-all';
            if (isWrong) {
              classes +=
                ' border-destructive/70 bg-red-50/60 text-destructive line-through opacity-70';
            } else if (showAsCorrect) {
              classes += ' border-primary bg-primary/10 text-slate-900 shadow-md';
            } else if (status === 'answering') {
              classes +=
                ' hover:-translate-y-0.5 hover:border-primary/60 hover:bg-primary/5 hover:shadow-md';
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
        {showCard && (
          <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-md">
            <p
              className={
                status === 'correct'
                  ? 'mb-3 text-[15px] font-bold text-primary'
                  : 'mb-3 text-[15px] font-bold text-destructive'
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
