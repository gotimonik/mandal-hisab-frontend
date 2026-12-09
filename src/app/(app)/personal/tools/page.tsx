import { ToolsPage } from "@/features/personal/tools";

export const metadata = { title: "Personal Hisab · Tools" };

/** Calculators only — nothing is saved, so no book is needed and it works offline. */
export default function PersonalToolsPage() {
  return <ToolsPage />;
}
