import { useEffect, useRef, useState } from 'react';

interface CopyHandoffButtonProps {
  getText: () => string;
  ariaLabel?: string;
  tooltip?: string;
}

export function CopyHandoffButton({
  getText,
  ariaLabel = 'Copy team handoff',
  tooltip = 'Copy live team handoff with notes',
}: CopyHandoffButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    const text = getText();
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      ok = document.execCommand('copy');
      document.body.removeChild(textarea);
    }

    if (!ok) return;
    setCopied(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        onClick={handleCopy}
        aria-label={ariaLabel}
        title={copied ? 'Copied' : ariaLabel}
        className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-1 text-[11px] font-medium transition ${
          copied
            ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
            : 'border-stone-200 bg-white text-stone-600 hover:border-stone-300 hover:text-stone-900 dark:border-[#2c3830] dark:bg-[#1e2621] dark:text-stone-300 dark:hover:text-white'
        }`}
      >
        {copied ? (
          <>
            <svg
              className="h-3.5 w-3.5"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M16.704 5.29a1 1 0 0 1 .006 1.414l-7.2 7.25a1 1 0 0 1-1.42-.003l-3.3-3.35a1 1 0 1 1 1.424-1.404l2.587 2.626 6.49-6.537a1 1 0 0 1 1.413.004Z"
                clipRule="evenodd"
              />
            </svg>
            <span>Copied</span>
          </>
        ) : (
          <svg
            className="h-3.5 w-3.5"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <rect x="7" y="7" width="9" height="10" rx="1.5" />
            <path d="M5 13H4.5A1.5 1.5 0 0 1 3 11.5v-7A1.5 1.5 0 0 1 4.5 3h7A1.5 1.5 0 0 1 13 4.5V5" />
          </svg>
        )}
      </button>

      <span className="group relative inline-flex items-center">
        <button
          type="button"
          aria-label="What copy handoff does"
          className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-stone-300 text-[10px] font-semibold text-stone-500 hover:border-stone-400 hover:text-stone-800 dark:border-[#323e36] dark:text-stone-400 dark:hover:text-stone-200"
        >
          ?
        </button>
        <span
          role="tooltip"
          className="pointer-events-none absolute top-full right-0 z-50 mt-1.5 w-max rounded-md border border-stone-200 bg-stone-900 px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 dark:border-[#323e36] dark:bg-[#0d110e]"
        >
          {tooltip}
        </span>
      </span>
    </span>
  );
}
