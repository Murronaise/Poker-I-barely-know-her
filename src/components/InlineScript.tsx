"use client";

/**
 * A script that runs while the page is being read in, before anything's drawn. Only for a full page load: when the app
 * moves between pages itself, it's inert and the component has to be right by itself. From the Next.js guide
 * "Preventing flash before hydration".
 */
export default function InlineScript({ code }: { code: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: code }}
    />
  );
}
