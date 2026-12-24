import { forwardRef, type HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const widths = { padrao: "max-w-7xl", estreita: "max-w-2xl", larga: "max-w-[1600px]" };
export const PageContainer = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement> & {
  width?: keyof typeof widths;
}>(({ width = "padrao", className, ...props }, ref) => (
  <div ref={ref} data-page-width={width} className={cn("surface-page mx-auto w-full min-w-0 p-4 sm:p-6 lg:p-10", widths[width], className)} {...props} />
));
PageContainer.displayName = "PageContainer";