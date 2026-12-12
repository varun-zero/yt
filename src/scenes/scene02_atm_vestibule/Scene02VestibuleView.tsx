import { useCallback, useEffect, useRef, useState } from 'react';
import {
  SC02_CAMERA_PRESETS,
  type Sc02CameraId,
  type Sc02FrameState,
  evaluateSc02State,
} from './timeline';
import { AtmVestibuleEngine, type Sc02PublicDocEngine } from './AtmVestibuleEngine';
import { Scene02Hud } from './Scene02Hud';
import type { UiMode } from '../../components/DocumentaryHud';
import type { EpisodeSceneId } from '../../App';

interface Scene02VestibuleViewProps {
  initialUiMode: UiMode;
  onSwitchScene?: (sceneId: EpisodeSceneId) => void;
}

export function Scene02VestibuleView({
  initialUiMode,
  onSwitchScene,
}: Scene02VestibuleViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<AtmVestibuleEngine | null>(null);

  const [uiMode, setUiMode] = useState<UiMode>(initialUiMode);
  const [frameState, setFrameState] = useState<Sc02FrameState>(() => evaluateSc02State(1));
  const [isPlaying, setIsPlaying] = useState(true);
  const [cameraMode, setCameraMode] = useState<Sc02CameraId>('cam1');
  const [webglLost, setWebglLost] = useState(false);

  useEffect(() => {
    const mountEl = mountRef.current;
    if (!mountEl) return;

    const params = new URLSearchParams(window.location.search);
    const initialNoPost = params.get('nopost') === '1' || params.get('nopost') === 'true';
    const evidenceParam = params.get('evidence');
    const initialEvidenceVisible = evidenceParam === 'false' || evidenceParam === '0' ? false : true;

    const engine = new AtmVestibuleEngine(
      mountEl,
      {
        onFrameSync: (nextState) => setFrameState(nextState),
        onContextLost: () => setWebglLost(true),
      },
      {
        cleanMode: initialUiMode === 'clean',
        noPost: initialNoPost,
        evidenceVisible: initialEvidenceVisible,
      },
    );
    engineRef.current = engine;

    const w = window as unknown as { __DOC_ENGINE__?: Sc02PublicDocEngine };
    if (w.__DOC_ENGINE__) {
      w.__DOC_ENGINE__.setHudVisible = (visible: boolean) => {
        setUiMode(visible ? 'minimal' : 'clean');
        engine.setCleanMode(!visible);
      };
      w.__DOC_ENGINE__.setClean = (clean: boolean) => {
        setUiMode(clean ? 'clean' : 'interactive');
        engine.setCleanMode(clean);
      };
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [initialUiMode]);

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      const next = !prev;
      engineRef.current?.setPlaying(next);
      return next;
    });
  }, []);

  const handleReset = useCallback(() => {
    setIsPlaying(true);
    engineRef.current?.setTimelineFrame(1);
    engineRef.current?.setPlaying(true);
    setFrameState(evaluateSc02State(1));
  }, []);

  const handleScrubFrame = useCallback((frame: number) => {
    setIsPlaying(false);
    engineRef.current?.setPlaying(false);
    engineRef.current?.setTimelineFrame(frame);
    setFrameState(evaluateSc02State(frame));
  }, []);

  const handleSelectCamera = useCallback((mode: Sc02CameraId) => {
    setCameraMode(mode);
    engineRef.current?.setCameraMode(mode);
  }, []);

  const handleToggleClean = useCallback(() => {
    setUiMode((prev) => {
      const next: UiMode = prev === 'clean' ? 'interactive' : 'clean';
      engineRef.current?.setCleanMode(next === 'clean');
      return next;
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === ' ') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'r' || e.key === 'R') {
        handleReset();
      } else if (e.key === 'h' || e.key === 'H' || e.key === 'c' || e.key === 'C') {
        handleToggleClean();
      } else if (['1', '2', '3', '4', '5'].includes(e.key)) {
        const preset = SC02_CAMERA_PRESETS[Number(e.key) - 1];
        if (preset) handleSelectCamera(preset.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleReset, handleSelectCamera, handleToggleClean, handleTogglePlay]);

  const isCleanPlate = uiMode === 'clean';

  return (
    <main
      data-scene="sc02"
      data-camera={cameraMode}
      data-ui-mode={uiMode}
      data-frame={frameState.frameIndex}
      data-playing={isPlaying ? 'true' : 'false'}
      className="relative w-screen h-screen overflow-hidden bg-[#04060a] select-none"
    >
      <div
        ref={mountRef}
        className={`fixed inset-0 w-full h-full ${
          isCleanPlate
            ? 'cursor-none'
            : cameraMode === 'orbit'
              ? 'cursor-grab active:cursor-grabbing'
              : 'cursor-default'
        }`}
      />

      {webglLost && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#04060a] p-6 text-center">
          <div className="max-w-md border border-white/15 bg-[#0f1218] p-6">
            <h2 className="font-editorial text-xl text-[#d8d3c8]">Graphics Context Interrupted</h2>
            <p className="mt-2 text-sm text-[#8a909b]">
              The Scene 02 ATM vestibule renderer lost its graphics context. Reload to restore.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 px-4 py-2 bg-[#b89246] text-[#080a0e] text-xs font-semibold"
            >
              Reload Scene
            </button>
          </div>
        </div>
      )}

      <Scene02Hud
        uiMode={uiMode}
        frameState={frameState}
        isPlaying={isPlaying}
        cameraMode={cameraMode}
        onTogglePlay={handleTogglePlay}
        onReset={handleReset}
        onScrubFrame={handleScrubFrame}
        onSelectCamera={handleSelectCamera}
        onToggleClean={handleToggleClean}
        onSwitchScene={onSwitchScene}
      />
    </main>
  );
}
