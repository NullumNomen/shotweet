import type { TweetData } from "@/lib/scraper/types";

// Next.js bundles API routes and pages separately, so the map has to live on globalThis.
const shared = globalThis as typeof globalThis & { __shotweetRenders?: Map<string, TweetData> };
const cache = (shared.__shotweetRenders ??= new Map<string, TweetData>());

export function setRenderTweet(id: string, data: TweetData) {
  cache.set(id, data);
}

export function getRenderTweet(id: string) {
  return cache.get(id);
}

export function deleteRenderTweet(id: string) {
  cache.delete(id);
}
