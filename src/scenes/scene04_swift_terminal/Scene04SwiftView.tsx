import { useCallback, useEffect, useRef, useState } from 'react';
import {
  SC04_CAMERA_PRESETS,
  type Sc04CameraId,
  type Sc04FrameState,
  evaluateSc04State,
} from './timeline';
import { SwiftOfficeEngine, type Sc04PublicDocEngine } from './SwiftOfficeEngine';
import { Scene04Hud } from './Scene04Hud';
import type { UiMode } from '../../components/DocumentaryHud';
import type { EpisodeSceneId } from '../../App';

interface Scene04SwiftViewProps {
  initialUiMode: UiMode;
  onSwitchScene?: (sceneId: EpisodeSceneId) => void;
}

export function Scene04SwiftView({
  initialUiMode,
  onSwitchScene,
}: Scene04SwiftViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SwiftOfficeEngine | null>(null);

  const [uiMode, setUiMode] = useState<UiMode>(initialUiMode);
  const [frameState, setFrameState] = useState<Sc04FrameState>(() => evaluateSc04State(1));
  const [isPlaying, setIsPlaying] = useState(true);
  const [cameraMode, setCameraMode] = useState<Sc04CameraId>('cam1');
  const [webglLost, setWebglLost] = useState(false);

  useEffect(() => {
    const mountEl = mountRef.current;
    if (!mountEl) return;

    const params = new URLSearchParams(window.location.search);
    const initialNoPost = params.get('nopost') === '1' || params.get('nopost') === 'true';

    const engine = new SwiftOfficeEngine(
      mountEl,
      {
        onFrameSync: (nextState) => setFrameState(nextState),
        onContextLost: () => setWebglLost(true),
      },
      {
        cleanMode: initialUiMode === 'clean',
        noPost: initialNoPost,
      },
    );
    engineRef.current = engine;

    const w = window as unknown as { __DOC_ENGINE__?: Sc04PublicDocEngine };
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
    setFrameState(evaluateSc04State(1));
  }, []);

  const handleScrubFrame = useCallback((frame: number) => {
    setIsPlaying(false);
    engineRef.current?.setPlaying(false);
    engineRef.current?.setTimelineFrame(frame);
    setFrameState(evaluateSc04State(frame));
  }, []);

  const handleSelectCamera = useCallback((mode: Sc04CameraId) => {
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
        const preset = SC04_CAMERA_PRESETS[Number(e.key) - 1];
        if (preset) handleSelectCamera(preset.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleReset, handleSelectCamera, handleToggleClean, handleTogglePlay]);

  const isCleanPlate = uiMode === 'clean';

  return (
    <main
      data-scene="sc04"
      data-camera={cameraMode}
      data-ui-mode={uiMode}
      data-frame={frameState.frameIndex}
      data-playing={isPlaying ? 'true' : 'false'}
      className="relative w-screen h-screen overflow-hidden bg-[#0c1118] select-none"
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
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0c1118] p-6 text-center">
          <div className="max-w-md border border-white/15 bg-[#111720] p-6">
            <h2 className="font-editorial text-xl text-[#d8d3c8]">Graphics Context Interrupted</h2>
            <p className="mt-2 text-sm text-[#8a909b]">
              The Scene 04 SWIFT Terminal renderer lost its graphics context. Reload to restore.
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

      <Scene04Hud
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
