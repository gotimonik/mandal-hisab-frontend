import { cn } from "@/lib/utils";
import logo from "./logo.webp";

/**
 * The MandalHisab logo as an app icon: an open khata with ₹ on one page and a gold pen writing on the other.
 * Imported (not from /public) so it's kept with the app's code and also shows without internet.
 * Masters and the app icons are in mobile/assets.
 */
export function LogoMark({ className }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- tiny, already sized; the image optimizer's address isn't kept for offline
  return <img src={logo.src} width={168} height={168} alt="" className={cn("shrink-0", className)} />;
}
