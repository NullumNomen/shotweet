import { withRenderSlot } from "@/lib/api/limiter";

it("never runs more than the limit and keeps going after a failure", async () => {
  let active = 0;
  let peak = 0;
  const task = (fail: boolean) => async () => {
    peak = Math.max(peak, ++active);
    await new Promise((resolve) => setTimeout(resolve, 5));
    active -= 1;
    if (fail) throw new Error("failed");
  };
  const results = await Promise.allSettled([true, false, true, false, false].map((f) => withRenderSlot(task(f))));
  expect(peak).toBe(2);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
});
