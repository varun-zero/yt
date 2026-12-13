import { useCallback, useEffect, useRef, useState } from 'react';
import type { UiMode } from '../../components/DocumentaryHud';
import type { EpisodeSceneId } from '../../App';
import { ForensicDeskEngine, type Sc05PublicDocEngine } from './ForensicDeskEngine';
import { Scene05Hud } from './Scene05Hud';
import {
  evaluateSc05State,
  resolveSc05ShotId,
  type Sc05CameraMode,
  type Sc05FrameState,
  type Sc05ShotId,
} from './timeline';

interface Scene05DeskViewProps {
  initialUiMode: UiMode;
  onSwitchScene?: (sceneId: EpisodeSceneId) => void;
}

function resolveInitialShot(): Sc05ShotId {
  if (typeof window === 'undefined') return 'shot_01_map_spread';
  const params = new URLSearchParams(window.location.search);
  return resolveSc05ShotId(params.get('shot'));
}

export function Scene05DeskView({ initialUiMode, onSwitchScene }: Scene05DeskViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ForensicDeskEngine | null>(null);

  const [initialShot] = useState<Sc05ShotId>(() => resolveInitialShot());
  const [uiMode, setUiMode] = useState<UiMode>(initialUiMode);
  const [isPlaying, setIsPlaying] = useState(true);
  const [cameraMode, setCameraMode] = useState<Sc05CameraMode>('hero');
  const [frameState, setFrameState] = useState<Sc05FrameState>(() => evaluateSc05State(initialShot, 1));
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let cancelled = false;

    const init = async () => {
      // Wait briefly for editorial Google Fonts so archival CanvasTextures render with Barlow Condensed / Newsreader / IBM Plex Mono
      if (typeof document !== 'undefined' && document.fonts?.ready) {
        await Promise.race([
          document.fonts.ready.catch(() => undefined),
          new Promise((resolve) => window.setTimeout(resolve, 1200)),
        ]);
      }
      if (cancelled) return;

      const params = new URLSearchParams(window.location.search);
      const noPost = params.get('nopost') === '1' || params.get('nopost') === 'true';

      const engine = new ForensicDeskEngine(
        container,
        {
          onFrameSync: (next) => setFrameState(next),
          onShotChange: (nextShot) => {
            const url = new URL(window.location.href);
            url.searchParams.set('shot', nextShot);
            window.history.replaceState({}, '', url.toString());
          },
          onContextLost: () => setContextLost(true),
        },
        {
          initialShot,
          cleanMode: initialUiMode === 'clean',
          noPost,
        },
      );
      engineRef.current = engine;

      const api = (window as unknown as { __DOC_ENGINE__?: Sc05PublicDocEngine }).__DOC_ENGINE__;
      if (api) {
        api.setHudVisible = (visible: boolean) => setUiMode(visible ? 'interactive' : 'clean');
        api.setClean = (clean: boolean) => setUiMode(clean ? 'clean' : 'interactive');
      }

      const frameParam = params.get('frame');
      if (frameParam) {
        const parsed = parseInt(frameParam, 10);
        if (!Number.isNaN(parsed) && parsed >= 1) {
          setIsPlaying(false);
          engine.setDeterministicFrame(parsed);
        }
      }
    };

    void init();

    return () => {
      cancelled = true;
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [initialShot, initialUiMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((prev) => {
          const next = !prev;
          engineRef.current?.setPlaying(next);
          return next;
        });
      } else if (e.key === 'h' || e.key === 'H') {
        setUiMode((prev) => (prev === 'clean' ? 'interactive' : 'clean'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      const next = !prev;
      engineRef.current?.setPlaying(next);
      return next;
    });
  }, []);

  const handleReset = useCallback(() => {
    engineRef.current?.reset();
  }, []);

  const handleScrubFrame = useCallback((frame: number) => {
    setIsPlaying(false);
    engineRef.current?.setDeterministicFrame(frame);
  }, []);

  const handleSelectShot = useCallback((shotId: Sc05ShotId) => {
    setIsPlaying(true);
    engineRef.current?.setPlaying(true);
    engineRef.current?.setShot(shotId);
  }, []);

  const handleSelectCamera = useCallback((mode: Sc05CameraMode) => {
    setCameraMode(mode);
    engineRef.current?.setCameraMode(mode);
  }, []);

  const handleToggleClean = useCallback(() => {
    setUiMode((prev) => (prev === 'clean' ? 'interactive' : 'clean'));
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#090b0e] select-none">
      <div ref={mountRef} className="w-full h-full" />

      {contextLost && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090b0e]/92 text-[#d8d3c8] font-telemetry text-xs tracking-[0.14em] uppercase">
          WebGL Context Lost — Reload Viewport
        </div>
      )}

      <Scene05Hud
        uiMode={uiMode}
        frameState={frameState}
        isPlaying={isPlaying}
        cameraMode={cameraMode}
        onTogglePlay={handleTogglePlay}
        onReset={handleReset}
        onScrubFrame={handleScrubFrame}
        onSelectShot={handleSelectShot}
        onSelectCamera={handleSelectCamera}
        onToggleClean={handleToggleClean}
        onSwitchScene={onSwitchScene}
      />
    </div>
  );
}
