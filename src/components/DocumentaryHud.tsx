import {
  EyeOff,
  FileText,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useState } from 'react';
import {
  CAMERA_PRESETS,
  DOCUMENTARY_CHAPTERS,
  DURATION_SEC,
  EXHIBITS,
  TOTAL_FRAMES,
  type CameraModeId,
  type HeistFrameState,
} from '../forensics/timeline';
import type { ArcVisualStyle } from '../forensics/scene/WarRoomEngine';

export type UiMode = 'clean' | 'minimal' | 'interactive';

interface DocumentaryHudProps {
  uiMode: UiMode;
  frameState: HeistFrameState;
  isPlaying: boolean;
  cameraMode: CameraModeId;
  activeExhibitId: string | null;
  arcStyle: ArcVisualStyle;
  audioEnabled: boolean;
  onTogglePlay: () => void;
  onReset: () => void;
  onScrub: (sec: number) => void;
  onSelectCamera: (mode: CameraModeId) => void;
  onSelectExhibit: (id: string | null) => void;
  onToggleArcStyle: () => void;
  onToggleClean: () => void;
  onToggleAudio: () => void;
}

export function DocumentaryHud({
  uiMode,
  frameState,
  isPlaying,
  cameraMode,
  activeExhibitId,
  arcStyle,
  audioEnabled,
  onTogglePlay,
  onReset,
  onScrub,
  onSelectCamera,
  onSelectExhibit,
  onToggleArcStyle,
  onToggleClean,
  onToggleAudio,
}: DocumentaryHudProps) {
  const [exhibitMenuOpen, setExhibitMenuOpen] = useState(false);

  // ?clean=1 broadcast master plate: ZERO DOM elements, ZERO buttons, ZERO scrims
  if (uiMode === 'clean') {
    return null;
  }

  // ?hud=minimal: Ultra-restrained outer-margin archival editorial typography ONLY
  // Zero boxes, zero borders, zero drop shadows, zero scrubbers or buttons
  if (uiMode === 'minimal') {
    return (
      <header className="fixed top-0 inset-x-0 z-20 flex items-baseline justify-between gap-6 px-8 sm:px-12 lg:px-[3.5vw] pt-7 pointer-events-none">
        <div className="min-w-0">
          <p className="font-telemetry text-[10px] tracking-[0.22em] text-[#9b927f] uppercase">
            PUNE · 11 AUG 2018
          </p>
          <p className="mt-1 font-editorial text-[19px] font-normal tracking-tight text-[#d8d3c8] leading-none">
            Cosmos Co-op Bank Heist
          </p>
        </div>

        <div className="shrink-0 flex items-baseline gap-6 lg:gap-8 text-right font-telemetry text-xs tracking-[0.12em] whitespace-nowrap">
          <span data-testid="readout-clock" className="text-[#d8d3c8]">
            {frameState.istTime}
          </span>
          <span data-testid="readout-countries" className="text-[#b8ae9b]">
            {String(frameState.activeCountries).padStart(2, '0')} JURISDICTIONS
          </span>
          <span data-testid="readout-amount" className="text-[#c9261c] font-medium">
            ₹{frameState.drainedCrore.toFixed(2)} CR
          </span>
        </div>
      </header>
    );
  }

  // Interactive director mode: unboxed archival outer-margin slate + quiet bottom cinema transport
  return (
    <>
      <header className="fixed top-0 inset-x-0 z-20 flex items-start justify-between gap-6 px-8 sm:px-12 lg:px-[3.5vw] pt-7 pointer-events-none">
        <div className="min-w-0">
          <p className="font-telemetry text-[10px] tracking-[0.22em] text-[#a39478] uppercase">
            Pune, India · August 11, 2018
          </p>
          <h1 className="mt-1 font-editorial text-2xl sm:text-[25px] font-normal tracking-tight text-[#d8d3c8] leading-none">
            Cosmos Co-op Bank Heist
          </h1>
          <p className="mt-1.5 font-telemetry text-[11px] text-[#7c828d] tracking-[0.08em] uppercase">
            {frameState.phaseLabel}
          </p>
        </div>

        <div className="hidden md:flex shrink-0 items-baseline gap-6 lg:gap-8 text-right whitespace-nowrap">
          <div>
            <div className="font-telemetry text-[9px] tracking-[0.18em] text-[#6d7480] uppercase">
              Time (IST)
            </div>
            <div
              data-testid="readout-clock"
              className="mt-0.5 font-telemetry text-xs tracking-[0.1em] text-[#d8d3c8]"
            >
              {frameState.istTime}
            </div>
          </div>
          <div>
            <div className="font-telemetry text-[9px] tracking-[0.18em] text-[#6d7480] uppercase">
              Jurisdictions
            </div>
            <div
              data-testid="readout-countries"
              className="mt-0.5 font-telemetry text-xs tracking-[0.1em] text-[#b8ae9b]"
            >
              {String(frameState.activeCountries).padStart(2, '0')} / 28
            </div>
          </div>
          <div>
            <div className="font-telemetry text-[9px] tracking-[0.18em] text-[#6d7480] uppercase">
              Confirmed Loss
            </div>
            <div
              data-testid="readout-amount"
              className="mt-0.5 font-telemetry text-xs tracking-[0.1em] font-medium text-[#c9261c]"
            >
              ₹{frameState.drainedCrore.toFixed(2)} CR
            </div>
          </div>
        </div>
      </header>

      {/* Optional Minimal Exhibit Index Popover (interactive mode only) */}
      {exhibitMenuOpen && (
        <div
          role="menu"
          aria-label="Evidence exhibits"
          className="fixed bottom-16 right-6 sm:right-9 z-30 w-60 bg-[#080a0e]/95 border border-white/10 py-1.5"
        >
          {EXHIBITS.map((ex) => {
            const isSelected = activeExhibitId === ex.id;
            return (
              <button
                key={ex.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  onSelectExhibit(isSelected ? null : ex.id);
                  setExhibitMenuOpen(false);
                }}
                className={`w-full px-3.5 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                  isSelected
                    ? 'bg-white/10 text-[#ece8df]'
                    : 'text-[#a3a9b3] hover:bg-white/5 hover:text-[#ece8df]'
                }`}
              >
                <span className="truncate">{ex.title}</span>
                <span className="font-telemetry text-[10px] text-[#9b8e73] shrink-0">
                  {ex.code}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Whisper-Quiet Single-Row 24fps Cinema Transport Strip (Zero Pills, Zero Boxed Chrome) */}
      <footer className="fixed bottom-0 inset-x-0 z-20 px-6 sm:px-9 pb-4 pt-3 bg-gradient-to-t from-[#05070b]/90 via-[#05070b]/45 to-transparent">
        <div className="flex items-center gap-3 mb-2">
          <input
            type="range"
            aria-label="Heist timeline scrubber"
            min={0}
            max={DURATION_SEC}
            step={0.04}
            value={Number(frameState.tSec.toFixed(2))}
            onChange={(e) => onScrub(parseFloat(e.target.value))}
            className="doc-scrubber w-full"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: 24fps Transport & Archival Chapters */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause reconstruction' : 'Play reconstruction'}
              className="text-[#d8d3c8] hover:text-white transition-colors p-1"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={onReset}
              aria-label="Restart timeline"
              className="text-[#7c828d] hover:text-[#d8d3c8] transition-colors p-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <span className="font-telemetry text-[11px] tracking-[0.08em] text-[#9096a1]">
              F{String(frameState.frameIndex).padStart(3, '0')} / {TOTAL_FRAMES}
            </span>

            <div className="hidden lg:flex items-center gap-4 ml-4 text-[11px] text-[#707784]">
              {DOCUMENTARY_CHAPTERS.map((chap) => (
                <button
                  key={chap.id}
                  type="button"
                  onClick={() => onScrub(chap.timeSec)}
                  className="hover:text-[#d8d3c8] transition-colors whitespace-nowrap"
                >
                  {chap.label}
                </button>
              ))}
            </div>
          </div>

          {/* Right: Locked Cinema Camera Links + Clean Plate Toggle */}
          <div className="flex items-center gap-4">
            <nav aria-label="Camera views" className="flex items-center gap-4 text-xs">
              {CAMERA_PRESETS.map((preset) => {
                const isActive = cameraMode === preset.id && !activeExhibitId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setExhibitMenuOpen(false);
                      onSelectCamera(preset.id);
                    }}
                    className={`pb-0.5 transition-colors whitespace-nowrap ${
                      isActive
                        ? 'text-[#ece8df] border-b border-[#c9261c]'
                        : 'text-[#7c828d] hover:text-[#d8d3c8]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </nav>

            <div className="h-3.5 w-px bg-white/12 hidden sm:block" aria-hidden="true" />

            <div className="flex items-center gap-3.5 text-xs text-[#7c828d]">
              <button
                type="button"
                onClick={onToggleArcStyle}
                className="hidden sm:inline hover:text-[#d8d3c8] transition-colors whitespace-nowrap"
              >
                {arcStyle === 'optical' ? 'Optical' : 'Twine'}
              </button>

              <button
                type="button"
                onClick={() => setExhibitMenuOpen((o) => !o)}
                aria-expanded={exhibitMenuOpen}
                aria-label="Case exhibits"
                className={`flex items-center gap-1 transition-colors whitespace-nowrap ${
                  exhibitMenuOpen || activeExhibitId
                    ? 'text-[#ece8df]'
                    : 'hover:text-[#d8d3c8]'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Exhibits</span>
              </button>

              <button
                type="button"
                onClick={onToggleAudio}
                aria-label={audioEnabled ? 'Mute documentary audio' : 'Enable documentary audio'}
                className={audioEnabled ? 'text-[#b89246]' : 'hover:text-[#d8d3c8] transition-colors'}
              >
                {audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={onToggleClean}
                title="Clean Plate Mode (H)"
                aria-label="Enter Clean Plate Mode"
                className="hover:text-[#d8d3c8] transition-colors"
              >
                <EyeOff className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}
