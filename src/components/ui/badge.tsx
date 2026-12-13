import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils/cn";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold tracking-wide",
  {
    variants: {
      variant: {
        default: "bg-[#1C3144] text-[#F5F8FC] border border-[#A3B1C2]/20",
        lime: "bg-[#B7FF2A]/15 text-[#B7FF2A] border border-[#B7FF2A]/30",
        cyan: "bg-[#24C8F5]/15 text-[#24C8F5] border border-[#24C8F5]/30",
        warning: "bg-amber-500/15 text-amber-300 border border-amber-500/30",
        danger: "bg-red-500/15 text-red-300 border border-red-500/30",
        success: "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30",
        purple: "bg-violet-500/15 text-violet-300 border border-violet-500/30",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export function statusBadgeVariant(
  status: string
): BadgeProps["variant"] {
  switch (status) {
    case "completed":
    case "approved":
    case "paid":
    case "accepted":
      return "lime";
    case "repairing":
    case "diagnosing":
    case "on_the_way":
    case "arrived":
    case "assigned":
      return "cyan";
    case "pending":
    case "pending_verification":
    case "awaiting_technician":
    case "awaiting_customer_approval":
    case "partially_paid":
    case "refund_pending":
    case "clarification_requested":
      return "warning";
    case "rejected":
    case "cancelled":
    case "declined":
    case "unpaid":
      return "danger";
    case "refunded":
    case "partially_refunded":
    case "overpaid":
      return "purple";
    default:
      return "default";
  }
}
