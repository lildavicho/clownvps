import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export const Modal = Dialog;
export const ModalTrigger = DialogTrigger;
export const ModalClose = DialogClose;

/**
 * ModalContent - Wrapper around DialogContent with preset max-widths
 * Use className to override: max-w-sm, max-w-md, max-w-lg, max-w-xl, max-w-2xl
 */
export const ModalContent = ({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogContent>) => (
  <DialogContent
    className={cn(
      // Default max-width, can be overridden via className
      "max-w-lg",
      className
    )}
    {...props}
  />
);

export const ModalHeader = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => (
  <DialogHeader className={cn("gap-1", className)} {...props} />
);

export const ModalTitle = DialogTitle;
export const ModalDescription = DialogDescription;

export const ModalBody = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("mt-4 space-y-4 text-sm text-text", className)} {...props} />
);

export const ModalFooter = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("mt-6 flex items-center justify-end gap-3", className)} {...props} />
);
