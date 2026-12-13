import { EyeOff, Pause, Play, RotateCcw } from 'lucide-react';
import {
  SC02_CAMERA_PRESETS,
  SC02_CHAPTERS,
  SC02_TOTAL_FRAMES,
  type Sc02CameraId,
  type Sc02FrameState,
} from './timeline';
import type { UiMode } from '../../components/DocumentaryHud';
import type { EpisodeSceneId } from '../../App';

interface Scene02HudProps {
  uiMode: UiMode;
  frameState: Sc02FrameState;
  isPlaying: boolean;
  cameraMode: Sc02CameraId;
  onTogglePlay: () => void;
  onReset: () => void;
  onScrubFrame: (frame: number) => void;
  onSelectCamera: (mode: Sc02CameraId) => void;
  onToggleClean: () => void;
  onSwitchScene?: (sceneId: EpisodeSceneId) => void;
}

export function Scene02Hud({
  uiMode,
  frameState,
  isPlaying,
  cameraMode,
  onTogglePlay,
  onReset,
  onScrubFrame,
  onSelectCamera,
  onToggleClean,
  onSwitchScene,
}: Scene02HudProps) {
  // ?clean=1 broadcast master plate: ZERO UI chrome, ZERO text, ZERO scrims
  if (uiMode === 'clean') {
    return null;
  }

  // ?hud=minimal: Ultra-restrained outer-margin archival typography with 40px (3vw) safe zone
  if (uiMode === 'minimal') {
    return (
      <header className="fixed top-0 inset-x-0 z-20 flex items-start justify-between gap-6 px-10 lg:px-[3.5vw] pt-8 pointer-events-none">
        <div className="min-w-0">
          <p className="font-telemetry text-[10px] tracking-[0.22em] text-[#9b927f] uppercase">
            PUNE / GLOBAL CASH-OUT · AUGUST 11, 2018
          </p>
          <p className="mt-1 font-editorial text-[20px] font-normal tracking-tight text-[#d8d3c8] leading-none">
            Cosmos Co-op Bank Heist
          </p>
          <p className="mt-1.5 font-telemetry text-[10px] tracking-[0.14em] text-[#7c828d] uppercase">
            TERMINAL CB-4419 — PROXY OVERRIDE
          </p>
        </div>

        <div className="shrink-0 flex items-baseline gap-6 lg:gap-8 text-right font-telemetry text-xs tracking-[0.1em] whitespace-nowrap">
          <div>
            <div className="text-[9px] tracking-[0.18em] text-[#6d7480] uppercase">TIME (IST)</div>
            <div data-testid="sc02-clock" className="mt-0.5 text-[#d8d3c8]">
              {frameState.istTime}
            </div>
          </div>
          <div>
            <div className="text-[9px] tracking-[0.18em] text-[#6d7480] uppercase">ISO-8583</div>
            <div data-testid="sc02-iso" className="mt-0.5 text-[#b8ae9b]">
              {frameState.isoStatus}
            </div>
          </div>
          <div>
            <div className="text-[9px] tracking-[0.18em] text-[#6d7480] uppercase">BATCH LOSS</div>
            <div data-testid="sc02-loss" className="mt-0.5 text-[#d92b21] font-medium">
              ₹{frameState.batchLossCrore.toFixed(2)} CR
            </div>
          </div>
        </div>
      </header>
    );
  }

  return (
    <>
      <header className="fixed top-0 inset-x-0 z-20 flex items-start justify-between gap-6 px-10 lg:px-[3.5vw] pt-7 pointer-events-none">
        <div className="min-w-0">
          <p className="font-telemetry text-[10px] tracking-[0.22em] text-[#a39478] uppercase">
            Pune / Global Cash-Out · August 11, 2018
          </p>
          <h1 className="mt-1 font-editorial text-2xl sm:text-[25px] font-normal tracking-tight text-[#d8d3c8] leading-none">
            Cosmos Co-op Bank Heist
          </h1>
          <p className="mt-1.5 font-telemetry text-[11px] text-[#7c828d] tracking-[0.1em] uppercase">
            Terminal CB-4419 — {frameState.screenPhase === 'override' ? 'Proxy Override' : frameState.screenPhase === 'dispensing' ? 'Cash Dispense' : frameState.screenPhase === 'auth' ? 'ISO-8583 Auth' : 'Card Detected'}
          </p>
        </div>

        <div className="hidden md:flex shrink-0 items-baseline gap-6 lg:gap-8 text-right whitespace-nowrap">
          <div>
            <div className="font-telemetry text-[9px] tracking-[0.18em] text-[#6d7480] uppercase">
              Time (IST)
            </div>
            <div data-testid="sc02-clock" className="mt-0.5 font-telemetry text-xs tracking-[0.1em] text-[#d8d3c8]">
              {frameState.istTime}
            </div>
          </div>
          <div>
            <div className="font-telemetry text-[9px] tracking-[0.18em] text-[#6d7480] uppercase">
              ISO-8583
            </div>
            <div data-testid="sc02-iso" className="mt-0.5 font-telemetry text-xs tracking-[0.1em] text-[#b8ae9b]">
              {frameState.isoStatus}
            </div>
          </div>
          <div>
            <div className="font-telemetry text-[9px] tracking-[0.18em] text-[#6d7480] uppercase">
              Batch Loss
            </div>
            <div data-testid="sc02-loss" className="mt-0.5 font-telemetry text-xs tracking-[0.1em] font-medium text-[#d92b21]">
              ₹{frameState.batchLossCrore.toFixed(2)} CR
            </div>
          </div>
        </div>
      </header>

      {/* Quiet Scene Switcher Link (Interactive mode only — never in ?clean=1 or ?hud=minimal) */}
      {onSwitchScene && (
        <div className="fixed bottom-16 left-10 lg:left-[3.5vw] z-20 flex items-center gap-3 font-telemetry text-[10px] tracking-[0.14em] uppercase">
          <button
            type="button"
            onClick={() => onSwitchScene('sc01')}
            className="text-[#7c828d] hover:text-[#ece8df] pb-0.5 transition-colors"
          >
            SC-01 War Table
          </button>
          <span className="text-white/20">/</span>
          <span className="text-[#ece8df] border-b border-[#d92b21] pb-0.5">
            SC-02 ATM Vestibule
          </span>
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
              <button
                type="button"
                onClick={() => onSwitchScene('sc05')}
                className="text-[#7c828d] hover:text-[#ece8df] pb-0.5 transition-colors"
              >
                SC-05 Forensic Desk
              </button>
        </div>
      )}

      {/* Whisper-Quiet 24fps Cinema Transport Strip */}
      <footer className="fixed bottom-0 inset-x-0 z-20 px-10 lg:px-[3.5vw] pb-4 pt-3 bg-gradient-to-t from-[#04060a]/92 via-[#04060a]/45 to-transparent">
        <div className="flex items-center gap-3 mb-2">
          <input
            type="range"
            aria-label="Scene 02 frame scrubber"
            min={1}
            max={SC02_TOTAL_FRAMES}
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
              aria-label={isPlaying ? 'Pause scene' : 'Play scene'}
              className="text-[#d8d3c8] hover:text-white transition-colors p-1"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={onReset}
              aria-label="Restart scene"
              className="text-[#7c828d] hover:text-[#d8d3c8] transition-colors p-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <span className="font-telemetry text-[11px] tracking-[0.08em] text-[#9096a1]">
              F{String(frameState.frameIndex).padStart(3, '0')} / {SC02_TOTAL_FRAMES}
            </span>

            <div className="hidden lg:flex items-center gap-4 ml-4 text-[11px] text-[#707784]">
              {SC02_CHAPTERS.map((chap) => (
                <button
                  key={chap.id}
                  type="button"
                  onClick={() => onScrubFrame(chap.frame)}
                  className="hover:text-[#d8d3c8] transition-colors whitespace-nowrap"
                >
                  {chap.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-4">
            <nav aria-label="Scene 02 cameras" className="flex items-center gap-4 text-xs">
              {SC02_CAMERA_PRESETS.map((preset) => {
                const isActive = cameraMode === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectCamera(preset.id)}
                    className={`pb-0.5 transition-colors whitespace-nowrap ${
                      isActive
                        ? 'text-[#ece8df] border-b border-[#d92b21]'
                        : 'text-[#7c828d] hover:text-[#d8d3c8]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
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
