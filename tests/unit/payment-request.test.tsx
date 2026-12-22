import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { apiMutate, apiRead } = vi.hoisted(() => ({ apiMutate: vi.fn(), apiRead: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }), useParams: () => ({ orgId: "o1" }) }));
vi.mock("@/app/actions/api", () => ({ apiMutate, apiRead }));

import { PaymentRequestDialog } from "@/features/my/payment-request";

const opts = (duePaise: number) => ({
  ok: true,
  data: {
    schemes: [{ _id: "s1", name: "Monthly hapta", frequency: "monthly", duePaise, months: duePaise ? 1 : 0, remainingPaise: 600_000, nextPaise: 50_000, nextLabel: "Jan 2027", lastPaid: duePaise ? null : { amountPaise: 50_000, date: "2026-12-20T00:00:00.000Z" } }],
    hapta: { duePaise, months: 0, pendingPaise: 0 },
    upads: [],
    methods: ["cash"],
    upi: null,
  },
});
const open = () => {
  render(<PaymentRequestDialog methods={["cash"]} />);
  fireEvent.click(screen.getByRole("button", { name: /I have paid/ }));
};

describe("I have paid", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    apiMutate.mockResolvedValue({ ok: true, data: {} });
  });

  it("says this month is already paid, and sends only when it is in advance", async () => {
    apiRead.mockResolvedValue(opts(0));
    open();
    expect(await screen.findByText("This month's hapta is already paid")).toBeTruthy();
    expect(document.getElementById("pr-amount")).toBeNull();
    expect(screen.queryByRole("button", { name: /Submit/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "I paid in advance" }));
    expect((document.getElementById("pr-amount") as HTMLInputElement).value).toBe("500");
    fireEvent.click(screen.getByRole("button", { name: /Submit as advance/ }));
    await waitFor(() => expect(apiMutate).toHaveBeenCalledTimes(1));
    expect(apiMutate.mock.calls[0][0].body).toMatchObject({ purpose: "hapta", amount: "500", advance: true });
  });

  it("sends a hapta that is due as before", async () => {
    apiRead.mockResolvedValue(opts(50_000));
    open();
    fireEvent.click(await screen.findByRole("button", { name: /Submit for verification/ }));
    await waitFor(() => expect(apiMutate).toHaveBeenCalledTimes(1));
    expect(apiMutate.mock.calls[0][0].body.advance).toBeUndefined();
    expect(screen.queryByText("This month's hapta is already paid")).toBeNull();
  });
});
