const DEFAULT_MAX = 2;

// Next.js bundles each route separately, so shared state has to live on globalThis.
const shared = globalThis as typeof globalThis & {
  __shotweetSlots?: { active: number; waiting: (() => void)[] };
};
const slots = (shared.__shotweetSlots ??= { active: 0, waiting: [] });

export function resolveMaxRenders(raw = process.env.MAX_CONCURRENT_RENDERS): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MAX;
}

/** Runs `task` once fewer than `MAX_CONCURRENT_RENDERS` others are running. */
export async function withRenderSlot<T>(task: () => Promise<T>): Promise<T> {
  if (slots.active >= resolveMaxRenders()) {
    // The finishing task hands its slot over, so `active` stays unchanged.
    await new Promise<void>((resolve) => slots.waiting.push(resolve));
  } else {
    slots.active += 1;
  }
  try {
    return await task();
  } finally {
    const next = slots.waiting.shift();
    if (next) next();
    else slots.active -= 1;
  }
}
