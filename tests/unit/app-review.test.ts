import { beforeEach, describe, expect, it, vi } from "vitest";
import { noted, reviewLink, shouldAsk, type ReviewState } from "@/lib/app-review";

const DAY = 86_400_000;
const T0 = Date.UTC(2027, 0, 1, 6);
/** `perDay` good moments on each of `days` days, from T0 */
const use = (days: number, perDay: number, from: ReviewState | null = null, start = T0) => {
  let s = from;
  for (let d = 0; d < days; d++) for (let i = 0; i < perDay; i++) s = noted(s, "hapta_collected", start + d * DAY + i * 1000);
  return s;
};

describe("when the app asks for a rating", () => {
  it("only after a week, on several days, with enough done", () => {
    expect(shouldAsk(null, T0)).toBe(false);
    expect(shouldAsk(use(1, 50), T0 + DAY)).toBe(false); // a busy first day
    expect(shouldAsk(use(1, 50), T0 + 30 * DAY)).toBe(false); // used on one day only
    expect(shouldAsk(use(8, 1), T0 + 8 * DAY)).toBe(false); // too little done
    expect(shouldAsk(use(5, 3), T0 + 5 * DAY)).toBe(false); // not a week yet
    expect(shouldAsk(use(8, 2), T0 + 8 * DAY)).toBe(true);
  });
  it("not again for four months, and not the day after something failed", () => {
    const s = { ...use(8, 2)!, askedAt: T0 + 8 * DAY };
    expect(shouldAsk(s, T0 + 100 * DAY)).toBe(false);
    expect(shouldAsk(s, T0 + 134 * DAY)).toBe(true);
    const failed = noted(use(8, 2), "action_failed", T0 + 8 * DAY)!;
    expect(shouldAsk(failed, T0 + 8 * DAY + 1000)).toBe(false);
    expect(shouldAsk(failed, T0 + 9 * DAY + 1000)).toBe(true);
  });
  it("other events don't count", () => {
    const s = use(2, 1);
    expect(noted(s, "page_view", T0)).toBe(s);
    expect(noted(null, "payment_rejected", T0)).toBeNull();
    expect(noted(null, "action_failed", T0)).toBeNull();
  });
  it("the link opens the right store", () => {
    expect(reviewLink("ios")).toMatch(/^https:\/\/apps\.apple\.com\/.*\?action=write-review$/);
    expect(reviewLink("android")).toContain("play.google.com");
  });
});

const native = vi.hoisted(() => ({ on: true, plugin: true, ask: vi.fn(() => Promise.resolve()) }));
vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => native.on, isPluginAvailable: () => native.plugin, getPlatform: () => "android" },
  registerPlugin: () => ({ ask: native.ask }),
}));

describe("asking", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(T0 + 8 * DAY);
    window.localStorage.clear();
    window.localStorage.setItem("mh:review", JSON.stringify(use(8, 2)));
    document.body.innerHTML = "";
    native.on = native.plugin = true;
    native.ask.mockClear();
  });
  const good = async () => {
    const { noteForReview } = await import("@/lib/app-review");
    noteForReview("payment_recorded");
    vi.advanceTimersByTime(3000);
  };
  it("once, a moment after something went well", async () => {
    await good();
    await good();
    expect(native.ask).toHaveBeenCalledTimes(1);
  });
  it("waits for the next time when a sheet is open", async () => {
    document.body.innerHTML = '<div role="dialog"></div>';
    await good();
    expect(native.ask).not.toHaveBeenCalled();
    document.body.innerHTML = "";
    await good();
    expect(native.ask).toHaveBeenCalledTimes(1);
  });
  it("never on the website, nor in app versions without it", async () => {
    native.on = false;
    await good();
    native.on = true;
    native.plugin = false;
    await good();
    expect(native.ask).not.toHaveBeenCalled();
  });
});
