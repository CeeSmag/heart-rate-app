// Small preferences kept on this device. Storage can be blocked (private mode), which only means
// that a preference is forgotten.
const GUIDE_SEEN = 'guideSeen';

export function wasGuideSeen(): boolean {
  try {
    return localStorage.getItem(GUIDE_SEEN) === '1';
  } catch {
    return false;
  }
}

export function setGuideSeen(): void {
  try {
    localStorage.setItem(GUIDE_SEEN, '1');
  } catch {
    // see above
  }
}
