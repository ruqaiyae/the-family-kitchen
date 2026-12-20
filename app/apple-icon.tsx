// Home screen icon for iPhones and iPads: the same "K" as the browser tab icon (app/icon.svg).
import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#B94A24",
          color: "#FFF8F0",
          fontSize: 124,
          fontStyle: "italic",
          fontWeight: 700,
          fontFamily: "serif",
        }}
      >
        K
      </div>
    ),
    size,
  );
}
