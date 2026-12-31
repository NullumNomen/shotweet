import { notFound } from "next/navigation";
import TweetPoster from "@/components/TweetPoster";
import { getRenderTweet } from "@/lib/renderer/cache";

export default async function RenderPosterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tweet = getRenderTweet(id);
  if (!tweet) notFound();
  return <TweetPoster data={tweet} />;
}
