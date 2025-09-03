import * as React from "react"
import { cn } from "@/lib/utils"

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "secondary" | "destructive"
}

export function Badge({ className, variant = "default", ...props }: BadgeProps) {
  let variantClasses = "bg-slate-700 text-white"
  if (variant === "secondary") variantClasses = "bg-slate-600 text-white"
  if (variant === "destructive") variantClasses = "bg-red-600 text-white"

  return (
    <div
      className={cn("inline-flex items-center rounded-full px-2 py-1 text-xs font-semibold", variantClasses, className)}
      {...props}
    />
  )
}
