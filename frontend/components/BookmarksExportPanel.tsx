import React, { useMemo, useState } from 'react';
import { Bookmark, Download, Trash2 } from 'lucide-react';
import type { ComplexityAnalysis, Timeline } from '../../types';
import type { ThemeColor } from '../theme/theme';
import {
  buildTraceExportPayload,
  computeObservedMetrics,
  type TimelineBookmark,
} from '../utils/executionMetrics';

interface BookmarksExportPanelProps {
  timeline: Timeline;
  currentStepIndex: number;
  analysis: ComplexityAnalysis | null;
  bookmarks: TimelineBookmark[];
  onAddBookmark: (note: string) => void;
  onRemoveBookmark: (id: string) => void;
  onClearBookmarks: () => void;
  onSeekStep?: (index: number) => void;
  source?: string;
  themeColor: ThemeColor;
}

const BookmarksExportPanel: React.FC<BookmarksExportPanelProps> = ({
  timeline,
  currentStepIndex,
  analysis,
  bookmarks,
  onAddBookmark,
  onRemoveBookmark,
  onClearBookmarks,
  onSeekStep,
  source,
  themeColor,
}) => {
  const [note, setNote] = useState('');
  const maxIndex = Math.max(0, timeline.length - 1);
  const [fromIndex, setFromIndex] = useState(0);
  const [toIndex, setToIndex] = useState(maxIndex);
  const metrics = useMemo(() => computeObservedMetrics(timeline), [timeline]);

  const isSaffron = themeColor === 'saffron';
  const accentText = isSaffron ? 'text-saffron-600 dark:text-orange-300' : 'text-blue-600 dark:text-blue-300';
  const accentBtn = isSaffron
    ? 'bg-saffron-500 hover:bg-saffron-600 text-white'
    : 'bg-blue-500 hover:bg-blue-600 text-white';

  const handleExport = () => {
    const payload = buildTraceExportPayload({
      timeline,
      analysis,
      bookmarks,
      source,
      fromIndex: Math.min(fromIndex, maxIndex),
      toIndex: Math.min(Math.max(fromIndex, toIndex), maxIndex),
    });
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'algoviz-trace.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  const statItems = [
    { label: 'Trace steps', value: metrics.totalSteps },
    { label: 'Comparisons', value: metrics.comparisons },
    { label: 'Writes', value: metrics.writes },
    { label: 'Swaps', value: metrics.swaps },
    { label: 'Calls / Returns', value: `${metrics.calls} / ${metrics.returns}` },
    { label: 'Peak depth', value: metrics.peakStackDepth },
    { label: 'Unique lines', value: metrics.uniqueLines },
    { label: 'Output lines', value: metrics.outputLines },
  ];

  return (
    <div className="flex flex-col gap-3">
      {/* Observed execution statistics */}
      <div className="border-2 border-slate-900 bg-white p-3 shadow-[2px_2px_0_#0f172a] dark:border-[var(--dark-border)] dark:bg-[var(--dark-surface-2)]">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-300">
            Observed Execution Metrics
          </span>
          {analysis?.estimate.notation && (
            <span className="border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-[10px] font-mono text-slate-600 dark:border-slate-700 dark:bg-[var(--dark-surface-3)] dark:text-slate-300">
              Est. {analysis.estimate.notation}
            </span>
          )}
        </div>
        <p className="mb-2.5 text-[10px] text-slate-500 dark:text-slate-400">
          Actual counts measured from this trace (separate from heuristic Big-O estimates).
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {statItems.map((item) => (
            <div
              key={item.label}
              className="border border-slate-200 bg-slate-50 p-2 dark:border-slate-700 dark:bg-[var(--dark-surface-3)]"
            >
              <div className="text-[9px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {item.label}
              </div>
              <div className={`font-mono text-sm font-black ${accentText}`}>{item.value}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Bookmarks */}
      <div className="border-2 border-slate-900 bg-white p-3 shadow-[2px_2px_0_#0f172a] dark:border-[var(--dark-border)] dark:bg-[var(--dark-surface-2)]">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-300">
            <Bookmark size={13} className={accentText} />
            Step Bookmarks ({bookmarks.length})
          </span>
          {bookmarks.length > 0 && (
            <button
              type="button"
              onClick={onClearBookmarks}
              className="text-[10px] font-bold text-rose-600 hover:underline dark:text-rose-400"
            >
              Clear all
            </button>
          )}
        </div>

        <form
          className="mb-2.5 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (timeline.length === 0) return;
            onAddBookmark(note.trim());
            setNote('');
          }}
        >
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={`Note for step ${currentStepIndex} (optional)`}
            className="min-w-0 flex-1 border border-slate-400 bg-slate-50 px-2 py-1 text-xs text-slate-900 dark:border-slate-600 dark:bg-[var(--dark-surface-3)] dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={timeline.length === 0}
            className={`shrink-0 border-2 border-slate-900 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide shadow-[2px_2px_0_#0f172a] disabled:opacity-40 ${accentBtn}`}
          >
            Bookmark
          </button>
        </form>

        {bookmarks.length === 0 ? (
          <div className="text-xs italic text-slate-500 dark:text-slate-400">
            No bookmarks yet. Pin an important step to revisit it later.
          </div>
        ) : (
          <div className="space-y-1.5">
            {bookmarks.map((bm) => (
              <div
                key={bm.id}
                className="flex items-center justify-between gap-2 border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-[var(--dark-surface-3)]"
              >
                <button
                  type="button"
                  onClick={() => onSeekStep?.(bm.stepIndex)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left hover:underline"
                >
                  <span className={`shrink-0 font-mono font-black ${accentText}`}>
                    #{bm.stepIndex} (L{bm.line})
                  </span>
                  <span className="truncate text-slate-700 dark:text-slate-300">
                    {bm.note || 'Bookmarked step'}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Remove bookmark at step ${bm.stepIndex}`}
                  onClick={() => onRemoveBookmark(bm.id)}
                  className="shrink-0 text-slate-400 hover:text-rose-500"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* JSON Export */}
      <div className="border-2 border-slate-900 bg-white p-3 shadow-[2px_2px_0_#0f172a] dark:border-[var(--dark-border)] dark:bg-[var(--dark-surface-2)]">
        <div className="mb-2 text-[10px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-300">
          Export Trace (JSON)
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1">
              <span className="text-slate-500 dark:text-slate-400">From</span>
              <input
                type="number"
                min={0}
                max={maxIndex}
                value={Math.min(fromIndex, maxIndex)}
                onChange={(e) => setFromIndex(Math.min(maxIndex, Math.max(0, Number(e.target.value) || 0)))}
                className="w-16 border border-slate-400 bg-slate-50 px-1.5 py-0.5 text-slate-900 dark:border-slate-600 dark:bg-[var(--dark-surface-3)] dark:text-slate-100"
              />
            </label>
            <label className="flex items-center gap-1">
              <span className="text-slate-500 dark:text-slate-400">To</span>
              <input
                type="number"
                min={0}
                max={maxIndex}
                value={Math.min(toIndex, maxIndex)}
                onChange={(e) => setToIndex(Math.min(maxIndex, Math.max(0, Number(e.target.value) || 0)))}
                className="w-16 border border-slate-400 bg-slate-50 px-1.5 py-0.5 text-slate-900 dark:border-slate-600 dark:bg-[var(--dark-surface-3)] dark:text-slate-100"
              />
            </label>
          </div>
          <button
            type="button"
            disabled={timeline.length === 0}
            onClick={handleExport}
            className={`flex items-center gap-1.5 border-2 border-slate-900 px-3 py-1 text-[10px] font-black uppercase tracking-wide shadow-[2px_2px_0_#0f172a] disabled:opacity-40 ${accentBtn}`}
          >
            <Download size={13} />
            Export JSON
          </button>
        </div>
      </div>
    </div>
  );
};

export default BookmarksExportPanel;
