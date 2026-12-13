import React from 'react';
import { useChristmasTheme } from '../season';

const LEVELS = [
  {
    value: 1 as const,
    label: 'Decorative',
    hint: 'Soft snowfall, snowcaps and a seasonal palette.',
  },
  {
    value: 3 as const,
    label: 'Full experience',
    hint: 'Snow settles on cards and buttons, and frost builds when you skip days.',
  },
];

const AppearanceSection: React.FC = () => {
  const { inSeason, enabled, level, frost, setEnabled, setLevel } = useChristmasTheme();
  const on = enabled && inSeason;

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-bold text-slate-800 dark:text-slate-100">Christmas theme</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {inSeason
                ? 'On by default from December 1 through January 6.'
                : 'Returns December 1. Preferences are kept per season.'}
            </p>
          </div>
          <button
            role="switch"
            aria-checked={on}
            aria-label="Christmas theme"
            disabled={!inSeason}
            onClick={() => setEnabled(!enabled)}
            className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
              on ? 'bg-primary' : 'bg-slate-300 dark:bg-slate-600'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                on ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Christmassy level">
          {LEVELS.map((item) => {
            const selected = level === item.value;
            return (
              <button
                key={item.value}
                role="radio"
                aria-checked={selected}
                disabled={!on}
                onClick={() => setLevel(item.value)}
                className={`rounded-xl border p-3.5 text-left transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                  selected
                    ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                    : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <span className="block font-semibold text-sm text-slate-800 dark:text-slate-100">
                  {item.label}
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {item.hint}
                </span>
              </button>
            );
          })}
        </div>

        <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
          {frost > 0
            ? `Frost level ${frost} of 5 — complete a task to thaw your workspace.`
            : 'Skip a day of tasks and frost starts to settle. Complete a task to thaw it.'}
        </p>
      </div>
    </div>
  );
};

export default AppearanceSection;
