import { useEffect, useRef, useState } from 'react';
import type { UiMode } from '../../components/DocumentaryHud';
import type { EpisodeSceneId } from '../../App';
import {
  CHAR_LAB_CAMERAS,
  CharLabEngine,
  type CharLabCameraId,
  type CharLabSnapshotState,
} from './CharLabEngine';
import type { ActionClipName } from '../../characters/humanBiomechanics';

interface SceneCharLabViewProps {
  initialUiMode: UiMode;
  onSwitchScene: (scene: EpisodeSceneId) => void;
}

const CAMERA_LABELS: Record<CharLabCameraId, string> = {
  Turnaround_34: '1 · Turnaround 3/4',
  Side_Profile: '2 · Side Profile',
  Hand_Macro: '3 · Hand Macro 95mm',
  Action_Wide: '4 · Action Wide',
};

const ACTION_LABELS: Record<ActionClipName, string> = {
  idle_guarded: 'Idle Guarded',
  atm_sequence: 'ATM Sequence',
  walk_stealth: 'Walk Stealth',
};

export function SceneCharLabView({ initialUiMode, onSwitchScene }: SceneCharLabViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CharLabEngine | null>(null);
  const [hudHidden, setHudHidden] = useState(initialUiMode === 'clean');
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const [labState, setLabState] = useState<CharLabSnapshotState>({
    ready: false,
    camera: 'Turnaround_34',
    action: 'idle_guarded',
    frame: 0,
    totalFrames: 240,
    playing: true,
    showProps: false,
    wardrobe: { top: 'hoodie', cap: true, backpack: true, gloves: false },
  });

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new CharLabEngine(el, {
      onStateChange: (next) => setLabState(next),
    });
    engineRef.current = engine;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === '1') engine.applyCameraPreset('Turnaround_34', true);
      else if (e.key === '2') engine.applyCameraPreset('Side_Profile', true);
      else if (e.key === '3') engine.applyCameraPreset('Hand_Macro', true);
      else if (e.key === '4') engine.applyCameraPreset('Action_Wide', true);
      else if (e.key === ' ') {
        e.preventDefault();
        engine.setPlaying(!engine.getState().playing);
      } else if (e.key.toLowerCase() === 'h') {
        setHudHidden((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  return (
    <div
      className="relative h-screen w-screen overflow-hidden bg-[#090c11] text-[#dbe2ec] select-none"
      data-scene="char_lab"
      data-ready={labState.ready ? 'true' : 'false'}
    >
      {/* Dedicated WebGL Mount Container (isolated from React HUD) */}
      <div ref={mountRef} data-testid="char-lab-canvas" className="h-full w-full" />

      {/* Minimal Top-Left Asset Title Plate */}
      {!hudHidden && (
        <header className="pointer-events-none absolute top-4 left-5 flex items-center gap-3">
          <div className="pointer-events-auto border border-white/10 bg-[#0d1118]/90 px-3 py-1.5">
            <div className="font-mono text-[10px] tracking-[0.2em] text-[#c49758] uppercase">
              Character Look-Dev &amp; Motion Lab
            </div>
            <div className="mt-0.5 font-mono text-xs text-[#e3e8f0]">
              doc_human_master.glb · 1.76m · 67-Bone Mixamo Rig
            </div>
          </div>

          <nav
            aria-label="Scene Switcher"
            className="pointer-events-auto flex items-center border border-white/10 bg-[#0d1118]/90 font-mono text-[11px]"
          >
            <button
              type="button"
              onClick={() => onSwitchScene('sc01')}
              className="px-2.5 py-1.5 text-[#8c9ab0] transition-colors hover:text-white"
            >
              SC01
            </button>
            <button
              type="button"
              onClick={() => onSwitchScene('sc02')}
              className="border-l border-white/10 px-2.5 py-1.5 text-[#8c9ab0] transition-colors hover:text-white"
            >
              SC02
            </button>
            <button
              type="button"
              onClick={() => onSwitchScene('sc03')}
              className="border-l border-white/10 px-2.5 py-1.5 text-[#8c9ab0] transition-colors hover:text-white"
            >
              SC03
            </button>
            <button
              type="button"
              aria-current="page"
              className="border-l border-white/10 bg-[#1c2330] px-2.5 py-1.5 text-[#e6edf7]"
            >
              CHAR LAB
            </button>
          </nav>
        </header>
      )}

      {/* Collapsible Bottom-Center Control Dock (Zero Viewport Occlusion, No backdrop-filter) */}
      {!hudHidden && (
        <div className="pointer-events-none absolute right-0 bottom-4 left-0 flex flex-col items-center">
          <button
            type="button"
            onClick={() => setDockCollapsed((c) => !c)}
            className="pointer-events-auto mb-1 border border-white/12 bg-[#0d1118]/95 px-3 py-0.5 font-mono text-[10px] tracking-wider text-[#9aa8bd] uppercase hover:text-white"
          >
            {dockCollapsed ? '▴ Show Controls' : '▾ Hide Controls'}
          </button>

          {!dockCollapsed && (
            <div className="pointer-events-auto w-[min(960px,95vw)] border border-white/12 bg-[#0d1118]/95 px-4 py-3 font-mono text-[11px]">
              {/* Row 1: Cameras & Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Inspection Cameras">
                  {CHAR_LAB_CAMERAS.map((cam) => (
                    <button
                      key={cam}
                      type="button"
                      onClick={() => engineRef.current?.applyCameraPreset(cam, true)}
                      className={`border px-2.5 py-1 transition-colors ${
                        labState.camera === cam
                          ? 'border-[#c49758]/80 bg-[#1e2532] text-white'
                          : 'border-white/10 bg-[#121720] text-[#95a3b8] hover:text-white'
                      }`}
                    >
                      {CAMERA_LABELS[cam]}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Motion Actions">
                  {(['idle_guarded', 'atm_sequence', 'walk_stealth'] as ActionClipName[]).map((act) => (
                    <button
                      key={act}
                      type="button"
                      onClick={() => engineRef.current?.setAction(act)}
                      className={`border px-2.5 py-1 transition-colors ${
                        labState.action === act
                          ? 'border-[#7da5d9]/80 bg-[#192434] text-white'
                          : 'border-white/10 bg-[#121720] text-[#95a3b8] hover:text-white'
                      }`}
                    >
                      {ACTION_LABELS[act]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Row 2: Frame Scrubber & Wardrobe Toggles */}
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-1 items-center gap-2.5 min-w-[240px]">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.setPlaying(!labState.playing)}
                    className="border border-white/15 bg-[#161d28] px-2.5 py-1 text-white hover:bg-[#1f2938]"
                  >
                    {labState.playing ? 'Pause' : 'Play'}
                  </button>
                  <label htmlFor="char-lab-frame" className="text-[10px] text-[#95a3b8] tabular-nums">
                    F {String(labState.frame).padStart(3, '0')}/{labState.totalFrames}
                  </label>
                  <input
                    id="char-lab-frame"
                    type="range"
                    min={0}
                    max={labState.totalFrames - 1}
                    value={labState.frame}
                    onChange={(e) => engineRef.current?.setFrame(Number(e.target.value))}
                    className="h-1 flex-1 accent-[#c49758]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Wardrobe Controls">
                  <button
                    type="button"
                    onClick={() =>
                      engineRef.current?.setWardrobe({
                        top: labState.wardrobe.top === 'hoodie' ? 'shirt' : 'hoodie',
                      })
                    }
                    className="border border-white/15 bg-[#161d28] px-2.5 py-1 text-[#d7e0ed] hover:bg-[#222c3c]"
                  >
                    Top: {labState.wardrobe.top === 'hoodie' ? 'Hoodie' : 'Indian Shirt'}
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.setWardrobe({ cap: !labState.wardrobe.cap })}
                    className={`border px-2 py-1 ${
                      labState.wardrobe.cap
                        ? 'border-[#c49758]/60 bg-[#1e2430] text-white'
                        : 'border-white/10 bg-[#11151d] text-[#7f8da3]'
                    }`}
                  >
                    Cap
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      engineRef.current?.setWardrobe({ backpack: !labState.wardrobe.backpack })
                    }
                    className={`border px-2 py-1 ${
                      labState.wardrobe.backpack
                        ? 'border-[#c49758]/60 bg-[#1e2430] text-white'
                        : 'border-white/10 bg-[#11151d] text-[#7f8da3]'
                    }`}
                  >
                    Backpack
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      engineRef.current?.setWardrobe({ gloves: !labState.wardrobe.gloves })
                    }
                    className={`border px-2 py-1 ${
                      labState.wardrobe.gloves
                        ? 'border-[#c49758]/60 bg-[#1e2430] text-white'
                        : 'border-white/10 bg-[#11151d] text-[#7f8da3]'
                    }`}
                  >
                    Gloves
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.setShowProps(!labState.showProps)}
                    className={`border px-2 py-1 ${
                      labState.showProps
                        ? 'border-[#7da5d9]/65 bg-[#192434] text-white'
                        : 'border-white/10 bg-[#11151d] text-[#7f8da3]'
                    }`}
                  >
                    Ghost ATM
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
