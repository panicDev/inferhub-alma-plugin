/** Minimal ambient declarations for the Node/Bun `process` global and `bun:test`; keeps zero runtime dependencies. */
declare const process: { env: Record<string, string | undefined> };

declare module "bun:test" {
  export function describe(name: string, fn: () => void): void;
  export function test(name: string, fn: () => void | Promise<void>): void;
  export function beforeEach(fn: () => void | Promise<void>): void;
  export interface Matchers {
    toBe(value: unknown): void;
    toEqual(value: unknown): void;
    toContain(value: string): void;
    toHaveLength(length: number): void;
    toBeUndefined(): void;
    toBeNull(): void;
    toBeGreaterThan(value: number): void;
    toThrow(message?: string): void;
    readonly not: Matchers;
    readonly rejects: { toThrow(message?: string): Promise<void> };
  }
  export function expect(value: unknown): Matchers;
}
