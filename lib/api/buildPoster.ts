import { randomUUID } from "node:crypto";
import { withRenderSlot } from "@/lib/api/limiter";
import { cleanupExpiredPosters } from "@/lib/posters/cleanup";
import { getPosterPublicUrl } from "@/lib/posters/storage";
import { deleteRenderTweet, setRenderTweet } from "@/lib/renderer/cache";
import { renderPosterImage } from "@/lib/renderer/screenshot";
import { scrapeTweet } from "@/lib/scraper/twitter";
import type { TweetData } from "@/lib/scraper/types";

export type PosterPost = {
  author: { name: string; handle: string };
  text: string;
  createdAt: string;
  quoted?: PosterPost;
};

export type PosterAsset = {
  id: string;
  sourceUrl: string;
  downloadUrl: string;
  contentType: "image/png";
  filename: string;
  width: number;
  height: number;
  provider: "twitter";
  /**
   * `image` mirrors the MultiMediaSaver `/api/media` contract so existing
   * iOS Shortcuts can branch on `type === "image"`. The asset is still a
   * generated poster PNG.
   */
  type: "image";
  /** The tweet has a video or GIF; the poster only shows its preview frame. */
  hasVideo: boolean;
  /** The words on the poster, for clients that cannot read the image. */
  post: PosterPost;
};

function toPost(tweet: TweetData): PosterPost {
  return {
    author: { name: tweet.author.name, handle: tweet.author.handle },
    text: tweet.body.text,
    createdAt: tweet.createdAt,
    ...(tweet.quoted ? { quoted: toPost(tweet.quoted) } : {}),
  };
}

/**
 * Scrape `url`, render the poster, and return the asset payload shared by
 * `/api/poster` and the MultiMediaSaver-compatible `/api/media`.
 */
export async function buildPosterAsset(url: string): Promise<PosterAsset> {
  return withRenderSlot(() => build(url));
}

async function build(url: string): Promise<PosterAsset> {
  cleanupExpiredPosters().catch((error) => console.error("Poster cleanup failed:", error));

  const tweet = await scrapeTweet(url);
  const renderId = randomUUID();
  setRenderTweet(renderId, tweet);
  const { filename, width, height } = await renderPosterImage(renderId).finally(() =>
    deleteRenderTweet(renderId)
  );
  return {
    id: renderId,
    sourceUrl: tweet.url,
    downloadUrl: getPosterPublicUrl(filename),
    contentType: "image/png",
    filename,
    width,
    height,
    provider: "twitter",
    type: "image",
    hasVideo: tweet.media.some((item) => item.isVideo),
    post: toPost(tweet),
  };
}
