"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { FAQ_ITEMS } from "@/lib/data/default-catalog";

export function FaqAccordion() {
  const [openIndex, setOpenIndex] = React.useState<number | null>(0);

  return (
    <div className="space-y-3">
      {FAQ_ITEMS.map((item, idx) => {
        const open = openIndex === idx;
        return (
          <div
            key={item.q}
            className="overflow-hidden rounded-2xl border border-[#A3B1C2]/15 bg-[#101F2D]/80"
          >
            <button
              type="button"
              onClick={() => setOpenIndex(open ? null : idx)}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-[#F5F8FC] hover:bg-[#15283A]/60 sm:text-base"
            >
              <span>{item.q}</span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-[#24C8F5] transition-transform ${
                  open ? "rotate-180" : ""
                }`}
              />
            </button>
            {open && (
              <div className="border-t border-[#A3B1C2]/10 px-5 py-4 text-sm leading-relaxed text-[#A3B1C2]">
                {item.a}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
