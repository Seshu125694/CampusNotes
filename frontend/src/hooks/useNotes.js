import { useCallback, useEffect, useState } from 'react';
import { api } from '../services/api';

export function useNotes(initialFilters = {}) {
  const [filters, setFilters] = useState({
    search: '',
    departmentId: '',
    semesterId: '',
    subjectId: '',
    categoryId: '',
    unit: '',
    fileType: '',
    sort: 'newest',
    ...initialFilters,
  });
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchNotes = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== '' && value !== null && value !== undefined) {
          params.set(key, String(value));
        }
      });
      const qs = params.toString();
      const data = await api.get(`/notes${qs ? `?${qs}` : ''}`);
      setNotes(data.notes || []);
    } catch (err) {
      setError(err.message || 'Could not load notes');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchNotes();
  }, [fetchNotes]);

  const updateFilter = (key, value) => {
    setFilters((prev) => ({
      ...prev,
      [key]: value,
      ...(key === 'departmentId' ? { subjectId: '' } : {}),
    }));
  };

  const resetFilters = () => {
    setFilters({
      search: '',
      departmentId: '',
      semesterId: '',
      subjectId: '',
      categoryId: '',
      unit: '',
      fileType: '',
      sort: 'newest',
    });
  };

  return {
    filters,
    setFilters,
    updateFilter,
    resetFilters,
    notes,
    setNotes,
    loading,
    error,
    refetch: fetchNotes,
  };
}
