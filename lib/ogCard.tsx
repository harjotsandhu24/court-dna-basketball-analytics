/**
 * Open Graph card (1200x630) in COURT DNA's colors: a title and a subtitle, no statistics, so a shared link
 * never carries a number that wasn't checked. Used by the opengraph-image routes.
 */
import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };

export function ogCard(title: string, subtitle: string) {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#0f1115", color: "#f4f1ea", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", fontSize: 34, fontWeight: 700, letterSpacing: 1 }}>
          <span>COURT</span>
          <span style={{ color: "#f36c21" }}>DNA</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: title.length > 28 ? 72 : 92, fontWeight: 800, lineHeight: 1.02, textTransform: "uppercase" }}>{title}</div>
          <div style={{ marginTop: 24, fontSize: 34, color: "#a7adb8" }}>{subtitle}</div>
        </div>
        <div style={{ display: "flex", height: 8, width: 160, background: "#f36c21", borderRadius: 4 }} />
      </div>
    ),
    OG_SIZE,
  );
}
