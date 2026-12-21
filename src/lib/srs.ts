import {
  createEmptyCard,
  fsrs,
  Rating,
  State,
  type Card,
  type FSRSParameters,
  type Grade,
} from 'ts-fsrs';
import { db } from '@/db/database';
import { getDueWords, getProgress, updateProgress } from '@/db/persistence';
import type { Progress, Word, WordLevel } from '@/types';

/**
 * Ядро интервального повторения (Шаг 3): чистая логика без привязки к UI.
 *
 * ts-fsrs v5 (FSRS): маппинг конфигурации ТЗ:
 *   DefaultScheduler()            → fsrs() — шедулер включён в пакет
 *   desiredRetention: 0.9         → request_retention: 0.9
 *   enableShortTerm: true         → enable_short_term: true
 *   learning_steps: ['1m','10m']  → learning_steps: ['1m','10m']
 *   relearning_steps: ['10m']     → relearning_steps: ['10m']
 */

/** Шкала оценок FSRS для логики и UI */
export type SrsGrade = 'Again' | 'Hard' | 'Good' | 'Easy';

/** Конфигурация планировщика (зафиксирована в project.md) */
export const SRS_PARAMS: Partial<FSRSParameters> = {
  request_retention: 0.9,
  enable_short_term: true,
  learning_steps: ['1m', '10m'],
  relearning_steps: ['10m'],
};

const scheduler = fsrs(SRS_PARAMS);

const RATING: Record<SrsGrade, Grade> = {
  Again: Rating.Again,
  Hard: Rating.Hard,
  Good: Rating.Good,
  Easy: Rating.Easy,
};

const DAY_MS = 86_400_000;

/**
 * Маппинг результата 3 попыток на шкалу FSRS (ТЗ, лучшие практики):
 * правильно с 1-й → Easy, со 2-й → Good, с 3-й → Hard,
 * неправильно после 3 попыток → Again.
 */
export function gradeFromAttempts(attempts: number | null | undefined): SrsGrade {
  switch (attempts) {
    case 1:
      return 'Easy';
    case 2:
      return 'Good';
    case 3:
      return 'Hard';
    default:
      return 'Again';
  }
}

/** Запись прогресса → карточка ts-fsrs. Слова без FSRS-состояния — «новые». */
function toCard(progress: Progress | undefined, now: number): Card {
  if (!progress || progress.stability <= 0) {
    return createEmptyCard(new Date(now));
  }
  return {
    due: new Date(progress.due_at ?? now),
    stability: progress.stability,
    difficulty: progress.difficulty,
    elapsed_days: 0,
    scheduled_days: progress.interval_days,
    learning_steps: progress.learning_steps ?? 0,
    reps: progress.repetitions,
    lapses: progress.lapses ?? 0,
    state: (progress.state ?? State.Learning) as State,
    last_review:
      progress.last_reviewed_at !== null ? new Date(progress.last_reviewed_at) : undefined,
  };
}

/**
 * Отметить повторение слова: обновляет FSRS-поля (stability, difficulty,
 * state, due_at, interval_days, retrievability, repetitions, last_reviewed_at).
 * now опционален — для детерминированных тестов.
 */
export async function reviewWord(
  wordId: number,
  grade: SrsGrade,
  now: number = Date.now(),
): Promise<Progress> {
  const existing = await getProgress(wordId);
  const card = toCard(existing, now);
  const { card: nextCard } = scheduler.next(card, new Date(now), RATING[grade]);

  const dueAt = nextCard.due.getTime();
  return updateProgress(wordId, {
    repetitions: nextCard.reps,
    interval_days: Math.max(0, (dueAt - now) / DAY_MS),
    due_at: dueAt,
    last_reviewed_at: now,
    stability: nextCard.stability,
    difficulty: nextCard.difficulty,
    // предсказанная вспоминаемость к сроку следующего повторения
    retrievability: scheduler.get_retrievability(nextCard, nextCard.due, false),
    state: nextCard.state,
    learning_steps: nextCard.learning_steps,
    lapses: nextCard.lapses,
  });
}

/** Детерминированное перемешивание (Fisher–Yates) с подставным random */
function shuffle<T>(items: T[], random: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Интерливинг: round-robin по группам — соседние элементы из разных статусов */
function interleave<T>(groups: T[][]): T[] {
  const queues = groups.filter((g) => g.length > 0);
  const result: T[] = [];
  let i = 0;
  while (queues.some((q) => q.length > 0)) {
    const queue = queues[i % queues.length];
    if (queue.length > 0) result.push(queue.shift()!);
    i++;
  }
  return result;
}

/** Слова без due-состояния: нет записи или due_at = null (новые), по порядку id */
async function getFreshWords(): Promise<Word[]> {
  const [allWords, allProgress] = await Promise.all([db.words.toArray(), db.progress.toArray()]);
  const withDue = new Set(allProgress.filter((p) => p.due_at !== null).map((p) => p.word_id));
  return allWords.filter((w) => !withDue.has(w.id)).sort((a, b) => a.id - b.id);
}

export interface NextWordsOptions {
  now?: number;
  /** Подставной генератор случайных чисел — для детерминированных тестов */
  random?: () => number;
  /** Фильтр по уровню слов (A1/A2) — уровень выбирается на титульной */
  level?: WordLevel;
}

/** Разбивает due-слова по статусам: изучаемые (Learning/Relearning) ↔ на повторении (Review) */
async function splitDueByStatus(dueWords: Word[]): Promise<{ learning: Word[]; review: Word[] }> {
  const learning: Word[] = [];
  const review: Word[] = [];
  for (const word of dueWords) {
    const progress = await getProgress(word.id);
    if (progress?.state === State.Review) review.push(word);
    else learning.push(word);
  }
  return { learning, review };
}

/**
 * Слова на ближайшую сессию (Шаг 3):
 * 1) due-слова (due_at <= now), перемешанные между статусами
 *    (изучаемые Learning/Relearning ↔ на повторении Review) — интерливинг;
 * 2) если due-слов меньше limit — добирает новые слова из словаря
 *    (без due-состояния, сначала A1 по порядку id) и включает их в микс.
 */
export async function getNextDueWords(
  limit: number,
  options: NextWordsOptions = {},
): Promise<Word[]> {
  const now = options.now ?? Date.now();
  const random = options.random ?? Math.random;
  const byLevel = (w: Word) => !options.level || w.level === options.level;

  const dueWords = (await getDueWords(now)).filter(byLevel);
  const { learning, review } = await splitDueByStatus(dueWords);

  if (dueWords.length >= limit) {
    return interleave([shuffle(learning, random), shuffle(review, random)]).slice(0, limit);
  }

  const fresh = (await getFreshWords()).filter(byLevel).slice(0, limit - dueWords.length);
  return interleave([shuffle(learning, random), shuffle(review, random), fresh]);
}
