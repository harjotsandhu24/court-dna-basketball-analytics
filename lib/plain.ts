/**
 * Plain-English names and one-line explanations for the stats COURT DNA shows, written for a fan who knows
 * basketball but not analytics. The precise stat name and definition stay available behind "Details"; nothing
 * here changes a calculation. Keys match lib/config.ts SIMILARITY_FEATURES.
 */
export interface PlainTerm {
  /** Short label used on charts. */
  name: string;
  /** One sentence in everyday basketball words. */
  plain: string;
  /** The official stat name, shown in Details. */
  stat: string;
  /** Precise definition, shown in Details. */
  precise: string;
}

export const PLAIN_FEATURES: Readonly<Record<string, PlainTerm>> = {
  pts_per_100_poss: { name: "Scoring", plain: "How much he scores, adjusted for how fast his team plays.", stat: "Points per 100 possessions", precise: "Points per 100 team possessions while he's on the floor. A possession is one trip down the floor; counting per 100 puts fast and slow teams on equal footing." },
  usg_percent: { name: "Share of plays", plain: "How many of his team's plays end with his shot, free throws or turnover.", stat: "Usage rate (USG%)", precise: "Estimated share of team plays he finishes (field-goal attempts, free-throw trips, turnovers) while on the floor." },
  ts_percent: { name: "Shooting efficiency", plain: "How efficiently he scores, counting threes and free throws.", stat: "True shooting % (TS%)", precise: "Points ÷ (2 × (field-goal attempts + 0.44 × free-throw attempts))." },
  f_tr: { name: "Getting to the line", plain: "How often he draws free throws compared with how often he shoots.", stat: "Free-throw rate (FTr)", precise: "Free-throw attempts ÷ field-goal attempts." },
  avg_dist_fga: { name: "Shot distance", plain: "How far from the basket his shots come from, on average.", stat: "Average shot distance", precise: "Average distance of his field-goal attempts from the basket, in feet." },
  percent_fga_from_x0_3_range: { name: "Shots at the rim", plain: "How many of his shots come right at the basket.", stat: "Share of shots from 0–3 feet", precise: "Share of field-goal attempts taken less than 3 feet from the basket." },
  percent_fga_from_x3p_range: { name: "Three-pointers", plain: "How many of his shots are threes.", stat: "Three-point attempt share", precise: "Three-point attempts ÷ field-goal attempts." },
  ast_percent: { name: "Passing", plain: "How many of his teammates' baskets he sets up while he's on the floor.", stat: "Assist rate (AST%)", precise: "Estimated share of teammates' field goals he assisted while on the floor." },
  tov_percent: { name: "Turnovers", plain: "How often his plays end in a turnover.", stat: "Turnover rate (TOV%)", precise: "Turnovers per 100 plays he finishes: TOV ÷ (FGA + 0.44 × FTA + TOV)." },
  trb_percent: { name: "Rebounding", plain: "How many of the available rebounds he grabs while he's on the floor.", stat: "Rebound rate (TRB%)", precise: "Estimated share of available rebounds (both ends) he gets while on the floor." },
  stl_percent: { name: "Steals", plain: "How often opponents' possessions end with his steal.", stat: "Steal rate (STL%)", precise: "Estimated share of opponent possessions that end in his steal while on the floor." },
  blk_percent: { name: "Blocks", plain: "How many of opponents' two-point shots he blocks.", stat: "Block rate (BLK%)", precise: "Estimated share of opponents' two-point attempts he blocks while on the floor." },
};

/** The one idea behind Style Match, in a sentence a first-time visitor can read once. */
export const STYLE_MATCH_PLAIN =
  "Style Match compares 12 stats that describe how someone plays (scoring, shot locations, passing, rebounding and defense), each measured against players from his own season. 100 means identical numbers.";

/** How to read a standing bar (a season-relative z-score) without knowing the term. */
export const STANDING_PLAIN = "Middle line = average player that season. Longer bar to the right = more of it; to the left = less.";
