"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ImagePlus, Loader2, NotebookPen, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/app/field";
import { apiMutate, uploadMeetingPhoto } from "@/app/actions/api";
import { useT } from "@/i18n/client";
import type { Meeting } from "./format";

/** Phone photos are large: draw them at most 1600 px wide as a JPEG before sending (usually well under 1 MB). */
async function shrink(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.82));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

/** Write what happened at the meeting, what was decided (one per line), and add photos. */
export function MinutesDialog({ orgId, m, big = false }: { orgId: string; m: Meeting; /** a full button instead of a small one */ big?: boolean }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [minutes, setMinutes] = useState(m.minutes ?? "");
  const [decisions, setDecisions] = useState((m.decisions ?? []).join("\n"));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [uploading, setUploading] = useState(false);

  const save = () =>
    start(async () => {
      setError(null);
      const r = await apiMutate({
        path: `/orgs/${orgId}/meetings/${m._id}/minutes`,
        method: "PATCH",
        body: { minutes: minutes.trim() || undefined, decisions: decisions.split("\n").map((d) => d.trim()).filter(Boolean) },
      });
      if (!r.ok) return setError(r.error);
      toast.success(t("meetings.minutesSaved"));
      setOpen(false);
      router.refresh();
    });

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    setError(null);
    for (const f of Array.from(files)) {
      const fd = new FormData();
      fd.set("file", await shrink(f));
      const r = await uploadMeetingPhoto(orgId, m._id, fd);
      if (!r.ok) {
        setError(r.error);
        break;
      }
    }
    setUploading(false);
    router.refresh();
  };

  const removePhoto = (url: string) =>
    start(async () => {
      const r = await apiMutate({ path: `/orgs/${orgId}/meetings/${m._id}/photos?url=${encodeURIComponent(url)}`, method: "DELETE" });
      if (!r.ok) return setError(r.error);
      router.refresh();
    });

  return (
    <>
      <Button size={big ? "lg" : "xs"} variant={big ? "outline" : "ghost"} onClick={() => setOpen(true)}>
        <NotebookPen /> {m.minutes || m.decisions?.length ? t("meetings.editMinutes") : t("meetings.addMinutes")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("meetings.minutesTitle")}</DialogTitle>
            <DialogDescription>{t("meetings.minutesDesc")}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <Field label={t("meetings.whatHappened")} htmlFor="mm-minutes">
              <Textarea id="mm-minutes" rows={4} maxLength={4000} value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder={t("meetings.whatHappenedPh")} />
            </Field>
            <Field label={t("meetings.decisions")} htmlFor="mm-decisions" hint={t("meetings.decisionsHint")}>
              <Textarea id="mm-decisions" rows={4} value={decisions} onChange={(e) => setDecisions(e.target.value)} placeholder={t("meetings.decisionsPh")} />
            </Field>
            <div>
              <p className="mb-1.5 text-sm font-medium">{t("meetings.photos")}</p>
              <div className="flex flex-wrap gap-2">
                {(m.photos ?? []).map((p) => (
                  <div key={p.url} className="relative size-20 overflow-hidden rounded-lg ring-1 ring-foreground/10">
                    {/* eslint-disable-next-line @next/next/no-img-element -- a stored photo, shown small */}
                    <img src={p.url} alt={t("meetings.photo")} className="size-full object-cover" />
                    <button type="button" aria-label={t("meetings.removePhoto")} onClick={() => removePhoto(p.url)} className="absolute top-1 right-1 rounded-full bg-black/60 p-1 text-white">
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))}
                <label className="flex size-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-primary/30 text-xs text-muted-foreground hover:bg-muted">
                  {uploading ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
                  {t("meetings.addPhoto")}
                  <input type="file" accept="image/*" multiple className="sr-only" disabled={uploading} onChange={(e) => addPhotos(e.target.files)} />
                </label>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{t("meetings.photosHint")}</p>
            </div>
            <FormError message={error} />
            <Button size="lg" disabled={pending} onClick={save}>
              {pending && <Loader2 className="animate-spin" />} {t("meetings.saveMinutes")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
