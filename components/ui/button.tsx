import { cn } from "@/lib/utils";

type Variant = "default" | "outline" | "ghost";
const styles: Record<Variant, string> = {
  default: "bg-primary text-primary-foreground hover:opacity-90",
  outline: "border border-border bg-card text-foreground hover:bg-muted",
  ghost: "text-foreground hover:bg-muted",
};

export function Button({ className, variant = "default", ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      className={cn(
        "inline-flex h-9 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium transition-[colors,transform] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50",
        styles[variant],
        className,
      )}
      {...p}
    />
  );
}
