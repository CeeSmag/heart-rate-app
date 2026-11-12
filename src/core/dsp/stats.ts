// small helper so the test setup has something real to check, more in T3.12
export function mean(x: ArrayLike<number>): number {
  if (x.length === 0) return NaN;
  let sum = 0;
  for (let i = 0; i < x.length; i++) sum += x[i] ?? 0;
  return sum / x.length;
}
