import { useCallback, useState } from 'react';
import type { UiMode } from './components/DocumentaryHud';
import { Scene01WarTableView } from './scenes/scene01_war_table/Scene01WarTableView';
import { Scene02VestibuleView } from './scenes/scene02_atm_vestibule/Scene02VestibuleView';
import { Scene03SwitchView } from './scenes/scene03_payment_switch/Scene03SwitchView';
import { Scene04SwiftView } from './scenes/scene04_swift_terminal/Scene04SwiftView';
import { Scene05DeskView } from './scenes/scene05_forensic_desk/Scene05DeskView';
import { SceneCharLabView } from './scenes/scene_char_lab/SceneCharLabView';

export type EpisodeSceneId = 'sc01' | 'sc02' | 'sc03' | 'sc04' | 'sc05' | 'char_lab';

function resolveInitialScene(): EpisodeSceneId {
  if (typeof window === 'undefined') return 'sc02';
  const params = new URLSearchParams(window.location.search);
  const s = params.get('scene')?.toLowerCase();
  if (s === 'sc01' || s === '01' || s === 'wartable') return 'sc01';
  if (s === 'sc02' || s === '02' || s === 'atm' || s === 'vestibule') return 'sc02';
  if (s === 'sc03' || s === '03' || s === 'switch' || s === 'datacenter') return 'sc03';
  if (s === 'sc04' || s === '04' || s === 'swift' || s === 'treasury') return 'sc04';
  if (s === 'sc05' || s === '05' || s === 'desk' || s === 'forensic' || s === 'map') return 'sc05';
  if (s === 'char_lab' || s === 'charlab' || s === 'character') return 'char_lab';
  return 'sc02';
}

function resolveInitialUiMode(): UiMode {
  if (typeof window === 'undefined') return 'interactive';
  const params = new URLSearchParams(window.location.search);
  const cleanParam = params.get('clean');
  if (cleanParam === '1' || cleanParam === 'true') return 'clean';
  const hudParam = params.get('hud');
  if (hudParam === '0' || hudParam === 'off' || hudParam === 'false') return 'clean';
  if (params.get('hud') === 'minimal') return 'minimal';
  return 'interactive';
}

export default function App() {
  const [sceneId, setSceneId] = useState<EpisodeSceneId>(() => resolveInitialScene());
  const [initialUiMode] = useState<UiMode>(() => resolveInitialUiMode());

  const handleSwitchScene = useCallback((nextScene: EpisodeSceneId) => {
    setSceneId(nextScene);
    const url = new URL(window.location.href);
    url.searchParams.set('scene', nextScene);
    window.history.replaceState({}, '', url.toString());
  }, []);

  if (sceneId === 'char_lab') {
    return (
      <SceneCharLabView
        key="char_lab"
        initialUiMode={initialUiMode}
        onSwitchScene={handleSwitchScene}
      />
    );
  }

  if (sceneId === 'sc01') {
    return (
      <Scene01WarTableView
        key="sc01"
        initialUiMode={initialUiMode}
        onSwitchScene={handleSwitchScene}
      />
    );
  }

  if (sceneId === 'sc03') {
    return (
      <Scene03SwitchView
        key="sc03"
        initialUiMode={initialUiMode}
        onSwitchScene={handleSwitchScene}
      />
    );
  }

  if (sceneId === 'sc04') {
    return (
      <Scene04SwiftView
        key="sc04"
        initialUiMode={initialUiMode}
        onSwitchScene={handleSwitchScene}
      />
    );
  }

  if (sceneId === 'sc05') {
    return (
      <Scene05DeskView
        key="sc05"
        initialUiMode={initialUiMode}
        onSwitchScene={handleSwitchScene}
      />
    );
  }

  return (
    <Scene02VestibuleView
      key="sc02"
      initialUiMode={initialUiMode}
      onSwitchScene={handleSwitchScene}
    />
  );
}
