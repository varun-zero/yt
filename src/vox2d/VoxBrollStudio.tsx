import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Pause,
  Play,
  Repeat,
  RotateCcw,
} from 'lucide-react';
import {
  DEFAULT_DATELINE,
  type DatelineParams,
  VOX_CLIPS,
  VOX_FPS,
  VOX_HEIGHT,
  VOX_WIDTH,
  type VoxCategoryFilter,
  type VoxClipId,
  clampFrame,
  formatTimecode,
  getClipById,
  resolveClipId,
} from './clips';
import { renderVoxClipFrame } from './renderer';

export interface Vox2dPublicDocEngine {
  readonly sceneId: 'vox2d';
  readonly fps: number;
  readonly totalFrames: number;
  readonly shotId: VoxClipId;
  isReady: () => Promise<boolean>;
  setShot: (shotId: string, frameIndex?: number) => VoxClipId;
  setFrame: (frameIndex: number) => number;
  setHudVisible: (visible: boolean) => void;
  setClean: (clean: boolean) => void;
  setDateline: (date: string, location?: string) => void;
  listClips: () => VoxClipId[];
}

type WindowWithDocEngine = { __DOC_ENGINE__?: Vox2dPublicDocEngine };

function resolveInitialClip(): VoxClipId {
  if (typeof window === 'undefined') return 'vox_01';
  const params = new URLSearchParams(window.location.search);
  return resolveClipId(params.get('clip') ?? params.get('shot'));
}

function resolveInitialClean(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const clean = params.get('clean');
  const hud = params.get('hud');
  return clean === '1' || clean === 'true' || hud === '0' || hud === 'off' || hud === 'false';
}

function resolveInitialDateline(): DatelineParams {
  if (typeof window === 'undefined') return DEFAULT_DATELINE;
  const params = new URLSearchParams(window.location.search);
  return {
    date: params.get('date') || DEFAULT_DATELINE.date,
    location: params.get('loc') || DEFAULT_DATELINE.location,
  };
}

async function preloadNoirFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  await Promise.allSettled([
    document.fonts.load('400 24px "IBM Plex Mono"'),
    document.fonts.load('500 32px "IBM Plex Mono"'),
    document.fonts.load('600 44px "IBM Plex Mono"'),
    document.fonts.load('700 24px "IBM Plex Mono"'),
    document.fonts.load('400 32px "Courier Prime"'),
    document.fonts.load('700 44px "Courier Prime"'),
    document.fonts.load('700 64px "Barlow Condensed"'),
    document.fonts.load('italic 600 96px Newsreader'),
    document.fonts.load('400 34px Newsreader'),
    document.fonts.ready,
  ]);
}

const CATEGORY_FILTERS: Array<{ id: VoxCategoryFilter; label: string }> = [
  { id: 'all', label: 'ALL (12)' },
  { id: 'narrative', label: 'VOX_01–09' },
  { id: 'filler', label: 'FILLERS (3)' },
];

