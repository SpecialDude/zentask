
import React, { useEffect, useState, useMemo } from 'react';
import { signOut } from '../../services/authClient';
import { Task } from '../../types';
import { getCurrentStreak } from '../../utils/productivityUtils';
import { addDaysToDateStr, formatDateShort, getTodayStr } from '../../utils';
import { useUserStats } from '../../hooks/useUserStats';
import DatePicker from '../DatePicker';
import InboxBell from './InboxBell';

interface HeaderProps {
  selectedDate: string;
  setSelectedDate: (d: string) => void;
  timeZone?: string;
  onAddTask: () => void;
  onOpenSidebar: () => void;
  onOpenAI: () => void;
  onOpenVoice?: () => void;
  onOpenCircles: () => void;
  userEmail?: string;
  userName?: string;
  tasks?: Task[];
}

const Header: React.FC<HeaderProps> = ({ selectedDate, setSelectedDate, timeZone, onAddTask, onOpenSidebar, onOpenAI, onOpenVoice, onOpenCircles, userEmail, userName, tasks }) => {
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);

  const formattedDate = formatDateShort(selectedDate);

  const today = useMemo(() => getTodayStr(timeZone), [timeZone]);

  const isToday = selectedDate === today;

  const changeDay = (offset: number) => {
    setSelectedDate(addDaysToDateStr(selectedDate, offset));
  };

  const handleLogout = async () => {
    await signOut();
  };

  const displayName = userName || userEmail;

  const greeting = useMemo(() => {
    let h = new Date().getHours();
    try {
      const formatted = new Intl.DateTimeFormat('en-US', {
        timeZone: timeZone,
        hour: 'numeric',
        hourCycle: 'h23',
      }).format(new Date());
      const parsed = parseInt(formatted, 10);
      if (!Number.isNaN(parsed)) h = parsed;
    } catch {
      // Keep the device-local hour for an unknown zone.
    }
    if (h < 5) return 'Burning the midnight oil';
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
  }, [timeZone]);

  const firstName = useMemo(() => {
    const base = displayName ? displayName.split('@')[0].split(/[.\s_-]/)[0] : '';
    return base ? base.charAt(0).toUpperCase() + base.slice(1) : '';
  }, [displayName]);

  // Server streak is authoritative; the list-derived value only bridges the
  // first paint until the stats call lands.
  const { stats, refresh: refreshStats } = useUserStats();
  useEffect(() => {
    if (!tasks) return;
    const id = window.setTimeout(() => void refreshStats(), 600);
    return () => window.clearTimeout(id);
  }, [tasks, refreshStats]);
  const streak = stats ? stats.streaks.current : tasks ? getCurrentStreak(tasks) : 0;

  return (
    <>
      <header className="h-16 md:h-20 flex items-center justify-between px-4 md:px-8 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md sticky top-0 z-30 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center space-x-2 md:space-x-4">
          <button
            onClick={onOpenSidebar}
            className="p-2 md:hidden hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16m-7 6h7" />
            </svg>
          </button>

          <div className="flex items-center space-x-1 md:space-x-2 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            <button
              onClick={() => changeDay(-1)}
              className="p-1.5 md:p-2 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-500 transition-all shadow-sm"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 md:h-5 md:w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
            </button>

            <button
              onClick={() => setIsDatePickerOpen(true)}
              className="px-3 md:px-4 py-1.5 text-xs md:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap flex items-center gap-2"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-slate-400" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" />
              </svg>
              {formattedDate}
            </button>

            <button
              onClick={() => changeDay(1)}
              className="p-1.5 md:p-2 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-500 transition-all shadow-sm"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 md:h-5 md:w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" /></svg>
            </button>
          </div>

          {/* Today Label */}
          {isToday && (
            <span className="inline-flex items-center px-2 py-0.5 text-[10px] sm:text-xs font-bold text-primary bg-primary/10 rounded-lg">
              Today
            </span>
          )}

          {/* Time-aware greeting */}
          {isToday && firstName && (
            <span className="hidden 2xl:inline text-sm text-slate-400 dark:text-slate-500 ml-1 truncate max-w-[220px]">
              {greeting}, {firstName}
            </span>
          )}

          {/* Completion streak flame */}
          {streak >= 2 && (
            <span
              title={`${streak}-day completion streak. Keep it going!`}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] sm:text-xs font-bold text-orange-600 bg-orange-100 dark:bg-orange-900/30 dark:text-orange-400 rounded-lg"
            >
              🔥 {streak}
            </span>
          )}

          {!isToday && (
            <button
              onClick={() => setSelectedDate(today)}
              className="inline-flex items-center px-2 py-0.5 text-[10px] sm:text-xs font-medium text-slate-500 hover:text-primary hover:bg-primary/10 rounded-lg transition-colors"
            >
              <span className="hidden sm:inline">Go to </span>Today
            </button>
          )}
        </div>

        <div className="flex items-center space-x-2 md:space-x-4">
          <div className="hidden xl:flex flex-col items-end mr-1 sm:mr-2">
            <span className="text-[8px] sm:text-[10px] font-bold text-slate-400 uppercase tracking-widest leading-none">Account</span>
            <span className="text-[10px] sm:text-xs font-medium text-slate-600 dark:text-slate-300 max-w-[80px] sm:max-w-[120px] truncate">{displayName}</span>
          </div>

          {onOpenVoice && (
            <button
              onClick={onOpenVoice}
              className="hidden md:flex items-center space-x-1.5 bg-purple-100 hover:bg-purple-200 dark:bg-purple-900/40 dark:hover:bg-purple-900/60 text-purple-700 dark:text-purple-300 px-3 py-2.5 rounded-xl font-semibold transition-all active:scale-95 text-sm"
              title="Voice Assistant"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 animate-pulse text-purple-600 dark:text-purple-400" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4zm4 10.93A7.001 7.001 0 0017 8a1 1 0 10-2 0A5 5 0 015 8a1 1 0 00-2 0 7.001 7.001 0 006 6.93V17H6a1 1 0 100 2h8a1 1 0 100-2h-3v-2.07z" clipRule="evenodd" />
              </svg>
              <span className="hidden lg:inline">Voice</span>
            </button>
          )}

          <button
            onClick={onOpenAI}
            className="hidden md:flex items-center space-x-2 bg-gradient-to-r from-purple-600 to-primary hover:from-purple-700 hover:to-indigo-700 text-white px-5 py-2.5 rounded-xl font-semibold shadow-lg shadow-purple-500/20 transition-all active:scale-95 text-sm"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M11.3 1.046A1 1 0 0112 2v5h4a1 1 0 01.82 1.573l-7 10A1 1 0 018 18v-5H4a1 1 0 01-.82-1.573l7-10a1 1 0 011.12-.38z" clipRule="evenodd" />
            </svg>
            <span>AI Plan</span>
          </button>

          <button
            onClick={onAddTask}
            className="hidden md:flex items-center space-x-1 md:space-x-2 bg-slate-900 dark:bg-white dark:text-slate-900 text-white px-3 md:px-5 py-2 md:py-2.5 rounded-xl font-semibold shadow-lg transition-all active:scale-95 text-xs md:text-sm"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 md:h-5 md:w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clipRule="evenodd" /></svg>
            <span>Add Task</span>
          </button>

          <InboxBell onOpenCircles={onOpenCircles} />

          <button
            onClick={handleLogout}
            className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 rounded-xl transition-all"
            title="Logout"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 md:h-6 md:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
          </button>
        </div>
      </header>

      {/* Date Picker Modal */}
      <DatePicker
        isOpen={isDatePickerOpen}
        onClose={() => setIsDatePickerOpen(false)}
        selectedDate={selectedDate}
        onDateChange={setSelectedDate}
      />
    </>
  );
};

export default Header;
