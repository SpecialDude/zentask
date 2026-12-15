import React from 'react';
import { ViewType } from '../../types';

interface BottomNavProps {
  viewType: ViewType;
  setViewType: (v: ViewType) => void;
  hasCircles?: boolean;
}

interface Tab {
  id: ViewType;
  label: string;
  icon: React.ReactNode;
}

const TABS: Tab[] = [
  {
    id: 'DASHBOARD',
    label: 'Dashboard',
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
        <path d="M2 11a1 1 0 011-1h2a1 1 0 011 1v5a1 1 0 01-1 1H3a1 1 0 01-1-1v-5zM8 7a1 1 0 011-1h2a1 1 0 011 1v9a1 1 0 01-1 1H9a1 1 0 01-1-1V7zM14 4a1 1 0 011-1h2a1 1 0 011 1v12a1 1 0 01-1 1h-2a1 1 0 01-1-1V4z" />
      </svg>
    ),
  },
  {
    id: 'LIST',
    label: 'Daily',
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M3 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" />
      </svg>
    ),
  },
  {
    id: 'KANBAN',
    label: 'Kanban',
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
        <path d="M5 3a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2V5a2 2 0 00-2-2H5zM5 11a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2v-2a2 2 0 00-2-2H5zM11 5a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V5zM11 13a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
      </svg>
    ),
  },
  {
    id: 'LISTS',
    label: 'Quick Lists',
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" clipRule="evenodd" />
      </svg>
    ),
  },
  {
    id: 'PROJECTS',
    label: 'Projects',
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
        <path d="M2 6a2 2 0 012-2h5l2 2h5a2 2 0 012 2v6a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" />
      </svg>
    ),
  },
];

const CIRCLES_TAB: Tab = {
  id: 'CIRCLES',
  label: 'Circles',
  icon: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
      <path d="M7 9a3 3 0 100-6 3 3 0 000 6zm7 1a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM2.5 16a4.5 4.5 0 019 0v1h-9v-1zm12.2-4.5a4.5 4.5 0 014.3 4.5v1h-6.1v-1a6.5 6.5 0 00-1-3.4c.8-.7 1.8-1.1 2.8-1.1z" />
    </svg>
  ),
};

const BottomNav: React.FC<BottomNavProps> = ({ viewType, setViewType, hasCircles }) => {
  const tabs = hasCircles ? [...TABS, CIRCLES_TAB] : TABS;
  const columnCount = hasCircles ? tabs.length : tabCountClass(tabs.length);
  return (
  <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-[env(safe-area-inset-bottom)]">
    <nav aria-label="Primary" className={`grid ${columnCount}`}>
      {tabs.map(tab => {
        const isActive = viewType === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => setViewType(tab.id)}
            aria-current={isActive ? 'page' : undefined}
            className={`flex flex-col items-center gap-1 pt-2 pb-1.5 min-h-[56px] transition-colors ${
              isActive
                ? 'text-primary'
                : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
            }`}
          >
            <span
              className={`${tabs.length > 5 ? 'px-2' : 'px-4'} py-1 rounded-full transition-colors ${
                isActive ? 'bg-primary/10' : ''
              }`}
            >
              {tab.icon}
            </span>
            <span className="text-[10px] font-bold leading-none">{tab.label}</span>
          </button>
        );
      })}
    </nav>
  </div>
  );
};

function tabCountClass(count: number): string {
  return count === 5 ? 'grid-cols-5' : count === 6 ? 'grid-cols-6' : 'grid-cols-4';
}

export default BottomNav;
