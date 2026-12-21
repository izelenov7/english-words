/**
 * Схема данных приложения (Шаг 1).
 *
 * - Word      → таблица `words` в IndexedDB (Dexie), сидируется из src/data/words.ts
 * - Progress  → таблица `progress` в IndexedDB (Dexie), поля FSRS (Шаг 3)
 * - UserSettings → настройки пользователя в localStorage (Шаг 2)
 */

export type WordLevel = 'A1' | 'A2' | 'B1';

export interface Word {
  /** id — первичный ключ */
  id: number;
  level: WordLevel;
  /** Русский перевод (основной) */
  russian: string;
  /** Основной английский вариант */
  english_primary: string;
  /** Альтернативы / синонимы / часто путаемые слова */
  english_alternatives: string[];
  /** Пример предложения на английском */
  example_en: string;
  /** Перевод примера */
  example_ru: string;
  /** Ассоциация для запоминания */
  association: string;
  /** Заготовка под cloze-режим (не используется в MVP) */
  cloze_sentence: string | null;
  /** Заготовка под аудио (не используется в MVP) */
  audio_url: string | null;
  created_at: number;
}

/** Запись сида: без created_at — проставляется при загрузке в IndexedDB */
export type SeedWord = Omit<Word, 'created_at'>;

/**
 * Первичный ключ — word_id.
 * state — состояние карточки ts-fsrs: 0 New, 1 Learning, 2 Review, 3 Relearning.
 * (Поле добавлено к схеме ТЗ: ts-fsrs требует его для расчёта расписания.)
 */
export interface Progress {
  word_id: number;
  repetitions: number;
  interval_days: number;
  ease_factor: number;
  /** Когда слово снова к повторению (timestamp); null — новое слово */
  due_at: number | null;
  last_reviewed_at: number | null;
  stability: number;
  difficulty: number;
  retrievability: number;
  state: number;
  /** Индекс текущего learning/relearning step карточки ts-fsrs */
  learning_steps: number;
  /** Сколько раз слово «упало» из Review (счётчик lapses ts-fsrs) */
  lapses: number;
}

export type ExerciseMode = 'ru-en' | 'en-ru' | 'mix';

/** Настройки пользователя — localStorage */
export interface UserSettings {
  desiredRetention: number;
  sessionSize: number;
  defaultMode: ExerciseMode;
  /** Выбранный на титульной странице уровень слов для сессии */
  level: WordLevel;
}
