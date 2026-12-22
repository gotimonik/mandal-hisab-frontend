import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { apiMutate } = vi.hoisted(() => ({ apiMutate: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }), useParams: () => ({ orgId: "o1" }) }));
vi.mock("@/app/actions/api", () => ({ apiMutate, apiRead: vi.fn() }));

import { ActionButton } from "@/components/app/action-button";
import { FormDialog } from "@/components/app/form-dialog";
import { MoreMenu } from "@/components/app/more-menu";
import { EraseButton } from "@/features/transactions/erase";

const pick = async (name: string) => {
  fireEvent.click(screen.getByRole("button", { name: "More" }));
  fireEvent.click(await screen.findByRole("menuitem", { name }));
};

describe("More menu", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    apiMutate.mockResolvedValue({ ok: true, data: { ok: true, erased: [{ id: "t1", number: "T1" }], failed: [] } });
  });

  const menu = () =>
    render(
      <MoreMenu
        items={[
          { key: "delete", label: "Delete", destructive: true, action: <EraseButton transactionId="t1" title="Delete this upad?" /> },
          false,
          { key: "edit", label: "Edit", action: <FormDialog trigger="Edit" title="Edit upad"><FormDialog trigger="Inner" title="Inside">deep</FormDialog></FormDialog> },
          { key: "cancel", label: "Cancel upad", destructive: true, action: <ActionButton path="/x/cancel" confirm={{ title: "Cancel it?", confirmLabel: "Yes, cancel" }}>Cancel upad</ActionButton> },
          { key: "hide", label: "Hide", action: <ActionButton path="/x/hide" method="PATCH">Hide</ActionButton> },
        ]}
      />,
    );

  it("shows one button, with what deletes or ends something last", async () => {
    menu();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    expect((await screen.findAllByRole("menuitem")).map((x) => x.textContent?.trim())).toEqual(["Edit", "Hide", "Delete", "Cancel upad"]);
  });

  it("opens a dialog, whose own buttons work as usual", async () => {
    menu();
    await pick("Edit");
    expect(await screen.findByText("Edit upad")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Inner" }));
    expect(await screen.findByText("deep")).toBeTruthy();
  });

  it("asks before a destructive action, and runs it once", async () => {
    menu();
    await pick("Cancel upad");
    expect(await screen.findByText("Cancel it?")).toBeTruthy();
    expect(apiMutate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Yes, cancel" }));
    await waitFor(() => expect(apiMutate).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByText("Cancel it?")).toBeNull());
  });

  it("deletes from the menu", async () => {
    menu();
    await pick("Delete");
    expect(await screen.findByText("Delete this upad?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(apiMutate).toHaveBeenCalledWith(expect.objectContaining({ body: expect.objectContaining({ ids: ["t1"] }) })));
  });

  it("an action with nothing to ask runs once each time it is picked", async () => {
    menu();
    await pick("Hide");
    await waitFor(() => expect(apiMutate).toHaveBeenCalledTimes(1));
    await pick("Hide");
    await waitFor(() => expect(apiMutate).toHaveBeenCalledTimes(2));
  });
});
