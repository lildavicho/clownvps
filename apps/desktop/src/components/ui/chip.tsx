import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const chipVariants = cva(
  "inline-flex items-center rounded-lg px-2 py-1 text-xs font-medium",
  {
    variants: {
      variant: {
        default: "bg-panel-2 text-text",
        success: "bg-success-light text-success",
        warning: "bg-warning-light text-warning",
        danger: "bg-danger-light text-danger",
        outline: "border border-border text-muted",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface ChipProps
  extends React.HTMLAttributes<HTMLSpanElement>,
  VariantProps<typeof chipVariants> { }

export const Chip = ({ className, variant, ...props }: ChipProps) => {
  return <span className={cn(chipVariants({ variant }), className)} {...props} />;
};
