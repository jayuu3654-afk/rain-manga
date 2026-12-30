import React from 'react';
import { NavLink } from 'react-router-dom';
import { BookMarked, Compass, Flame, Home } from 'lucide-react';

const tabs = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/browse', label: 'Browse', icon: Compass, end: false },
  { to: '/browse?type=ko', label: 'Manhwa', icon: Flame, end: false },
  { to: '/library', label: 'Library', icon: BookMarked, end: false },
];

export const BottomNav: React.FC = () => {
  return (
    <nav
      className="fixed inset-x-3 bottom-3 z-40 flex items-center justify-around rounded-2xl glass-strong px-2 py-2 shadow-2xl md:hidden"
      style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <NavLink
            key={tab.label}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              `flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10.5px] font-medium transition ${
                isActive ? 'text-white bg-white/[0.12]' : 'text-white/55 hover:text-white/85'
              }`
            }
          >
            <Icon className="h-4.5 w-4.5 h-[18px] w-[18px]" />
            <span>{tab.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
};
