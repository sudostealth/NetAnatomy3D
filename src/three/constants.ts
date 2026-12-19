/**
 * Real-world hardware geometry scale:
 * 1 Three.js scene unit = 100 mm (0.1 meters).
 * Keeps 19" rack chassis (~4.826 units) and 1.25 mm LC ferrules (~0.0125 units)
 * comfortably inside optimal WebGL depth buffer precision.
 */
export const MM_TO_SCENE = 0.01;

export function mm(millimeters: number): number {
  return millimeters * MM_TO_SCENE;
}

export const HARDWARE_STANDARDS_MM = {
  RACK_1U_HEIGHT: 44.45,
  RACK_19_WIDTH: 482.6,
  RACK_19_HOLE_SPACING: 465.1,
  RJ45_WIDTH: 11.68,
  RJ45_HEIGHT: 13.2,
  SFP_CAGE_WIDTH: 13.7,
  SFP_CAGE_HEIGHT: 8.95,
  LC_DUPLEX_PITCH: 6.25,
  SC_HOUSING_WIDTH: 9.0,
  SC_HOUSING_HEIGHT: 7.5,
  SC_FERRULE_DIAMETER: 2.5,
  LC_FERRULE_DIAMETER: 1.25,
} as const;
