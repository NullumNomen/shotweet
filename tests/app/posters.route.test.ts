/** @jest-environment node */
import { GET } from "@/app/posters/[filename]/route";

describe("poster route with asynchronous Next.js parameters", () => {
  it("rejects traversal after resolving parameters", async () => {
    const response = await GET(new Request("http://localhost/posters/test.png"), {
      params: Promise.resolve({ filename: "../private.png" }),
    });
    expect(response.status).toBe(400);
  });
  it("returns 404 for a missing poster", async () => {
    const response = await GET(new Request("http://localhost/posters/missing.png"), {
      params: Promise.resolve({ filename: "security-test-nonexistent-poster.png" }),
    });
    expect(response.status).toBe(404);
  });
});
