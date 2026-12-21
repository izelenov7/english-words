import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AppHeader from '@/components/AppHeader';
import ParticlesBackground from '@/components/ParticlesBackground';
import { Button } from '@/components/ui/button';
import { seedWordsIfEmpty } from '@/db/database';
import { getDashboardCounts, getSettings, updateSettings } from '@/db/persistence';
import type { ExerciseMode } from '@/components/ExerciseFlow';

const MODES: { id: ExerciseMode; label: string }[] = [
  { id: 'ru-en', label: 'RU → EN' },
  { id: 'en-ru', label: 'EN → RU' },
  { id: 'mix', label: 'Микс' },
];

const PRINCIPLES = [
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
];

/**
 * Титульная страница (главный экран): hero с динамическими частицами,
 * дашборд «к повторению сегодня», выбор режима и запуск сессии.
 * Стиль — по образцу dig-web (slate, белые карточки), акцент — зелёный stepik.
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

  const nothingDue = counts !== null && counts.due === 0 && counts.fresh === 0;

  return (
    <div className="min-h-svh">
      <AppHeader />

      {/* Hero с динамическими частицами */}
      <section className="relative overflow-hidden">
        <ParticlesBackground />
        <div className="relative mx-auto max-w-3xl px-4 py-16 text-center sm:py-24">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/80 px-4 py-1.5 text-xs font-semibold tracking-wide text-slate-600 shadow-xs backdrop-blur-sm">
            <span className="size-1.5 rounded-full bg-primary" />
            60 СЛОВ · A1 · A2 · АЛГОРИТМ FSRS
          </p>

          <h1 className="mb-5 text-balance text-4xl font-extrabold leading-[1.1] tracking-tight text-slate-900 sm:text-6xl">
            Изучайте английские слова
            <br />
            <span className="text-primary">по интервальному повторению</span>
          </h1>

          <p className="mx-auto mb-10 max-w-xl text-base text-slate-500 sm:text-lg">
            Короткие тренировки с тремя попытками на ответ: слова возвращаются ровно тогда, когда вы
            готовы их забыть.
          </p>

          {/* Дашборд */}
          <div className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white/90 p-5 text-left shadow-lg shadow-slate-200/60 backdrop-blur-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              {nothingDue ? (
                <div>
                  <p className="text-base font-bold text-slate-900">
                    На сегодня всё, возвращайтесь позже
                  </p>
                  <p className="mt-0.5 text-sm text-slate-500">
                    Все запланированные повторения выполнены — прогресс сохранён.
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-sm font-medium text-slate-500">К повторению сегодня</p>
                  <p className="text-3xl font-extrabold text-slate-900">
                    {counts === null ? '…' : counts.due}
                    <span className="ml-2 text-sm font-medium text-slate-400">слов по плану</span>
                  </p>
                </div>
              )}
              <p className="max-w-52 text-xs leading-relaxed text-slate-400 sm:text-right">
                Если слов по плану меньше размера сессии — доберём новые автоматически.
              </p>
            </div>

            {/* Переключатель режима */}
            <div
              className="mb-4 inline-flex w-full rounded-lg border border-slate-200 bg-slate-100 p-1 sm:w-auto"
              role="radiogroup"
              aria-label="Режим тренировки"
            >
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={mode === m.id}
                  className={`flex-1 rounded-md px-4 py-2 text-sm font-semibold transition-all sm:flex-none ${
                    mode === m.id
                      ? 'bg-white text-primary shadow-sm'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                  onClick={() => selectMode(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <Button size="lg" className="w-full" onClick={() => navigate(`/train?mode=${mode}`)}>
              Начать тренировку
            </Button>
          </div>
        </div>
      </section>

      {/* Карточки-принципы */}
      <section className="mx-auto max-w-3xl px-4 pb-16">
        <div className="grid gap-4 sm:grid-cols-3">
          {PRINCIPLES.map((card) => (
            <div
              key={card.title}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
            >
              <div className="mb-3 size-8 rounded-lg bg-primary/10" />
              <h2 className="mb-1 text-sm font-bold text-slate-900">{card.title}</h2>
              <p className="text-sm leading-relaxed text-slate-500">{card.text}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
