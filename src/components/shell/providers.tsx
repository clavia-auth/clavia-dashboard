"use client";

import { CircleCheck, Info, OctagonX, TriangleAlert } from "lucide-react";
import { ThemeProvider, useTheme } from "next-themes";
import { Toaster } from "sonner";

/** What every page shares on the client: the colour scheme and the toasts. */
export function Providers({ nonce, children }: { nonce: string | undefined; children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange nonce={nonce}>
      {children}
      <Toasts />
    </ThemeProvider>
  );
}

/**
 * The outcome of an action, said in a toast at the bottom right. sonner draws it with its own styles and depends on
 * nothing else; it is dressed here in the design system's surface, ink, line and type, in the operator's scheme.
 */
function Toasts() {
  const { theme = "system" } = useTheme();

  return (
    <Toaster
      position="bottom-right"
      closeButton
      theme={theme === "light" || theme === "dark" ? theme : "system"}
      icons={{
        success: <CircleCheck size={16} aria-hidden />,
        info: <Info size={16} aria-hidden />,
        warning: <TriangleAlert size={16} aria-hidden />,
        error: <OctagonX size={16} aria-hidden />,
      }}
      style={
        {
          "--normal-bg": "var(--surface-raised)",
          "--normal-text": "var(--ink)",
          "--normal-border": "var(--line)",
          "--border-radius": "var(--radius-md)",
          fontFamily: "var(--font-sans)",
        } as React.CSSProperties
      }
    />
  );
}
