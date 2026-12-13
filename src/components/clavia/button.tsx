import type { Route } from "next";
import Link from "next/link";

export type ButtonVariant = "primary" | "secondary" | "quiet" | "danger" | "danger-outline";

type Common = { variant?: ButtonVariant; size?: "md" | "sm"; className?: string; children?: React.ReactNode };

export type ButtonProps =
  | (Common & { href: Route } & Omit<React.ComponentProps<typeof Link>, "href" | "className">)
  | (Common & { href?: undefined } & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "className">);

export function buttonClass(variant: ButtonVariant = "secondary", size: "md" | "sm" = "md", className?: string) {
  return ["cl-btn", `cl-btn-${variant}`, size === "sm" && "cl-btn-sm", className].filter(Boolean).join(" ");
}

/**
 * The action a person takes, named as a verb and its object ("Issue a new token"). `primary` at most once per
 * view; `danger` only as the last button of something that cannot be undone, inside a ConsequenceDialog; end the
 * label with "…" when it opens a dialog first. With `href` it is a link that looks like a button.
 */
export function Button({ variant, size, className, ...props }: ButtonProps) {
  const cls = buttonClass(variant, size, className);
  if (props.href !== undefined) {
    const { href, ...rest } = props;
    return <Link href={href} className={cls} {...rest} />;
  }
  const { type = "button", ...rest } = props;
  return <button type={type} className={cls} {...rest} />;
}
