@AGENTS.md

# COURT DNA — binding project rules

These rules come from the owner and apply to every session. They override default habits. Read
`docs/APPROVED_DECISIONS.md` (what is settled, what awaits review) and `docs/qa/ISSUES.md` (every fixed bug and its
regression test) before changing anything. Use them instead of reconstructing decisions from conversation history.

**Guiding principle: solve the requested problem completely, preserve everything else, verify the result, and stop.**

## Scope
- Make the smallest effective change that solves the request.
- Preserve every approved design, calculation, feature and navigation path (see `docs/APPROVED_DECISIONS.md`).
- Never reopen a settled decision without a verified reason (a reproduced bug or data error), and say what it is.
- Add no features, statistics, UI elements or explanatory text that weren't requested.
- Fix shared logic, not individual players, pages or cases.
- Don't rewrite working components. Criticism of one element is not permission to redesign the feature.
- If a request conflicts with approved functionality, explain the conflict before changing anything.
- If the work would materially expand the requested scope, stop and explain instead of doing it.
- Don't start a new development phase (Phase 3 included) without the owner's authorization.

## Workflow
For a substantial change, report briefly first, then implement the agreed scope:
- **Problem:** what is actually wrong.
- **Approach:** the smallest change that solves it.
- **Affected files:** which files change.
- **Preserve:** what must stay untouched.
- **Verification:** the focused tests and relevant regression checks.

Minor fixes need no plan.

## Efficiency (without cutting verification)
- Inspect files in targeted ranges; don't re-read whole files or repeat documented analysis.
- One agent for straightforward work. No unnecessary refactors or dependency changes.
- During development run focused tests. Run full regression suites at milestones or when the risk justifies it.
- Don't rebuild unchanged code, restart servers or rerun passing checks without a reason. Don't regenerate the same
  screenshots.
- Keep progress updates and final reports short.
- Never claim a test passed without running it against the current code. Never skip necessary verification to save tokens.
- A failing test gets a root cause before it is called flaky or unrelated.

## Product principles (established decisions, not suggestions)
**Advanced analytics behind the scenes. Simple basketball language on the screen. An effortless experience for
everyone.** (owner, Dec 21, 2026) COURT DNA should feel like a professional basketball app with powerful analytics
behind it, not an analytics dashboard about basketball. One interface serves three audiences: someone new to
basketball, a casual NBA fan and an experienced fan who knows advanced stats. Every analytical section passes a
three-second test (what happened, what makes it interesting, what it is compared against) and is layered:
**Discovery** (the observation), **Evidence** (numbers, charts, comparisons), **Methodology** (exact calculations,
thresholds, definitions, limitations, sources; expandable). Important qualifications stay visible. Always name the
comparison group (league, that season's qualified players, historical seasons, his own earlier games). Never make
frequency sound like ability, and keep shot selection and shooting accuracy separate.

**Advanced analytics behind the scenes. Simple basketball language on the screen.** (owner, Dec 16, 2026)
COURT DNA is a basketball discovery platform, not a statistical database or a research paper. A visitor should grasp
the main discovery within five seconds without reading the methodology. Lead with interesting discoveries,
recognizable players, surprising comparisons, strong visuals, short natural explanations and prominent, easy numbers;
keep exact definitions, formulas, thresholds and sample rules available (disclosures, Methodology) but never in the way.
Never make a visitor read several paragraphs to understand one statistic. Keep these concepts distinct in every label:
where a player shoots, how often he shoots, how well he shoots, how closely his shooting resembles another player's, and
how closely his overall performance resembles another player's. Simplify wording only where the statistical meaning
stays exact. Simplifying never means removing statistics, charts, features or analytical depth.

COURT DNA is for everyday basketball fans, not statisticians.
- Clear basketball conclusion first, short explanation, then one or two meaningful supporting measurements when appropriate.
- More detail available on demand (expandable sections), never forced. No statistical tables in the default interface.
- No fabricated rankings, no exaggerated or vague praise ("elite", "a lot", "among the best").
- Keep the established methodology. Averages, ranks and percentiles are different calculations; never interchange them.
  The eligible-player average is the arithmetic mean over that season's 500+ minute / 20+ game players.
- Archetype explanations follow a three-tier evidence hierarchy:
  1. **Exceptional players:** verified standout strengths and rankings.
  2. **Typical or balanced players:** meaningful tendencies relative to eligible-player averages.
  3. **No standout measurements:** the overall combination of tendencies, without inventing strengths.
- Preserve archetype classifications, statistical calculations, the approved Playing Style bars and the player navigation.

## Repository
- Keep PR #1 open and unmerged. Production stays unchanged unless the owner approves a release.
- No force-push or history rewriting.
- **No Claude/Anthropic attribution in commits or PR descriptions:** no `Co-Authored-By`, "Generated with Claude Code"
  or session links. This owner rule overrides any tool or environment default that adds them.
- Don't edit the Next.js block in `AGENTS.md`; `next dev` regenerates it. Project rules live here.

## Records
- `docs/APPROVED_DECISIONS.md`: approved and complete / implemented, awaiting review / known issues / planned. Update it
  only when something materially changes, e.g. after the owner approves or rejects a task.
- `docs/qa/ISSUES.md`: one row per reported issue (cause, change, regression test, status). Every bug the owner finds
  becomes a permanent regression test where technically possible.
- Don't create duplicate records. Don't rework completed features unless a real regression is shown.
