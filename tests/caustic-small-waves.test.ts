import { describe, expect, it } from "vitest";
import { createCausticWaves, waveFrequency, WAVE_COUNT } from "../src/engine/pond3d/causticVolume/CausticWaves";

describe("small surface ripples with bottom caustics", () => {
  it("uses SI gravity-capillary dispersion rather than surface tension without density", () => {
    const wavenumber = 2 * Math.PI / 0.12;
    expect(waveFrequency(wavenumber)).toBeCloseTo(Math.sqrt(9.81 * wavenumber + 0.000074 * wavenumber ** 3), 10);
    expect(waveFrequency(wavenumber)).toBeLessThan(24);
    const waves = createCausticWaves();
    for (let index = 0; index < WAVE_COUNT; index++) {
      const offset = index * 4;
      const magnitude = Math.hypot(waves.directions[offset], waves.directions[offset + 1]);
      const wavelength = 2 * Math.PI / magnitude;
      expect(wavelength).toBeGreaterThanOrEqual(0.0999);
      expect(wavelength).toBeLessThanOrEqual(0.3001);
      expect(waves.directions[offset + 2]).toBeCloseTo(waveFrequency(magnitude), 4);
    }
  });

  it("keeps millimetre RMS height and mild slopes while retaining focusing curvature", () => {
    const waves = createCausticWaves();
    for (const time of [0, 3, 17, 60, 180, 600]) {
      for (const breeze of [0.5, 1, 1.8]) {
        waves.update(time, breeze, 0.35);
        let heightVariance = 0, slopeVariance = 0, curvatureVariance = 0;
        for (let index = 0; index < WAVE_COUNT; index++) {
          const amplitude = waves.amplitudes[index];
          const magnitude = Math.hypot(waves.directions[index * 4], waves.directions[index * 4 + 1]);
          heightVariance += amplitude ** 2 / 2;
          slopeVariance += amplitude ** 2 * magnitude ** 2 / 2;
          curvatureVariance += amplitude ** 2 * magnitude ** 4 / 2;
        }
        expect(Math.sqrt(heightVariance)).toBeLessThan(0.005);
        expect(Math.sqrt(slopeVariance)).toBeLessThan(0.14);
        expect(Math.sqrt(curvatureVariance)).toBeGreaterThan(2.5);
      }
    }
  });

  it("derives optical normals and curvature from the actual height field", () => {
    const waves = createCausticWaves(), time = 17, epsilon = 0.00001;
    waves.update(time, 1, 0.35);
    for (const position of [[0, 0], [0.32, -0.64], [-0.89, 0.47]]) {
      const [positionX, positionZ] = position;
      const centre = waves.sample(positionX, positionZ, time);
      const left = waves.sample(positionX - epsilon, positionZ, time);
      const right = waves.sample(positionX + epsilon, positionZ, time);
      const back = waves.sample(positionX, positionZ - epsilon, time);
      const front = waves.sample(positionX, positionZ + epsilon, time);
      expect(centre.slopeX).toBeCloseTo((right.height - left.height) / (2 * epsilon), 6);
      expect(centre.slopeZ).toBeCloseTo((front.height - back.height) / (2 * epsilon), 6);
      expect(centre.curvatureXX).toBeCloseTo((right.slopeX - left.slopeX) / (2 * epsilon), 5);
      expect(centre.curvatureXZ).toBeCloseTo((front.slopeX - back.slopeX) / (2 * epsilon), 5);
      expect(centre.curvatureZZ).toBeCloseTo((front.slopeZ - back.slopeZ) / (2 * epsilon), 5);
    }
  });

  it("focuses refracted sunlight at the bed without requiring large displacements", () => {
    const waves = createCausticWaves(), time = 17, depth = 0.62, epsilon = 0.0001;
    waves.update(time, 1, 0.35);
    const landing = (positionX: number, positionZ: number) => {
      const surface = waves.sample(positionX, positionZ, time);
      const normalLength = Math.hypot(surface.slopeX, 1, surface.slopeZ);
      const normalX = -surface.slopeX / normalLength, normalY = 1 / normalLength, normalZ = -surface.slopeZ / normalLength;
      const incidentX = Math.cos(64 * Math.PI / 180), incidentY = -Math.sin(64 * Math.PI / 180);
      const ratio = 1 / 1.333, cosine = normalX * incidentX + normalY * incidentY;
      const normalFactor = ratio * cosine + Math.sqrt(1 - ratio * ratio * (1 - cosine * cosine));
      const rayX = ratio * incidentX - normalFactor * normalX;
      const rayY = ratio * incidentY - normalFactor * normalY;
      const rayZ = -normalFactor * normalZ;
      const distance = -(depth + surface.height) / rayY;
      return [positionX + rayX * distance, positionZ + rayZ * distance];
    };
    let focused = 0, spread = 0, peakHeight = 0, samples = 0;
    for (let positionX = -0.6; positionX <= 0.6; positionX += 0.017) {
      for (let positionZ = -0.6; positionZ <= 0.6; positionZ += 0.019) {
        const left = landing(positionX - epsilon, positionZ), right = landing(positionX + epsilon, positionZ);
        const back = landing(positionX, positionZ - epsilon), front = landing(positionX, positionZ + epsilon);
        const determinant = ((right[0] - left[0]) * (front[1] - back[1]) - (right[1] - left[1]) * (front[0] - back[0])) / (4 * epsilon * epsilon);
        if (Math.abs(determinant) < 0.25) focused++;
        if (Math.abs(determinant) > 1.5) spread++;
        peakHeight = Math.max(peakHeight, Math.abs(waves.sample(positionX, positionZ, time).height));
        samples++;
      }
    }
    expect(focused / samples).toBeGreaterThan(0.01);
    expect(spread / samples).toBeGreaterThan(0.1);
    expect(peakHeight).toBeLessThan(0.018);
  });
});
