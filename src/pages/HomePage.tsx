import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AppHeader from '@/components/AppHeader';
import { Button } from '@/components/ui/button';
import { seedWordsIfEmpty } from '@/db/database';
import { getDashboardCounts, getSettings, updateSettings } from '@/db/persistence';
import type { ExerciseMode } from '@/components/ExerciseFlow';

const MODES: { id: ExerciseMode; label: string }[] = [
  { id: 'ru-en', label: 'RU → EN' },
  { id: 'en-ru', label: 'EN → RU' },
  { id: 'mix', label: 'Микс' },
];

/**
 * Главный экран (Шаг 6): сколько слов к повторению сегодня,
 * выбор режима (сохраняется в настройках), кнопка «Начать тренировку».
 */
export default function HomePage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<ExerciseMode>('ru-en');
  const [counts, setCounts] = useState<{ due: number; fresh: number } | null>(null);

  const reload = useCallback(async () => {
    await seedWordsIfEmpty(); // первый визит: словарь должен залиться до подсчёта
    setMode(getSettings().defaultMode);
    setCounts(await getDashboardCounts(Date.now()));
  }, []);

  useEffect(() => {
    void (async () => {
      await reload();
    })();
  }, [reload]);

  const selectMode = (next: ExerciseMode) => {
    setMode(next);
    updateSettings({ defaultMode: next });
  };

  return (
    <div className="min-h-svh">
      <AppHeader />

      {/* Hero-полоса в стиле cloud.ru */}
      <section className="bg-hero-band">
        <div className="mx-auto max-w-3xl px-4 py-12 sm:py-16">
          <h1 className="mb-4 text-balance text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
            Изучайте английские слова
            <br />
            <span className="text-primary">по методу интервального повторения</span>
          </h1>
          <p className="mb-8 max-w-xl text-base text-muted-foreground sm:text-lg">
            Короткие тренировки с тремя попытками на ответ и алгоритмом FSRS: слова возвращаются
            ровно тогда, когда вы готовы их забыть.
          </p>

          {/* Дашборд: к повторению сегодня + выбор режима + старт */}
          <div className="rounded-lg border border-border bg-card p-4 shadow-xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              {counts !== null && counts.due === 0 && counts.fresh === 0 ? (
                <div>
                  <p className="text-xl font-bold">На сегодня всё, возвращайтесь позже</p>
                  <p className="text-muted-foreground mt-0.5 text-sm">
                    Все запланированные повторения выполнены — прогресс сохранён.
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-muted-foreground text-sm">К повторению сегодня</p>
                  <p className="text-3xl font-bold">
                    {counts === null ? '…' : counts.due}
                    <span className="text-muted-foreground ml-2 text-sm font-normal">
                      слов по плану
                    </span>
                  </p>
                </div>
              )}
              <p className="text-muted-foreground max-w-52 text-xs sm:text-right">
                Если слов по плану меньше размера сессии — доберём новые автоматически.
              </p>
            </div>

            {/* Переключатель режима */}
            <div
              className="mb-4 inline-flex w-full rounded-lg border border-border bg-background p-1 sm:w-auto"
              role="radiogroup"
              aria-label="Режим тренировки"
            >
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={mode === m.id}
                  className={`flex-1 rounded-md px-4 py-2 text-sm font-medium transition-colors sm:flex-none ${
                    mode === m.id
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:bg-accent'
                  }`}
                  onClick={() => selectMode(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <Button
              size="lg"
              className="w-full sm:w-auto"
              onClick={() => navigate(`/train?mode=${mode}`)}
            >
              Начать тренировку
            </Button>
          </div>
        </div>
      </section>

      {/* Карточки-принципы */}
      <section className="mx-auto max-w-3xl px-4 py-10">
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            {
              title: '3 попытки',
              text: 'Угадали с первого раза — слово уходит надолго. Ошиблись — получили подсказку.',
            },
            {
              title: 'Пример и ассоциация',
              text: 'Каждое слово — живое предложение и связь, которая помогает запомнить.',
            },
            {
              title: 'Прогресс в браузере',
              text: 'Даты повторений рассчитывает FSRS и хранит локально, без аккаунтов.',
            },
          ].map((card) => (
            <div key={card.title} className="rounded-lg border border-border bg-card p-4">
              <h2 className="mb-1 text-sm font-bold">{card.title}</h2>
              <p className="text-sm text-muted-foreground">{card.text}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
