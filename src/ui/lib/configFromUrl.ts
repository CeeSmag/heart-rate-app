// Config overrides for the debug page, e.g. `?debug=1&timing.measurementSec=10` (T7.13).
import { defaultConfig, type AppConfig } from '@core/config';

/** The camera and ROI settings are read elsewhere, so overriding them would have no effect. */
const FIXED = ['camera', 'roi'];

export interface ConfigOverrides {
  config: AppConfig;
  /** Overrides in effect, as `group.key=value`. */
  applied: string[];
  /** Parameters that look like overrides but are unknown or not a number. */
  ignored: string[];
}

export function configFromUrl(search: string): ConfigOverrides {
  const config = structuredClone(defaultConfig) as unknown as Record<
    string,
    Record<string, number>
  >;
  const applied: string[] = [];
  const ignored: string[] = [];
  for (const [path, text] of new URLSearchParams(search)) {
    const [group = '', key = '', ...rest] = path.split('.');
    if (!key) continue;
    const value = Number(text);
    const known = Object.hasOwn(config, group) && Object.hasOwn(config[group] ?? {}, key);
    const valid = known && !rest.length && !FIXED.includes(group) && text.trim() !== '';
    if (valid && Number.isFinite(value)) {
      config[group]![key] = value;
      applied.push(`${path}=${value}`);
    } else {
      ignored.push(`${path}=${text}`);
    }
  }
  return { config: config as unknown as AppConfig, applied, ignored };
}
