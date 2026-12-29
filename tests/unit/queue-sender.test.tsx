import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";

const { apiMutate, nav } = vi.hoisted(() => ({ apiMutate: vi.fn(), nav: { path: "/org/o1" } }));
const router = { refresh: vi.fn(), push: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, useParams: () => ({ orgId: "o1" }), usePathname: () => nav.path }));
vi.mock("@/app/actions/api", () => ({ apiMutate, apiRead: vi.fn() }));

import { QueueSender } from "@/features/collect-day/queue-sender";
import { readQueue, writeQueue } from "@/features/collect-day/queue";

const entry = (over = {}) => ({ key: "k1", memberId: "m1", name: "Ramesh", amountPaise: 100, method: "cash", body: { idempotencyKey: "k1" }, at: "", ...over });

describe("payments left on the phone", () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllMocks();
    nav.path = "/org/o1";
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => void vi.useRealTimers());

  it("are sent from any screen, once the time to undo is over", async () => {
    apiMutate.mockResolvedValue({ ok: true, data: {} });
    writeQueue("o1", [entry({ holdUntil: Date.now() + 3000 })]);
    render(<QueueSender />);
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(apiMutate).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(2500));
    expect(apiMutate).toHaveBeenCalledTimes(1);
    expect(readQueue("o1")).toEqual([]);
  });

  it("stay on the phone when the server can't be reached, and are kept with the reason when refused", async () => {
    apiMutate.mockResolvedValueOnce({ ok: false, code: "UNAVAILABLE", error: "x" }).mockResolvedValueOnce({ ok: false, code: "BAD_REQUEST", error: "Month is closed" });
    writeQueue("o1", [entry()]);
    render(<QueueSender />);
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(readQueue("o1")[0].error).toBeUndefined();
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(readQueue("o1")[0].error).toBe("Month is closed");
    // refused is never sent again by itself
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(apiMutate).toHaveBeenCalledTimes(2);
  });

  it("leaves them to Collection day while that is open", async () => {
    nav.path = "/org/o1/collect";
    writeQueue("o1", [entry()]);
    render(<QueueSender />);
    await act(() => vi.advanceTimersByTimeAsync(31_000));
    expect(apiMutate).not.toHaveBeenCalled();
  });
});
