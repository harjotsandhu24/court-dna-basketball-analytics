"use client";

import { EvolutionProposal, GameProposal, HomeProposal, TwoExperiences } from "@/components/shooting/proposal/Proposals";

function Block({ n, title, note, children }: { n: number; title: string; note: string; children: React.ReactNode }) {
  return (
    <section className="mt-10" aria-labelledby={`p${n}`}>
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-court-orange-bright">Proposal {n}</p>
      <h2 id={`p${n}`} className="section-label mt-1"><span aria-hidden="true" className="mr-2 text-court-orange">/</span>{title}</h2>
      <p className="mt-1 max-w-3xl text-sm text-stone-light">{note}</p>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default function ProposalPage() {
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6">
      <p className="rounded-xl border border-court-orange/50 bg-court-orange/10 px-4 py-3 text-sm text-ink-light">
        Proposals for review (Dec 16). Real data, portraits and components; nothing here changes the live pages. Not linked anywhere and not indexed.
      </p>
      <Block n={1} title="Shot Profiles: Shot Chart and Shooting DNA side by side" note="Two equal views under the shared pickers and player card. Shooting DNA opens on three questions. Who shoots like him? leads with the face-off, three short cards and the two shot charts. Switch the example to see a strong match, a loose match and no close match.">
        <TwoExperiences />
      </Block>
      <Block n={2} title="Shooting Evolution: the discovery first" note="The biggest career change as a headline with two numbers, then the existing chart with the measure dropdown.">
        <EvolutionProposal id="lopezbr01" name="Brook Lopez" season={2019} />
      </Block>
      <Block n={3} title="Game Shooting DNA: what changed tonight" note="Brunson, Nov 7, 2026 (flagged unusual). The changes lead; the usual mix is drawn on the Shot Chart's own zones and colours instead of square cells.">
        <GameProposal gameId="0022600191" playerId="1628973" name="Jalen Brunson" />
      </Block>
      <Block n={4} title="Homepage Shot Profiles preview: recommended example" note="Question, two stars, the percentile, one line, both shot charts, one button. Shown: Jayson Tatum 2019-20 and Kyrie Irving 2017-18 (97th percentile, Tatum's closest season of any player).">
        <HomeProposal id="tatumja01" season={2020} />
      </Block>
    </div>
  );
}
