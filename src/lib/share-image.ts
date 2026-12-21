"use client";

/**
 * Fetches a share card PNG and hands it to the native share sheet when files
 * can be shared. Otherwise downloads the image, and if anything fails, copies
 * the link. Never throws; the caller turns the outcome into a message.
 */
export async function shareImage(opts: {
  imageUrl: string;
  fileName: string;
  title: string;
  url: string;
}): Promise<"shared" | "cancelled" | "downloaded" | "link-copied" | "failed"> {
  const { imageUrl, fileName, title, url } = opts;
  try {
    const res = await fetch(imageUrl);
    if (!res.ok) throw new Error(`image ${res.status}`);
    const blob = await res.blob();
    const file = new File([blob], fileName, { type: "image/png" });

    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title, url });
        return "shared";
      } catch (err) {
        if ((err as Error).name === "AbortError") return "cancelled";
        throw err;
      }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    return "downloaded";
  } catch (err) {
    console.error("[share] failed", err);
    try {
      await navigator.clipboard.writeText(url);
      return "link-copied";
    } catch {
      return "failed";
    }
  }
}
