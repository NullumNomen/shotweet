import fs from "node:fs";
import path from "node:path";

jest.mock("@/lib/playwright/pool", () => ({
  withBrowser: jest.fn(),
}));

jest.mock("@/lib/scraper/embed", () => ({
  ...jest.requireActual("@/lib/scraper/embed"),
  scrapeEmbedTweet: jest.fn(),
}));

import { scrapeEmbedTweet, TweetUnavailableError } from "@/lib/scraper/embed";
import { scrapeTweet } from "@/lib/scraper/twitter";
import { withBrowser } from "@/lib/playwright/pool";

const mockedWithBrowser = jest.mocked(withBrowser);
const mockedEmbed = jest.mocked(scrapeEmbedTweet);

describe("scrapeTweet", () => {
  let fixtureHtml: string;

  beforeAll(() => {
    fixtureHtml = fs.readFileSync(
      path.join(process.cwd(), "tests", "fixtures", "twitter", "plain.html"),
      "utf8"
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    mockedEmbed.mockRejectedValue(new Error("embed down"));

    const close = jest.fn().mockResolvedValue(undefined);
    const content = jest.fn().mockResolvedValue(fixtureHtml);
    const waitForSelector = jest.fn().mockResolvedValue(null);
    const goto = jest.fn().mockResolvedValue(undefined);

    const route = jest.fn((_pattern: string, handler: (r: {
      request: () => { url: () => string };
      continue: jest.Mock;
      abort: jest.Mock;
    }) => void) => {
      handler({
        request: () => ({
          url: () => "https://example.com/some-resource",
        }),
        continue: jest.fn(),
        abort: jest.fn(),
      });
    });

    const newPage = jest.fn().mockResolvedValue({
      route,
      goto,
      waitForSelector,
      content,
    });

    const newContext = jest.fn().mockResolvedValue({
      newPage,
      close,
    });

    mockedWithBrowser.mockImplementation(async (callback) => callback({ newContext } as never));
  });

  it("uses the embed data without opening the tweet page", async () => {
    const tweet = { id: "1913240824012345678" } as never;
    mockedEmbed.mockResolvedValue(tweet);
    await expect(scrapeTweet("https://x.com/sama/status/1913240824012345678?s=20")).resolves.toBe(tweet);
    expect(mockedEmbed).toHaveBeenCalledWith(expect.anything(), "1913240824012345678");
  });

  it("does not fall back when the tweet is unavailable", async () => {
    mockedEmbed.mockRejectedValue(new TweetUnavailableError("gone"));
    await expect(scrapeTweet("https://x.com/sama/status/1913240824012345678")).rejects.toThrow("gone");
  });

  it("fails fast when the tweet page is refused", async () => {
    const waitForSelector = jest.fn();
    const newPage = jest.fn().mockResolvedValue({
      route: jest.fn(),
      goto: jest.fn().mockResolvedValue({ status: () => 403 }),
      waitForSelector,
    });
    const close = jest.fn().mockResolvedValue(undefined);
    mockedWithBrowser.mockImplementation(async (callback) =>
      callback({ newContext: jest.fn().mockResolvedValue({ newPage, close }) } as never)
    );
    await expect(scrapeTweet("https://x.com/sama/status/1913240824012345678")).rejects.toThrow("HTTP 403");
    expect(waitForSelector).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
  });

  it("falls back to the tweet page, normalizes the input url and returns TweetData", async () => {
    await expect(scrapeTweet("https://twitter.com/sama/status/1913240824012345678")).resolves.toMatchObject({
      id: "1913240824012345678",
      author: { handle: "sama" },
    });
  });

  it("waits for legacy or new-layout tweet containers", async () => {
    const waitForSelector = jest.fn().mockResolvedValue(null);
    const content = jest.fn().mockResolvedValue(fixtureHtml);
    const close = jest.fn().mockResolvedValue(undefined);
    const newPage = jest.fn().mockResolvedValue({
      route: jest.fn(),
      goto: jest.fn().mockResolvedValue(undefined),
      waitForSelector,
      content,
    });
    mockedWithBrowser.mockImplementation(async (callback) =>
      callback({ newContext: jest.fn().mockResolvedValue({ newPage, close }) } as never)
    );

    await scrapeTweet("https://x.com/sama/status/1913240824012345678");

    expect(waitForSelector).toHaveBeenCalledWith(
      'article[data-tweet-id], [data-testid="tweet"]',
      expect.objectContaining({ timeout: 15000 })
    );
  });
});
