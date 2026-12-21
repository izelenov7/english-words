import { describe, expect, it } from 'vitest';
import type { SeedWord, Word } from '@/types';
import { SEED_WORDS } from '@/data/words';
import { buildEnglishVariants, buildRussianVariants } from './variants';

const pool: Word[] = SEED_WORDS.map((w: SeedWord) => ({ ...w, created_at: 0 }));
const stableRandom = () => 0.5;

function byPrimary(primary: string): Word {
  const word = pool.find((w) => w.english_primary === primary);
  if (!word) throw new Error(`нет слова ${primary}`);
  return word;
}

describe('buildEnglishVariants — варианты ответа RU→EN (Шаг 4)', () => {
  it('всегда 4 варианта, включая правильный', () => {
    const word = byPrimary('delay');
    const variants = buildEnglishVariants(word, pool, stableRandom);

    expect(variants).toHaveLength(4);
    expect(new Set(variants).size).toBe(4); // уникальны
    expect(variants).toContain('delay');
  });

  it('для A1-слова дистракторы — только из A1', () => {
    const word = byPrimary('delay'); // A1
    const variants = buildEnglishVariants(word, pool, stableRandom);
    const levels = new Set(variants.filter((v) => v !== 'delay').map((v) => byPrimary(v).level));

    expect(levels).toEqual(new Set(['A1']));
  });

  it('для A2-слова дистракторы — из A1 и/или A2 (не выше)', () => {
    const word = byPrimary('give up'); // A2
    const variants = buildEnglishVariants(word, pool, stableRandom);
    const levels = new Set(variants.filter((v) => v !== 'give up').map((v) => byPrimary(v).level));

    expect(levels.size).toBeGreaterThan(0);
    for (const level of levels) expect(['A1', 'A2']).toContain(level);
  });

  it('дистракторы не содержат само слово и не дублируются', () => {
    const word = byPrimary('borrow');
    const variants = buildEnglishVariants(word, pool, stableRandom);

    expect(variants.filter((v) => v === 'borrow')).toHaveLength(1);
    expect(new Set(variants).size).toBe(4);
  });

  it('для B1-слова дистракторы — из A1/A2/B1 (не выше B1)', () => {
    const word = byPrimary('salary'); // B1
    const variants = buildEnglishVariants(word, pool, stableRandom);

    expect(variants).toHaveLength(4);
    expect(variants).toContain('salary');
    const levels = new Set(variants.filter((v) => v !== 'salary').map((v) => byPrimary(v).level));
    expect(levels.size).toBeGreaterThan(0);
    for (const level of levels) expect(['A1', 'A2', 'B1']).toContain(level);
  });

  it('для пар-сёстров дистрактором может стать партнёр (lend для borrow)', () => {
    const word = byPrimary('borrow');
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      buildEnglishVariants(word, pool, () => (i + 1) / 301).forEach((v) => seen.add(v));
    }
    expect(seen.has('lend')).toBe(true); // за 300 прогонов партнёр гарантированно встречается
  });
});

describe('buildRussianVariants — варианты ответа EN→RU (Шаг 5)', () => {
  it('всегда 4 варианта, включая правильный русский перевод', () => {
    const word = byPrimary('delay');
    const variants = buildRussianVariants(word, pool, stableRandom);

    expect(variants).toHaveLength(4);
    expect(new Set(variants).size).toBe(4); // уникальны
    expect(variants).toContain('задержка / откладывать');
  });

  it('дистракторы — русские переводы других слов, не повторяют правильный', () => {
    const word = byPrimary('give up');
    const variants = buildRussianVariants(word, pool, stableRandom);

    expect(variants).toContain(word.russian);
    expect(variants.filter((v) => v === word.russian)).toHaveLength(1);
    for (const v of variants) {
      if (v !== word.russian) {
        expect(pool.some((w) => w.russian === v)).toBe(true); // существует в словаре
        expect(v).not.toBe(word.russian);
      }
    }
  });

  it('для A1-слова дистракторы-русские — только из слов A1', () => {
    const word = byPrimary('delay'); // A1
    const variants = buildRussianVariants(word, pool, stableRandom);
    const levels = new Set(
      variants
        .filter((v) => v !== word.russian)
        .map((v) => pool.find((w) => w.russian === v)!.level),
    );

    expect(levels).toEqual(new Set(['A1']));
  });
});
