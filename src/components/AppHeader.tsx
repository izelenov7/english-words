import { Link } from 'react-router-dom';

/**
 * Шапка приложения: белая панель с blur, логотип-марка
 * в стиле dig-web (округлый квадрат-акцент + вордмарк).
 */
export default function AppHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-3xl items-center gap-2.5 px-4">
        <Link to="/" className="flex items-center gap-2.5">
          <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-[11px] font-extrabold text-primary-foreground shadow-xs">
            en
          </span>
          <span className="text-[15px] font-bold tracking-tight text-slate-900">english-words</span>
        </Link>
      </div>
    </header>
  );
}
