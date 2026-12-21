import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
// Шрифт Montserrat (self-hosted через @fontsource)
import '@fontsource/montserrat/400.css';
import '@fontsource/montserrat/500.css';
import '@fontsource/montserrat/600.css';
import '@fontsource/montserrat/700.css';
import '@fontsource/montserrat/800.css';
import App from './App';
import { seedWordsIfEmpty } from './db/database';
import './styles/index.css';

// Первый запуск: сидим словарь в IndexedDB, если он пуст (Шаг 1)
void seedWordsIfEmpty();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
);