export function VoxBrollStudio() {
  const [clipId, setClipId] = useState<VoxClipId>(resolveInitialClip);
  const [frame, setFrameState] = useState<number>(1);
  const [isPlaying, setIsPlaying] = useState<boolean>(() => !resolveInitialClean());
  const [loopSingle, setLoopSingle] = useState<boolean>(false);
  const [categoryFilter, setCategoryFilter] = useState<VoxCategoryFilter>('all');
  const [cleanMode, setCleanMode] = useState<boolean>(resolveInitialClean);
  const [dateline, setDatelineState] = useState<DatelineParams>(resolveInitialDateline);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const clipIdRef = useRef<VoxClipId>(clipId);
  const frameRef = useRef<number>(frame);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const loopSingleRef = useRef<boolean>(loopSingle);
  const datelineRef = useRef<DatelineParams>(dateline);

  clipIdRef.current = clipId;
  frameRef.current = frame;
  isPlayingRef.current = isPlaying;
  loopSingleRef.current = loopSingle;
  datelineRef.current = dateline;

  const activeClip = useMemo(() => getClipById(clipId), [clipId]);

  const filteredClips = useMemo(() => {
    if (categoryFilter === 'all') return VOX_CLIPS;
    return VOX_CLIPS.filter((c) => c.category === categoryFilter);
  }, [categoryFilter]);

  const drawFrameNow = useCallback((targetClipId: VoxClipId, targetFrame: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;
    renderVoxClipFrame(ctx, targetClipId, targetFrame, datelineRef.current);
  }, []);

  const syncUrlClip = useCallback((nextId: VoxClipId) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('shot', nextId);
    window.history.replaceState({}, '', url.toString());
  }, []);

  const selectClip = useCallback(
    (nextId: VoxClipId, startFrame = 1, autoPlay = true) => {
      const target = getClipById(nextId);
      const clamped = clampFrame(target, startFrame);
      clipIdRef.current = target.id;
      frameRef.current = clamped;
      setClipId(target.id);
      setFrameState(clamped);
      setIsPlaying(autoPlay);
      drawFrameNow(target.id, clamped);
      syncUrlClip(target.id);
    },
    [drawFrameNow, syncUrlClip],
  );

  const stepClip = useCallback(
    (delta: number) => {
      const idx = VOX_CLIPS.findIndex((c) => c.id === clipIdRef.current);
      const nextIdx = (idx + delta + VOX_CLIPS.length) % VOX_CLIPS.length;
      selectClip(VOX_CLIPS[nextIdx].id, 1, isPlayingRef.current);
    },
    [selectClip],
  );

  useEffect(() => {
    drawFrameNow(clipId, frame);
  }, [clipId, frame, dateline, drawFrameNow]);

  useEffect(() => {
    let cancelled = false;
    void preloadNoirFonts().then(() => {
      if (!cancelled) {
        drawFrameNow(clipIdRef.current, frameRef.current);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [drawFrameNow]);

  // Deterministic 24fps playback clock
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();
    let accMs = 0;
    const frameMs = 1000 / VOX_FPS;

    const tick = (now: number) => {
      const dt = Math.min(100, now - lastTs);
      lastTs = now;
      accMs += dt;

      if (accMs >= frameMs) {
        const steps = Math.floor(accMs / frameMs);
        accMs -= steps * frameMs;

        const currentClip = getClipById(clipIdRef.current);
        const nextF = frameRef.current + steps;
        if (nextF <= currentClip.totalFrames) {
          frameRef.current = nextF;
          setFrameState(nextF);
          drawFrameNow(currentClip.id, nextF);
        } else if (loopSingleRef.current) {
          frameRef.current = 1;
          setFrameState(1);
          drawFrameNow(currentClip.id, 1);
        } else {
          const idx = VOX_CLIPS.findIndex((c) => c.id === currentClip.id);
          const nextClip = VOX_CLIPS[(idx + 1) % VOX_CLIPS.length];
          clipIdRef.current = nextClip.id;
          frameRef.current = 1;
          setClipId(nextClip.id);
          setFrameState(1);
          drawFrameNow(nextClip.id, 1);
          syncUrlClip(nextClip.id);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, drawFrameNow, syncUrlClip]);

  // Deterministic window.__DOC_ENGINE__ compatible with scripts/render_mp4.mjs
  useEffect(() => {
    const api: Vox2dPublicDocEngine = {
      sceneId: 'vox2d',
      fps: VOX_FPS,
      get totalFrames() {
        return getClipById(clipIdRef.current).totalFrames;
      },
      get shotId() {
        return clipIdRef.current;
      },
      isReady: async () => {
        await preloadNoirFonts();
        drawFrameNow(clipIdRef.current, frameRef.current);
        return true;
      },
      setShot: (rawId: string, startFrame = 1) => {
        const resolved = resolveClipId(rawId);
        selectClip(resolved, startFrame, false);
        return resolved;
      },
      setFrame: (frameIndex: number) => {
        const cur = getClipById(clipIdRef.current);
        const clamped = clampFrame(cur, frameIndex);
        isPlayingRef.current = false;
        setIsPlaying(false);
        frameRef.current = clamped;
        setFrameState(clamped);
        drawFrameNow(cur.id, clamped);
        return clamped;
      },
      setHudVisible: (visible: boolean) => {
        setCleanMode(!visible);
      },
      setClean: (clean: boolean) => {
        setCleanMode(clean);
      },
      setDateline: (date: string, location?: string) => {
        const next: DatelineParams = {
          date,
          location: location ?? datelineRef.current.location,
        };
        datelineRef.current = next;
        setDatelineState(next);
        drawFrameNow(clipIdRef.current, frameRef.current);
      },
      listClips: () => VOX_CLIPS.map((c) => c.id),
    };
    const win = window as unknown as WindowWithDocEngine;
    win.__DOC_ENGINE__ = api;
    return () => {
      if (win.__DOC_ENGINE__ === api) {
        delete win.__DOC_ENGINE__;
      }
    };
  }, [drawFrameNow, selectClip]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIsPlaying(false);
        const cur = getClipById(clipIdRef.current);
        const nextF = clampFrame(cur, frameRef.current + (e.shiftKey ? 12 : 1));
        frameRef.current = nextF;
        setFrameState(nextF);
        drawFrameNow(cur.id, nextF);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIsPlaying(false);
        const cur = getClipById(clipIdRef.current);
        const nextF = clampFrame(cur, frameRef.current - (e.shiftKey ? 12 : 1));
        frameRef.current = nextF;
        setFrameState(nextF);
        drawFrameNow(cur.id, nextF);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        stepClip(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        stepClip(-1);
      } else if (e.key === 'c' || e.key === 'C') {
        setCleanMode((c) => !c);
      } else if (e.key === 'r' || e.key === 'R') {
        frameRef.current = 1;
        setFrameState(1);
        drawFrameNow(clipIdRef.current, 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawFrameNow, stepClip]);

  const handleExportPng = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawFrameNow(clipIdRef.current, frameRef.current);
    const link = document.createElement('a');
    link.download = `${clipIdRef.current}_f${String(frameRef.current).padStart(4, '0')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }, [drawFrameNow]);

  // Clean Plate Mode: pure 1920x1080 canvas with zero chrome
  if (cleanMode) {
    return (
      <div className="fixed inset-0 bg-[#0A0C0E] flex items-center justify-center overflow-hidden">
        <canvas
          ref={canvasRef}
          width={VOX_WIDTH}
          height={VOX_HEIGHT}
          data-testid="vox2d-canvas"
          className="w-full h-full object-contain block"
        />
        <button
          type="button"
          onClick={() => setCleanMode(false)}
          aria-label="Exit clean plate mode"
          className="fixed bottom-4 right-4 px-3 py-1.5 text-xs font-telemetry text-[#E6E1D6]/70 hover:text-[#E6E1D6] bg-[#0A0C0E] border border-[#E6E1D6]/20 opacity-0 hover:opacity-100 focus:opacity-100"
        >
          EXIT CLEAN PLATE (C)
        </button>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen bg-[#0A0C0E] text-[#E6E1D6] flex flex-col overflow-hidden select-none">
      {/* 3-Zone Forensic Noir Top Bar (0px radius, hairline rules only) */}
      <header className="h-12 shrink-0 px-6 border-b border-[#E6E1D6]/14 bg-[#0A0C0E] flex items-center justify-between gap-8">
        <span className="font-condensed text-lg font-bold tracking-[0.08em] text-[#E6E1D6] whitespace-nowrap shrink-0 uppercase">
          COSMOS BANK // ARCHIVAL 2D PLATES
        </span>

        <nav aria-label="Filter B-roll plates" className="hidden md:flex items-center gap-6">
          {CATEGORY_FILTERS.map((item) => {
            const active = categoryFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setCategoryFilter(item.id)}
                className={`py-1 text-xs font-telemetry tracking-wider whitespace-nowrap shrink-0 border-b ${
                  active
                    ? 'text-[#E6E1D6] border-[#C82829] font-semibold'
                    : 'text-[#7A7E85] border-transparent hover:text-[#E6E1D6]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={handleExportPng}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-telemetry font-semibold tracking-wider text-[#E6E1D6] bg-[#C82829] hover:bg-[#B02223] whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            EXPORT PNG
          </button>
        </div>
      </header>

      {/* Main Rostrum Preview + Archival Plate Index */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <main className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#07090B]">
          {/* 16:9 Master 1920x1080 Canvas Viewport */}
          <div className="flex-1 min-h-0 p-4 lg:p-6 flex items-center justify-center overflow-hidden">
            <div className="w-full h-full max-w-[1440px] flex items-center justify-center">
              <div className="relative aspect-video w-full max-h-full bg-[#0A0C0E] border border-[#E6E1D6]/14 overflow-hidden">
                <canvas
                  ref={canvasRef}
                  width={VOX_WIDTH}
                  height={VOX_HEIGHT}
                  data-testid="vox2d-canvas"
                  className="w-full h-full object-contain block"
                />
              </div>
            </div>
          </div>

          {/* Hairline Timeline Scrubber & Mechanical Transport */}
          <section
            aria-label="Clip playback controls"
            className="shrink-0 px-6 py-3.5 border-t border-[#E6E1D6]/14 bg-[#0A0C0E] flex flex-col gap-2.5"
          >
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h1 className="font-condensed text-lg font-semibold tracking-wide text-[#E6E1D6] truncate uppercase">
                  {activeClip.categoryLabel} · {activeClip.title}
                </h1>
                <p className="text-[11px] font-telemetry text-[#7A7E85] truncate">
                  {activeClip.artifact}
                </p>
              </div>
              <div className="font-telemetry text-xs text-[#E6E1D6] whitespace-nowrap shrink-0">
                F{String(frame).padStart(3, '0')} / {activeClip.totalFrames} · {formatTimecode(frame)}
              </div>
            </div>

            {clipId === 'filler_03' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <input
                  type="text"
                  aria-label="Dateline date"
                  value={dateline.date}
                  onChange={(e) => setDatelineState((d) => ({ ...d, date: e.target.value }))}
                  className="px-2.5 py-1 text-xs font-telemetry bg-[#07090B] text-[#E6E1D6] border border-[#E6E1D6]/18 focus:border-[#C82829] outline-none"
                  placeholder="DATE / TIMESTAMP"
                />
                <input
                  type="text"
                  aria-label="Dateline location"
                  value={dateline.location}
                  onChange={(e) => setDatelineState((d) => ({ ...d, location: e.target.value }))}
                  className="px-2.5 py-1 text-xs font-telemetry bg-[#07090B] text-[#E6E1D6] border border-[#E6E1D6]/18 focus:border-[#C82829] outline-none"
                  placeholder="LOCATION"
                />
              </div>
            )}

            <input
              type="range"
              aria-label="Timeline frame scrubber"
              min={1}
              max={activeClip.totalFrames}
              value={frame}
              onChange={(e) => {
                const nextF = Number(e.target.value);
                setIsPlaying(false);
                frameRef.current = nextF;
                setFrameState(nextF);
                drawFrameNow(clipIdRef.current, nextF);
              }}
              className="doc-scrubber w-full"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => stepClip(-1)}
                  aria-label="Previous clip"
                  className="p-1.5 text-[#7A7E85] hover:text-[#E6E1D6] border border-transparent hover:border-[#E6E1D6]/18"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-telemetry font-medium text-[#E6E1D6] border border-[#E6E1D6]/24 hover:border-[#E6E1D6]/50 whitespace-nowrap shrink-0"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {isPlaying ? 'PAUSE' : 'PLAY'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    frameRef.current = 1;
                    setFrameState(1);
                    drawFrameNow(clipIdRef.current, 1);
                  }}
                  aria-label="Restart clip"
                  className="p-1.5 text-[#7A7E85] hover:text-[#E6E1D6] border border-transparent hover:border-[#E6E1D6]/18"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => stepClip(1)}
                  aria-label="Next clip"
                  className="p-1.5 text-[#7A7E85] hover:text-[#E6E1D6] border border-transparent hover:border-[#E6E1D6]/18"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLoopSingle((l) => !l)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-telemetry border whitespace-nowrap shrink-0 ${
                    loopSingle
                      ? 'text-[#E6E1D6] border-[#C82829]'
                      : 'text-[#7A7E85] border-transparent hover:text-[#E6E1D6]'
                  }`}
                >
                  <Repeat className="w-3.5 h-3.5" />
                  {loopSingle ? 'LOOP' : 'AUTO-ADVANCE'}
                </button>
                <button
                  type="button"
                  onClick={() => setCleanMode(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-telemetry text-[#7A7E85] hover:text-[#E6E1D6] whitespace-nowrap shrink-0"
                >
                  {cleanMode ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  CLEAN PLATE
                </button>
              </div>
            </div>
          </section>
        </main>

        {/* Right Forensic Plate Index */}
        <aside
          aria-label="B-roll clip playlist"
          className="w-full lg:w-[344px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#E6E1D6]/14 bg-[#0A0C0E] flex flex-col min-h-0"
        >
          <div className="px-5 py-3.5 border-b border-[#E6E1D6]/12 flex items-baseline justify-between gap-2">
            <h2 className="text-xs font-telemetry font-semibold tracking-wider text-[#E6E1D6] uppercase">
              PLATE INDEX
            </h2>
            <span className="font-telemetry text-[11px] text-[#7A7E85]">{filteredClips.length} / 12</span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#E6E1D6]/8">
            {filteredClips.map((clip) => {
              const selected = clip.id === clipId;
              return (
                <button
                  key={clip.id}
                  type="button"
                  onClick={() => selectClip(clip.id, 1, true)}
                  className={`w-full text-left px-5 py-3 flex flex-col gap-1 ${
                    selected ? 'bg-[#E6E1D6]/8' : 'hover:bg-[#E6E1D6]/4'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span
                      className={`text-xs font-telemetry font-semibold tracking-wide ${
                        selected ? 'text-[#E6E1D6]' : 'text-[#C8C3B8]'
                      }`}
                    >
                      <span className={selected ? 'text-[#C82829] mr-2' : 'text-[#7A7E85] mr-2'}>
                        {clip.id.toUpperCase()}
                      </span>
                      {clip.title}
                    </span>
                    <span className="font-telemetry text-[11px] text-[#7A7E85] whitespace-nowrap shrink-0">
                      {clip.durationSec.toFixed(1)}s
                    </span>
                  </div>
                  <p className="text-[11px] text-[#7A7E85] line-clamp-2 leading-snug">{clip.artifact}</p>
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
