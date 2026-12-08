import { BodyId, CameraPreset, CITIES, SimMode } from '../astronomy/constants';
import { dateToJulianDate } from '../astronomy/ephemeris';

export interface CustomPin {
  lat: number;
  lon: number;
  label: string;
}

export type DrawerTab = 'ephemeris' | 'location' | 'body' | 'layers' | null;
export type CosmosSubView = 'wave' | 'helix' | 'hubble';

export interface AppState {
  jd: number;
  isPlaying: boolean;
  simSpeed: number; // days per second multiplier (1.0 = ~10.8 days/sec)
  planetScale: number;
  mode: SimMode;
  cosmosView: CosmosSubView;
  selectedBody: BodyId;
  cameraPreset: CameraPreset;
  selectedCityId: string;
  customPin: CustomPin | null;
  showLabels: boolean;
  showConstellations: boolean;
  showLightBeam: boolean;
  showClouds: boolean;
  showTropics: boolean;
  useRealSpin: boolean;
  useSound: boolean;
  activeDrawerTab: DrawerTab;
  commandPaletteOpen: boolean;
  presentationMode: boolean;
  activeTourIndex: number | null;
  textureQuality: 'loading' | 'nasa-2k' | 'procedural';
  introReady: boolean;
}

type Listener = (state: AppState, changedKeys: Set<keyof AppState>) => void;

class Store {
  private state: AppState;
  private listeners = new Set<Listener>();

  constructor(initial: AppState) {
    this.state = initial;
  }

  get(): AppState {
    return this.state;
  }

  set(partial: Partial<AppState>): void {
    const changed = new Set<keyof AppState>();
    for (const k of Object.keys(partial) as (keyof AppState)[]) {
      if (this.state[k] !== partial[k]) {
        changed.add(k);
      }
    }
    if (changed.size === 0) return;
    this.state = { ...this.state, ...partial };
    this.listeners.forEach((fn) => fn(this.state, changed));
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}

function getInitialMode(): SimMode {
  if (typeof window === 'undefined') return 'tellurion';
  const m = new URLSearchParams(window.location.search).get('mode');
  if (m === 'tellurion' || m === 'solar' || m === 'comparison' || m === 'cosmos') {
    return m;
  }
  return 'tellurion';
}

function getInitialCosmosView(): CosmosSubView {
  if (typeof window === 'undefined') return 'wave';
  const c = new URLSearchParams(window.location.search).get('cosmos');
  if (c === 'wave' || c === 'helix' || c === 'hubble') return c;
  return 'wave';
}

export const store = new Store({
  jd: dateToJulianDate(new Date('2026-03-21T12:00:00Z')),
  isPlaying: true,
  simSpeed: 1.0,
  planetScale: 1.0,
  mode: getInitialMode(),
  cosmosView: getInitialCosmosView(),
  selectedBody: 'earth',
  cameraPreset: 'default',
  selectedCityId: CITIES[0].id,
  customPin: null,
  showLabels: true,
  showConstellations: true,
  showLightBeam: true,
  showClouds: true,
  showTropics: false,
  useRealSpin: false,
  useSound: false,
  activeDrawerTab: null,
  commandPaletteOpen: false,
  presentationMode: false,
  activeTourIndex: null,
  textureQuality: 'loading',
  introReady: false,
});
