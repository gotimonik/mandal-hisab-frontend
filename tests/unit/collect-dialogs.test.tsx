import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { apiMutate } = vi.hoisted(() => ({ apiMutate: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }), useParams: () => ({ orgId: "o1" }) }));
vi.mock("@/app/actions/api", () => ({ apiMutate, apiRead: vi.fn() }));

import { CollectDialog } from "@/features/monthly/collect-dialog";
import { LoanPaymentDialog } from "@/features/fund-loans/loan-payment-dialog";

const input = (id: string) => document.getElementById(id) as HTMLInputElement;

describe("collecting after something was collected on another screen", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("Monthly: opens with what is due now", () => {
    const ui = (n: number) => <CollectDialog installmentId="i1" memberName="Ramesh" period="Dec" outstandingPaise={n} />;
    const { rerender } = render(ui(50_000));
    rerender(ui(30_000));
    fireEvent.click(screen.getByRole("button", { name: /Collect from Ramesh/ }));
    expect(input("col-amt").value).toBe("300");
  });

  it("Upad: interest already paid isn't filled in again, and a repeat is asked", async () => {
    apiMutate.mockResolvedValueOnce({ ok: false, code: "DUPLICATE_SUSPECTED", error: "Already recorded" }).mockResolvedValueOnce({ ok: true, data: { settledClaimId: null } });
    const ui = (n: number) => <LoanPaymentDialog loanId="l1" number="U-1" memberName="Ramesh" interestDuePaise={n} outstandingPaise={1_000_000} />;
    const { rerender } = render(ui(100_000));
    rerender(ui(0));
    fireEvent.click(screen.getByRole("button", { name: /Ramesh/ }));
    expect(["", "0"]).toContain(input("lp-int").value);
    fireEvent.change(input("lp-int"), { target: { value: "1000" } });
    fireEvent.submit(input("lp-int").closest("form")!);
    const again = (await screen.findByRole("button", { name: /second payment/ })) as HTMLButtonElement;
    await waitFor(() => expect(again.disabled).toBe(false));
    fireEvent.click(again);
    await waitFor(() => expect(apiMutate).toHaveBeenCalledTimes(2));
    expect(apiMutate.mock.calls[1][0].body).toMatchObject({ confirmDuplicate: true, idempotencyKey: apiMutate.mock.calls[0][0].body.idempotencyKey });
  });
});
