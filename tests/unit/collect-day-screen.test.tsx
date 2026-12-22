import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { apiMutate } = vi.hoisted(() => ({ apiMutate: vi.fn() }));
const router = { refresh: vi.fn(), push: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/app/actions/api", () => ({ apiMutate, apiRead: vi.fn() }));

import { CollectDay, type DayRow } from "@/features/collect-day/collect-day";

const row = (haptaPaise: number): DayRow => ({ memberId: "m1", membershipNumber: "M0001", name: "Ramesh", phone: null, haptaPaise, interestPaise: 0, installmentPaise: 0, haptaEarlierPaise: 0, interestEarlierPaise: 0, installmentEarlierPaise: 0, totalPaise: haptaPaise });
const ui = (haptaPaise: number) => <CollectDay orgId="o1" mandalName="M" monthLabel="Dec" rows={[row(haptaPaise)]} summary={{ date: "", totalPaise: 0, count: 0, members: 0, byMethod: [] }} methods={["cash"]} />;
const pay = (amount: string) => {
  if (!screen.queryByLabelText("Amount received")) fireEvent.click(screen.getByRole("button", { name: /Ramesh/ }));
  fireEvent.change(screen.getByLabelText("Amount received"), { target: { value: amount } });
  fireEvent.click(screen.getByRole("button", { name: /^Paid/ }));
};
const sent = (n: number) => apiMutate.mock.calls[n][0].body;

describe("Collection day screen", () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("after a part payment shows what is really left once the page updates", async () => {
    apiMutate.mockResolvedValue({ ok: true, data: {} });
    const { rerender } = render(ui(100_000));
    pay("400");
    await waitFor(() => expect(screen.getByRole("button", { name: /Ramesh/ }).textContent).toContain("600"));
    rerender(ui(60_000));
    expect(screen.getByRole("button", { name: /Ramesh/ }).textContent).toContain("600");
  });

  it("asks when it looks already recorded, and confirms with the same key", async () => {
    apiMutate.mockResolvedValueOnce({ ok: false, code: "DUPLICATE_SUSPECTED", error: "Already recorded by Monik" }).mockResolvedValueOnce({ ok: true, data: {} });
    render(ui(100_000));
    pay("1000");
    expect((await screen.findByRole("alert")).textContent).toContain("Already recorded by Monik");
    fireEvent.click(screen.getByRole("button", { name: /second payment/ }));
    await waitFor(() => expect(apiMutate).toHaveBeenCalledTimes(2));
    expect(sent(1)).toMatchObject({ confirmDuplicate: true, idempotencyKey: sent(0).idempotencyKey });
  });

  it("no answer from the server: kept on the phone and sent again with the same key", async () => {
    apiMutate.mockResolvedValueOnce({ ok: false, code: "UNAVAILABLE", error: "unreachable" }).mockResolvedValue({ ok: true, data: {} });
    render(ui(100_000));
    pay("1000");
    fireEvent.click(await screen.findByRole("button", { name: /Send now/ }));
    await waitFor(() => expect(apiMutate).toHaveBeenCalledTimes(2));
    expect(sent(1).idempotencyKey).toBe(sent(0).idempotencyKey);
    await waitFor(() => expect(localStorage.getItem("mh-collect-queue:o1")).toBeNull());
  });
});
