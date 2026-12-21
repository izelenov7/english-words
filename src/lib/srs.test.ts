import 'fake-indexeddb/auto';
import { State } from 'ts-fsrs';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, seedWordsIfEmpty } from '@/db/database';
import { getProgress, updateProgress } from '@/db/persistence';
import { getNextDueWords, gradeFromAttempts, reviewWord } from './srs';

const NOW = new Date('2026-12-21T12:00:00Z').getTime();
const MINUTE = 60_000;
const DAY = 86_400_000;
/** Детерминированный random для воспроизводимых тестов */
const stableRandom = () => 0.5;

beforeEach(async () => {
  await db.words.clear();
  await db.progress.clear();
  await seedWordsIfEmpty();
});

describe('gradeFromAttempts — маппинг 3 попыток на шкалу FSRS', () => {
  it('1-я попытка → Easy', () => {
    expect(gradeFromAttempts(1)).toBe('Easy');
  });
  it('2-я попытка → Good', () => {
    expect(gradeFromAttempts(2)).toBe('Good');
  });
  it('3-я попытка → Hard', () => {
    expect(gradeFromAttempts(3)).toBe('Hard');
  });
  it('не угадал за 3 попытки (0/null/прочее) → Again', () => {
    expect(gradeFromAttempts(0)).toBe('Again');
    expect(gradeFromAttempts(null)).toBe('Again');
    expect(gradeFromAttempts(undefined)).toBe('Again');
    expect(gradeFromAttempts(4)).toBe('Again');
  });
});

describe('reviewWord — обновление FSRS-состояния', () => {
  it('первый Good создаёт запись: Learning, S>0, D>0, due в будущем', async () => {
    const p = await reviewWord(1, 'Good', NOW);

    expect(p.word_id).toBe(1);
    expect(p.state).toBe(State.Learning);
    expect(p.stability).toBeGreaterThan(0);
    expect(p.difficulty).toBeGreaterThan(0);
    expect(p.due_at).not.toBeNull();
    expect(p.due_at!).toBeGreaterThan(NOW);
    expect(p.repetitions).toBe(1);
    expect(p.last_reviewed_at).toBe(NOW);
    expect(p.interval_days).toBeGreaterThan(0);
    expect(p.retrievability).toBeGreaterThan(0);
    expect(p.retrievability).toBeLessThanOrEqual(1);
  });

  it('Again откладывает ближе, чем Good (learning steps: 1m vs 10m)', async () => {
    const again = await reviewWord(1, 'Again', NOW);
    const good = await reviewWord(2, 'Good', NOW);

    expect(again.due_at! - NOW).toBeLessThan(good.due_at! - NOW);
    expect(again.due_at! - NOW).toBeLessThanOrEqual(2 * MINUTE);
  });

  it('прогрессия: Good в due переводит в Review, due уходит на дни', async () => {
    const first = await reviewWord(1, 'Good', NOW);
    const second = await reviewWord(1, 'Good', first.due_at!);

    expect(second.state).toBe(State.Review);
    expect(second.repetitions).toBe(2);
    expect(second.due_at! - first.due_at!).toBeGreaterThan(DAY);
    expect(second.interval_days).toBeGreaterThan(1);
    expect(second.stability).toBeGreaterThanOrEqual(first.stability); // FSRS: S не падает при Good
    expect(second.stability).toBeGreaterThan(0);
  });

  it('повторное чтение возвращает сохранённое состояние', async () => {
    await reviewWord(3, 'Good', NOW);
    const loaded = await getProgress(3);
    expect(loaded?.state).toBe(State.Learning);
    expect(loaded?.learning_steps).toBeGreaterThan(0);
    expect(loaded?.last_reviewed_at).toBe(NOW);
  });
});

