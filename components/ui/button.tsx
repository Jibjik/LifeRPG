import * as React from "react"
import { cn } from "@/lib/utils"

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "secondary" | "destructive" | "outline" | "ghost" | "link"
  size?: "sm" | "default" | "lg" | "icon"
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", ...props }, ref) => {
    const variants: Record<NonNullable<ButtonProps["variant"]>, string> = {
      default: "bg-slate-700 text-white hover:bg-slate-600",
      secondary: "bg-slate-600 text-white hover:bg-slate-500",
      destructive: "bg-red-600 text-white hover:bg-red-500",
      outline: "border border-slate-500 hover:bg-slate-700/20",
      ghost: "hover:bg-slate-700/20",
      link: "text-blue-500 underline underline-offset-4 hover:opacity-80",
    }
    const sizes: Record<NonNullable<ButtonProps["size"]>, string> = {
      sm: "h-9 px-3 rounded-md text-sm",
      default: "h-10 px-4 rounded-md text-sm",
      lg: "h-11 px-6 rounded-md text-base",
      icon: "h-10 w-10 rounded-md",
    }

    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-slate-400",
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"
