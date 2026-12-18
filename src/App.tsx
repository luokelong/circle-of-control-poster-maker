import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Loader2, Lock, Plus, X } from 'lucide-react';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import { CircleOfControlCanvas } from './components/CircleOfControlCanvas';
import {
  MAX_CIRCLES,
  MAX_HEADING_CHARS,
  MAX_ITEM_CHARS,
  MAX_SUBTITLE_CHARS,
  MIN_CIRCLES,
  POSTER_PRESETS,
  PRESET_BY_ID,
  THEME_OPTIONS,
} from './data/posterPresets';
import type {
  ControlGroupContent,
  HostContext,
  HostTier,
  PaperSize,
  PresetId,
  ThemeId,
  ToastNotice,
} from './types/print';
import {
  DEFAULT_HOST_CONTEXT,
  EXPORT_FALLBACK_TIMEOUT_MS,
  PAPER_CONFIGS,
  createExportRequestId,
  exportSvgStream,
  formatBytes,
  hasReceivedHostInit,
  isStandaloneWindow,
  subscribeExportComplete,
  subscribeHostInit,
} from './utils/printBridge';
import { buildStorageKey, usePersistedFormState } from './utils/formStorage';

type EditableGroupKey = 'topGroup' | 'bottomGroup';
type ActivePresetState = PresetId | 'custom';

interface PosterFormState extends Record<string, unknown> {
  presetId: ActivePresetState;
  paperSize: PaperSize;
  themeId: ThemeId;
  topGroup: ControlGroupContent;
  bottomGroup: ControlGroupContent;
}

const TOOL_SLUG = 'circle-of-control-poster-maker';
const FORM_STORAGE_KEY = buildStorageKey(TOOL_SLUG, 1);
const SHEET_PAGE_COUNT = 1;

function cloneGroup(group: ControlGroupContent): ControlGroupContent {
  return {
    heading: group.heading,
    subtitle: group.subtitle,
    items: [...group.items],
  };
}

const DEFAULT_FORM_STATE: PosterFormState = {
  presetId: 'therapy',
  paperSize: 'letter',
  themeId: 'ink-saver',
  topGroup: cloneGroup(PRESET_BY_ID.therapy.topGroup),
  bottomGroup: cloneGroup(PRESET_BY_ID.therapy.bottomGroup),
};

const VALID_THEME_IDS = new Set<ThemeId>(THEME_OPTIONS.map((option) => option.id));
const VALID_PRESET_IDS = new Set<ActivePresetState>([
  'therapy',
  'classroom',
  'workplace',
  'custom',
]);

function sanitizeGroup(
  rawGroup: unknown,
  fallback: ControlGroupContent
): ControlGroupContent {
  if (!rawGroup || typeof rawGroup !== 'object' || Array.isArray(rawGroup)) {
    return cloneGroup(fallback);
  }
  const obj = rawGroup as Record<string, unknown>;
  const heading =
    typeof obj.heading === 'string'
      ? obj.heading.slice(0, MAX_HEADING_CHARS)
      : fallback.heading;
  const subtitle =
    typeof obj.subtitle === 'string'
      ? obj.subtitle.slice(0, MAX_SUBTITLE_CHARS)
      : fallback.subtitle;

  let items: string[] = [...fallback.items];
  if (Array.isArray(obj.items)) {
    const cleaned = obj.items
      .filter((entry): entry is string => typeof entry === 'string')
      .map((entry) => entry.slice(0, MAX_ITEM_CHARS))
      .slice(0, MAX_CIRCLES);
    if (cleaned.length >= MIN_CIRCLES) {
      items = cleaned;
    }
  }

  return { heading, subtitle, items };
}

function sanitizeFormState(
  raw: Record<string, unknown>,
  defaults: PosterFormState
): PosterFormState {
  const presetId: ActivePresetState =
    typeof raw.presetId === 'string' &&
    VALID_PRESET_IDS.has(raw.presetId as ActivePresetState)
      ? (raw.presetId as ActivePresetState)
      : defaults.presetId;

  const paperSize: PaperSize =
    raw.paperSize === 'letter' || raw.paperSize === 'a4'
      ? raw.paperSize
      : defaults.paperSize;

  const themeId: ThemeId =
    typeof raw.themeId === 'string' && VALID_THEME_IDS.has(raw.themeId as ThemeId)
      ? (raw.themeId as ThemeId)
      : defaults.themeId;

  const topGroup = sanitizeGroup(raw.topGroup, defaults.topGroup);
  const bottomGroup = sanitizeGroup(raw.bottomGroup, defaults.bottomGroup);

  return {
    presetId,
    paperSize,
    themeId,
    topGroup,
    bottomGroup,
  };
}

