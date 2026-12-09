import React, { useState } from 'react';
import { TaskCategory } from '../../types';
import ConfirmationModal from '../ConfirmationModal';

interface CategoriesSectionProps {
  categories: TaskCategory[];
  onAddCategory: (name: string, color: string) => Promise<any>;
  onRemoveCategory: (id: string) => Promise<any>;
}

const CategoriesSection: React.FC<CategoriesSectionProps> = ({ categories, onAddCategory, onRemoveCategory }) => {
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryColor, setNewCategoryColor] = useState('#3b82f6');
  const [categoryLoading, setCategoryLoading] = useState(false);
  const [deleteCategoryId, setDeleteCategoryId] = useState<string | null>(null);

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    setCategoryLoading(true);
    const success = await onAddCategory(newCategoryName.trim(), newCategoryColor);
    if (success) {
      setNewCategoryName('');
      setNewCategoryColor('#3b82f6');
    }
    setCategoryLoading(false);
  };

  const confirmDeleteCategory = async () => {
    if (!deleteCategoryId) return;
    await onRemoveCategory(deleteCategoryId);
    setDeleteCategoryId(null);
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
      <p className="text-sm text-slate-500 mb-4">
        Group and organize your tasks with colour-coded categories.
      </p>

      <div className="space-y-2 mb-5">
        {categories.length === 0 ? (
          <p className="text-sm text-slate-400 italic">No categories created yet.</p>
        ) : (
          categories.map(category => (
            <div
              key={category.id}
              className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-4 h-4 rounded-full border border-slate-200 dark:border-slate-700 flex-shrink-0"
                  style={{ backgroundColor: category.color }}
                ></div>
                <span className="font-medium text-slate-700 dark:text-slate-200 truncate">{category.name}</span>
              </div>
              <button
                onClick={() => setDeleteCategoryId(category.id)}
                className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors flex-shrink-0"
                title="Delete Category"
                aria-label={`Delete ${category.name}`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
              </button>
            </div>
          ))
        )}
      </div>

      <form
        onSubmit={handleCreateCategory}
        className="flex flex-col sm:flex-row sm:items-end gap-3 p-4 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900"
      >
        <div className="flex-1 min-w-0">
          <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
            New Category
          </label>
          <input
            type="text"
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            placeholder="e.g., Work, Personal"
            className="w-full px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            required
          />
        </div>
        <div className="flex items-end gap-3">
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
              Color
            </label>
            <input
              type="color"
              value={newCategoryColor}
              onChange={(e) => setNewCategoryColor(e.target.value)}
              className="h-11 w-14 p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 cursor-pointer"
            />
          </div>
          <button
            type="submit"
            disabled={categoryLoading || !newCategoryName.trim()}
            className="h-11 px-6 bg-primary hover:bg-indigo-700 text-white font-bold rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Add
          </button>
        </div>
      </form>

      {deleteCategoryId && (
        <ConfirmationModal
          title="Delete Category?"
          message="Any tasks using this category will have it removed, but the tasks themselves will not be deleted."
          confirmText="Delete"
          variant="danger"
          onConfirm={confirmDeleteCategory}
          onCancel={() => setDeleteCategoryId(null)}
        />
      )}
    </div>
  );
};

export default CategoriesSection;
