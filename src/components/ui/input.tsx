import * as React from "react";
import { cn } from "@/lib/utils/cn";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type, ...props }, ref) => {
  return (
    <input
      type={type}
      className={cn(
        "flex h-10 w-full rounded-lg border border-[#A3B1C2]/20 bg-[#0B1723] px-3.5 py-2 text-sm text-[#F5F8FC] placeholder:text-[#A3B1C2]/60 focus:border-[#24C8F5] focus:outline-none focus:ring-2 focus:ring-[#24C8F5]/20 disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      ref={ref}
      {...props}
    />
  );
});
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => {
  return (
    <textarea
      className={cn(
        "flex min-h-[92px] w-full rounded-lg border border-[#A3B1C2]/20 bg-[#0B1723] px-3.5 py-2.5 text-sm text-[#F5F8FC] placeholder:text-[#A3B1C2]/60 focus:border-[#24C8F5] focus:outline-none focus:ring-2 focus:ring-[#24C8F5]/20 disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      ref={ref}
      {...props}
    />
  );
});
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, ...props }, ref) => {
  return (
    <select
      className={cn(
        "flex h-10 w-full rounded-lg border border-[#A3B1C2]/20 bg-[#0B1723] px-3 py-2 text-sm text-[#F5F8FC] focus:border-[#24C8F5] focus:outline-none focus:ring-2 focus:ring-[#24C8F5]/20 disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      ref={ref}
      {...props}
    />
  );
});
Select.displayName = "Select";

export function Label({
  className,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn("block text-xs font-medium uppercase tracking-wider text-[#A3B1C2] mb-1.5", className)}
      {...props}
    />
  );
}
