import type { TweetData } from "@/lib/scraper/types";

type MediaItem = TweetData["media"][number];

export function MediaImg({ alt, src, isVideo }: Pick<MediaItem, "alt" | "src" | "isVideo">) {
  const image = (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={alt ?? ""} className="h-auto w-full object-cover" src={src} />
  );
  if (!isVideo) return image;

  return (
    <div className="relative">
      {image}
      <svg
        aria-label="video"
        className="absolute left-1/2 top-1/2 h-28 w-28 -translate-x-1/2 -translate-y-1/2"
        role="img"
        viewBox="0 0 96 96"
      >
        <circle cx="48" cy="48" fill="rgba(0,0,0,0.6)" r="46" stroke="white" strokeWidth="4" />
        <path d="M39 30v36l30-18z" fill="white" />
      </svg>
    </div>
  );
}

/**
 * Render every image as a full-width vertical stack with each image's natural
 * aspect ratio preserved. Chosen over X's mosaic grids because the poster is a
 * tall mobile-friendly canvas where a single column reads more naturally than
 * 2x2 thumbnails and avoids cropping faces.
 *
 * `-mx-10` cancels the parent poster's `px-10` so images bleed edge-to-edge.
 * The previous `border` + `rounded-2xl` made sense when the wrapper sat inside
 * the inset content column; once flush with the canvas, both look like a stray
 * stroke at the very edge, so they are dropped here. The `gap-1` between
 * stacked images keeps a thin visual divider via the dark canvas peeking
 * through.
 */
export default function TweetMedia({ media }: { media: TweetData["media"] }) {
  const images = media.filter(
    (m): m is Extract<MediaItem, { type: "image" }> => m.type === "image",
  );
  if (images.length === 0) return null;

  return (
    <div className="-mx-10 mt-3 flex flex-col gap-1 overflow-hidden">
      {images.map((m, i) => (
        <MediaImg key={i} alt={m.alt} isVideo={m.isVideo} src={m.src} />
      ))}
    </div>
  );
}