describe('getNextDueWords — интерливинг и добор новых', () => {
  it('нет due-слов → limit новых слов с начала словаря (A1)', async () => {
    const words = await getNextDueWords(5, { now: NOW, random: stableRandom });

    expect(words).toHaveLength(5);
    expect(words.map((w) => w.id)).toEqual([1, 2, 3, 4, 5]);
    expect(words.every((w) => w.level === 'A1')).toBe(true);
  });

  it('фильтр level: A2-сессия возвращает только слова уровня A2', async () => {
    const words = await getNextDueWords(10, { now: NOW, random: stableRandom, level: 'A2' });

    expect(words).toHaveLength(10);
    expect(words.every((w) => w.level === 'A2')).toBe(true);
  });

  it('фильтр level: B1-сессия возвращает только слова уровня B1 (с id 181+)', async () => {
    const words = await getNextDueWords(10, { now: NOW, random: stableRandom, level: 'B1' });

    expect(words).toHaveLength(10);
    expect(words.every((w) => w.level === 'B1')).toBe(true);
    expect(words.every((w) => w.id >= 181)).toBe(true);
  });

  it('фильтр level: due-слова другого уровня в сессию не попадают', async () => {
    // due — слово A1 (id 1), в сессии A2 его быть не должно
    await updateProgress(1, { due_at: NOW - 1000, state: State.Review });
    const words = await getNextDueWords(5, { now: NOW, random: stableRandom, level: 'A2' });

    expect(words.every((w) => w.level === 'A2')).toBe(true);
    expect(words.some((w) => w.id === 1)).toBe(false);
  });

  it('due < limit → берёт все due и добирает новые до limit', async () => {
    await updateProgress(1, { due_at: NOW - 1000, state: State.Review });
    await updateProgress(2, { due_at: NOW - 500, state: State.Learning });

    const words = await getNextDueWords(5, { now: NOW, random: stableRandom });
    const ids = words.map((w) => w.id);

    expect(words).toHaveLength(5);
    expect(ids).toContain(1);
    expect(ids).toContain(2);
    // добор: свежие слова по порядку id (3,4,5), без повторов
    expect(ids.filter((id) => id >= 3 && id <= 5)).toEqual([3, 4, 5]);
    expect(new Set(ids).size).toBe(5);
  });

  it('due >= limit → только due-слова, без новых', async () => {
    for (let id = 1; id <= 6; id++) {
      await updateProgress(id, { due_at: NOW - id, state: State.Review });
    }

    const words = await getNextDueWords(4, { now: NOW, random: stableRandom });
    const ids = words.map((w) => w.id).sort();

    expect(words).toHaveLength(4);
    expect(ids.every((id) => id >= 1 && id <= 6)).toBe(true);
  });

  it('интерливинг: статусы (новое/изучаемое/повторение) не идут блоками', async () => {
    // 3 изучаемых (learning) + 3 на повторении (review), limit 9 → +3 новых
    for (let id = 1; id <= 3; id++) {
      await updateProgress(id, { due_at: NOW - 1000, state: State.Learning });
    }
    for (let id = 4; id <= 6; id++) {
      await updateProgress(id, { due_at: NOW - 1000, state: State.Review });
    }

    const words = await getNextDueWords(9, { now: NOW, random: stableRandom });
    expect(words).toHaveLength(9);

    const statusOf = (id: number) => (id <= 3 ? 'learning' : id <= 6 ? 'review' : 'new');
    const statuses = words.map((w) => statusOf(w.id));

    expect(new Set(statuses).size).toBe(3); // все три статуса в сессии
    for (let i = 1; i < statuses.length; i++) {
      expect(statuses[i]).not.toBe(statuses[i - 1]); // соседи из разных статусов
    }
  });

  it('due-слова не попадают в добор как новые', async () => {
    await updateProgress(1, { due_at: NOW - 1000, state: State.Review });
    const words = await getNextDueWords(3, { now: NOW, random: stableRandom });
    const ids = words.map((w) => w.id);

    expect(ids).toContain(1);
    expect(new Set(ids).size).toBe(3); // без дублей
  });
});
