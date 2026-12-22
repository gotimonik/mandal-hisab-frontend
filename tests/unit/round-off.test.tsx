import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { apiMutate } = vi.hoisted(() => ({ apiMutate: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }), useParams: () => ({ orgId: "o1" }) }));
vi.mock("@/app/actions/api", () => ({ apiMutate, apiRead: vi.fn() }));

import { CollectDay } from "@/features/collect-day/collect-day";
import { LoanPaymentDialog } from "@/features/fund-loans/loan-payment-dialog";
import { roundOff } from "@/lib/round-off";

const body = () => apiMutate.mock.calls[0][0].body;
const openLoan = () => {
  render(<LoanPaymentDialog loanId="l1" number="U-1" memberName="Ramesh" interestDuePaise={105_280} outstandingPaise={10_528_000} />);
  fireEvent.click(screen.getByRole("button", { name: /Ramesh/ }));
  return document.getElementById("lp-int") as HTMLInputElement;
};

describe("rounding off interest", () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllMocks();
    apiMutate.mockResolvedValue({ ok: true, data: { settledClaimId: null } });
  });

  it("rounds down to ₹10", () => {
    expect(roundOff(105_280)).toEqual({ collectPaise: 105_000, waivePaise: 280 });
    expect(roundOff(105_000)).toBeNull();
    expect(roundOff(280)).toBeNull();
  });

  it("ticked: collects ₹1,050 and waives ₹2.80", async () => {
    const input = openLoan();
    expect(input.value).toBe("1052.80");
    fireEvent.click(screen.getByRole("checkbox"));
    expect(input.value).toBe("1050");
    fireEvent.submit(input.closest("form")!);
    await waitFor(() => expect(apiMutate).toHaveBeenCalled());
    expect(body()).toMatchObject({ interestAmount: "1050", waive: "2.80" });
  });

  it("1050 typed without the tick, or changed after it, waives nothing", async () => {
    const input = openLoan();
    fireEvent.change(input, { target: { value: "1050" } });
    expect(screen.getByRole("checkbox").getAttribute("aria-checked")).toBe("false");
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.change(input, { target: { value: "1000" } });
    fireEvent.submit(input.closest("form")!);
    await waitFor(() => expect(apiMutate).toHaveBeenCalled());
    expect(body().waive).toBeUndefined();
  });

  it("Collection day: hapta in full, interest rounded, nothing left owing", async () => {
    const r = { memberId: "m1", membershipNumber: "M1", name: "Ramesh", phone: null, haptaPaise: 50_000, interestPaise: 105_280, interestDuePaise: 105_280, installmentPaise: 0, haptaEarlierPaise: 0, interestEarlierPaise: 0, installmentEarlierPaise: 0, totalPaise: 155_280 };
    render(<CollectDay orgId="o1" mandalName="M" monthLabel="Dec" rows={[r]} summary={{ date: "", totalPaise: 0, count: 0, members: 0, byMethod: [] }} methods={["cash"]} />);
    fireEvent.click(screen.getByRole("button", { name: /Ramesh/ }));
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /^Paid/ }));
    await waitFor(() => expect(apiMutate).toHaveBeenCalled());
    expect(body()).toMatchObject({ hapta: "500", interest: "1050", interestWaive: "2.80" });
    await waitFor(() => expect(screen.getByRole("button", { name: /To collect \(0\)/ })).toBeTruthy());
  });
});
