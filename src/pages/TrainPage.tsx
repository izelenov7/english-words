import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import ExerciseFlow, { type ExerciseMode } from '@/components/ExerciseFlow';
import { getSettings } from '@/db/persistence';

function parseMode(value: string | null): ExerciseMode | null {
  return value === 'ru-en' || value === 'en-ru' || value === 'mix' ? value : null;
}

/**
 * Сессия тренировки (Шаг 6): /#/train?mode=ru-en | en-ru | mix.
 * Без параметра — сохранённый режим из настроек.
 */
export default function TrainPage() {
  const [params] = useSearchParams();
  const [fallback] = useState(() => getSettings().defaultMode);
  const mode = parseMode(params.get('mode')) ?? fallback;

  return <ExerciseFlow mode={mode} />;
}
