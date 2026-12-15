/** Local date and time, with the year only if it is not the current one. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString([], {
    ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
