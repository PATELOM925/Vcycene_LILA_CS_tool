import { useState, type ChangeEvent } from 'react';
import type { CsvImportMode } from '../lib/storage';

interface ImportCsvModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (rawCsv: string, mode: CsvImportMode) => string | null;
}

export function ImportCsvModal({
  open,
  onClose,
  onImport,
}: ImportCsvModalProps) {
  const [mode, setMode] = useState<CsvImportMode>('merge');
  const [rawCsv, setRawCsv] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawCsv(text);
    setError(null);
  };

  const handleSubmit = () => {
    setError(null);
    const err = onImport(rawCsv, mode);
    if (err) {
      setError(err);
      return;
    }
    setRawCsv('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Import tickets CSV"
    >
      <div className="w-full max-w-lg rounded-xl border border-stone-200 bg-white p-4 shadow-xl dark:border-[#2c3830] dark:bg-[#181e1a]">
        <div className="flex items-center justify-between border-b border-stone-100 pb-2.5 dark:border-[#263029]">
          <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
            Import Tickets CSV
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="rounded px-1.5 py-0.5 text-sm text-stone-400 hover:bg-stone-100 hover:text-stone-700 dark:hover:bg-[#263029] dark:hover:text-stone-200"
          >
            ×
          </button>
        </div>

        {/* Mode selection */}
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setMode('merge')}
            className={`rounded-lg border p-2.5 text-left text-xs transition ${
              mode === 'merge'
                ? 'border-[#1f5a3b] bg-emerald-50/70 dark:border-emerald-500 dark:bg-emerald-950/40'
                : 'border-stone-200 hover:border-stone-300 dark:border-[#2c3830]'
            }`}
          >
            <div className="font-semibold text-stone-900 dark:text-stone-100">
              Keep my edits + re-import
            </div>
            <p className="mt-0.5 text-[11px] text-stone-500 dark:text-stone-400">
              Updates base rows, adds new IDs, preserves status/notes/drafts.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setMode('replace')}
            className={`rounded-lg border p-2.5 text-left text-xs transition ${
              mode === 'replace'
                ? 'border-rose-500 bg-rose-50/70 dark:border-rose-500 dark:bg-rose-950/40'
                : 'border-stone-200 hover:border-stone-300 dark:border-[#2c3830]'
            }`}
          >
            <div className="font-semibold text-stone-900 dark:text-stone-100">
              Replace all
            </div>
            <p className="mt-0.5 text-[11px] text-stone-500 dark:text-stone-400">
              Replaces queue with CSV and clears all local edits.
            </p>
          </button>
        </div>

        {/* File upload + Paste */}
        <div className="mt-3 space-y-2">
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className="block w-full text-xs text-stone-600 file:mr-2.5 file:rounded-md file:border file:border-stone-200 file:bg-stone-50 file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-stone-700 hover:file:bg-stone-100 dark:text-stone-300 dark:file:border-[#2c3830] dark:file:bg-[#1f2722] dark:file:text-stone-200"
          />

          <textarea
            rows={5}
            value={rawCsv}
            onChange={(e) => {
              setRawCsv(e.target.value);
              setError(null);
            }}
            placeholder="Or paste tickets.csv contents here..."
            className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 font-mono text-[11px] text-stone-800 placeholder:text-stone-400 focus:border-[#1f5a3b] focus:outline-none dark:border-[#323e36] dark:bg-[#1f2722] dark:text-stone-200 dark:focus:border-emerald-500"
          />
        </div>

        {error && (
          <p className="mt-2 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
            {error}
          </p>
        )}

        <div className="mt-3 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-100 dark:border-[#2c3830] dark:text-stone-300 dark:hover:bg-[#263029]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!rawCsv.trim()}
            onClick={handleSubmit}
            className="rounded-lg bg-[#1f5a3b] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#18482f] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            {mode === 'merge' ? 'Merge CSV' : 'Replace Queue'}
          </button>
        </div>
      </div>
    </div>
  );
}
