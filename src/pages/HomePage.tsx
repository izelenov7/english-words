import { Button } from '@/components/ui/button';

/**
 * Стартовая страница-заглушка (Шаг 0).
 * Кнопка «Начать» нерабочая — рабочий сценарий появится в Шаге 6.
 */
export default function HomePage() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 px-4 text-center">
      <div className="space-y-3">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">English Words</h1>
        <p className="max-w-md text-lg text-muted-foreground">
          Изучение английских слов методом интервального повторения: три попытки на ответ и алгоритм
          FSRS.
        </p>
      </div>
      <div className="flex flex-col items-center gap-2">
        <Button size="lg" disabled>
          Начать
        </Button>
        <p className="text-sm text-muted-foreground">
          Кнопка заработает в Шаге 6 — сессия тренировки.
        </p>
      </div>
    </main>
  );
}
