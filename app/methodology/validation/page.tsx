import Link from "next/link";
import type { Metadata } from "next";
import { VERY_SIMILAR_MIN } from "@/lib/styleMatchScale";
import { FAIR_MIN, QUALITY_MIN } from "@/lib/gameMatch/strength";

export const metadata: Metadata = {
  title: "Methodology & Validation · COURT DNA",
  description: "How every COURT DNA feature works, how it was tested on data it never saw, and where it falls short.",
};

/**
 * Methodology & Validation (owner, Dec 30, 2026): every analytical feature in plain words first (what it does, how
 * we checked it, what to keep in mind), with the exact numbers one tap away. Every figure comes from the reproducible
 * research in research/ (full_audit, game_match_audit, player_dna_v2, daily_selection), never from memory.
 */
export default function ValidationPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-14 md:px-8">
      <p className="text-eyebrow mb-2">How It Works</p>
      <h1 className="mb-4 font-display text-5xl text-ink">Methodology &amp; Validation</h1>
      <p className="text-ink-light">
        Every feature on COURT DNA was tested the same way: tune it on one part of the data, then check it on a part it has never seen, against
        simpler alternatives. Here is what each feature does, how well it held up, and what to keep in mind. The full formulas are on{" "}
        <Link href="/methodology" className="text-court-orange-bright underline underline-offset-2">How COURT DNA works</Link>.
      </p>

      <section aria-labelledby="how-h" className="mt-8 rounded-2xl border border-line bg-arena-panel/50 px-5 py-4">
        <h2 id="how-h" className="text-base font-semibold text-ink">How we test</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-stone-light">
          <li><strong className="text-ink-light">A fair answer key.</strong> A player&rsquo;s style carries over from one season to the next, so a good match finder should rank his own next season near the top of every other player&rsquo;s seasons. Nobody picks the &ldquo;right&rdquo; answers by hand.</li>
          <li><strong className="text-ink-light">Unseen data.</strong> Settings are chosen on odd seasons (or one half of the players) and checked on even seasons (or the other half).</li>
          <li><strong className="text-ink-light">Simple baselines.</strong> Each method has to beat simpler ones, like matching on points, rebounds and assists alone.</li>
          <li><strong className="text-ink-light">Everyone, not just stars.</strong> Results are checked separately for ordinary and exceptional seasons, each era, each position and short seasons.</li>
          <li><strong className="text-ink-light">Keep what works.</strong> A change is only made when it clearly beats the current method; impressive examples are not evidence.</li>
        </ul>
      </section>

      <Feature id="player-dna" title="Player DNA and Compare Players" what="Twelve stats describe each season's style, each measured against that season's players. Style Match turns the gaps into a score out of 100.">
        <Point label="How well it works">Out of 10,000 seasons, a player&rsquo;s own next season lands in the closest 5% for <strong>87%</strong> of players, and in the closest 1% for 66%. Points, rebounds and assists alone manage 77%.</Point>
        <Point label="What changed after testing">All twelve stats now count equally. The old weights (scoring 20%, shot profile 25% and so on) did slightly worse in every era, position and minutes group.</Point>
        <Point label="Reading the label">&ldquo;Very similar&rdquo; means a score of {VERY_SIMILAR_MIN} or more: as alike as a player&rsquo;s most consistent back-to-back seasons. About half of all closest matches reach it; exceptional players usually have no &ldquo;very similar&rdquo; match.</Point>
        <Point label="Keep in mind">Scoring rate and usage move together, and so do the three shot-location stats, so those ideas carry extra weight. Short seasons are found less reliably (78% in the closest 5%). Wings are matched to other wings less often than guards or bigs.</Point>
        <Tech>
          <li>Held-out test: 3,780 even-season players. Own next season in the top 5%: 87.4% equal weights, 86.0% former weights (paired difference +1.4 points, 95% interval +0.9 to +1.9). Median rank 33 vs 38.</li>
          <li>Tested and not adopted: soft compression of extreme values (+0.2 points, no real difference; the 1st/99th-percentile cap stays), dropping usage and average shot distance (0.9 points worse), correlation-aware distance (higher top-1% but lower top-5% for exceptional seasons, bigs and short seasons, and it can&rsquo;t be explained stat by stat).</li>
          <li>Strata (equal weights): ordinary 84.9%, exceptional 97.9%, under 1,000 minutes 78.2%, 1998-2004 87.7%, 2015-24 86.9%.</li>
          <li>Source: research/player_dna_v2/compare.py and labels_options.py.</li>
        </Tech>
      </Feature>

      <Feature id="shooting-dna" title="Shooting DNA and Shot Profiles" what="Where a player's shots come from, cell by cell on the court, plus how often he shoots from seven zones, compared with every other season.">
        <Point label="How well it works">A player&rsquo;s adjacent season lands in the closest 5% for <strong>91%</strong> of players it was never tuned on. Five shooting ranges manage 78%, and three-point share alone 29%. Corner, mid-range and rim-heavy shooters are all found 90-95% of the time.</Point>
        <Point label="Reading the percentile">The percentile was checked on players it never saw: each tenth of the scale holds 9-11% of them, as it should.</Point>
        <Point label="Keep in mind">Left and right sides are combined, so a player who lives on one side looks like his mirror image (about one in five players has a clear side preference). The 1996-97 three-point line was shorter. Selection and accuracy stay separate: matching uses where he shoots, never whether shots go in.</Point>
        <Tech>
          <li>2,792 held-out players against a pool of 8,990 seasons; median rank 17. Without the square-root step 79%; seven zones only 87%; left and right kept separate 91.7% (a small gain, not adopted).</li>
          <li>Before 2013, 21-36% of rim shots were recorded at the hoop&rsquo;s centre; a single rim cell under 4 feet absorbs that.</li>
          <li>Source: research/full_audit/shooting_dna.py (reproduces the shipped features exactly).</li>
        </Tech>
      </Feature>

      <Feature id="game-dna" title="Game DNA: who did one game play like?" what="One game's box score against every past season's averages, each on its own era's scale, counting each stat by how reliably one game measures it.">
        <Point label="How well it works">On unseen seasons, the player&rsquo;s own previous season lands in the closest 5% for 45% of ordinary games and 81% of exceptional games (50 points, triple-doubles, 20 rebounds, 15 assists). One game is a small sample, so ordinary nights are hard to pin down.</Point>
        <Point label="What changed after testing">Each game is now measured against its own season, and extreme numbers are compressed instead of cut off. The old cap hid the biggest gaps and called 60-point games as close as ordinary ones.</Point>
        <Point label="Reading the percentile">It compares this game with how closely 2025&ndash;26 NBA games matched their own player&rsquo;s season: the 50th is a normal night. Labels: very close 95+, close 85+, fair {FAIR_MIN}+, loosely similar {QUALITY_MIN}+. Each step down has fewer stats within one game&rsquo;s normal variation, so the labels mean something. &ldquo;Why this match?&rdquo;, one tap away, shows what the two share, what differs and how much each stat adds to the gap.</Point>
        <Point label="Keep in mind">Other players&rsquo; seasons are shown beside the match only when they are genuinely tied with it, close enough that a slightly different game would put either one first. The explanation always names the next closest season. Some games, like Kobe Bryant&rsquo;s 81 points, are beyond every season on record, and the card says so.</Point>
        <Tech>
          <li>Fourteen ways of handling extreme values were compared on odd seasons and checked on even seasons 1998-2024; compressing beyond 2.5 standard deviations was best for both ordinary (44.7% vs 42.6% with the old cap) and exceptional games (81.3% vs 72.8%).</li>
          <li>Fair (75-84) and loosely similar (52-74) were tested as separate labels: a median of 8 vs 7 of the ten stats sit within one game&rsquo;s noise, and 33% vs 45% differ by 40%+ in scoring, usage, assists or rebounding. A near-tie is a runner-up within a quarter of the gap&rsquo;s standard error: on re-sampled games it comes out first about as often as the closest season (7% vs 9%).</li>
          <li>Percentile table fitted on 4,795 games and checked on 4,985 games of other players (each tenth 9.3-11.1%). For 86% of games the runner-up is within what one game can measure.</li>
          <li>Source: research/game_match_audit/ (deep.audit.ts, gsr8_calibrate.audit.ts); production reproduces the harness exactly.</li>
        </Tech>
      </Feature>

      <Feature id="dna-daily" title="DNA Daily: featured performances and Standouts" what="Each night's featured cards are the top box-score performances by Game Score against every game of the season so far, plus any rare rebounding, playmaking, defensive or efficient-scoring night in the slots left; Standouts rank big stat lines by how few games this season reached them.">
        <Point label="How well it works">Every rarity count and every &ldquo;top X%&rdquo; was recounted independently over six full seasons: 6,224 counts, no mismatches.</Point>
        <Point label="Keep in mind">Game Score leans on scoring (about four-fifths of a top game&rsquo;s rating), so open slots go to lines reached by at most 0.1% of the season&rsquo;s games in rebounds, assists, steals plus blocks, or points over par. Every top box-score card keeps its place. Wings are still featured less often than their minutes, because few wings lead the league in any one stat. A featured line never appears again in Standouts.</Point>
        <Tech>
          <li>Over six seasons, adding the rare-skill route: 20+ rebound nights featured 49% of the time (28% before), 15+ assists 50% (29%), 8+ steals and blocks 41% (21%), 40+ points 65% (64%), 50+ points unchanged at 92%; nights with only a fallback card 34% (38%).</li>
          <li>Source: research/full_audit/daily.audit.ts and research/daily_selection/compare.audit.ts.</li>
        </Tech>
      </Feature>

      <Feature id="player-map" title="Player Map" what="Every season placed on a two-dimensional map of playing style, so similar roles cluster together.">
        <Point label="Keep in mind">Squeezing twelve stats onto two axes keeps a bit more than half of the information. Only about a quarter of a player&rsquo;s nearest dots are among his ten true closest matches, so with a player selected every dot is shaded by its Style Match with him: brighter dots play more like him wherever they sit, and the lines join his five closest matches.</Point>
        <Tech>
          <li>Two axes keep 57-59% of the variance. Map neighbours among the true 10 nearest: 25-29%; among the true 50 nearest: 58-68%.</li>
          <li>Source: research/full_audit/player_map.py.</li>
        </Tech>
      </Feature>

      <Feature id="career" title="Career Explorer" what="How a player's style and numbers changed season by season, with the biggest lasting changes called out.">
        <Point label="How changes are found">A change is listed only when the average of his first few qualified seasons and his last few differ by 15+ percentile points, and every later season is beyond every earlier one. A peak he came back from is named instead of hidden. Short seasons never count.</Point>
        <Point label="Keep in mind">The data starts in 1996-97, so a career that began earlier is described from 1996-97 on, and a player still playing is described as &ldquo;recent seasons&rdquo;, not &ldquo;late in his career&rdquo;.</Point>
        <Tech>
          <li>Before the fix, 43% of 5,475 &ldquo;what changed&rdquo; lines compared against a short season. Now 1,688 lines, none with a short-season endpoint.</li>
          <li>Source: research/full_audit/career.py and career_fix.audit.ts.</li>
        </Tech>
      </Feature>

      <Feature id="build-a-five" title="Build a Five" what="The identity card describes the combined style of the players you pick; Simulate runs their season with a separate, tested model.">
        <Point label="Keep in mind">The identity card describes style, not quality or fit. On 892 real team-seasons, its six scores explained less about winning than shooting efficiency alone, and teams with more ball-dominant creators actually won more often, so the card never warns about either. Simulate is a hypothetical estimate, not a forecast: lineups like these have never played, so its wins, chances and ranges can&rsquo;t be checked against real results. The ranges show game luck and the model&rsquo;s usual error on real teams.</Point>
        <Tech>
          <li>Six lineup scores explain 23.6% of win percentage on held-out teams; average efficiency alone 38.4%.</li>
          <li>Simulator validation: docs/model/validation_report.md. Source: research/full_audit/build_a_five.py.</li>
        </Tech>
      </Feature>

      <Feature id="data" title="The data" what="Thirty completed seasons from Basketball-Reference's player tables and shot charts, plus the current season from the NBA's own box scores.">
        <Point label="How well it holds up">11,635 player-seasons with no duplicates; every style number rebuilds from the raw tables. Season lines checked against published records (for example Allen Iverson 2000-01, Shaquille O&rsquo;Neal 1999-2000 and Joel Embiid 2023-24) match exactly. In the current-season feed, team points equal the players&rsquo; points in every game.</Point>
        <Point label="Keep in mind">A missing number is never counted as zero: a total or percentage is left out instead, and a game whose box score doesn&rsquo;t add up is set aside. If an update fails, the last checked data stays up, marked as not the latest.</Point>
        <Tech>
          <li>Every one of the 2,093 players is linked to his NBA id through a crosswalk verified by name and box-score counts season by season.</li>
          <li>Source: research/full_audit/integrity_static.py and integrity_live.audit.ts.</li>
        </Tech>
      </Feature>
    </div>
  );
}

function Feature({ id, title, what, children }: { id: string; title: string; what: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="mt-10 scroll-mt-24">
      <h2 id={`${id}-h`} className="font-display text-2xl text-ink">{title}</h2>
      <p className="mt-1.5 text-ink-light">{what}</p>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

function Point({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-stone">{label}</p>
      <p className="mt-0.5 text-sm leading-relaxed text-stone-light [&_strong]:text-ink">{children}</p>
    </div>
  );
}

function Tech({ children }: { children: React.ReactNode }) {
  return (
    <details className="rounded-xl border border-line bg-arena-panel/40 px-4 py-1 text-sm" data-validation-tech>
      <summary className="disclosure-toggle">The exact numbers</summary>
      <ul className="mb-3 mt-1 list-disc space-y-1.5 pl-5 text-[13px] leading-relaxed text-stone-light">{children}</ul>
    </details>
  );
}
