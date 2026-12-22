import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { replace, apiRead, apiMutate } = vi.hoisted(() => ({ replace: vi.fn(), apiRead: vi.fn(), apiMutate: vi.fn(async () => ({ ok: true, data: {} })) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh: vi.fn() }), useParams: () => ({ orgId: "o1" }) }));
vi.mock("@/app/actions/api", () => ({ apiRead, apiMutate }));

import { MemberMoreMenu } from "@/features/members/member-more-menu";

const open = async () => {
  render(<MemberMoreMenu orgId="o1" member={{ _id: "dup", name: "Kiran Shah" }} mandalName="M" accounts={[]} canLink canLeave canRemove />);
  fireEvent.click(screen.getByRole("button", { name: "More" }));
  fireEvent.click(await screen.findByRole("menuitem", { name: "Remove member" }));
};
const login = { name: "Kiran Shah", email: "k@example.com", role: "member", status: "active", isSelf: false };

describe("Remove member", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("keeps the less used actions in one menu, each only when allowed", async () => {
    render(<MemberMoreMenu orgId="o1" member={{ _id: "m", name: "Kiran" }} mandalName="M" accounts={[]} canLink={false} canLeave={false} canRemove={false} />);
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    expect((await screen.findAllByRole("menuitem")).map((x) => x.textContent?.trim())).toEqual(["Yearly statement"]);
  });

  it("gives the hisab link from the menu", async () => {
    apiMutate.mockResolvedValueOnce({ ok: true, data: { path: "/h/abc" } });
    render(<MemberMoreMenu orgId="o1" member={{ _id: "m", name: "Kiran" }} mandalName="M" accounts={[]} canLink canLeave canRemove />);
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Hisab link" }));
    expect(await screen.findByText(/\/h\/abc/)).toBeTruthy();
    expect(apiMutate).toHaveBeenCalledTimes(1);
  });

  it("suggests the original record and moves the login to it", async () => {
    apiRead.mockResolvedValue({ ok: true, data: { canRemove: true, blockers: [], money: [], login, moveTo: [{ _id: "orig", name: "Kiran Shah", membershipNumber: "M0002" }], suggestedId: "orig" } });
    await open();
    expect(((await screen.findByLabelText("Their correct member record")) as HTMLSelectElement).value).toBe("orig");
    fireEvent.submit(document.querySelector("form")!);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/org/o1/members"));
    expect(apiMutate).toHaveBeenCalledWith({ path: "/orgs/o1/members/dup/remove", body: { login: "move", moveToMemberId: "orig", reason: undefined } });
  });

  it("waits for a choice when no record clearly matches", async () => {
    apiRead.mockResolvedValue({ ok: true, data: { canRemove: true, blockers: [], money: [], login, moveTo: [], suggestedId: null } });
    await open();
    fireEvent.click(await screen.findByRole("radio", { name: "Turn off app access" }));
    fireEvent.submit(document.querySelector("form")!);
    await waitFor(() => expect(apiMutate).toHaveBeenCalledWith(expect.objectContaining({ body: { login: "deactivate", moveToMemberId: undefined, reason: undefined } })));
  });

  it("can't remove a member with money, and links to their entries", async () => {
    apiRead.mockResolvedValue({ ok: true, data: { canRemove: false, blockers: ["This member's record has upad, so it can't be removed."], money: ["upad"], login: null, moveTo: [], suggestedId: null } });
    await open();
    expect((await screen.findByRole("link", { name: "See their entries" })).getAttribute("href")).toBe("/org/o1/transactions?memberId=dup");
    expect(document.querySelector("form")).toBeNull();
  });
});
