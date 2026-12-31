import { parseEmbedTweet, type EmbedTweet } from "@/lib/scraper/embed";

const user = {
  name: "Name",
  screen_name: "name",
  profile_image_url_https: "https://pbs.twimg.com/profile_images/1/a_normal.jpg",
  is_blue_verified: true,
};
const base: EmbedTweet = { id_str: "10", text: "hello", created_at: "2026-12-30T14:25:00.000Z", user };

describe("parseEmbedTweet", () => {
  it("maps author and counts, and leaves out counts that the embed lacks", () => {
    const tweet = parseEmbedTweet({ ...base, favorite_count: 5, conversation_count: 3 });
    expect(tweet).toMatchObject({
      id: "10",
      url: "https://x.com/name/status/10",
      author: { handle: "name", avatar: "https://pbs.twimg.com/profile_images/1/a_400x400.jpg", verified: true },
      stats: { replies: 3, likes: 5 },
    });
    expect(tweet.stats.retweets).toBeUndefined();
    expect(tweet.stats.views).toBeUndefined();
  });

  it("counts the text range in code points, expands links and decodes entities", () => {
    const tweet = parseEmbedTweet({
      ...base,
      text: "😀 A &amp; B https://t.co/a https://t.co/m",
      display_text_range: [0, 26],
      entities: {
        urls: [{ url: "https://t.co/a", display_url: "example.com/$&" }],
        media: [{ url: "https://t.co/m" }],
      },
    });
    expect(tweet.body.text).toBe("😀 A & B example.com/$&");
  });

  it("marks video previews and long posts", () => {
    const tweet = parseEmbedTweet({
      ...base,
      note_tweet: { id: "x" },
      mediaDetails: [
        { type: "photo", media_url_https: "https://pbs.twimg.com/media/a.jpg" },
        { type: "animated_gif", media_url_https: "https://pbs.twimg.com/tweet_video_thumb/b.jpg" },
      ],
    });
    expect(tweet.body.text).toBe("hello…");
    expect(tweet.media.map((item) => Boolean(item.isVideo))).toEqual([false, true]);
  });

  it("nests the quoted tweet and drops the link to it", () => {
    const tweet = parseEmbedTweet({
      ...base,
      text: "look https://t.co/q",
      entities: { urls: [{ url: "https://t.co/q", expanded_url: "https://x.com/b/status/9" }] },
      quoted_tweet: { ...base, id_str: "9", text: "quoted" },
    });
    expect(tweet.body.text).toBe("look");
    expect(tweet.quoted?.body.text).toBe("quoted");
  });
});
