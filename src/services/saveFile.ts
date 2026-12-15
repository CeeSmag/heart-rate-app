// Hands a text file to the user (T8.5).

/** iPhones show their share sheet, because apps on the home screen cannot download files there. */
export async function saveFile(name: string, text: string, type = 'text/csv'): Promise<void> {
  const file = new File([text], name, { type });
  const isIos = /iPhone|iPad/.test(navigator.userAgent);
  if (isIos && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] }).catch(() => {}); // closed without choosing anything
    return;
  }
  const url = URL.createObjectURL(file);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** File name with the current time, valid on every system. */
export function datedName(prefix: string, extension: string): string {
  return `${prefix}-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.${extension}`;
}
