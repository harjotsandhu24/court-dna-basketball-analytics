"use client";

import { useEffect } from "react";
import { setPageContext } from "@/lib/searchContext";

/** Tells the global search which player (or game) this page is about. Renders nothing. */
export default function SearchContext({ current, game }: { current?: { id: string; season: number | null } | null; game?: { id: string; players: Record<string, string> } | null }) {
  const key = JSON.stringify({ current, game });
  useEffect(() => setPageContext(JSON.parse(key)), [key]);
  return null;
}
