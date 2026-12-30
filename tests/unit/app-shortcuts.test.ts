import { describe, expect, it } from "vitest";
import { shortcutPath, shortcutsFor } from "@/lib/app-shortcuts";
import { appLinkTarget } from "@/lib/native";
import { translator } from "@/i18n/core";
import { en } from "@/i18n/dict/en";

const t = translator(en);
const open = (path: string) => shortcutPath(appLinkTarget(`https://mandalhisab.com${path}`)!);

describe("shortcuts on the app's icon", () => {
  it("fit the person, four at most", () => {
    expect(shortcutsFor(t, { id: "o1", collects: true }).map((s) => s.id)).toEqual(["collect", "upad", "spend", "shot"]);
    expect(shortcutsFor(t, { id: "o1", collects: false }).map((s) => s.id)).toEqual(["paid", "upad", "spend", "shot"]);
    expect(shortcutsFor(t, null).map((s) => s.id)).toEqual(["spend", "shot"]);
  });
  it("open their page, without the mark that tells them from links", () => {
    expect(shortcutsFor(t, { id: "o1", collects: false }).map((s) => open(s.path))).toEqual(["/org/o1/my?pay=1", "/org/o1/my/upad", "/personal?add=expense", "/personal/shared"]);
    expect(open("/org/o1/collect")).toBeNull();
  });
});
