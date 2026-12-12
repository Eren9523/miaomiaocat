/** Adapted from ScottieFox/caustic-volume lite/index.html, MIT, Copyright 2026 Scottie.
 * Uses a short, low-amplitude spectrum with SI gravity-capillary dispersion.
 * See vendor/caustic-volume/LICENSE for the complete license. */
export const HALF_WIDTH = 2;
export const HALF_DEPTH = 1.5;
export const WAVE_COUNT = 24;
export const WATER_DENSITY = 1000;
export const SURFACE_TENSION = 0.074;

export function waveFrequency(wavenumber: number) {
  return Math.sqrt(9.81 * wavenumber + SURFACE_TENSION / WATER_DENSITY * wavenumber ** 3);
}

export function createCausticWaves() {
  let seed = 5;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const waves = Array.from({ length: WAVE_COUNT }, (_, index) => {
    const wavelength = 0.30 * (1 / 3) ** (index / (WAVE_COUNT - 1));
    const wavenumber = 2 * Math.PI / wavelength;
    const direction = index * 2.39996 + (random() - 0.5) * 0.9;
    const band = Math.exp(-0.5 * (Math.log(wavelength / 0.175) / 0.48) ** 2);
    return {
      kx: wavenumber * Math.cos(direction), kz: wavenumber * Math.sin(direction),
      speed: waveFrequency(wavenumber), phase: random() * 6.283,
      amplitude: 1.3 * band / (wavenumber * wavenumber) * (0.8 + 0.4 * random()),
      f1: 0.05 + 0.12 * random(), f2: 0.09 + 0.16 * random(),
      p1: random() * 6.283, p2: random() * 6.283,
    };
  });
  const directions = new Float32Array(WAVE_COUNT * 4);
  const amplitudes = new Float32Array(WAVE_COUNT);
  waves.forEach((wave, index) => directions.set([wave.kx, wave.kz, wave.speed, wave.phase], index * 4));
  return {
    directions, amplitudes,
    update(time: number, breeze: number, turbulence: number) {
      const wind = Math.max(0, Math.min(1.8, breeze));
      const strength = 1.3 * wind / (wind + 0.3);
      const swing = 0.08 + 0.12 * Math.max(0, Math.min(1, turbulence));
      waves.forEach((wave, index) => {
        amplitudes[index] = wave.amplitude * (1 + swing *
          (0.6 * Math.sin(wave.f1 * time + wave.p1) + 0.4 * Math.sin(wave.f2 * time + wave.p2))) *
          strength;
      });
    },
    sample(positionX: number, positionZ: number, time: number) {
      let height = 0, slopeX = 0, slopeZ = 0, curvatureXX = 0, curvatureXZ = 0, curvatureZZ = 0;
      for (let index = 0; index < WAVE_COUNT; index++) {
        const offset = index * 4;
        const waveX = directions[offset], waveZ = directions[offset + 1];
        const phase = waveX * positionX + waveZ * positionZ - directions[offset + 2] * time + directions[offset + 3];
        const displacement = amplitudes[index] * Math.sin(phase);
        const derivative = amplitudes[index] * Math.cos(phase);
        height += displacement; slopeX += derivative * waveX; slopeZ += derivative * waveZ;
        curvatureXX -= displacement * waveX * waveX;
        curvatureXZ -= displacement * waveX * waveZ;
        curvatureZZ -= displacement * waveZ * waveZ;
      }
      return { height, slopeX, slopeZ, curvatureXX, curvatureXZ, curvatureZZ };
    },
  };
}
