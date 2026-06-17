const STARTUP_MARK_PREFIX = "actrl:start:";
const STARTUP_MEASURE_PREFIX = "actrl:startup:";
const STARTUP_TIMING_STORAGE_KEY = "actrl:startup-timing";

function startupTimingEnabled() {
  const viteEnv = (import.meta as ImportMeta & { env?: { DEV?: boolean } }).env;
  if (viteEnv?.DEV) {
    return true;
  }

  if (typeof window === "undefined") {
    return false;
  }

  return window.localStorage.getItem(STARTUP_TIMING_STORAGE_KEY) === "1";
}

function markName(label: string) {
  return `${STARTUP_MARK_PREFIX}${label}`;
}

export function markStartup(label: string) {
  if (!startupTimingEnabled() || typeof performance === "undefined") {
    return;
  }

  performance.mark(markName(label));
}

export function measureStartup(label: string, startLabel: string, endLabel: string) {
  if (!startupTimingEnabled() || typeof performance === "undefined") {
    return;
  }

  const start = markName(startLabel);
  const end = markName(endLabel);
  if (!performance.getEntriesByName(start).length || !performance.getEntriesByName(end).length) {
    return;
  }

  performance.measure(`${STARTUP_MEASURE_PREFIX}${label}`, start, end);
}

export function reportStartupTimings() {
  if (!startupTimingEnabled() || typeof performance === "undefined") {
    return;
  }

  const entries = performance
    .getEntriesByType("measure")
    .filter((entry) => entry.name.startsWith(STARTUP_MEASURE_PREFIX))
    .map((entry) => ({
      step: entry.name.slice(STARTUP_MEASURE_PREFIX.length),
      ms: Number(entry.duration.toFixed(1)),
    }));

  if (entries.length) {
    console.table(entries);
  }
}
