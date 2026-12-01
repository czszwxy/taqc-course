/**
 * localStorage / sessionStorage for the sandboxed page. A page with an opaque origin has no real storage (reading
 * `localStorage` throws a SecurityError), so the runtime puts this in-memory version in its place. Same methods
 * as the Web Storage API: values are always strings, missing keys give null.
 */
export class MemoryStorage {
  readonly #items: Map<string, string>;
  readonly #onChange: (items: Record<string, string>) => void;

  constructor(initial: Record<string, string>, onChange: (items: Record<string, string>) => void = () => undefined) {
    this.#items = new Map(Object.entries(initial));
    this.#onChange = onChange;
  }

  get length(): number {
    return this.#items.size;
  }

  key(index: number): string | null {
    return [...this.#items.keys()][index] ?? null;
  }

  getItem(key: string): string | null {
    return this.#items.get(String(key)) ?? null;
  }

  setItem(key: string, value: unknown): void {
    this.#items.set(String(key), String(value));
    this.#changed();
  }

  removeItem(key: string): void {
    this.#items.delete(String(key));
    this.#changed();
  }

  clear(): void {
    this.#items.clear();
    this.#changed();
  }

  /** Everything stored, as a plain object (for the checks and for keeping the preview's storage between reloads). */
  snapshot(): Record<string, string> {
    return Object.fromEntries(this.#items);
  }

  #changed(): void {
    this.#onChange(this.snapshot());
  }
}

/**
 * The storage with keys as properties too, like the real one: `localStorage.theme = 'dark'`, `localStorage['cart']`,
 * `delete localStorage.theme`, `Object.keys(localStorage)`. Methods and `length` win over keys of the same name.
 */
export function withNamedProperties(storage: MemoryStorage): MemoryStorage {
  const isMember = (key: string | symbol): boolean => typeof key === 'symbol' || key in storage;
  return new Proxy(storage, {
    get: (target, key) => {
      if (!isMember(key)) return target.getItem(String(key)) ?? undefined;
      const value: unknown = Reflect.get(target, key, target);
      // Methods read private fields, so they must run on the storage itself, not on the proxy.
      return typeof value === 'function' ? value.bind(target) : value;
    },
    set: (target, key, value) => {
      if (isMember(key)) return Reflect.set(target, key, value, target);
      target.setItem(String(key), value);
      return true;
    },
    deleteProperty: (target, key) => {
      if (!isMember(key)) target.removeItem(String(key));
      return true;
    },
    has: (target, key) => isMember(key) || target.getItem(String(key)) !== null,
    ownKeys: (target) => Object.keys(target.snapshot()),
    getOwnPropertyDescriptor: (target, key) => {
      const value = typeof key === 'string' ? target.getItem(key) : null;
      return value === null ? undefined : { value, writable: true, enumerable: true, configurable: true };
    },
  });
}
