export interface Span {
  offset: number;
  length: number;
}

export function contains(outer: Span, inner: Span): boolean {
  return (
    outer.offset <= inner.offset &&
    inner.offset + inner.length <= outer.offset + outer.length
  );
}

export function overlaps(a: Span, b: Span): boolean {
  return a.offset < b.offset + b.length && b.offset < a.offset + a.length;
}
