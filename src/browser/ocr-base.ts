let base: string | undefined;

// Where the host serves the OCR files. Unset: the location the build was made for.
export function setOcrBase(next: string | undefined): void {
  base = next;
}

export function getOcrBase(): string | undefined {
  return base;
}
