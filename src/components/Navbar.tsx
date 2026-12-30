import React, { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { BookOpen, Download, Library, Search } from 'lucide-react';
import { useManga } from '../context/MangaContext';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const links = [
  { to: '/', label: 'Home' },
  { to: '/browse', label: 'Browse' },
  { to: '/browse?type=ko', label: 'Manhwa' },
  { to: '/library', label: 'Library' },
];

export const Navbar: React.FC = () => {
  const { setSearchOpen } = useManga();
  const [scrolled, setScrolled] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-40 flex justify-center px-4 pt-4 pointer-events-none">
      <nav
        className={`pointer-events-auto flex w-full max-w-5xl items-center justify-between rounded-full px-4 py-2 transition-all duration-300 ${
          scrolled
            ? 'glass-strong shadow-2xl'
            : 'bg-black/45 backdrop-blur-lg border border-white/10'
        }`}
      >
        <Link to="/" className="flex items-center gap-2.5 pl-1 group">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-black transition-transform group-hover:scale-105">
            <BookOpen className="h-4 w-4 stroke-[2.2]" />
          </div>
          <span className="text-[15px] font-semibold tracking-tight text-white">
            Rain<span className="text-white/55 font-normal">Manga</span>
          </span>
        </Link>

        <div className="hidden md:flex items-center gap-1 rounded-full bg-white/[0.04] p-1 border border-white/[0.06]">
          {links.map((l) => (
            <NavLink
              key={l.label}
              to={l.to}
              end={l.to === '/'}
              className={({ isActive }) =>
                `rounded-full px-4 py-1.5 text-[13px] font-medium transition ${
                  isActive ? 'bg-white text-black' : 'text-white/70 hover:text-white hover:bg-white/[0.06]'
                }`
              }
            >
              {l.label}
            </NavLink>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {installPrompt && (
            <button
              onClick={async () => {
                await installPrompt.prompt();
                await installPrompt.userChoice;
                setInstallPrompt(null);
              }}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#2997FF] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1f88f0] transition"
            >
              <Download className="h-3.5 w-3.5" />
              Install App
            </button>
          )}
          <button
            onClick={() => setSearchOpen(true)}
            className="flex items-center gap-2 rounded-full bg-white/[0.08] px-3.5 py-1.5 text-[13px] text-white/80 border border-white/10 hover:bg-white/[0.15] hover:text-white transition"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Search</span>
            <kbd className="hidden sm:inline rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-white/60">
              ⌘K
            </kbd>
          </button>
          <Link
            to="/library"
            className="md:hidden flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.08] text-white/80 border border-white/10"
            aria-label="Library"
          >
            <Library className="h-3.5 w-3.5" />
          </Link>
        </div>
      </nav>
    </header>
  );
};
