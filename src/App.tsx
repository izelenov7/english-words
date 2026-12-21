import { Route, Routes } from 'react-router-dom';
import HomePage from './pages/HomePage';
import LearnPage from './pages/LearnPage';
import ReviewPage from './pages/ReviewPage';
import TrainPage from './pages/TrainPage';
import DebugWordsPage from './pages/DebugWordsPage';
import DebugProgressPage from './pages/DebugProgressPage';
import DebugReviewPage from './pages/DebugReviewPage';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/train" element={<TrainPage />} />
      <Route path="/learn" element={<LearnPage />} />
      <Route path="/review" element={<ReviewPage />} />
      <Route path="/debug/words" element={<DebugWordsPage />} />
      <Route path="/debug/progress" element={<DebugProgressPage />} />
      <Route path="/debug/review" element={<DebugReviewPage />} />
    </Routes>
  );
}
