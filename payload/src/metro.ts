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
  obj[key] = function (...args: any[]) {
    let next = args;
    try { next = fn(args) ?? args; } catch { next = args; }
    return orig.apply(this, next);
  };
  return () => { obj[key] = orig; };
}

export function patchAfter(obj: any, key: string, fn: (args: any[], result: any) => any): () => void {
  const orig = obj[key];
  if (typeof orig !== "function") return () => {};
  obj[key] = function (...args: any[]) {
    const result = orig.apply(this, args);
    try { return fn(args, result) ?? result; } catch { return result; }
  };
  return () => { obj[key] = orig; };
}

export function patchInstead(obj: any, key: string, fn: (args: any[], orig: Function) => any): () => void {
  const orig = obj[key];
  if (typeof orig !== "function") return () => {};
  obj[key] = function (...args: any[]) {
    try { return fn(args, orig.bind(this)); }
    catch { return orig.apply(this, args); }
  };
  return () => { obj[key] = orig; };
}

// Hook Metro itself. Safe to call when window.modules is absent (tests,
// or a Discord build that changed shape): returns false, boot continues.
export function initMetro(g: any = globalThis): boolean {
  if (installed) return true;
  const modules = g?.modules;
  if (!modules || typeof modules !== "object") return false;
  try {
    for (const key of Object.keys(modules)) {
      const id = Number(key);
      const mod = modules[key];
      if (!mod || typeof mod.factory !== "function" || mod.__barecordWrapped) continue;
      const origFactory = mod.factory;
      mod.__barecordWrapped = true;
      mod.factory = function (...args: any[]) {
        const result = origFactory.apply(this, args);
        try {
          // Metro factory args: (global, require, importDefault, importAll,
          // moduleObject, exports). Shape verified in Revenge internals.
          const moduleObject = args[4];
          if (moduleObject?.exports) _registerModule(id, moduleObject.exports);
        } catch { /* fail-open */ }
        return result;
      };
    }
    installed = true;
    return true;
  } catch {
    return false;
  }
}

export function _registrySize(): number { return registry.size; }
export function _resetForTests(): void {
  registry.clear(); subscribers.clear(); installed = false;
}
