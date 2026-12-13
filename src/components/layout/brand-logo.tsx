import Link from "next/link";
import { Cpu } from "lucide-react";

export function BrandLogo({
  href = "/",
  compact = false,
}: {
  href?: string;
  compact?: boolean;
}) {
  return (
    <Link href={href} className="group inline-flex items-center gap-2.5">
      <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#B7FF2A] to-[#24C8F5] text-[#050D15] shadow-md shadow-[#B7FF2A]/20 transition-transform group-hover:scale-105">
        <Cpu className="h-5 w-5 stroke-[2.4]" />
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="text-lg font-extrabold tracking-tight text-[#F5F8FC]">
            Micro<span className="text-[#B7FF2A]">Fix</span>
          </span>
          <span className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#A3B1C2]">
            Smart Device Repair
          </span>
        </div>
      )}
    </Link>
  );
}
