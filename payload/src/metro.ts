// Metro module finder and patch helpers.
// Pattern follows the public Revenge/Bunny approach: Discord exposes
// window.modules (id -> {factory}) and window.__r (require). We wrap
// factories so every module's exports are seen as they load, keep a
// registry, and let hooks find modules by exported prop names or
// subscribe to modules that load later. Fail-open everywhere: a finder
// that cannot prove a match returns undefined, never a guess.

type Exports = Record<string, any>;
type Subscriber = (exports: Exports, id: number) => void;

const registry = new Map<number, Exports>();
const subscribers = new Set<Subscriber>();
let installed = false;

export function _registerModule(id: number, exports: Exports): void {
  if (!exports || (typeof exports !== "object" && typeof exports !== "function")) return;
  if (registry.get(id) === exports) return;
  registry.set(id, exports);
  for (const fn of [...subscribers]) {
    try { fn(exports, id); } catch { /* one bad hook must not break boot */ }
  }
}

export function onModule(fn: Subscriber): () => void {
  subscribers.add(fn);
  // Replay already-loaded modules so late hooks still see them.
  for (const [id, exports] of registry) {
    try { fn(exports, id); } catch { /* fail-open */ }
  }
  return () => subscribers.delete(fn);
}

function hasProps(exports: Exports, props: string[]): boolean {
  return props.every((p) => p in exports || (exports.default && p in exports.default));
}

export function findByProps(...props: string[]): Exports | undefined {
  for (const exports of registry.values()) {
    try { if (hasProps(exports, props)) return exports; } catch { /* skip */ }
  }
  return undefined;
}

export function findAllByProps(...props: string[]): Exports[] {
  const out: Exports[] = [];
  for (const exports of registry.values()) {
    try { if (hasProps(exports, props)) out.push(exports); } catch { /* skip */ }
  }
  return out;
}

export function findByName(name: string): Exports | undefined {
  for (const exports of registry.values()) {
    try {
      const cand = exports.default ?? exports;
      if (cand && (cand.name === name || cand.displayName === name)) return exports;
    } catch { /* skip */ }
  }
  return undefined;
}

// Patch helpers. Each returns an unpatch function. Original is always
// callable; errors in our callback fall back to original behavior.
export function patchBefore(obj: any, key: string, fn: (args: any[]) => any[] | void): () => void {
  const orig = obj[key];
  if (typeof orig !== "function") return () => {};
  obj[key] = function (this: any, ...args: any[]) {
    let next = args;
    try { const changed = fn(args); if (Array.isArray(changed)) next = changed; } catch { next = args; }
    if (new.target) return Reflect.construct(orig, next, new.target);
    return orig.apply(this, next);
  };
  return () => { obj[key] = orig; };
}

export function patchAfter(obj: any, key: string, fn: (args: any[], result: any) => any): () => void {
  const orig = obj[key];
  if (typeof orig !== "function") return () => {};
  obj[key] = function (this: any, ...args: any[]) {
    if (new.target) return Reflect.construct(orig, args, new.target);
    const result = orig.apply(this, args);
    try { return fn(args, result) ?? result; } catch { return result; }
  };
  return () => { obj[key] = orig; };
}

export function patchInstead(obj: any, key: string, fn: (args: any[], orig: Function) => any): () => void {
  const orig = obj[key];
  if (typeof orig !== "function") return () => {};
  obj[key] = function (this: any, ...args: any[]) {
    if (new.target) return Reflect.construct(orig, args, new.target);
    // A throwing request must never be dispatched twice.
    let called = false;
    try {
      return fn(args, (...next: any[]) => {
        called = true;
        return orig.apply(this, next);
      });
    } catch (error) {
      if (called) throw error;
      return orig.apply(this, args);
    }
  };
  return () => { obj[key] = orig; };
}

// Observe completion without requiring lazy modules or delaying startup.
function observe(factory: Function, id: number) {
  return function (this: unknown, ...args: any[]) {
    const result = factory.apply(this, args);
    try { _registerModule(id, args[4]?.exports); } catch { /* opaque export */ }
    return result;
  };
}

function wrapDefine(define: Function) {
  return function (this: unknown, ...args: any[]) {
    if (typeof args[0] === "function" && typeof args[1] === "number") {
      args[0] = observe(args[0], args[1]);
    }
    return define.apply(this, args);
  };
}

export function initMetro(g: any = globalThis): boolean {
  if (installed) return true;
  try {
    const modules = g.modules;
    if (modules && typeof modules === "object") {
      const entries = modules instanceof Map ? modules.entries() : Object.entries(modules);
      for (const [key, mod] of entries) {
        try {
          const id = Number(key);
          if (!Number.isInteger(id)) continue;
          if (mod.isInitialized) _registerModule(id, mod.publicModule?.exports ?? mod.exports);
          else if (typeof mod.factory === "function") mod.factory = observe(mod.factory, id);
          else continue;
          installed = true;
        } catch { /* frozen record */ }
      }
    }
    // Before the Metro prelude, intercept only its first assignment. Restore
    // an ordinary global immediately, including for unexpected values.
    if (!("__d" in g)) {
      Object.defineProperty(g, "__d", {
        configurable: true,
        set(value) {
          Object.defineProperty(g, "__d", {
            configurable: true, enumerable: true, writable: true,
            value: typeof value === "function" ? wrapDefine(value) : value,
          });
        },
      });
      installed = true;
    } else if (typeof g.__d === "function") {
      g.__d = wrapDefine(g.__d);
      installed = true;
    }
  } catch { /* unsupported runtime */ }
  return installed;
}

export function _registrySize(): number { return registry.size; }
export function _resetForTests(): void {
  registry.clear(); subscribers.clear(); installed = false;
}
