import React, { useMemo } from 'react';
import { Task } from '../../types';
import { getZenRankStats } from '../../utils/productivityUtils';

interface ZenRankCardProps {
  tasks: Task[];
}

const ZenRankCard: React.FC<ZenRankCardProps> = ({ tasks }) => {
  const zenStats = useMemo(() => getZenRankStats(tasks), [tasks]);

  return (
    <div className="bg-gradient-to-br from-purple-500 to-indigo-600 rounded-2xl p-5 text-white shadow-lg">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-widest text-purple-200">Your Zen Rank</p>
          <p className="text-xl font-black flex items-center gap-2 mt-1">
            {zenStats.rank.emoji} {zenStats.rank.title}
          </p>
          <p className="text-xs text-purple-100 mt-1">
            {zenStats.completedCount} tasks completed · {zenStats.xp} XP
          </p>
        </div>
        {zenStats.next ? (
          <div className="sm:text-right flex-shrink-0">
            <p className="text-[10px] font-bold uppercase tracking-widest text-purple-200">Next up</p>
            <p className="text-sm font-bold mt-1">
              {zenStats.next.emoji} {zenStats.next.title}
            </p>
          </div>
        ) : (
          <p className="text-xs text-purple-100 max-w-[200px] sm:text-right">
            Highest rank achieved. Teach us your ways. 🙏
          </p>
        )}
      </div>
      {zenStats.next && (
        <div className="mt-3">
          <div className="h-2 bg-white/20 rounded-full overflow-hidden">
            <div
              className="h-full bg-white rounded-full transition-all duration-700"
              style={{ width: `${zenStats.progressPct}%` }}
            />
          </div>
          <p className="text-[10px] text-purple-200 mt-1.5">
            {zenStats.xpToNext} XP to go ({Math.ceil(zenStats.xpToNext / 10)} tasks)
          </p>
        </div>
      )}
    </div>
  );
};

export default ZenRankCard;
