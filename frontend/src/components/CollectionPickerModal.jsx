import React, { useEffect, useState, useCallback } from 'react';
import { X, FolderPlus, Check, Plus, Folder } from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';

const COLOR_BADGES = {
  indigo: 'bg-indigo-100 text-indigo-700',
  emerald: 'bg-emerald-100 text-emerald-700',
  amber: 'bg-amber-100 text-amber-800',
  rose: 'bg-rose-100 text-rose-700',
  violet: 'bg-violet-100 text-violet-700',
};

export default function CollectionPickerModal({ note, onClose }) {
  const { showToast } = useToast();
  const [collections, setCollections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('indigo');

  const loadCollections = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/notes/collections');
      setCollections(res.collections || []);
    } catch (err) {
      showToast(err.message || 'Could not load collections', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (note) loadCollections();
  }, [note, loadCollections]);

  if (!note) return null;

  const handleToggle = async (collectionId) => {
    try {
      const res = await api.post(`/notes/collections/${collectionId}/notes`, { noteId: note.id });
      showToast(res.added ? 'Added to study collection.' : 'Removed from collection.');
      await loadCollections();
    } catch (err) {
      showToast(err.message || 'Update failed', 'error');
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      const res = await api.post('/notes/collections', { name: newName, color: newColor });
      await api.post(`/notes/collections/${res.collection.id}/notes`, { noteId: note.id });
      setNewName('');
      showToast(`Created "${res.collection.name}" and added note!`);
      await loadCollections();
    } catch (err) {
      showToast(err.message || 'Could not create collection', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto overscroll-contain">
      <div className="my-auto bg-white border border-indigo-100 rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto overscroll-contain shadow-2xl animate-fade-up">
        <div className="px-5 py-4 border-b border-indigo-50 flex items-center justify-between bg-gradient-to-r from-indigo-50 to-fuchsia-50">
          <div className="flex items-center gap-2 min-w-0">
            <FolderPlus className="w-4 h-4 text-indigo-700 shrink-0" />
            <h3 className="text-sm font-bold text-slate-900 truncate">Save to Study Collection</h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg text-slate-500 hover:bg-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-600 line-clamp-1 font-medium">{note.title}</p>

          {loading ? (
            <div className="h-24 bg-slate-100 rounded-xl animate-pulse" />
          ) : collections.length === 0 ? (
            <p className="text-xs text-slate-500 py-3 text-center bg-slate-50 rounded-xl">
              No study folders yet. Create your first folder below!
            </p>
          ) : (
            <div className="space-y-2 max-h-52 overflow-y-auto">
              {collections.map((col) => {
                const inCollection = (col.noteIds || []).includes(note.id);
                const badgeClass = COLOR_BADGES[col.color] || COLOR_BADGES.indigo;
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => handleToggle(col.id)}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left transition-all ${
                      inCollection
                        ? 'border-indigo-500 bg-indigo-50/70'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${badgeClass}`}>
                        <Folder className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{col.name}</p>
                        <p className="text-[11px] text-slate-500">{col.notesCount} notes</p>
                      </div>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                        inCollection
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {inCollection && <Check className="w-3.5 h-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <form onSubmit={handleCreate} className="pt-3 border-t border-slate-100 space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Create New Study Folder
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Midterm Prep"
                className="flex-1 px-3 py-2 rounded-xl border border-indigo-100 text-xs focus:outline-none focus:border-indigo-500"
              />
              <select
                value={newColor}
                onChange={(e) => setNewColor(e.target.value)}
                className="px-2.5 py-2 rounded-xl border border-indigo-100 text-xs bg-white font-semibold"
              >
                <option value="indigo">Indigo</option>
                <option value="emerald">Emerald</option>
                <option value="amber">Amber</option>
                <option value="rose">Rose</option>
                <option value="violet">Violet</option>
              </select>
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
