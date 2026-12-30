import { redirect } from "next/navigation";
import { ApiError, apiCall } from "@/lib/server/api";
import { FamilyJoin, type FamilyPreview } from "@/features/personal/family-join";

export const metadata = { title: "Family book" };

/** The link someone sends from their family book (features/personal/family.tsx). */
export default async function FamilyInvitePage({ searchParams }: PageProps<"/invite/family">) {
  const sp = await searchParams;
  const code = typeof sp.code === "string" && /^[A-Za-z0-9_-]{22}$/.test(sp.code) ? sp.code : "";
  let preview: FamilyPreview | null = null;
  let signedOut = false;
  let failed: string | null = null;
  if (code) {
    try {
      preview = await apiCall<FamilyPreview>(`/me/personal/family/${code}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) signedOut = true;
      // 400: the link has ended (said in the person's language); anything else as it is
      else if (!(e instanceof ApiError) || e.status !== 400) failed = e instanceof ApiError ? e.message : "Could not open this invitation.";
    }
  }
  if (signedOut) redirect(`/login?expired=1&next=${encodeURIComponent(`/invite/family?code=${code}`)}`);
  return <FamilyJoin code={code} preview={preview} failed={failed} />;
}
