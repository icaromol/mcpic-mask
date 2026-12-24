// The only globals the engine takes from its host. Browsers and Node both have them; declaring
// them here keeps the DOM and Node types out of the core's type check.
interface AbortSignal {
  readonly aborted: boolean;
  readonly reason: unknown;
  throwIfAborted(): void;
  addEventListener(
    type: "abort",
    listener: () => void,
    options?: { once?: boolean },
  ): void;
  removeEventListener(type: "abort", listener: () => void): void;
}

declare function setTimeout(callback: () => void, ms?: number): number;
declare function clearTimeout(id: number | undefined): void;

declare class URL {
  constructor(url: string, base?: string);
  readonly hostname: string;
}