function toSafeFilename(rawHeading: string): string {
  const slug = rawHeading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${slug || TOOL_SLUG}.pdf`;
}

export default function App() {
  const [formState, setFormState] = usePersistedFormState(
    FORM_STORAGE_KEY,
    DEFAULT_FORM_STATE,
    sanitizeFormState
  );
  const { presetId, paperSize, themeId, topGroup, bottomGroup } = formState;
  const pageCount = SHEET_PAGE_COUNT;

  const [activeGroupKey, setActiveGroupKey] = useState<EditableGroupKey>('topGroup');
  const [hostContext, setHostContext] = useState<HostContext>(DEFAULT_HOST_CONTEXT);
  const showDevTierToggle = useMemo(
    () => import.meta.env.DEV && isStandaloneWindow(),
    []
  );
  const [devTierOverride, setDevTierOverride] = useState<HostTier | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const svgRefs = useRef<(SVGSVGElement | null)[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const isExportingRef = useRef(false);
  const activeExportRef = useRef<{
    requestId: string;
    filename: string;
    pageCount: number;
    paperLabel: string;
  } | null>(null);
  const exportTimerRef = useRef<number | null>(null);
  const exportRafRef = useRef<number | null>(null);
  const afterPrintCleanupRef = useRef<(() => void) | null>(null);

  const clearExportPending = useCallback(() => {
    if (exportTimerRef.current !== null) {
      window.clearTimeout(exportTimerRef.current);
      exportTimerRef.current = null;
    }
    if (exportRafRef.current !== null) {
      window.cancelAnimationFrame(exportRafRef.current);
      exportRafRef.current = null;
    }
    if (afterPrintCleanupRef.current) {
      afterPrintCleanupRef.current();
      afterPrintCleanupRef.current = null;
    }
  }, []);

  useEffect(() => {
    return subscribeHostInit((incoming) => {
      setHostContext(incoming);
    });
  }, []);

  useEffect(() => {
    svgRefs.current.length = pageCount;
  }, [pageCount]);

  useEffect(() => {
    return () => {
      clearExportPending();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [clearExportPending]);

  const showToast = useCallback((notice: Omit<ToastNotice, 'id'>) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), ...notice });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 5500);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const finishExport = useCallback(
    (notice?: Omit<ToastNotice, 'id'>) => {
      clearExportPending();
      activeExportRef.current = null;
      isExportingRef.current = false;
      setIsExporting(false);
      if (notice) {
        showToast(notice);
      }
    },
    [clearExportPending, showToast]
  );

  useEffect(() => {
    return subscribeExportComplete((event) => {
      if (!isExportingRef.current) {
        return;
      }
      const active = activeExportRef.current;
      if (event.requestId && active?.requestId && event.requestId !== active.requestId) {
        return;
      }

      if (event.status === 'error') {
        finishExport({
          tone: 'error',
          title: 'PDF export failed',
          detail:
            event.message ?? 'Unable to generate your vector PDF. Please try again.',
        });
        return;
      }

      if (event.status === 'cancelled') {
        finishExport(
          event.message
            ? {
                tone: 'info',
                title: 'Export cancelled',
                detail: event.message,
              }
            : undefined
        );
        return;
      }

      const pageWord = active?.pageCount === 1 ? 'page' : 'pages';
      finishExport({
        tone: 'success',
        title: 'Vector PDF downloaded',
        detail:
          event.message ??
          (active
            ? `${active.filename} · ${active.pageCount} ${pageWord} · ${active.paperLabel}`
            : 'Your vector PDF is ready.'),
      });
    });
  }, [finishExport]);

  const handleRegisterSvg = useCallback((pageIndex: number, el: SVGSVGElement | null) => {
    svgRefs.current[pageIndex] = el;
  }, []);

  const updatePaperSize = useCallback(
    (nextPaper: PaperSize) => {
      setFormState((prev) =>
        prev.paperSize === nextPaper ? prev : { ...prev, paperSize: nextPaper }
      );
    },
    [setFormState]
  );

  const updateThemeId = useCallback(
    (nextTheme: ThemeId) => {
      setFormState((prev) =>
        prev.themeId === nextTheme ? prev : { ...prev, themeId: nextTheme }
      );
    },
    [setFormState]
  );

  const handleApplyPreset = useCallback(
    (nextPresetId: PresetId) => {
      const preset = PRESET_BY_ID[nextPresetId];
      setFormState((prev) => ({
        ...prev,
        presetId: nextPresetId,
        topGroup: cloneGroup(preset.topGroup),
        bottomGroup: cloneGroup(preset.bottomGroup),
      }));
      showToast({
        tone: 'info',
        title: `${preset.label} preset loaded`,
        detail: `${preset.topGroup.items.length} outer and ${preset.bottomGroup.items.length} inner control circles ready to customize.`,
      });
    },
    [setFormState, showToast]
  );

  const updateGroupText = useCallback(
    (
      groupKey: EditableGroupKey,
      field: 'heading' | 'subtitle',
      value: string
    ) => {
      const maxLen = field === 'heading' ? MAX_HEADING_CHARS : MAX_SUBTITLE_CHARS;
      const nextVal = value.slice(0, maxLen);
      setFormState((prev) => {
        if (prev[groupKey][field] === nextVal) {
          return prev;
        }
        return {
          ...prev,
          presetId: 'custom',
          [groupKey]: {
            ...prev[groupKey],
            [field]: nextVal,
          },
        };
      });
    },
    [setFormState]
  );

  const updateCircleItem = useCallback(
    (groupKey: EditableGroupKey, itemIndex: number, value: string) => {
      const nextVal = value.slice(0, MAX_ITEM_CHARS);
      setFormState((prev) => {
        const currentItems = prev[groupKey].items;
        if (itemIndex < 0 || itemIndex >= currentItems.length) {
          return prev;
        }
        if (currentItems[itemIndex] === nextVal) {
          return prev;
        }
        const nextItems = [...currentItems];
        nextItems[itemIndex] = nextVal;
        return {
          ...prev,
          presetId: 'custom',
          [groupKey]: {
            ...prev[groupKey],
            items: nextItems,
          },
        };
      });
    },
    [setFormState]
  );

  const handleAddCircle = useCallback(
    (groupKey: EditableGroupKey) => {
      setFormState((prev) => {
        const currentItems = prev[groupKey].items;
        if (currentItems.length >= MAX_CIRCLES) {
          return prev;
        }
        const defaultLabel =
          groupKey === 'topGroup' ? 'Things outside my reach' : 'My daily choices';
        return {
          ...prev,
          presetId: 'custom',
          [groupKey]: {
            ...prev[groupKey],
            items: [...currentItems, defaultLabel],
          },
        };
      });
    },
    [setFormState]
  );

  const handleRemoveCircle = useCallback(
    (groupKey: EditableGroupKey, itemIndex: number) => {
      setFormState((prev) => {
        const currentItems = prev[groupKey].items;
        if (currentItems.length <= MIN_CIRCLES) {
          return prev;
        }
        const nextItems = currentItems.filter((_, idx) => idx !== itemIndex);
        return {
          ...prev,
          presetId: 'custom',
          [groupKey]: {
            ...prev[groupKey],
            items: nextItems,
          },
        };
      });
    },
    [setFormState]
  );

  const handleReset = useCallback(() => {
    setFormState({
      presetId: 'therapy',
      paperSize: 'letter',
      themeId: 'ink-saver',
      topGroup: cloneGroup(PRESET_BY_ID.therapy.topGroup),
      bottomGroup: cloneGroup(PRESET_BY_ID.therapy.bottomGroup),
    });
    setActiveGroupKey('topGroup');
    showToast({
      tone: 'info',
      title: 'Workspace reset',
      detail: 'Restored Therapy preset, US Letter paper size, and Ink Saver theme.',
    });
  }, [setFormState, showToast]);

  const paper = PAPER_CONFIGS[paperSize];
  const activeTheme =
    THEME_OPTIONS.find((option) => option.id === themeId) ?? THEME_OPTIONS[0];
  const effectiveTier: HostTier =
    showDevTierToggle && devTierOverride !== null ? devTierOverride : hostContext.tier;
  const showProLock = activeTheme.isPro && effectiveTier === 'free';

  const handleExport = () => {
    if (isExportingRef.current) {
      return;
    }

    const requestId = createExportRequestId();
    const filename = toSafeFilename(
      bottomGroup.heading.trim()
        ? `${bottomGroup.heading} poster`
        : topGroup.heading.trim()
    );
    const activePaper = paper;
    const isProTheme = activeTheme.isPro;

    isExportingRef.current = true;
    setIsExporting(true);
    activeExportRef.current = {
      requestId,
      filename,
      pageCount,
      paperLabel: activePaper.shortLabel,
    };

    exportRafRef.current = window.requestAnimationFrame(() => {
      exportRafRef.current = window.requestAnimationFrame(() => {
        exportRafRef.current = null;
        if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
          return;
        }

        let result;
        try {
          const activeRefs = svgRefs.current.slice(0, pageCount);
          result = exportSvgStream(activeRefs, {
            pageSize: activePaper.id,
            widthPt: activePaper.widthPt,
            heightPt: activePaper.heightPt,
            filename,
            isProTheme,
            requestId,
          });
        } catch {
          finishExport({
            tone: 'error',
            title: 'PDF export failed',
            detail: 'Unable to serialize vector poster for export. Please try again.',
          });
          return;
        }

        if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
          return;
        }

        if (result.pageCount === 0) {
          finishExport({
            tone: 'error',
            title: 'No printable vector poster found',
            detail: 'Unable to serialize SVG stream from the preview stage.',
          });
          return;
        }

        const sizeLabel = formatBytes(result.totalBytes);
        const proFlag = isProTheme ? 'Pro theme' : 'Free theme';
        const pageWord = result.pageCount === 1 ? 'page' : 'pages';

        const shouldUseDevPdfDownload =
          import.meta.env.DEV &&
          (result.mode === 'standalone' ||
            (result.mode === 'iframe' && !hasReceivedHostInit()));

        if (import.meta.env.DEV && shouldUseDevPdfDownload) {
          void (async () => {
            try {
              const { exportDevVectorPdf } = await import('./utils/devPdfExport');
              const pdfResult = await exportDevVectorPdf(result.payload);
              if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
                return;
              }
              finishExport({
                tone: 'success',
                title: 'Vector PDF downloaded',
                detail: `${pdfResult.filename} · ${pdfResult.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${formatBytes(pdfResult.pdfBytes)}`,
              });
            } catch {
              if (!isExportingRef.current || activeExportRef.current?.requestId !== requestId) {
                return;
              }
              finishExport({
                tone: 'error',
                title: 'PDF export failed',
                detail: 'Unable to compile your vector PDF in dev mode. Please try again.',
              });
            }
          })();
          return;
        }

        if (result.mode === 'standalone') {
          const completeStandalone = () => {
            finishExport({
              tone: 'success',
              title: 'Vector SVG stream generated',
              detail: `${result.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${proFlag} · ${sizeLabel}`,
            });
          };

          const handleAfterPrint = () => {
            completeStandalone();
          };
          window.addEventListener('afterprint', handleAfterPrint, { once: true });
          afterPrintCleanupRef.current = () => {
            window.removeEventListener('afterprint', handleAfterPrint);
          };

          if (typeof window.print === 'function') {
            window.print();
          }

          exportTimerRef.current = window.setTimeout(() => {
            completeStandalone();
          }, 500);
          return;
        }

        const bridgeTitle =
          result.mode === 'iframe'
            ? 'Sent to PrintReady host'
            : result.mode === 'android'
              ? 'Sent to Android print bridge'
              : 'Sent to iOS print bridge';

        exportTimerRef.current = window.setTimeout(() => {
          finishExport({
            tone: 'info',
            title: bridgeTitle,
            detail: `${result.pageCount} ${pageWord} · ${activePaper.shortLabel} · ${sizeLabel}`,
          });
        }, EXPORT_FALLBACK_TIMEOUT_MS);
      });
    });
  };

  const activeGroup = activeGroupKey === 'topGroup' ? topGroup : bottomGroup;
  const activePresetMeta =
    presetId !== 'custom' ? PRESET_BY_ID[presetId] : null;
  const canAddMore = activeGroup.items.length < MAX_CIRCLES;
  const canRemoveItem = activeGroup.items.length > MIN_CIRCLES;

  const headerActions = (
    <>
      <span className="text-xs font-medium text-slate-500 sm:hidden">Paper Size</span>

      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {showDevTierToggle ? (
          <div
            role="group"
            aria-label="Simulate host tier"
            className="inline-flex items-center gap-0.5 p-1 bg-slate-200/70 sm:bg-slate-100 border border-slate-200/90 sm:border-slate-200/80 rounded-xl shrink-0"
          >
            {(['free', 'pro'] as const).map((tierValue) => {
              const active = effectiveTier === tierValue;
              return (
                <button
                  key={tierValue}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDevTierOverride(tierValue)}
                  className={`min-h-[28px] sm:min-h-[30px] px-2.5 py-1 rounded-lg text-xs font-medium capitalize transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                    active
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tierValue}
                </button>
              );
            })}
          </div>
        ) : null}

        {/* Paper Size Selector (top bar across desktop & mobile) */}
        <div
          role="group"
          aria-label="Paper size"
          className="inline-flex items-center gap-0.5 p-1 bg-slate-200/70 sm:bg-slate-100 border border-slate-200/90 sm:border-slate-200/80 rounded-xl shrink-0"
        >
          {(['letter', 'a4'] as PaperSize[]).map((sizeKey) => {
            const cfg = PAPER_CONFIGS[sizeKey];
            const isSelected = paperSize === sizeKey;
            return (
              <button
                key={sizeKey}
                type="button"
                aria-pressed={isSelected}
                onClick={() => updatePaperSize(sizeKey)}
                className={`min-h-[28px] sm:min-h-[30px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cfg.shortLabel}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );

  const primaryAction = (
    <button
      type="button"
      onClick={handleExport}
      disabled={isExporting}
      aria-busy={isExporting}
      className="w-full lg:w-auto lg:min-w-[204px] min-h-[42px] lg:min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 active:bg-slate-950 disabled:bg-slate-900/75 disabled:text-white/90 disabled:hover:bg-slate-900/75 disabled:cursor-not-allowed shadow-xs transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap touch-manipulation cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
    >
      {isExporting ? (
        <Loader2 className="w-4 h-4 text-slate-200 shrink-0 animate-spin" aria-hidden="true" />
      ) : showProLock ? (
        <Lock className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />
      ) : (
        <Download className="w-4 h-4 text-slate-200 shrink-0" aria-hidden="true" />
      )}
      <span className="truncate">
        {isExporting ? 'Generating PDF...' : 'Download Vector PDF'}
      </span>
    </button>
  );

  const controls = (
    <>
      {/* 1. Content Presets */}
      <section aria-labelledby="section-presets" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-presets" className="text-xs font-semibold text-slate-900">
            1. Content Presets
          </h2>
          <button
            type="button"
            onClick={handleReset}
            className="text-xs font-medium text-slate-400 hover:text-slate-900 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 rounded px-1 py-0.5"
          >
            Reset
          </button>
        </div>

        <div
          role="group"
          aria-label="Poster content presets"
          className="grid grid-cols-3 gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl"
        >
          {POSTER_PRESETS.map((preset) => {
            const isSelected = presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => handleApplyPreset(preset.id)}
                className={`min-h-[34px] px-2 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <p className="text-[11px] text-slate-500 leading-relaxed">
          {activePresetMeta
            ? activePresetMeta.description
            : 'Custom poster copy · Pick any preset above to replace both clusters.'}
        </p>
      </section>

      <div className="border-t border-slate-100" />

      {/* 2. Poster Text & Circles */}
      <section aria-labelledby="section-circles" className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-circles" className="text-xs font-semibold text-slate-900">
            2. Poster Text &amp; Circles
          </h2>
          <span className="text-[11px] text-slate-500 font-tabular whitespace-nowrap">
            {topGroup.items.length + bottomGroup.items.length} total circles
          </span>
        </div>

        {/* Segmented Group Switcher */}
        <div
          role="tablist"
          aria-label="Select circle cluster to edit"
          className="grid grid-cols-2 gap-1 p-1 bg-slate-100 border border-slate-200/80 rounded-xl"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeGroupKey === 'topGroup'}
            onClick={() => setActiveGroupKey('topGroup')}
            className={`min-h-[34px] px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer font-tabular focus-visible:outline-2 focus-visible:outline-slate-900 ${
              activeGroupKey === 'topGroup'
                ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Cannot Control · {topGroup.items.length}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeGroupKey === 'bottomGroup'}
            onClick={() => setActiveGroupKey('bottomGroup')}
            className={`min-h-[34px] px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer font-tabular focus-visible:outline-2 focus-visible:outline-slate-900 ${
              activeGroupKey === 'bottomGroup'
                ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Can Control · {bottomGroup.items.length}
          </button>
        </div>

        {/* Center Heading Input */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="cluster-heading" className="text-xs font-medium text-slate-700">
              Center Heading
            </label>
            <span className="text-[11px] text-slate-400 font-mono font-tabular">
              {activeGroup.heading.length}/{MAX_HEADING_CHARS}
            </span>
          </div>
          <input
            id="cluster-heading"
            type="text"
            value={activeGroup.heading}
            maxLength={MAX_HEADING_CHARS}
            onChange={(e) => updateGroupText(activeGroupKey, 'heading', e.target.value)}
            placeholder={
              activeGroupKey === 'topGroup' ? 'I CANNOT CONTROL' : 'I CAN CONTROL'
            }
            className="w-full min-h-[40px] px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
          />
        </div>

        {/* Center Subtitle Input */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="cluster-subtitle" className="text-xs font-medium text-slate-700">
              Center Subtitle
            </label>
            <span className="text-[11px] text-slate-400 font-mono font-tabular">
              {activeGroup.subtitle.length}/{MAX_SUBTITLE_CHARS}
            </span>
          </div>
          <input
            id="cluster-subtitle"
            type="text"
            value={activeGroup.subtitle}
            maxLength={MAX_SUBTITLE_CHARS}
            onChange={(e) => updateGroupText(activeGroupKey, 'subtitle', e.target.value)}
            placeholder={
              activeGroupKey === 'topGroup'
                ? "(THINGS I SHOULDN'T FOCUS MY TIME & ENERGY ON)"
                : '(THINGS I SHOULD FOCUS ON)'
            }
            className="w-full min-h-[40px] px-3 py-2 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-xl placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
          />
        </div>

        {/* Dynamic Circle List (6–14 Items) */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-700 font-tabular">
              Circle Phrases{' '}
              <span className="text-slate-400 font-normal">
                ({activeGroup.items.length}/{MAX_CIRCLES} · min {MIN_CIRCLES})
              </span>
            </span>
            <button
              type="button"
              onClick={() => handleAddCircle(activeGroupKey)}
              disabled={!canAddMore}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:border-slate-400 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Add Circle</span>
            </button>
          </div>

          <div className="space-y-1.5">
            {activeGroup.items.map((itemText, idx) => (
              <div key={`${activeGroupKey}-${idx}`} className="flex items-center gap-1.5">
                <span className="w-5 text-[11px] font-mono text-slate-400 font-tabular text-right shrink-0 select-none">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <input
                  type="text"
                  value={itemText}
                  maxLength={MAX_ITEM_CHARS}
                  aria-label={`Circle ${idx + 1} text`}
                  onChange={(e) => updateCircleItem(activeGroupKey, idx, e.target.value)}
                  placeholder="Enter short phrase"
                  className="flex-1 min-w-0 min-h-[38px] px-2.5 py-1.5 text-base lg:text-sm text-slate-900 bg-slate-50/70 border border-slate-300 rounded-lg placeholder:text-slate-400 hover:border-slate-400 focus:bg-white focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none transition-colors"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveCircle(activeGroupKey, idx)}
                  disabled={!canRemoveItem}
                  aria-label={`Remove circle ${idx + 1}`}
                  title={
                    canRemoveItem
                      ? `Remove circle ${idx + 1}`
                      : `Minimum ${MIN_CIRCLES} circles required`
                  }
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="border-t border-slate-100" />

      {/* 3. Print Themes */}
      <section aria-labelledby="section-theme" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-theme" className="text-xs font-semibold text-slate-900">
            3. Print Themes
          </h2>
          <span className="text-[11px] text-slate-500 whitespace-nowrap">
            Live preview
          </span>
        </div>

        <div role="radiogroup" aria-label="Print theme" className="space-y-2.5">
          {THEME_OPTIONS.map((option) => {
            const isSelected = themeId === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => updateThemeId(option.id)}
                className={`w-full p-3 rounded-xl border-2 text-left transition-colors flex items-center gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-900 ${
                  isSelected
                    ? 'border-slate-900 bg-slate-50/90 shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                }`}
              >
                {/* Left Swatch Preview Tile */}
                <div
                  className="w-10 h-10 rounded-lg border border-slate-200 bg-white flex items-center justify-center shrink-0"
                  aria-hidden="true"
                >
                  <div className="flex items-center gap-1">
                    {option.swatchClasses.map((bgClass, idx) => (
                      <span
                        key={idx}
                        className={`w-2 h-5 rounded-xs border border-slate-900/10 block ${bgClass}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-900 whitespace-nowrap">
                      {option.name}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span
                      className={`text-[11px] font-medium whitespace-nowrap ${
                        option.isPro ? 'text-slate-700' : 'text-slate-500'
                      }`}
                    >
                      {option.isPro ? 'Pro' : 'Free'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                    {option.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </>
  );

  const proNotice = showProLock ? (
    <div className="bg-amber-50/90 border-b border-amber-200/90 px-4 sm:px-6 py-2 flex items-center gap-2 text-xs text-amber-950">
      <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
      <p className="leading-snug min-w-0">
        <span className="font-semibold">Pro Theme</span>
        <span aria-hidden="true" className="mx-1.5 text-amber-400">
          ·
        </span>
        <span>Free to preview, Pro required to download.</span>
      </p>
    </div>
  ) : undefined;

  const printGuide = (
    <section
      aria-labelledby="print-guide-heading"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 text-xs text-slate-600"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
        <h2 id="print-guide-heading" className="text-sm font-semibold text-slate-900">
          Print &amp; Framing Guide
        </h2>
        <span className="text-[11px] text-slate-500 font-tabular">
          Recommended · 65–110 lb (176–300 gsm) matte cardstock
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 leading-relaxed">
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            1. Print at 100% / Actual Size
          </strong>
          Disable &ldquo;Fit to Page&rdquo; or &ldquo;Shrink to Fit&rdquo; in your PDF viewer so
          the circle proportions and gallery margins stay exact.
        </div>
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            2. Frame-Ready 36 pt Margins
          </strong>
          Every poster keeps a 0.5 in (12.7 mm) safe margin on all sides so outer circles sit
          cleanly inside standard US Letter or A4 picture frames.
        </div>
        <div>
          <strong className="text-slate-900 font-semibold block mb-0.5">
            3. Crisp Vector Wall Art
          </strong>
          Organic circles and typography export as pure scalable vector paths—ready for home
          printing, classroom lamination, or local print-shop posters.
        </div>
      </div>
    </section>
  );

  return (
    <WorkspaceLayout
      toolTitle="Circle of Control Poster Maker"
      toolSubtitle="Printable mental health wall art"
      paper={paper}
      pageCount={pageCount}
      controls={controls}
      headerActions={headerActions}
      primaryAction={primaryAction}
      proNotice={proNotice}
      printGuide={printGuide}
      toast={toast}
      onDismissToast={dismissToast}
      renderPreview={(sheetWidthClass) => (
        <CircleOfControlCanvas
          topGroup={topGroup}
          bottomGroup={bottomGroup}
          paper={paper}
          themeId={themeId}
          hostTier={effectiveTier}
          sheetWidthClass={sheetWidthClass}
          onRegisterSvg={handleRegisterSvg}
        />
      )}
    />
  );
}
