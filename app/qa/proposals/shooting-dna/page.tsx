import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { liveEnabled } from "@/lib/live/snapshot";
import ProposalPage from "./ProposalPage";

export const metadata: Metadata = { title: "Shooting DNA proposals (QA) — COURT DNA", robots: { index: false, follow: false } };

/** Owner review only (Dec 16): illustrations of proposed Shooting DNA changes. Preview deployments only; not linked. */
export default function Page() {
  if (!liveEnabled()) notFound();
  return <ProposalPage />;
}
