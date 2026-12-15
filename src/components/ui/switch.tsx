"use client"

import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
import { cn } from "@/lib/utils"

function Switch({
  className,
  size = "default",
  ...props
}: SwitchPrimitive.Root.Props & {
  size?: "sm" | "default"
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        "group/switch peer relative inline-flex h-6 w-toque shrink-0 items-center rounded-full border-2 border-transparent bg-muted-foreground transition-colors outline-none",
        "after:absolute after:top-1/2 after:left-1/2 after:size-toque after:-translate-1/2 data-checked:bg-beringela data-disabled:cursor-not-allowed data-disabled:opacity-50",
        "focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",
        size === "sm" && "h-5 w-8",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          "pointer-events-none block rounded-full bg-cartao transition-transform motion-reduce:transition-none",
          size === "sm" ? "size-4 data-checked:translate-x-3" : "size-5 data-checked:translate-x-5"
        )}
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
