// Dish photo files: making them small enough in the browser, and temporary links to show them.
// The files are private, so every photo needs a link that Supabase signs for this person.
import { createClient } from "@/lib/supabase/client";
import { BUCKET } from "./dishPhotoFiles";

/** The same limit the storage bucket enforces. */
const MAX_BYTES = 400 * 1024;

const LINK_HOURS = 12;
const links = new Map<string, { url: string; until: number }>();

/** Links for these photos, by file path. A photo whose link can't be made is left out, so the page
 *  shows the recipe without a photo instead of failing. */
export async function photoLinks(paths: string[]): Promise<Map<string, string>> {
  const now = Date.now();
  const want = [...new Set(paths)].filter((p) => (links.get(p)?.until ?? 0) < now);
  for (let i = 0; i < want.length; i += 200) {
    try {
      const { data } = await createClient().storage.from(BUCKET).createSignedUrls(want.slice(i, i + 200), LINK_HOURS * 3600);
      for (const d of data ?? []) {
        // Ask for a new link an hour early, so one never runs out while it's on screen.
        if (d.path && d.signedUrl && !d.error) links.set(d.path, { url: d.signedUrl, until: now + (LINK_HOURS - 1) * 3600_000 });
      }
    } catch {
      // Offline: carry on without these photos.
    }
  }
  return new Map(paths.flatMap((p) => (links.has(p) ? [[p, links.get(p)!.url] as const] : [])));
}

/**
 * Makes a photo small enough to keep: a JPEG of at most 400 KB, 1600 pixels on the long side or
 * less. Drawing it again also leaves out where and how it was taken. Returns null when the browser
 * can't open the file.
 */
export async function shrinkPhoto(file: File): Promise<Blob | null> {
  try {
    const img = await createImageBitmap(file);
    try {
      for (const [side, quality] of [[1600, 0.82], [1600, 0.7], [1280, 0.7], [1024, 0.65], [800, 0.6]]) {
        const scale = Math.min(1, side / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) return null;
        ctx.fillStyle = "#fff"; // JPEG has no see-through parts; without this they'd turn black.
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", quality));
        if (blob && blob.type === "image/jpeg" && blob.size <= MAX_BYTES) return blob;
      }
      return null;
    } finally {
      img.close();
    }
  } catch {
    return null;
  }
}
