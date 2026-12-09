import { nameFitVars } from "@/lib/nameFit";

/**
 * A display-face name that fits its line: the designed size unless its longest word wouldn't fit, then just small
 * enough (lib/nameFit.ts). Put it inside an element with the `name-fit-box` class (a block that takes its parent's
 * width). `fitText` is the text to measure when the children hold more than the name (e.g. "DONČIĆ SCORES 41").
 */
export default function FitName({ name, fitText, children }: { name: string; fitText?: string; children?: React.ReactNode }) {
  return <span className="name-fit" style={nameFitVars(fitText ?? name)}>{children ?? name}</span>;
}
