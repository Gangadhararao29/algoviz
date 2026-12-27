import React, { useMemo } from 'react';
import { ArrowRight, Layers, Share2 } from 'lucide-react';
import type { ExecutionStep } from '../../types';
import type { ThemeColor } from '../theme/theme';
import { extractStackAndHeap } from '../utils/stateInspection';

interface StackHeapPanelProps {
  step: ExecutionStep;
  themeColor: ThemeColor;
}

const StackHeapPanel: React.FC<StackHeapPanelProps> = ({ step, themeColor }) => {
  const snapshot = useMemo(() => extractStackAndHeap(step), [step]);
  const isSaffron = themeColor === 'saffron';
  const accentText = isSaffron ? 'text-saffron-600 dark:text-orange-300' : 'text-blue-600 dark:text-blue-300';
  const activeBorder = isSaffron ? 'border-saffron-500' : 'border-blue-500';

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1.5">
          <Layers size={14} className={accentText} />
          Stack depth: {snapshot.depth}
        </span>
        <span className="flex items-center gap-1.5">
          <Share2 size={14} className={accentText} />
          Heap objects: {snapshot.heap.length}
          {snapshot.sharedCount > 0 && (
            <span className="border border-amber-500 bg-amber-50 px-1.5 py-0.5 text-[9px] text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              {snapshot.sharedCount} shared
            </span>
          )}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {/* Stack column */}
        <div className="border-2 border-slate-900 bg-white p-3 shadow-[2px_2px_0_#0f172a] dark:border-[var(--dark-border)] dark:bg-[var(--dark-surface-2)]">
          <div className="mb-2 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
            Stack
          </div>

          <div className="mb-3 flex flex-col-reverse gap-1.5">
            {snapshot.callStack.map((frame, idx) => {
              const isTop = idx === snapshot.callStack.length - 1;
              return (
                <div
                  key={`${frame}-${idx}`}
                  className={`flex items-center justify-between border-2 px-2.5 py-1.5 font-mono text-xs ${
                    isTop
                      ? `${activeBorder} bg-slate-50 font-bold text-slate-900 dark:bg-[var(--dark-surface-3)] dark:text-slate-100`
                      : 'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-400'
                  }`}
                >
                  <span>{frame}()</span>
                  {isTop && <span className={`text-[9px] font-black uppercase ${accentText}`}>active</span>}
                </div>
              );
            })}
          </div>

          {snapshot.bindings.length === 0 ? (
            <div className="text-xs italic text-slate-500 dark:text-slate-400">No variables in scope.</div>
          ) : (
            <div className="space-y-1.5">
              {snapshot.bindings.map((binding) => (
                <div
                  key={binding.name}
                  className="flex items-center justify-between gap-2 border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-[var(--dark-surface-3)]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-bold text-slate-900 dark:text-slate-100">{binding.name}</span>
                    <span
                      className={`shrink-0 px-1 text-[9px] font-bold uppercase ${
                        binding.kind === 'reference'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {binding.kind === 'reference' ? 'ref' : 'val'}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 text-slate-700 dark:text-slate-300">
                    {binding.heapId ? (
                      <>
                        <ArrowRight size={12} className={accentText} />
                        <span className={`font-bold ${accentText}`}>{binding.heapId}</span>
                      </>
                    ) : (
                      <span>{binding.displayValue}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Heap column */}
        <div className="border-2 border-slate-900 bg-white p-3 shadow-[2px_2px_0_#0f172a] dark:border-[var(--dark-border)] dark:bg-[var(--dark-surface-2)]">
          <div className="mb-2 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
            Heap
          </div>

          {snapshot.heap.length === 0 ? (
            <div className="text-xs italic text-slate-500 dark:text-slate-400">
              No heap objects or arrays in the current step.
            </div>
          ) : (
            <div className="space-y-2.5">
              {snapshot.heap.map((obj) => (
                <div
                  key={obj.id}
                  className="border-2 border-slate-800 bg-slate-50 p-2.5 font-mono text-xs dark:border-slate-700 dark:bg-[var(--dark-surface-3)]"
                >
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-1 dark:border-slate-700">
                    <span className="font-black text-slate-900 dark:text-slate-100">
                      <span className={accentText}>{obj.id}</span>{' '}
                      <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                        ({obj.kind}: {obj.label})
                      </span>
                    </span>
                    {obj.referencedBy.length > 1 && (
                      <span className="border border-amber-500 bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                        {obj.referencedBy.length} refs
                      </span>
                    )}
                  </div>
                  <div className="space-y-1">
                    {obj.fields.map((field) => (
                      <div key={field.key} className="flex items-center justify-between gap-2">
                        <span className="text-slate-600 dark:text-slate-400">{field.key}</span>
                        {field.heapId ? (
                          <span className={`font-bold ${accentText}`}>→ {field.heapId}</span>
                        ) : (
                          <span className="truncate text-slate-900 dark:text-slate-100">{field.displayValue}</span>
                        )}
                      </div>
                    ))}
                    {obj.truncated && (
                      <div className="text-[10px] italic text-slate-500 dark:text-slate-400">…additional entries omitted</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default StackHeapPanel;
