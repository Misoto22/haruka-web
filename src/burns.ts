import type { Vector3Tuple } from 'three';

/** Where the engines of a probe are that turn its way, in the measure of its model; all of them blow along `way`. */
export interface Nozzles { at: Vector3Tuple[]; way: Vector3Tuple; long: number; wide: number; colour: string }
export const NOZZLES: Record<string, Nozzles> = {
  // The main engine, on the side that turns away from the dish.
  junoProbe: { at: [[0, -2.3, 0]], way: [0, -1, 0], long: 4.2, wide: 0.75, colour: '#ffc89a' },
  messenger: { at: [[0, 1.35, 0]], way: [0, 1, 0], long: 3, wide: 0.5, colour: '#ffc89a' },
  viking1: { at: [[0, 2.7, 0]], way: [0, 1, 0], long: 3.6, wide: 0.7, colour: '#ffc89a' },
  cassini: { at: [[0, -3.4, 0]], way: [0, -1, 0], long: 4, wide: 0.6, colour: '#ffc89a' },
  // The gas that its ion engine blows out is blue and hardly seen.
  dawn: { at: [[0, -1.1, 0]], way: [0, -1, 0], long: 6.5, wide: 0.42, colour: '#7fa8ff' },
  // Small thrusters, which push for hours.
  voyager2: { at: [[-0.62, -0.62, -0.62], [0.62, -0.62, -0.62], [-0.62, -0.62, 0.62], [0.62, -0.62, 0.62]], way: [0, -1, 0], long: 1.9, wide: 0.24, colour: '#bcd8ff' },
  newHorizons: { at: [[-0.75, -0.36, -0.5], [0.75, -0.36, -0.5], [-0.3, -0.36, 0.4], [0.3, -0.36, 0.4]], way: [0, -1, 0], long: 1.3, wide: 0.16, colour: '#bcd8ff' },
};
/** Stops that are a burn, shown from close by. */
export const BURNS: Record<string, string> = { junoProbe: 'engine', voyager2: 'turn', newHorizons: 'turn', messenger: 'orbit', viking1: 'mars', cassini: 'saturn', dawn: 'leaves' };
/** Burns during a fly-by: how long before and after the nearest point the engine runs, in minutes. */
export const BRAKES: Record<string, [planet: string, minutes: number]> = { junoProbe: ['jupiter', 17.5] };
