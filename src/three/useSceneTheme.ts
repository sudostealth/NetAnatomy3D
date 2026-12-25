import { useAppStore, type AppTheme } from '../store/useAppStore';

export interface SceneThemePalette {
  theme: AppTheme;
  isLight: boolean;
  /** Main canvas clear & fog color (cool mid-light studio tone keeps white ONUs crisp) */
  bg: string;
  /** Blueprint mode background & fog color */
  blueprintBg: string;
  /** Floor disc material color */
  floor: string;
  blueprintFloor: string;
  /** GridHelper primary/secondary line colors */
  gridMajor: string;
  gridMinor: string;
  blueprintGridMajor: string;
  blueprintGridMinor: string;
  /** ContactShadows tint & opacity */
  shadowColor: string;
  shadowOpacity: number;
  /** Calibrated ambient/hemisphere/key/rim intensities */
  ambientIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  keyIntensity: number;
  rimIntensity: number;
  rimColor: string;
}

export const SCENE_THEMES: Record<AppTheme, SceneThemePalette> = {
  dark: {
    theme: 'dark',
    isLight: false,
    bg: '#0a0e14',
    blueprintBg: '#071326',
    floor: '#0a0e14',
    blueprintFloor: '#061224',
    gridMajor: '#273548',
    gridMinor: '#17202c',
    blueprintGridMajor: '#1d4ed8',
    blueprintGridMinor: '#0d2649',
    shadowColor: '#020408',
    shadowOpacity: 0.55,
    ambientIntensity: 0.58,
    hemiSky: '#f1f5f9',
    hemiGround: '#1e293b',
    hemiIntensity: 0.88,
    keyIntensity: 1.55,
    rimIntensity: 0.65,
    rimColor: '#cbd5e1',
  },
  light: {
    theme: 'light',
    isLight: true,
    // Cool mid-light drafting-studio cyclorama: clearly daylight, yet dark enough
    // that white ONU housings (#f1f5f9) and antennas (#e2e8f0) retain crisp edges.
    bg: '#DCE2EB',
    blueprintBg: '#EAF1FB',
    floor: '#D4DCE7',
    blueprintFloor: '#E1EAF7',
    gridMajor: '#8A99AE',
    gridMinor: '#BCC7D6',
    blueprintGridMajor: '#2563EB',
    blueprintGridMinor: '#BFDBFE',
    shadowColor: '#334155',
    shadowOpacity: 0.34,
    ambientIntensity: 0.72,
    hemiSky: '#ffffff',
    hemiGround: '#94a3b8',
    hemiIntensity: 0.96,
    keyIntensity: 1.42,
    rimIntensity: 0.68,
    rimColor: '#f1f5f9',
  },
};

export function useSceneTheme(): SceneThemePalette {
  const theme = useAppStore((s) => s.theme);
  return SCENE_THEMES[theme];
}
