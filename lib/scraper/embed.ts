import type { Browser, Response as PageResponse } from "playwright";
import type { TweetData } from "@/lib/scraper/types";
import { upgradeAvatarUrl, upgradeMediaUrl } from "@/lib/twitter/media";

const EMBED_URL = "https://platform.twitter.com/embed/Tweet.html";
const RESULT_URL = "https://cdn.syndication.twimg.com/tweet-result";
const TIMEOUT_MS = 20_000;
const SKIPPED_RESOURCES = new Set(["image", "media", "font", "stylesheet"]);

type EmbedLink = { url: string; display_url?: string; expanded_url?: string };

export type EmbedTweet = {
  __typename?: string;
  id_str: string;
  text: string;
  created_at: string;
  display_text_range?: [number, number];
  favorite_count?: number;
  conversation_count?: number;
  reply_count?: number;
  retweet_count?: number;
  entities?: { urls?: EmbedLink[]; media?: EmbedLink[] };
  user: {
    name: string;
    screen_name: string;
    profile_image_url_https: string;
    is_blue_verified?: boolean;
    verified?: boolean;
  };
  mediaDetails?: {
    type: "photo" | "video" | "animated_gif";
    media_url_https: string;
    ext_alt_text?: string;
  }[];
  note_tweet?: unknown;
  quoted_tweet?: EmbedTweet;
  tombstone?: { text?: { text?: string } };
};

/** X answered, and the tweet cannot be shown. Another scraping route would not help. */
export class TweetUnavailableError extends Error {}

function readText(tweet: EmbedTweet): string {
  // The range counts code points, not UTF-16 units. It leaves out trailing media links.
  const [start, end] = tweet.display_text_range ?? [0, Infinity];
  let text = Array.from(tweet.text).slice(start, end).join("");

  for (const link of tweet.entities?.media ?? []) text = text.replaceAll(link.url, "");
  for (const link of tweet.entities?.urls ?? []) {
    const isQuoteLink =
      tweet.quoted_tweet && link.expanded_url?.includes(`/status/${tweet.quoted_tweet.id_str}`);
    text = text.replaceAll(link.url, () => (isQuoteLink ? "" : (link.display_url ?? link.url)));
  }

  text = text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();
  // The embed only carries the first part of a long post.
  return tweet.note_tweet && !text.endsWith("…") ? `${text}…` : text;
}

export function parseEmbedTweet(tweet: EmbedTweet): TweetData {
  const { user } = tweet;
  return {
    id: tweet.id_str,
    url: `https://x.com/${user.screen_name}/status/${tweet.id_str}`,
    author: {
      name: user.name,
      handle: user.screen_name,
      avatar: upgradeAvatarUrl(user.profile_image_url_https),
      verified: Boolean(user.is_blue_verified || user.verified),
    },
    body: { text: readText(tweet), entities: [] },
    media: (tweet.mediaDetails ?? []).map((item) => ({
      type: "image",
      src: upgradeMediaUrl(item.media_url_https),
      alt: item.ext_alt_text,
      ...(item.type === "photo" ? {} : { isVideo: true }),
    })),
    stats: {
      replies: tweet.conversation_count ?? tweet.reply_count ?? 0,
      retweets: tweet.retweet_count,
      likes: tweet.favorite_count ?? 0,
    },
    createdAt: tweet.created_at,
    ...(tweet.quoted_tweet?.user ? { quoted: parseEmbedTweet(tweet.quoted_tweet) } : {}),
  };
}

function isTweetResult(response: PageResponse): boolean {
  return response.url().startsWith(`${RESULT_URL}?`) && response.request().method() === "GET";
}

/**
 * X answers 403 to logged-out requests from datacenter IPs. The official embed page still works
 * there. Its data endpoint needs parameters computed by the embed script, so load the page and
 * read the response that it receives.
 */
export async function scrapeEmbedTweet(browser: Browser, tweetId: string): Promise<TweetData> {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.route("**/*", (route) =>
      SKIPPED_RESOURCES.has(route.request().resourceType()) ? route.abort() : route.continue()
    );
    const [response] = await Promise.all([
      page.waitForResponse(isTweetResult, { timeout: TIMEOUT_MS }),
      page.goto(`${EMBED_URL}?id=${encodeURIComponent(tweetId)}&lang=en`, {
        waitUntil: "commit",
        timeout: TIMEOUT_MS,
      }),
    ]);
    if (response.status() === 404) {
      throw new TweetUnavailableError("Tweet not found. It may be private or deleted.");
    }
    if (!response.ok()) throw new Error(`X embed returned HTTP ${response.status()}`);

    const tweet = (await response.json()) as EmbedTweet;
    if (tweet.tombstone || tweet.__typename === "TweetTombstone") {
      throw new TweetUnavailableError(
        `Tweet is unavailable: ${tweet.tombstone?.text?.text ?? "no reason given"}`
      );
    }
    if (!tweet.user) throw new Error("X embed returned unexpected data");
    return parseEmbedTweet(tweet);
  } finally {
    await context.close();
  }
}
