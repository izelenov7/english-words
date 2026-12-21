import type { Word } from '@/types';

/** Уровни-кандидаты для дистракторов: того же или более низкого уровня */
function allowedLevels(level: Word['level']): string[] {
  if (level === 'A1') return ['A1'];
  if (level === 'A2') return ['A1', 'A2'];
  return ['A1', 'A2', 'B1'];
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Варианты для режима RU→EN (Шаг 4): правильный (english_primary)
 * + 3 случайных дистрактора-английских из других слов того же
 * или более низкого уровня.
 */
export function buildEnglishVariants(
  word: Word,
  pool: Word[],
  random: () => number = Math.random,
): string[] {
  const levels = allowedLevels(word.level);
  const distractors = pool.filter(
    (candidate) =>
      candidate.id !== word.id &&
      levels.includes(candidate.level) &&
      candidate.english_primary !== word.english_primary,
  );

  const picks = shuffle(distractors, random)
    .slice(0, 3)
    .map((candidate) => candidate.english_primary);
  return shuffle([word.english_primary, ...picks], random);
}

/**
 * Варианты для режима EN→RU (Шаг 5): правильный (russian)
 * + 3 случайных дистрактора-русских из других слов того же
 * или более низкого уровня.
 */
export function buildRussianVariants(
  word: Word,
  pool: Word[],
  random: () => number = Math.random,
): string[] {
  const levels = allowedLevels(word.level);
  const distractors = pool.filter(
    (candidate) =>
      candidate.id !== word.id &&
      levels.includes(candidate.level) &&
      candidate.russian !== word.russian,
  );

  const picks: string[] = [];
  for (const candidate of shuffle(distractors, random)) {
    if (picks.length >= 3) break;
    if (!picks.includes(candidate.russian)) picks.push(candidate.russian);
  }
  return shuffle([word.russian, ...picks], random);
}
