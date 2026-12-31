import type { Browser } from "playwright";
import { withBrowser } from "@/lib/playwright/pool";
import { extractTweetData } from "@/lib/scraper/extractTweetData";
import { scrapeEmbedTweet, TweetUnavailableError } from "@/lib/scraper/embed";
import { extractTweetId, normalizeTweetUrl } from "@/lib/twitter/url";

export async function scrapeTweet(inputUrl: string) {
  const url = normalizeTweetUrl(inputUrl);
  const tweetId = extractTweetId(url);
  return withBrowser(async (browser) => {
    try {
      return await scrapeEmbedTweet(browser, tweetId);
    } catch (error) {
      if (error instanceof TweetUnavailableError) throw error;
      console.warn("X embed failed, trying the tweet page:", error);
      return scrapeTweetPage(browser, url);
    }
  });
}

async function scrapeTweetPage(browser: Browser, url: string) {
  const context = await browser.newContext();

  try {
    const page = await context.newPage();
    await page.route("**/*", (route) => {
      const requestUrl = route.request().url();
      if (requestUrl.includes("video.twimg.com") || requestUrl.includes("/notifications")) {
        return route.abort();
      }
      return route.continue();
    });

    const response = await page.goto(url, { waitUntil: "domcontentloaded" });
    if (response && response.status() >= 400) {
      throw new Error(`X returned HTTP ${response.status()}`);
    }
    // New logged-out X uses article[data-tweet-id] + schema.org; legacy still uses data-testid.
    await page.waitForSelector('article[data-tweet-id], [data-testid="tweet"]', { timeout: 15000 });
    const html = await page.content();

    return extractTweetData(html, url);
  } finally {
    await context.close();
  }
}
