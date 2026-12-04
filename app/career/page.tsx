import type { Metadata } from "next";
import CareerIndex from "@/components/career/CareerIndex";

export const metadata: Metadata = {
  title: "Career Explorer — COURT DNA",
  description: "Pick any player from 1996-97 to 2025-26 and follow how his game changed, season by season.",
  openGraph: { title: "Career Explorer — COURT DNA", description: "Pick any player from 1996-97 to 2025-26 and follow how his game changed, season by season." },
};

export default function CareerIndexPage() {
  return <CareerIndex />;
}
