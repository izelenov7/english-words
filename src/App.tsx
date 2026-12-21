import { Route, Routes } from 'react-router-dom';
import HomePage from './pages/HomePage';
import DebugWordsPage from './pages/DebugWordsPage';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/debug/words" element={<DebugWordsPage />} />
    </Routes>
  );
}
