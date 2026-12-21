import AppHeader from '@/components/AppHeader';
import { Button } from '@/components/ui/button';

/**
 * Стартовая страница (Шаг 0, дизайн по референсу cloud.ru).
 * Кнопка «Начать» нерабочая — рабочий сценарий появится в Шаге 6.
 */
export default function HomePage() {
  return (
    <div className="min-h-svh">
      <AppHeader />

      {/* Hero-полоса в стиле cloud.ru: светлый лавандово-серый фон, крупный заголовок */}
      <section className="bg-hero-band">
        <div className="mx-auto max-w-3xl px-4 py-14 sm:py-20">
          <h1 className="mb-4 text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
            Изучайте английские слова
            <br />
            <span className="text-primary">по методу интервального повторения</span>
          </h1>
          <p className="mb-8 max-w-xl text-base text-muted-foreground sm:text-lg">
            Короткие тренировки с тремя попытками на ответ и алгоритмом FSRS: слова возвращаются
            ровно тогда, когда вы готовы их забыть.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="lg" disabled>
              Начать
            </Button>
            <span className="text-sm text-muted-foreground">
              Кнопка заработает в Шаге 6 — сессия тренировки.
            </span>
          </div>
        </div>
      </section>

      {/* Карточки-принципы в стиле карточек cloud.ru */}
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
