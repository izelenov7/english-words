import { Link } from 'react-router-dom';

/**
 * Шапка приложения в стиле cloud.ru: логотип-марка + вордмарк.
 */
export default function AppHeader() {
  return (
    <header className="border-b border-border">
      <div className="mx-auto flex h-14 max-w-3xl items-center gap-2 px-4">
        <Link to="/" className="flex items-center gap-2">
          <span className="flex size-6 items-center justify-center rounded-md bg-primary text-[11px] font-bold text-primary-foreground">
            en
          </span>
          <span className="text-sm font-bold tracking-tight">english-words</span>
        </Link>
      </div>
    </header>
  );
}
