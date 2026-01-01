import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export const TooltipProvider = ({ children }: { children: ReactNode }) => <>{children}</>;

export const Tooltip = ({ children }: { children: ReactNode }) => {
  return <div className="relative inline-flex group">{children}</div>;
};

export const TooltipTrigger = ({ children }: { children: ReactNode; asChild?: boolean }) => {
  return <>{children}</>;
};

export const TooltipContent = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => {
  return (
    <div
      className={cn(
        'pointer-events-none absolute right-0 top-full z-50 mt-2 hidden w-72 rounded-xl border border-border/70 bg-panel p-3 text-xs text-text shadow-xl group-hover:block',
        className
      )}
      {...props}
    />
  );
};

