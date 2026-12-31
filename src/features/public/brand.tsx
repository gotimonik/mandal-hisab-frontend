import Link from "next/link";
import { LogoMark } from "@/components/app/logo-mark";
import { cn } from "@/lib/utils";

export function BrandMark({ className, light = false }: { className?: string; light?: boolean }) {
  return (
    <Link href="/" className={cn("flex items-center gap-2 font-extrabold tracking-tight", className)}>
      <LogoMark className={cn("size-9 rounded-[24%] shadow-sm", light ? "ring-1 ring-white/25" : "shadow-primary/30")} />
      <span className="text-lg">MandalHisab</span>
    </Link>
  );
}
