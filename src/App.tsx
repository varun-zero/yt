import { VoxBrollStudio } from './vox2d/VoxBrollStudio';

// Kept as a type-only export so dormant 3D scene modules on disk remain type-safe.
export type EpisodeSceneId = 'sc01' | 'sc02' | 'sc03' | 'sc04' | 'sc05' | 'char_lab';

// All 5 legacy Three.js 3D scenes (sc01–sc05) are intentionally closed / unmounted
// so the app focuses exclusively on the lightweight 2D LEMMiNO / Vox / Fern B-Roll Studio.
export default function App() {
  return <VoxBrollStudio />;
}
