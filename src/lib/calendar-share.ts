// WhatsApp share link. https://wa.me/?text=<encoded> opens WhatsApp (mobile or
// web) with the message pre-typed; the user picks a chat and hits send.
export function whatsappShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
