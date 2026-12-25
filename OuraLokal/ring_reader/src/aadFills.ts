
export function linearInterpolate(a: number[]): number[] {
  const N = a.length;
  const valid: number[] = [];
  for (let i = 0; i < N; i++) if (!Number.isNaN(a[i])) valid.push(i);
  if (valid.length < 2 || valid.length === N) return a.slice();
  const out = a.slice();
  for (let k = 0; k < valid.length - 1; k++) {
    const li = valid[k], ri = valid[k + 1];
    const lv = a[li], rv = a[ri];
    const slope = (rv - lv) / (ri - li);
    for (let i = li + 1; i < ri; i++) if (Number.isNaN(out[i])) out[i] = lv + slope * (i - li);
  }
  return out;
}

export function forwardFill(a: number[]): number[] {
  const out = a.slice(); let last = NaN;
  for (let i = 0; i < out.length; i++) {
    if (!Number.isNaN(out[i])) last = out[i];
    else if (!Number.isNaN(last)) out[i] = last;
  }
  return out;
}

export function backwardFill(a: number[]): number[] {
  const out = a.slice(); let next = NaN;
  for (let i = out.length - 1; i >= 0; i--) {
    if (!Number.isNaN(out[i])) next = out[i];
    else if (!Number.isNaN(next)) out[i] = next;
  }
  return out;
}
