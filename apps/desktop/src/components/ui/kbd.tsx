import * as React from "react";
import { cn } from "@/lib/utils";

type KbdProps = React.HTMLAttributes<HTMLElement> & {
    children: React.ReactNode;
};

export const Kbd = ({ className, children, ...props }: KbdProps) => {
    return (
        <kbd
            className={cn(
                "inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-border/80 bg-panel2/80 px-1.5 text-[10px] font-semibold text-muted",
                className
            )}
            {...props}
        >
            {children}
        </kbd>
    );
};
