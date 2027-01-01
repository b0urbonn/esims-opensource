import { useState } from 'react';
import { RefreshCw } from '../icons';
import { useData } from '../context/DataContext';
import { useToast } from './Toast';
import { computerName } from '../utils/platform';

export default function RefreshDataButton() {
  const { refreshData, syncStatus } = useData();
  const { addToast } = useToast();
  const [refreshing, setRefreshing] = useState(false);
  const isBusy = refreshing || syncStatus === 'saving';

  const handleRefresh = async () => {
    if (isBusy) return;
    setRefreshing(true);
    try {
      const refreshed = await refreshData();
      addToast(refreshed ? `Reloaded workspace from ${computerName} storage.` : 'Unable to reload local data.', refreshed ? 'success' : 'error');
    } catch (error) {
      addToast(error.message || 'Unable to refresh data.', 'error');
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleRefresh}
      disabled={isBusy}
      className="flex h-10 w-10 items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed"
      style={{
        backgroundColor: isBusy ? 'var(--disabled-bg)' : 'var(--surface)',
        color: isBusy ? 'var(--disabled-ink)' : 'var(--muted)',
        boxShadow: isBusy ? 'none' : 'var(--shadow-card)',
      }}
      title="Refresh data"
      aria-label="Refresh data"
    >
      <RefreshCw className={`h-4 w-4 ${isBusy ? 'animate-spin' : ''}`} />
    </button>
  );
}
