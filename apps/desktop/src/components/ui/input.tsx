import * as React from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        ref={ref}
        type={type}
        className={cn(
          "h-10 w-full rounded-xl border border-border/70 bg-panel/60 px-3 text-sm text-text placeholder:text-muted focus-visible:outline-none focus-visible:shadow-focus",
          className
        )}
        {...props}
      />
    );
  }
);

Input.displayName = "Input";
