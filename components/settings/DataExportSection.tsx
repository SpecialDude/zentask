import React, { useState } from 'react';
import { Task } from '../../types';
import { getTodayStr } from '../../utils';

interface DataExportSectionProps {
  tasks: Task[];
}

const DataExportSection: React.FC<DataExportSectionProps> = ({ tasks }) => {
  const [exportLoading, setExportLoading] = useState(false);

  const download = (content: string, type: string, extension: string) => {
    setExportLoading(true);
    try {
      const blob = new Blob([content], { type });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `zentask-export-${getTodayStr()}.${extension}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setExportLoading(false);
    }
  };

  const exportToJSON = () => {
    download(JSON.stringify(tasks, null, 2), 'application/json', 'json');
  };

  const exportToCSV = () => {
    const headers = ['id', 'title', 'description', 'status', 'priority', 'date', 'startTime', 'duration', 'completion', 'isRecurring', 'recurrencePattern', 'parentId', 'createdAt', 'updatedAt'];
    const csvRows = [headers.join(',')];

    tasks.forEach(task => {
      const row = headers.map(h => {
        const value = (task as any)[h];
        if (value === null || value === undefined) return '';
        if (typeof value === 'string' && (value.includes(',') || value.includes('"') || value.includes('\n'))) {
          return `"${value.replace(/"/g, '""')}"`;
        }
        return String(value);
      });
      csvRows.push(row.join(','));
    });

    download(csvRows.join('\n'), 'text/csv', 'csv');
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
      <p className="text-sm text-slate-500 mb-4">
        Download a copy of every task you have. Choose your preferred format.
      </p>

      <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-4 mb-4">
        <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-1">Total Tasks</p>
        <p className="text-2xl font-black text-primary">{tasks.length}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          onClick={exportToJSON}
          disabled={exportLoading || tasks.length === 0}
          className="py-3 px-4 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
          </svg>
          Export JSON
        </button>
        <button
          onClick={exportToCSV}
          disabled={exportLoading || tasks.length === 0}
          className="py-3 px-4 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
          </svg>
          Export CSV
        </button>
      </div>
    </div>
  );
};

export default DataExportSection;
