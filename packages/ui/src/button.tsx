import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "./utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2.5 rounded-button px-5 font-semibold transition-opacity disabled:cursor-not-allowed disabled:opacity-55",
  {
    variants: {
      variant: {
        gold: "bg-gold text-navy",
        navy: "bg-navy text-white",
        outline: "border-[1.5px] border-navy text-navy",
        plain: "border border-line bg-card text-navy",
      },
      size: { lg: "h-[52px] w-full text-base", sm: "h-11 text-sm" },
    },
    defaultVariants: { variant: "gold", size: "lg" },
  },
);

type Props = ComponentProps<"button"> & VariantProps<typeof buttonVariants>;

export function Button({ className, variant, size, type = "button", ...props }: Props) {
  return (
    <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
  );
}
