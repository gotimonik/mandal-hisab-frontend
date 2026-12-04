import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { waLink } from "@/lib/whatsapp";

/** WhatsApp's mark (drawn here; no image to load). */
export function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("size-4", className)} fill="currentColor">
      <path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.97L2 22l5.17-1.5A9.9 9.9 0 1 0 12.04 2Zm0 18.1a8.2 8.2 0 0 1-4.2-1.15l-.3-.18-3.07.9.92-3-.2-.31a8.2 8.2 0 1 1 6.85 3.74Zm4.5-6.14c-.25-.12-1.46-.72-1.69-.8-.23-.08-.39-.12-.55.12-.16.25-.63.8-.78.96-.14.16-.29.18-.53.06a6.7 6.7 0 0 1-3.32-2.9c-.25-.43.25-.4.71-1.33.08-.16.04-.3-.02-.42-.06-.12-.55-1.33-.76-1.82-.2-.48-.4-.41-.55-.42h-.47a.9.9 0 0 0-.65.3 2.74 2.74 0 0 0-.86 2.04 4.77 4.77 0 0 0 1 2.53 10.9 10.9 0 0 0 4.17 3.68c1.55.67 2.16.73 2.94.61.47-.07 1.46-.6 1.66-1.17.2-.58.2-1.07.15-1.17-.06-.1-.22-.16-.47-.28Z" />
    </svg>
  );
}

/**
 * Opens WhatsApp with `text` typed for `phone` (the admin taps Send). `iconOnly` for tight rows.
 * A plain link: it works the same in the browser and in the phone apps.
 */
export function WhatsAppButton({ phone, text, label, iconOnly = false, size = "sm", variant = "outline", className }: { phone?: string | null; text: string; label: string; iconOnly?: boolean; size?: "xs" | "sm" | "default" | "icon-sm" | "icon"; variant?: "outline" | "ghost" | "default"; className?: string }) {
  return (
    <a
      href={waLink(phone, text)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
      className={cn(buttonVariants({ variant, size: iconOnly ? "icon-sm" : size }), "text-emerald-700 dark:text-emerald-300", className)}
    >
      <WhatsAppIcon />
      {!iconOnly && label}
    </a>
  );
}
