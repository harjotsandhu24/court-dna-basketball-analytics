/**
 * Collision-free labels for a few highlighted dots on a scatter (the homepage Player Map preview).
 *
 * Dots never move: only labels do. Each label tries positions around its own dot, nearest first (right, left,
 * above, below, then the diagonals), and then the same directions pushed farther out, where a short leader line
 * connects it back to the dot. A position is taken only if the label box stays inside the chart and clears every
 * obstacle (the selected player's ring, every highlighted dot, other placed labels, and any reserved rectangle).
 * Labels are placed in priority order; one that fits nowhere is dropped (the names are also listed in text).
 */
export interface Box { x: number; y: number; w: number; h: number }
export interface LabelInput { id: string; text: string; x: number; y: number }
export interface PlacedLabel { id: string; text: string; tx: number; ty: number; anchor: "start" | "end" | "middle"; box: Box; leader: { x1: number; y1: number; x2: number; y2: number } | null }

const overlap = (a: Box, b: Box, m = 2) => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;
const circleBox = (cx: number, cy: number, r: number): Box => ({ x: cx - r, y: cy - r, w: 2 * r, h: 2 * r });

export function placeLabels(
  labels: LabelInput[],
  opts: { width: number; height: number; fontSize?: number; charWidth?: number; ring?: { x: number; y: number; r: number }; dots?: Array<{ x: number; y: number; r: number }>; dotClearance?: number; reserved?: Box[] },
): PlacedLabel[] {
  const fs = opts.fontSize ?? 13;
  const cw = opts.charWidth ?? fs * 0.58;
  const h = fs + 4;
  const obstacles: Box[] = [...(opts.reserved ?? [])];
  if (opts.ring) obstacles.push(circleBox(opts.ring.x, opts.ring.y, opts.ring.r + 2));
  // Other highlighted dots keep a wider berth than the label's own dot, so a name never sits where it could be read
  // as belonging to a neighbouring dot.
  const clear = opts.dotClearance ?? 8;
  const dots = opts.dots ?? [];
  const placed: PlacedLabel[] = [];
  for (const l of labels) {
    const local = [...obstacles, ...dots.filter((d) => Math.hypot(d.x - l.x, d.y - l.y) > 0.5).map((d) => circleBox(d.x, d.y, d.r + clear)), ...dots.filter((d) => Math.hypot(d.x - l.x, d.y - l.y) <= 0.5).map((d) => circleBox(d.x, d.y, d.r + 1))];
    const w = Math.ceil(l.text.length * cw);
    let done: PlacedLabel | null = null;
    for (const gap of [9, 24, 40]) {
      // [box x, box y, anchor] for each direction at this distance
      const dirs: Array<[number, number, "start" | "end" | "middle"]> = [
        [l.x + gap, l.y - h / 2, "start"],
        [l.x - gap - w, l.y - h / 2, "end"],
        [l.x - w / 2, l.y - gap - h, "middle"],
        [l.x - w / 2, l.y + gap, "middle"],
        [l.x + gap * 0.7, l.y - gap * 0.7 - h, "start"],
        [l.x - gap * 0.7 - w, l.y - gap * 0.7 - h, "end"],
        [l.x + gap * 0.7, l.y + gap * 0.7, "start"],
        [l.x - gap * 0.7 - w, l.y + gap * 0.7, "end"],
      ];
      for (const [bx, by, anchor] of dirs) {
        const box = { x: bx, y: by, w, h };
        if (box.x < 2 || box.y < 2 || box.x + w > opts.width - 2 || box.y + h > opts.height - 2) continue;
        if (local.some((o) => overlap(box, o)) || placed.some((p) => overlap(box, p.box))) continue;
        const tx = anchor === "start" ? bx : anchor === "end" ? bx + w : bx + w / 2;
        const ty = by + h / 2 + fs * 0.35;
        // Leader from the dot's edge to the nearest point of the box, only when the label sits away from its dot.
        const nx = Math.max(box.x, Math.min(l.x, box.x + w));
        const ny = Math.max(box.y, Math.min(l.y, box.y + h));
        const leader = gap > 9 ? { x1: l.x, y1: l.y, x2: nx, y2: ny } : null;
        done = { id: l.id, text: l.text, tx, ty, anchor, box, leader };
        break;
      }
      if (done) break;
    }
    if (done) placed.push(done);
  }
  return placed;
}
