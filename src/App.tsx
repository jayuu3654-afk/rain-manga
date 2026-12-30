import React from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { MangaProvider } from './context/MangaContext';
import { Navbar } from './components/Navbar';
import { BottomNav } from './components/BottomNav';
import { SearchModal } from './components/SearchModal';
import { HomePage } from './pages/HomePage';
import { BrowsePage } from './pages/BrowsePage';
import { DetailPage } from './pages/DetailPage';
import { ReaderPage } from './pages/ReaderPage';
import { LibraryPage } from './pages/LibraryPage';

const Shell: React.FC = () => {
  const { pathname } = useLocation();
  const isReader = pathname.startsWith('/read/');

  return (
    <div className="min-h-screen bg-black text-[#F5F5F7]">
      {!isReader && <Navbar />}
      <SearchModal />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/browse" element={<BrowsePage />} />
        <Route path="/manga/:id" element={<DetailPage />} />
        <Route path="/read/:mangaId/:chapterId" element={<ReaderPage />} />
        <Route path="/library" element={<LibraryPage />} />
        <Route path="*" element={<HomePage />} />
      </Routes>
      {!isReader && <BottomNav />}
    </div>
  );
};

export default function App() {
  return (
    <MangaProvider>
      <BrowserRouter>
        <Shell />
      </BrowserRouter>
    </MangaProvider>
  );
}
