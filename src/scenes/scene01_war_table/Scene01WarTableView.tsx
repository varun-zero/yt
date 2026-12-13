import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CAMERA_PRESETS,
  type CameraModeId,
  type HeistFrameState,
  evaluateHeistState,
  getExhibitById,
} from './forensics/timeline';
import { DocumentaryAudio } from './forensics/audio';
import { WarRoomEngine, type ArcVisualStyle } from './forensics/scene/WarRoomEngine';
import { DocumentaryHud, type UiMode } from './components/DocumentaryHud';
import { ExhibitDrawer } from './components/ExhibitDrawer';

import type { EpisodeSceneId } from '../../App';

interface Scene01WarTableViewProps {
  initialUiMode: UiMode;
  onSwitchScene?: (sceneId: EpisodeSceneId) => void;
}

export function Scene01WarTableView({
  initialUiMode,
  onSwitchScene,
}: Scene01WarTableViewProps) {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<WarRoomEngine | null>(null);
  const audioRef = useRef<DocumentaryAudio | null>(null);

  const [uiMode, setUiMode] = useState<UiMode>(initialUiMode);
  const uiModeRef = useRef<UiMode>(uiMode);
  uiModeRef.current = uiMode;

  const [frameState, setFrameState] = useState<HeistFrameState>(() => evaluateHeistState(0));
  const [isPlaying, setIsPlaying] = useState(true);
  const [cameraMode, setCameraMode] = useState<CameraModeId>('hero');
  const [activeExhibitId, setActiveExhibitId] = useState<string | null>(null);
  const [arcStyle, setArcStyle] = useState<ArcVisualStyle>('optical');
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [webglLost, setWebglLost] = useState(false);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const audio = new DocumentaryAudio();
    audioRef.current = audio;

    const engine = new WarRoomEngine(mountEl, {
      onFrameSync: (nextState) => {
        setFrameState(nextState);
      },
      onSelectExhibit: (exhibitId) => {
        if (uiModeRef.current !== 'interactive') return;
        setActiveExhibitId(exhibitId);
      },
      onArcIgnite: (isSwift) => {
        audio.triggerRelayTick(isSwift);
      },
      onContextLost: () => {
        setWebglLost(true);
      },
    });

    engineRef.current = engine;

    if (window.__DOC_ENGINE__) {
      window.__DOC_ENGINE__.setClean = (clean: boolean) => {
        setUiMode(clean ? 'clean' : 'interactive');
        if (clean) setActiveExhibitId(null);
      };
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
      audio.dispose();
      audioRef.current = null;
    };
  }, []);

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      const next = !prev;
      engineRef.current?.setPlaying(next);
      return next;
    });
  }, []);

  const handleReset = useCallback(() => {
    setIsPlaying(true);
    engineRef.current?.setTimelineSec(0);
    engineRef.current?.setPlaying(true);
    setFrameState(evaluateHeistState(0));
  }, []);

  const handleScrub = useCallback((sec: number) => {
    setIsPlaying(false);
    engineRef.current?.setPlaying(false);
    engineRef.current?.setTimelineSec(sec);
    setFrameState(evaluateHeistState(sec));
  }, []);

  const handleSelectCamera = useCallback((mode: CameraModeId) => {
    setCameraMode(mode);
    setActiveExhibitId(null);
    engineRef.current?.setCameraMode(mode);
  }, []);

  const handleSelectExhibit = useCallback((id: string | null) => {
    setActiveExhibitId(id);
    engineRef.current?.focusExhibit(id);
  }, []);

  const handleToggleArcStyle = useCallback(() => {
    setArcStyle((prev) => {
      const next: ArcVisualStyle = prev === 'optical' ? 'twine' : 'optical';
      engineRef.current?.setArcStyle(next);
      return next;
    });
  }, []);

  const handleToggleClean = useCallback(() => {
    setUiMode((prev) => {
      const next: UiMode = prev === 'clean' ? 'interactive' : 'clean';
      if (next === 'clean') setActiveExhibitId(null);
      return next;
    });
  }, []);

  const handleToggleAudio = useCallback(() => {
    if (!audioRef.current) return;
    const active = audioRef.current.toggle();
    setAudioEnabled(active);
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
      } else if (e.key === 'Escape') {
        handleSelectExhibit(null);
      } else if (['1', '2', '3', '4'].includes(e.key)) {
        const preset = CAMERA_PRESETS[Number(e.key) - 1];
        if (preset) handleSelectCamera(preset.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleReset, handleSelectCamera, handleSelectExhibit, handleToggleClean, handleTogglePlay]);

  const activeExhibit = uiMode === 'interactive' ? getExhibitById(activeExhibitId) : null;
  const isCleanPlate = uiMode === 'clean';

  return (
    <main
      data-scene="sc01"
      data-camera={cameraMode}
      data-ui-mode={uiMode}
      data-frame={frameState.frameIndex}
      data-playing={isPlaying ? 'true' : 'false'}
      data-exhibit={activeExhibitId ?? 'none'}
      className="relative w-screen h-screen overflow-hidden bg-[#05070b] select-none"
    >
      <div
        ref={canvasMountRef}
        className={`fixed inset-0 w-full h-full ${
          isCleanPlate
            ? 'cursor-none'
            : cameraMode === 'orbit'
              ? 'cursor-grab active:cursor-grabbing'
              : 'cursor-default'
        }`}
      />

      {webglLost && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#05070b] p-6 text-center">
          <div className="max-w-md border border-white/15 bg-[#0f1218] p-6">
            <h2 className="font-editorial text-xl text-[#d8d3c8]">Graphics Context Interrupted</h2>
            <p className="mt-2 text-sm text-[#8a909b]">
              The 3D forensic war room renderer lost its graphics context. Reload to restore.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 px-4 py-2 bg-[#b89246] text-[#080a0e] text-xs font-semibold"
            >
              Reload Reconstruction
            </button>
          </div>
        </div>
      )}

      {uiMode === 'interactive' && onSwitchScene && (
        <div className="fixed bottom-14 left-8 sm:left-12 lg:left-[3.5vw] z-20 flex items-center gap-3 font-telemetry text-[10px] tracking-[0.14em] uppercase">
          <span className="text-[#ece8df] border-b border-[#c9261c] pb-0.5">SC-01 War Table</span>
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
              <button
                type="button"
                onClick={() => onSwitchScene('sc05')}
                className="text-[#7c828d] hover:text-[#ece8df] pb-0.5 transition-colors"
              >
                SC-05 Forensic Desk
              </button>
        </div>
      )}

      {uiMode === 'interactive' && (
        <ExhibitDrawer exhibit={activeExhibit} onClose={() => handleSelectExhibit(null)} />
      )}

      <DocumentaryHud
        uiMode={uiMode}
        frameState={frameState}
        isPlaying={isPlaying}
        cameraMode={cameraMode}
        activeExhibitId={activeExhibitId}
        arcStyle={arcStyle}
        audioEnabled={audioEnabled}
        onTogglePlay={handleTogglePlay}
        onReset={handleReset}
        onScrub={handleScrub}
        onSelectCamera={handleSelectCamera}
        onSelectExhibit={handleSelectExhibit}
        onToggleArcStyle={handleToggleArcStyle}
        onToggleClean={handleToggleClean}
        onToggleAudio={handleToggleAudio}
      />
    </main>
  );
}
