import { ogCard, OG_SIZE } from "@/lib/ogCard";
import { SEASON_MIN, seasonLabel } from "@/lib/config";

export const alt = "COURT DNA: compare NBA players by how they play";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogCard("Compare NBA players by how they play", `Playing styles, historical matches and shot profiles since ${seasonLabel(SEASON_MIN)}`);
}
