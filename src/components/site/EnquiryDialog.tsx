import type { ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function EnquiryDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-auto bottom-0 left-0 max-h-[92dvh] w-full max-w-none translate-x-0 translate-y-0 overflow-y-auto rounded-t-[2rem] border-border bg-background p-0 sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:max-h-[90vh] sm:w-[min(94vw,52rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[2rem]">
        <div className="p-6 sm:p-9">
          <DialogHeader className="pr-8">
            <DialogTitle className="font-display text-3xl font-light sm:text-4xl">
              {title}
            </DialogTitle>
            <DialogDescription className="max-w-2xl text-left">{description}</DialogDescription>
          </DialogHeader>
          <div className="mt-6">{children}</div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
