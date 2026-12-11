import React, { useState } from 'react';
import { TaskCategory } from '../../types';
import ConfirmationModal from '../ConfirmationModal';

interface CategoriesSectionProps {
  categories: TaskCategory[];
  onAddCategory: (name: string, color: string, description?: string) => Promise<any>;
  onUpdateCategory: (id: string, updates: Partial<TaskCategory>) => Promise<any>;
  onRemoveCategory: (id: string) => Promise<any>;
}

const CategoriesSection: React.FC<CategoriesSectionProps> = ({ categories, onAddCategory, onUpdateCategory, onRemoveCategory }) => {
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryDescription, setNewCategoryDescription] = useState('');
  const [newCategoryColor, setNewCategoryColor] = useState('#3b82f6');
  const [categoryLoading, setCategoryLoading] = useState(false);
  const [deleteCategoryId, setDeleteCategoryId] = useState<string | null>(null);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editColor, setEditColor] = useState('#3b82f6');
  const [editSaving, setEditSaving] = useState(false);

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    setCategoryLoading(true);
    const success = await onAddCategory(
      newCategoryName.trim(),
      newCategoryColor,
      newCategoryDescription.trim() || undefined
    );
    if (success) {
      setNewCategoryName('');
      setNewCategoryDescription('');
      setNewCategoryColor('#3b82f6');
    }
    setCategoryLoading(false);
  };

  const startEditing = (category: TaskCategory) => {
    setEditingCategoryId(category.id);
    setEditName(category.name);
    setEditDescription(category.description ?? '');
    setEditColor(category.color);
  };

  const cancelEditing = () => {
    setEditingCategoryId(null);
    setEditName('');
    setEditDescription('');
    setEditColor('#3b82f6');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategoryId || !editName.trim()) return;
    setEditSaving(true);
    const updated = await onUpdateCategory(editingCategoryId, {
      name: editName.trim(),
      description: editDescription.trim() || null,
      color: editColor,
    });
    setEditSaving(false);
    if (updated) cancelEditing();
  };

  const confirmDeleteCategory = async () => {
    if (!deleteCategoryId) return;
    await onRemoveCategory(deleteCategoryId);
    setDeleteCategoryId(null);
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
      <p className="text-sm text-slate-500 mb-4">
        Group and organize your tasks with colour-coded categories. Descriptions help
        the AI planner pick the right one.
      </p>

      <div className="space-y-2 mb-5">
        {categories.length === 0 ? (
          <p className="text-sm text-slate-400 italic">No categories created yet.</p>
        ) : (
          categories.map(category => (
            editingCategoryId === category.id ? (
              <form
                key={category.id}
                onSubmit={handleSaveEdit}
                className="flex flex-col gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-primary/50"
              >
                <div className="flex flex-1 items-center gap-3 min-w-0">
                  <input
                    type="color"
                    value={editColor}
                    onChange={(e) => setEditColor(e.target.value)}
                    className="h-9 w-12 p-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 cursor-pointer flex-shrink-0"
                    aria-label="Category colour"
                  />
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') cancelEditing();
                    }}
                    className="w-full min-w-0 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                    aria-label={`Rename ${category.name}`}
                    autoFocus
                    required
                  />
                </div>
                <input
                  type="text"
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') cancelEditing();
                  }}
                  placeholder="What belongs in this category? (optional)"
                  className="w-full min-w-0 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-800 dark:text-slate-100 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  aria-label={`Describe ${category.name}`}
                />
                <div className="flex items-center justify-end gap-1">
                  <button
                    type="submit"
                    disabled={editSaving || !editName.trim()}
                    className="p-1.5 text-primary hover:bg-primary/10 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Save changes"
                    aria-label="Save changes"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    onClick={cancelEditing}
                    className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors"
                    title="Cancel"
                    aria-label="Cancel editing"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                    </svg>
                  </button>
                </div>
              </form>
            ) : (
              <div
                key={category.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-4 h-4 rounded-full border border-slate-200 dark:border-slate-700 flex-shrink-0"
                    style={{ backgroundColor: category.color }}
                  ></div>
                  <div className="min-w-0">
                    <span className="block font-medium text-slate-700 dark:text-slate-200 truncate">{category.name}</span>
                    {category.description && (
                      <span className="block text-xs text-slate-400 dark:text-slate-500 truncate">
                        {category.description}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    onClick={() => startEditing(category)}
                    className="p-1.5 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-lg transition-colors"
                    title="Edit Category"
                    aria-label={`Edit ${category.name}`}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                      <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                    </svg>
                  </button>
                  <button
                    onClick={() => setDeleteCategoryId(category.id)}
                    className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                    title="Delete Category"
                    aria-label={`Delete ${category.name}`}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                    </svg>
                  </button>
                </div>
              </div>
            )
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
          <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2 mt-3">
            Description (Optional)
          </label>
          <input
            type="text"
            value={newCategoryDescription}
            onChange={(e) => setNewCategoryDescription(e.target.value)}
            placeholder="What belongs in this category?"
            className="w-full px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-800 dark:text-slate-100 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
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
