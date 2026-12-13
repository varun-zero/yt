import { EyeOff, Pause, Play, RotateCcw } from 'lucide-react';
import {
  SC04_CAMERA_PRESETS,
  SC04_CHAPTERS,
  SC04_TOTAL_FRAMES,
  type Sc04CameraId,
  type Sc04FrameState,
} from './timeline';
import type { UiMode } from '../../components/DocumentaryHud';
import type { EpisodeSceneId } from '../../App';

interface Scene04HudProps {
  uiMode: UiMode;
  frameState: Sc04FrameState;
  isPlaying: boolean;
  cameraMode: Sc04CameraId;
  onTogglePlay: () => void;
  onReset: () => void;
  onScrubFrame: (frame: number) => void;
  onSelectCamera: (mode: Sc04CameraId) => void;
  onToggleClean: () => void;
  onSwitchScene?: (sceneId: EpisodeSceneId) => void;
}

export function Scene04Hud({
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
}: Scene04HudProps) {
  if (uiMode === 'clean') {
    return null;
  }

  const wireValueLabel = `INR ${frameState.cumulativeCrore.toFixed(2)} CR`;

  if (uiMode === 'minimal') {
    return (
      <header className="fixed top-0 inset-x-0 z-20 flex items-start justify-between gap-6 px-10 lg:px-[3.5vw] pt-8 pointer-events-none">
        <div className="min-w-0">
          <p className="font-telemetry text-[10px] tracking-[0.22em] text-[#9b927f] uppercase">
            PUNE TREASURY OPERATIONS · MONDAY, AUGUST 13, 2018
          </p>
          <p className="mt-1 font-editorial text-[20px] font-normal tracking-tight text-[#d8d3c8] leading-none">
            SWIFT MT103 Wire Dispatch
          </p>
          <p className="mt-1.5 font-telemetry text-[10px] tracking-[0.14em] text-[#7c828d] uppercase">
            ALM TRADING LIMITED — HANG SENG BANK LTD · HONG KONG
          </p>
        </div>

        <div className="shrink-0 flex items-baseline gap-6 lg:gap-8 text-right font-telemetry text-xs tracking-[0.1em] whitespace-nowrap">
          <div>
            <div className="text-[9px] tracking-[0.18em] text-[#6d7480] uppercase">TIME (IST)</div>
            <div data-testid="sc04-clock" className="mt-0.5 text-[#d8d3c8]">
              {frameState.istTime}
            </div>
          </div>
          <div>
            <div className="text-[9px] tracking-[0.18em] text-[#6d7480] uppercase">MT103 DISPATCH</div>
            <div
              data-testid="sc04-amount"
              className={`mt-0.5 ${
                frameState.traceAlertActive
                  ? 'text-[#d92b21] font-medium'
                  : frameState.dispatchedCount > 0
                    ? 'text-[#d4a359]'
                    : 'text-[#8ea0b5]'
              }`}
            >
              {wireValueLabel}
            </div>
          </div>
          <div>
            <div className="text-[9px] tracking-[0.18em] text-[#6d7480] uppercase">STATUS</div>
            <div data-testid="sc04-status" className="mt-0.5 text-[#b8ae9b]">
              {frameState.swiftStatusLabel}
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
            Pune Treasury Operations · Monday, August 13, 2018
          </p>
          <h1 className="mt-1 font-editorial text-2xl sm:text-[25px] font-normal tracking-tight text-[#d8d3c8] leading-none">
            SWIFT MT103 Wire Dispatch
          </h1>
          <p className="mt-1.5 font-telemetry text-[11px] text-[#7c828d] tracking-[0.1em] uppercase">
            SWIFT-TR-04 —{' '}
            {frameState.traceAlertActive
              ? 'Trace 15 Min · Hang Seng Freeze Requested'
              : frameState.phase === 'mt103_dispatch'
                ? 'HSM Token Signing · ALM Trading HK'
                : 'Monsoon Dawn · Pre-Opening Standby'}
          </p>
        </div>

        {/* Telemetry docked bottom-right on a quiet plate so it never sits over the TREASURY & FOREX wall sign */}
        <div className="hidden md:flex fixed right-10 lg:right-[3.5vw] bottom-16 items-baseline gap-6 lg:gap-8 text-right whitespace-nowrap bg-[#080c12]/72 border border-white/[0.06] px-4 py-2">
          <div>
            <div className="font-telemetry text-[9px] tracking-[0.18em] text-[#6d7480] uppercase">
              Time (IST)
            </div>
            <div data-testid="sc04-clock" className="mt-0.5 font-telemetry text-xs tracking-[0.1em] text-[#d8d3c8]">
              {frameState.istTime}
            </div>
          </div>
          <div>
            <div className="font-telemetry text-[9px] tracking-[0.18em] text-[#6d7480] uppercase">
              MT103 Total
            </div>
            <div
              data-testid="sc04-amount"
              className={`mt-0.5 font-telemetry text-xs tracking-[0.1em] ${
                frameState.traceAlertActive
                  ? 'text-[#d92b21] font-medium'
                  : frameState.dispatchedCount > 0
                    ? 'text-[#d4a359]'
                    : 'text-[#8ea0b5]'
              }`}
            >
              {wireValueLabel}
            </div>
          </div>
          <div>
            <div className="font-telemetry text-[9px] tracking-[0.18em] text-[#6d7480] uppercase">
              SWIFT Queue
            </div>
            <div data-testid="sc04-status" className="mt-0.5 font-telemetry text-xs tracking-[0.1em] text-[#b8ae9b]">
              {frameState.dispatchedCount}/3 ORDERS
            </div>
          </div>
        </div>
      </header>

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
          <span className="text-[#ece8df] border-b border-[#d92b21] pb-0.5">
            SC-04 SWIFT Terminal
          </span>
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

      <footer className="fixed bottom-0 inset-x-0 z-20 px-10 lg:px-[3.5vw] pb-4 pt-3 bg-gradient-to-t from-[#080c12]/92 via-[#080c12]/45 to-transparent">
        <div className="flex items-center gap-3 mb-2">
          <input
            type="range"
            aria-label="Scene 04 frame scrubber"
            min={1}
            max={SC04_TOTAL_FRAMES}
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
              F{String(frameState.frameIndex).padStart(3, '0')} / {SC04_TOTAL_FRAMES}
            </span>

            <div className="hidden lg:flex items-center gap-4 ml-4 text-[11px] text-[#707784]">
              {SC04_CHAPTERS.map((chap) => (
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
            <nav aria-label="Scene 04 cameras" className="flex items-center gap-4 text-xs">
              {SC04_CAMERA_PRESETS.map((preset) => {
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
