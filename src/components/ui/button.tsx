import * as React from "react"
import { cn } from "@/lib/utils"

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "success" | "warning" | "destructive" | "outline" | "secondary" | "ghost" | "link" | "discord";
  size?: "default" | "sm" | "lg" | "icon";
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", ...props }, ref) => (
    <button
      ref={ref}
      className={cn(
        "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
        {
          "bg-primary text-primary-foreground shadow-xs hover:bg-primary/90": variant === "default" || variant === "discord",
          "border border-destructive/20 bg-destructive/10 text-destructive hover:bg-destructive/20": variant === "destructive",
          "bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25": variant === "success",
          "bg-amber-500/15 text-amber-300 hover:bg-amber-500/25": variant === "warning",
          "border border-input bg-white/[0.03] shadow-xs hover:bg-white/[0.08]": variant === "outline",
          "bg-secondary text-white hover:bg-secondary/80": variant === "secondary",
          "text-muted-foreground hover:bg-white/5 hover:text-white": variant === "ghost",
          "text-white underline-offset-4 hover:underline": variant === "link",
          "h-9 px-4 py-2": size === "default",
          "h-8 gap-1.5 px-3 text-[13px]": size === "sm",
          "h-10 px-6": size === "lg",
          "h-9 w-9": size === "icon",
        },
        className
      )}
      {...props}
    />
  )
)
Button.displayName = "Button"

export { Button }
