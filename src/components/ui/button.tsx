import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils/cn";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF2A]/70 disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        primary:
          "bg-[#B7FF2A] text-[#050D15] hover:bg-[#c7ff54] active:scale-[0.99] shadow-sm shadow-[#B7FF2A]/15",
        secondary:
          "bg-[#101F2D] text-[#F5F8FC] border border-[#A3B1C2]/20 hover:bg-[#172C40] hover:border-[#24C8F5]/40",
        cyan:
          "bg-[#24C8F5]/15 text-[#24C8F5] border border-[#24C8F5]/30 hover:bg-[#24C8F5]/25",
        outline:
          "border border-[#A3B1C2]/25 bg-transparent text-[#F5F8FC] hover:bg-[#101F2D]",
        ghost: "bg-transparent text-[#A3B1C2] hover:bg-[#101F2D] hover:text-[#F5F8FC]",
        danger:
          "bg-red-500/15 text-red-300 border border-red-500/30 hover:bg-red-500/25",
      },
      size: {
        sm: "h-8 px-3 text-xs",
        md: "h-10 px-4 text-sm",
        lg: "h-12 px-6 text-base",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
