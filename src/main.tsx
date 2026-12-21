import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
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
