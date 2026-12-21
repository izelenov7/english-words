import type { Word } from '@/types';

/**
 * Генерация вариантов ответа для режима RU→EN (Шаг 4):
 * правильный (english_primary) + 3 случайных дистрактора из других слов
 * того же или более низкого уровня (для A1 — только A1, для A2 — A1 и A2).
 */
export function buildVariants(
  word: Word,
  pool: Word[],
  random: () => number = Math.random,
): string[] {
  const allowedLevels = word.level === 'A1' ? ['A1'] : ['A1', 'A2'];
  const distractors = pool.filter(
    (candidate) =>
      candidate.id !== word.id &&
      allowedLevels.includes(candidate.level) &&
      candidate.english_primary !== word.english_primary,
  );

  // Fisher–Yates по кандидатам и по итоговому набору
  const shuffled = [...distractors];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const picks = shuffled.slice(0, 3).map((candidate) => candidate.english_primary);
  const variants = [word.english_primary, ...picks];
  for (let i = variants.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [variants[i], variants[j]] = [variants[j], variants[i]];
  }
  return variants;
}
