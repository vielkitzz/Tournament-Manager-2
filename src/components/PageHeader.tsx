import type { HTMLAttributes, ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PageHeader({ title, description, onBack, actions, titleClassName, className, ...props }:
  Omit<HTMLAttributes<HTMLElement>, "title"> & { title: ReactNode; description?: ReactNode; onBack?: () => void; actions?: ReactNode; titleClassName?: string }) {
  return <header className={cn("page-header min-w-0", className)} {...props}>
    <div className="flex min-w-0 items-center gap-3">
      {onBack && <Button variant="ghost" size="icon" onClick={onBack} aria-label="Voltar"><ArrowLeft /></Button>}
      <div className="min-w-0 flex-1">
        <h1 className={cn("font-display text-2xl font-bold tracking-tight text-foreground", titleClassName)}>{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </header>;
}