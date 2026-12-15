import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

// Selo: um tom por sentido. Sem negrito pesado e sem cor solta na tela (docs/DESIGN-SYSTEM.md).
const badgeVariants = cva(
  "group/badge inline-flex min-h-5 w-fit max-w-full shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border border-transparent px-2 text-xs font-semibold whitespace-normal [overflow-wrap:anywhere] has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-accent text-accent-foreground",
        secondary: "bg-fundo text-muted-foreground",
        success: "bg-sucesso-fundo text-verde-escuro",
        warning: "bg-aviso-fundo text-aviso",
        destructive: "bg-perigo-fundo text-destructive",
        featured: "bg-patrocinado-fundo text-beringela",
        solid: "bg-beringela text-white",
        outline: "border-border text-foreground",
      },
      // grande = Modo fácil do Radar: letra 18px, como o resto das telas do Radar.
      tamanho: {
        normal: "",
        grande: "h-auto min-h-8 px-3 py-0.5 text-facil leading-6 [&>svg]:size-4!",
      },
    },
    defaultVariants: {
      variant: "default",
      tamanho: "normal",
    },
  }
)

export type TomSelo = NonNullable<VariantProps<typeof badgeVariants>["variant"]>

function Badge({
  className,
  variant = "default",
  tamanho = "normal",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant, tamanho }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }
