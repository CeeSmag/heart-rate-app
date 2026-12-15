// Small preferences kept on this device. Storage can be blocked (private mode), which only means
// that a preference is forgotten.
type Preference = 'guideSeen' | 'language';

export function readPreference(name: Preference): string | null {
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
}

export function savePreference(name: Preference, value: string): void {
  try {
    localStorage.setItem(name, value);
  } catch {
    // see above
  }
}
