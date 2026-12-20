// The picture shown when a link to the site is shared (LinkedIn, WhatsApp, Slack and so on).
// Built once at build time from the site's own name, intro line and biryani photo.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "The Family Kitchen: family recipes, a meal calendar and one grocery list";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const photo = await readFile(join(process.cwd(), "images/recipes/chicken-biryani.jpg"), "base64");

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#FFF8F0", color: "#2C2118" }}>
        <div style={{ width: 640, display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 64px" }}>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 76, fontWeight: 700, lineHeight: 1.05 }}>
            <span>The Family</span>
            <span style={{ color: "#B94A24", fontStyle: "italic" }}>Kitchen</span>
          </div>
          <div style={{ marginTop: 28, fontSize: 30, lineHeight: 1.4, color: "#6F5D4E" }}>
            The family&apos;s recipes, the week&apos;s dinners and one grocery list, all in one place.
          </div>
        </div>
        <img src={`data:image/jpeg;base64,${photo}`} alt="" width={560} height={630} style={{ objectFit: "cover" }} />
      </div>
    ),
    size,
  );
}
