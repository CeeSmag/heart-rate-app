import { describe, expect, it } from 'vitest';
import { defaultConfig } from '@core/config';
import { configFromUrl } from '@ui/lib/configFromUrl';

describe('configFromUrl (T7.13)', () => {
  it('is the default config without overrides', () => {
    expect(configFromUrl('?debug=1')).toEqual({ config: defaultConfig, applied: [], ignored: [] });
  });

  it('applies overrides without touching the defaults', () => {
    const { config, applied } = configFromUrl(
      '?debug=1&timing.measurementSec=10&bandpass.lowHz=0.8',
    );
    expect(config.timing).toEqual({ ...defaultConfig.timing, measurementSec: 10 });
    expect(config.bandpass.lowHz).toBe(0.8);
    expect(applied).toEqual(['timing.measurementSec=10', 'bandpass.lowHz=0.8']);
    expect(defaultConfig.timing.measurementSec).toBe(20);
  });

  it.each([
    'timing.nope=1',
    'nope.x=1',
    '__proto__.x=1',
    'timing.hopSec=fast',
    'timing.hopSec=',
    'camera.width=640',
    'timing.hopSec.x=1',
  ])('ignores %s', (override) => {
    const { config, ignored } = configFromUrl(`?${override}`);
    expect(config).toEqual(defaultConfig);
    expect(ignored).toEqual([override]);
  });
});
