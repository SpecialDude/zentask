import React, { useState } from 'react';
import { Project, ProjectStatus } from '../../types';
import type { ProjectInput } from '../../services/projectService';
import { scrollInputIntoView } from '../../utils';

interface ProjectModalProps {
  project?: Project;
  onClose: () => void;
  onSave: (input: ProjectInput) => Promise<Project | null>;
}

const COLOR_PRESETS = ['#6366f1', '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#64748b'];

const STATUS_OPTIONS: { value: ProjectStatus; label: string }[] = [
  { value: ProjectStatus.ACTIVE, label: 'Active' },
  { value: ProjectStatus.PAUSED, label: 'Paused' },
  { value: ProjectStatus.COMPLETED, label: 'Completed' },
];

const ProjectModal: React.FC<ProjectModalProps> = ({ project, onClose, onSave }) => {
  const [name, setName] = useState(project?.name || '');
  const [description, setDescription] = useState(project?.description || '');
  const [color, setColor] = useState(project?.color || '#6366f1');
  const [status, setStatus] = useState<ProjectStatus>(project?.status || ProjectStatus.ACTIVE);
  const [startDate, setStartDate] = useState(project?.startDate || '');
  const [targetDate, setTargetDate] = useState(project?.targetDate || '');
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || isSaving) return;
    if (startDate && targetDate && targetDate < startDate) {
      setFormError('Target date cannot be before the start date.');
      return;
    }
    setFormError(null);
    setIsSaving(true);
    try {
      const saved = await onSave({
        name: trimmed,
        description: description.trim() || null,
        color,
        status,
        startDate: startDate || null,
        targetDate: targetDate || null,
      });
      if (saved) onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}></div>
      <div className="relative bg-white dark:bg-slate-900 w-full max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden animate-in slide-in-from-bottom-full sm:zoom-in duration-300">
        <div className="px-6 py-4 md:px-8 md:py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-lg md:text-xl font-bold">{project ? 'Edit Project' : 'New Project'}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-400 transition-colors"
            aria-label="Close"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 md:p-8 space-y-4 max-h-[80dvh] overflow-y-auto custom-scrollbar">
          <div className="space-y-1.5">
            <label className="text-[10px] md:text-xs font-bold uppercase tracking-widest text-slate-400">Name</label>
            <input
              autoFocus
              type="text"
              required
              maxLength={120}
              className="w-full bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-primary focus:ring-0 rounded-xl px-4 py-2.5 text-sm md:text-base font-semibold transition-all outline-none"
              placeholder="e.g. Website Launch"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onFocus={scrollInputIntoView}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] md:text-xs font-bold uppercase tracking-widest text-slate-400">Description (optional)</label>
            <textarea
              rows={2}
              className="w-full bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-primary focus:ring-0 rounded-xl px-4 py-2.5 text-xs md:text-sm transition-all outline-none resize-none"
              placeholder="What is this project about?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onFocus={scrollInputIntoView}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] md:text-xs font-bold uppercase tracking-widest text-slate-400">Status</label>
            <div className="flex flex-wrap gap-2">
              {STATUS_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setStatus(option.value)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    status === option.value
                      ? 'bg-primary text-white shadow-lg shadow-primary/20'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] md:text-xs font-bold uppercase tracking-widest text-slate-400">Color</label>
            <div className="flex items-center gap-2 flex-wrap">
              {COLOR_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  aria-label={`Use color ${preset}`}
                  onClick={() => setColor(preset)}
                  className={`w-7 h-7 rounded-full transition-transform ${color.toLowerCase() === preset ? 'scale-110 ring-2 ring-offset-2 ring-slate-400 dark:ring-offset-slate-900' : 'hover:scale-105'}`}
                  style={{ backgroundColor: preset }}
                />
              ))}
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="h-8 w-10 p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 cursor-pointer"
                aria-label="Custom project color"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[10px] md:text-xs font-bold uppercase tracking-widest text-slate-400">Start Date</label>
              <input
                type="date"
                className="w-full bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-primary focus:ring-0 rounded-xl px-3 py-2 text-xs md:text-sm transition-all outline-none"
                value={startDate}
                max={targetDate || undefined}
                onChange={(e) => setStartDate(e.target.value)}
                onFocus={scrollInputIntoView}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] md:text-xs font-bold uppercase tracking-widest text-slate-400">Target Date</label>
              <input
                type="date"
                className="w-full bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-primary focus:ring-0 rounded-xl px-3 py-2 text-xs md:text-sm transition-all outline-none"
                value={targetDate}
                min={startDate || undefined}
                onChange={(e) => setTargetDate(e.target.value)}
                onFocus={scrollInputIntoView}
              />
            </div>
          </div>

          {formError && (
            <p className="text-xs text-red-500 bg-red-50 dark:bg-red-900/20 rounded-lg px-3 py-2">{formError}</p>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={isSaving || !name.trim()}
              className="w-full bg-primary hover:bg-indigo-700 text-white font-bold py-3 rounded-2xl shadow-xl shadow-primary/30 transition-all active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isSaving && (
                <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              )}
              {isSaving ? 'Saving…' : project ? 'Save Changes' : 'Create Project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ProjectModal;
