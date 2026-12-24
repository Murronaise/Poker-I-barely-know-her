"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/groups/nav";
import { toast } from "sonner";

/**
 * Says so when a link from an email didn't work: the sign-in service sends
 * people back with the error in the address. Only ever shows our own words. The
 * address comes with a description too, but anyone could make a link with
 * anything written in it, and it'd look like it came from us.
 */
export default function AuthErrorTracker() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    // It can be in the ordinary part of the address or after the #.
    const inHash = new URLSearchParams(window.location.hash.slice(1));
    const code =
      searchParams.get("error_code") ||
      searchParams.get("error") ||
      inHash.get("error_code") ||
      inHash.get("error");
    if (!code) return;

    toast.error(
      code === "otp_expired" || code === "access_denied"
        ? "That link has run out or been used already. Ask for a new one."
        : "That link didn't work. Try logging in, or ask for a new one.",
      { duration: 8000, id: "auth-error-toast" },
    );
    // So it isn't said again if they reload.
    router.replace(window.location.pathname.replace(/^\/+/, "/"));
  }, [searchParams, router]);

  return null;
}
