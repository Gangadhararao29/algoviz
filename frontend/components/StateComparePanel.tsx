import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, GitCompare } from 'lucide-react';
import type { Timeline } from '../../types';
import type { ThemeColor } from '../theme/theme';
import { diffExecutionSteps, type DiffStatus } from '../utils/stateInspection';

interface StateComparePanelProps {
  timeline: Timeline;
  currentStepIndex: number;
  themeColor: ThemeColor;
}

const STATUS_STYLE: Record<DiffStatus, string> = {
  added: 'border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200',
  removed: 'border-rose-500 bg-rose-50 text-rose-900 dark:bg-rose-950/40 dark:text-rose-200',
  modified: 'border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200',
  unchanged: 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-[var(--dark-surface-2)] dark:text-slate-400',
};

const StateComparePanel: React.FC<StateComparePanelProps> = ({
  timeline,
  currentStepIndex,
  themeColor,
}) => {
  const maxIndex = Math.max(0, timeline.length - 1);
  const [fromIndex, setFromIndex] = useState(() => Math.max(0, currentStepIndex - 1));
  const [toIndex, setToIndex] = useState(() => Math.max(0, currentStepIndex));
  const [showUnchanged, setShowUnchanged] = useState(false);

  useEffect(() => {
    setFromIndex((prev) => Math.min(prev, maxIndex));
    setToIndex((prev) => Math.min(prev, maxIndex));
  }, [maxIndex]);

  const diff = useMemo(() => {
    const before = timeline[fromIndex];
    const after = timeline[toIndex];
    if (!before || !after) return null;
    return diffExecutionSteps(before, after);
  }, [timeline, fromIndex, toIndex]);

  const isSaffron = themeColor === 'saffron';
  const accentText = isSaffron ? 'text-saffron-600 dark:text-orange-300' : 'text-blue-600 dark:text-blue-300';

  if (timeline.length === 0 || !diff) {
    return (
      <div className="p-4 text-xs italic text-slate-500 dark:text-slate-400">
        Run a program to compare execution states between steps.
      </div>
    );
  }

  const visibleEntries = showUnchanged ? diff.entries : diff.entries.filter((e) => e.status !== 'unchanged');

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-slate-900 bg-white p-2.5 shadow-[2px_2px_0_#0f172a] dark:border-[var(--dark-border)] dark:bg-[var(--dark-surface-2)]">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          <GitCompare size={14} className={accentText} />
          <label className="flex items-center gap-1">
            <span className="font-bold text-slate-600 dark:text-slate-300">Before</span>
            <input
              type="number"
              min={0}
              max={maxIndex}
              value={fromIndex}
              onChange={(e) => setFromIndex(Math.min(maxIndex, Math.max(0, Number(e.target.value) || 0)))}
              className="w-16 border border-slate-400 bg-slate-50 px-1.5 py-0.5 text-slate-900 dark:border-slate-600 dark:bg-[var(--dark-surface-3)] dark:text-slate-100"
            />
          </label>
          <ArrowRight size={13} className="text-slate-400" />
          <label className="flex items-center gap-1">
            <span className="font-bold text-slate-600 dark:text-slate-300">After</span>
            <input
              type="number"
              min={0}
              max={maxIndex}
              value={toIndex}
              onChange={(e) => setToIndex(Math.min(maxIndex, Math.max(0, Number(e.target.value) || 0)))}
              className="w-16 border border-slate-400 bg-slate-50 px-1.5 py-0.5 text-slate-900 dark:border-slate-600 dark:bg-[var(--dark-surface-3)] dark:text-slate-100"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={() => {
            setFromIndex(Math.max(0, currentStepIndex - 1));
            setToIndex(Math.max(0, currentStepIndex));
          }}
          className="border border-slate-900 bg-slate-100 px-2 py-1 text-[10px] font-black uppercase tracking-wide text-slate-800 hover:bg-slate-200 dark:border-slate-600 dark:bg-[var(--dark-surface-3)] dark:text-slate-200"
        >
          Prev → Current
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
        <div className="flex items-center gap-2">
          <span className="text-slate-500 dark:text-slate-400">
            L{diff.fromLine} → L{diff.toLine}
          </span>
          <span className="text-emerald-700 dark:text-emerald-300">+{diff.addedCount}</span>
          <span className="text-amber-700 dark:text-amber-300">~{diff.modifiedCount}</span>
          <span className="text-rose-700 dark:text-rose-300">-{diff.removedCount}</span>
        </div>
        <label className="flex cursor-pointer items-center gap-1.5 text-[10px] uppercase tracking-wide text-slate-600 dark:text-slate-300">
          <input
            type="checkbox"
            checked={showUnchanged}
            onChange={(e) => setShowUnchanged(e.target.checked)}
          />
          Show unchanged
        </label>
      </div>

      {visibleEntries.length === 0 ? (
        <div className="border border-dashed border-slate-300 p-3 text-xs italic text-slate-500 dark:border-slate-700 dark:text-slate-400">
          No variable changes between step {fromIndex} and step {toIndex}.
        </div>
      ) : (
        <div className="space-y-2">
          {visibleEntries.map((entry) => (
            <div key={entry.name} className={`border-2 p-2.5 font-mono text-xs ${STATUS_STYLE[entry.status]}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-black">{entry.name}</span>
                  <span className="text-[9px] font-bold uppercase opacity-75">{entry.status}</span>
                  {entry.refChanged && (
                    <span className="border border-purple-500 bg-purple-100 px-1 text-[9px] font-bold text-purple-800 dark:bg-purple-950/50 dark:text-purple-200">
                      ref changed
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-[11px]">
                  <span className="opacity-75">{entry.before}</span>
                  {entry.status !== 'unchanged' && (
                    <>
                      <ArrowRight size={11} />
                      <span className="font-bold">{entry.after}</span>
                    </>
                  )}
                </div>
              </div>
              {entry.details.length > 0 && (
                <div className="mt-2 space-y-1 border-t border-current/20 pt-1.5 text-[11px]">
                  {entry.details.map((d) => (
                    <div key={d.key} className="flex items-center justify-between gap-2">
                      <span className="font-bold">{d.key}</span>
                      <span>
                        {d.before} → {d.after}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default StateComparePanel;
