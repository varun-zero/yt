import { EyeOff, Pause, Play, RotateCcw } from 'lucide-react';
import {
  SC05_SHOTS,
  type Sc05CameraMode,
  type Sc05FrameState,
  type Sc05ShotId,
} from './timeline';
import type { UiMode } from '../../components/DocumentaryHud';
import type { EpisodeSceneId } from '../../App';

interface Scene05HudProps {
  uiMode: UiMode;
  frameState: Sc05FrameState;
  isPlaying: boolean;
  cameraMode: Sc05CameraMode;
  onTogglePlay: () => void;
  onReset: () => void;
  onScrubFrame: (frame: number) => void;
  onSelectShot: (shotId: Sc05ShotId) => void;
  onSelectCamera: (mode: Sc05CameraMode) => void;
  onToggleClean: () => void;
  onSwitchScene?: (sceneId: EpisodeSceneId) => void;
}

export function Scene05Hud({
  uiMode,
  frameState,
  isPlaying,
  cameraMode,
  onTogglePlay,
  onReset,
  onScrubFrame,
  onSelectShot,
  onSelectCamera,
  onToggleClean,
  onSwitchScene,
}: Scene05HudProps) {
  if (uiMode === 'clean') {
    return null;
  }

  const activeMeta = frameState.shotMeta;

  if (uiMode === 'minimal') {
    return (
      <header className="fixed top-0 inset-x-0 z-20 flex items-start justify-between gap-6 px-10 lg:px-[3.5vw] pt-8 pointer-events-none">
        <div className="min-w-0">
          <p className="font-telemetry text-[10px] tracking-[0.22em] text-[#a39478] uppercase">
            FORENSIC EVIDENCE DESK · HONED SLATE ARCHIVE
          </p>
          <p className="mt-1 font-editorial text-[20px] font-normal tracking-tight text-[#d8d3c8] leading-none">
            {activeMeta.title}
          </p>
          <p className="mt-1.5 font-telemetry text-[10px] tracking-[0.14em] text-[#7c828d] uppercase">
            {activeMeta.beat}
          </p>
        </div>

        <div className="shrink-0 flex items-baseline gap-6 text-right font-telemetry text-xs tracking-[0.1em] whitespace-nowrap">
          <div>
            <div className="text-[9px] tracking-[0.18em] text-[#6d7480] uppercase">OPTICS</div>
            <div className="mt-0.5 text-[#d8d3c8]">
              {activeMeta.lensMm}MM · {activeMeta.aperture}
            </div>
          </div>
          {(frameState.shotId === 'shot_01_map_spread' || frameState.shotId === 'shot_11_blood_map') && (
            <div>
              <div className="text-[9px] tracking-[0.18em] text-[#6d7480] uppercase">EXPOSURE</div>
              <div className="mt-0.5 text-[#d92b21] font-medium">{frameState.mapSpread.activeRegionLabel}</div>
            </div>
          )}
        </div>
      </header>
    );
  }

  return (
    <>
      <header className="fixed top-0 inset-x-0 z-20 flex items-start justify-between gap-6 px-10 lg:px-[3.5vw] pt-7 pointer-events-none">
        <div className="min-w-0">
          <p className="font-telemetry text-[10px] tracking-[0.22em] text-[#a39478] uppercase">
            Forensic Evidence Desk · {activeMeta.lensMm}mm {activeMeta.aperture} · 2900K Key
          </p>
          <h1 className="mt-1 font-editorial text-2xl sm:text-[25px] font-normal tracking-tight text-[#d8d3c8] leading-none">
            {activeMeta.title}
          </h1>
          <p className="mt-1.5 font-telemetry text-[11px] text-[#838995] tracking-[0.08em] uppercase">
            {activeMeta.beat}
          </p>
        </div>

        <div className="hidden md:flex items-baseline gap-6 text-right whitespace-nowrap bg-[#090b0e]/75 border border-white/[0.06] px-4 py-2">
          <div>
            <div className="font-telemetry text-[9px] tracking-[0.18em] text-[#6d7480] uppercase">Shot</div>
            <div data-testid="sc05-shot-id" className="mt-0.5 font-telemetry text-xs tracking-[0.08em] text-[#d8d3c8]">
              {activeMeta.shortLabel}
            </div>
          </div>
          {(frameState.shotId === 'shot_01_map_spread' || frameState.shotId === 'shot_11_blood_map') && (
            <div>
              <div className="font-telemetry text-[9px] tracking-[0.18em] text-[#6d7480] uppercase">Jurisdictions</div>
              <div data-testid="sc05-map-region" className="mt-0.5 font-telemetry text-xs tracking-[0.08em] text-[#d92b21]">
                {frameState.mapSpread.activeRegionLabel}
              </div>
            </div>
          )}
        </div>
      </header>

      {onSwitchScene && (
        <div className="fixed bottom-24 left-10 lg:left-[3.5vw] z-20 flex flex-wrap items-center gap-3 font-telemetry text-[10px] tracking-[0.14em] uppercase">
          <button
            type="button"
            onClick={() => onSwitchScene('sc01')}
            className="text-[#7c828d] hover:text-[#ece8df] pb-0.5 transition-colors"
          >
            SC-01 War Table
          </button>
          <span className="text-white/20">/</span>
          <button
            type="button"
            onClick={() => onSwitchScene('sc02')}
            className="text-[#7c828d] hover:text-[#ece8df] pb-0.5 transition-colors"
          >
            SC-02 ATM Vestibule
          </button>
          <span className="text-white/20">/</span>
          <button
            type="button"
            onClick={() => onSwitchScene('sc03')}
            className="text-[#7c828d] hover:text-[#ece8df] pb-0.5 transition-colors"
          >
            SC-03 Payment Switch
          </button>
          <span className="text-white/20">/</span>
          <button
            type="button"
            onClick={() => onSwitchScene('sc04')}
            className="text-[#7c828d] hover:text-[#ece8df] pb-0.5 transition-colors"
          >
            SC-04 SWIFT Terminal
          </button>
          <span className="text-white/20">/</span>
          <span className="text-[#ece8df] border-b border-[#d92b21] pb-0.5">
            SC-05 Forensic Desk
          </span>
        </div>
      )}

      <footer className="fixed bottom-0 inset-x-0 z-20 px-10 lg:px-[3.5vw] pb-4 pt-3 bg-gradient-to-t from-[#090b0e]/95 via-[#090b0e]/65 to-transparent">
        {/* 10 Desk Shot Selector Strip */}
        <nav
          aria-label="Scene 05 desk shots"
          className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mb-2.5 font-telemetry text-[10px] tracking-[0.1em] uppercase"
        >
          {SC05_SHOTS.map((shot) => {
            const isActive = shot.id === frameState.shotId;
            return (
              <button
                key={shot.id}
                type="button"
                onClick={() => onSelectShot(shot.id)}
                className={`pb-0.5 transition-colors whitespace-nowrap ${
                  isActive
                    ? 'text-[#ece8df] border-b border-[#d92b21]'
                    : 'text-[#7c828d] hover:text-[#d8d3c8]'
                }`}
              >
                {shot.shortLabel}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 mb-2">
          <input
            type="range"
            aria-label="Scene 05 frame scrubber"
            min={1}
            max={frameState.totalFrames}
            step={1}
            value={frameState.frameIndex}
            onChange={(e) => onScrubFrame(parseInt(e.target.value, 10))}
            className="doc-scrubber w-full"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause shot' : 'Play shot'}
              className="text-[#d8d3c8] hover:text-white transition-colors p-1"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={onReset}
              aria-label="Restart shot"
              className="text-[#7c828d] hover:text-[#d8d3c8] transition-colors p-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <span className="font-telemetry text-[11px] tracking-[0.08em] text-[#9096a1]">
              F{String(frameState.frameIndex).padStart(3, '0')} / {frameState.totalFrames}
            </span>
          </div>

          <div className="flex items-center gap-4">
            <nav aria-label="Scene 05 camera mode" className="flex items-center gap-4 text-xs">
              {(['hero', 'orbit'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onSelectCamera(mode)}
                  className={`pb-0.5 transition-colors uppercase font-telemetry text-[11px] tracking-[0.1em] ${
                    cameraMode === mode
                      ? 'text-[#ece8df] border-b border-[#d92b21]'
                      : 'text-[#7c828d] hover:text-[#d8d3c8]'
                  }`}
                >
                  {mode === 'hero' ? 'Cinema Lens' : 'Free Orbit'}
                </button>
              ))}
            </nav>

            <div className="h-3.5 w-px bg-white/12 hidden sm:block" aria-hidden="true" />

            <button
              type="button"
              onClick={onToggleClean}
              title="Clean Plate Mode (H)"
              aria-label="Enter Clean Plate Mode"
              className="text-[#7c828d] hover:text-[#d8d3c8] transition-colors"
            >
              <EyeOff className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </footer>
    </>
  );
}
