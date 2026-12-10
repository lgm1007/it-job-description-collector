// The search conditions, kept in the URL so a search can be bookmarked and the back button works.

export type Filters = {
  q: string;
  exclude: string;
  titleOnly: boolean;
  years: string; // "" means any
  region: string[];
  district: string[];
  source: string[]; // empty means all
  days: string; // "" means any
  stack: string[]; // any of these
  // Hiring steps, each narrowed to the outcomes chosen for it (see stepOutcomes): the process includes
  // the step (steps), is known and lacks it (noSteps), or isn't described at all (unknownSteps).
  steps: string[];
  noSteps: string[];
  unknownSteps: string[];
  sort: "latest" | "deadline";
  dedupe: boolean;
  page: number;
};

export const NO_FILTERS: Filters = {
  q: "",
  exclude: "",
  titleOnly: false,
  years: "",
  region: [],
  district: [],
  source: [],
  days: "",
  stack: [],
  steps: [],
  noSteps: [],
  unknownSteps: [],
  sort: "latest",
  dedupe: true,
  page: 1,
};

export function parseFilters(search: string): Filters {
  const p = new URLSearchParams(search);
  const list = (key: string) =>
    (p.get(key) ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  const steps = list("step");
  const noSteps = list("no_step");
  const unknownSteps = list("unknown_step");
  // A step with every outcome chosen narrows nothing.
  const narrows = (s: string) => !(steps.includes(s) && noSteps.includes(s) && unknownSteps.includes(s));
  return {
    q: p.get("q") ?? "",
    exclude: p.get("exclude") ?? "",
    titleOnly: p.get("title_only") === "1",
    years: p.get("years") ?? "",
    region: list("region"),
    district: list("district"),
    source: list("source"),
    days: p.get("days") ?? "",
    stack: list("stack"),
    steps: steps.filter(narrows),
    noSteps: noSteps.filter(narrows),
    unknownSteps: unknownSteps.filter(narrows),
    sort: p.get("sort") === "deadline" ? "deadline" : "latest",
    dedupe: p.get("dedupe") !== "0",
    page: Math.max(1, parseInt(p.get("page") ?? "1", 10) || 1),
  };
}

export function filtersToQuery(f: Filters): string {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.exclude) p.set("exclude", f.exclude);
  if (f.titleOnly) p.set("title_only", "1");
  if (f.years !== "") p.set("years", f.years);
  if (f.region.length) p.set("region", f.region.join(","));
  if (f.district.length) p.set("district", f.district.join(","));
  if (f.source.length) p.set("source", f.source.join(","));
  if (f.days) p.set("days", f.days);
  if (f.stack.length) p.set("stack", f.stack.join(","));
  if (f.steps.length) p.set("step", f.steps.join(","));
  if (f.noSteps.length) p.set("no_step", f.noSteps.join(","));
  if (f.unknownSteps.length) p.set("unknown_step", f.unknownSteps.join(","));
  if (f.sort !== "latest") p.set("sort", f.sort);
  if (!f.dedupe) p.set("dedupe", "0");
  if (f.page > 1) p.set("page", String(f.page));
  return p.toString();
}

/** The region a district belongs to: "서울 강남구" -> "서울". */
export function regionOf(district: string): string {
  return district.split(" ", 1)[0];
}

/** The chosen districts that still belong to a chosen region. */
export function districtsWithin(regions: string[], districts: string[]): string[] {
  return districts.filter((d) => regions.includes(regionOf(d)));
}

export type StepOutcome = "has" | "lacks" | "unknown";
type StepLists = Pick<Filters, "steps" | "noSteps" | "unknownSteps">;
const OUTCOME_LISTS = { has: "steps", lacks: "noSteps", unknown: "unknownSteps" } as const;
const OUTCOMES = Object.keys(OUTCOME_LISTS) as StepOutcome[];

/** The outcomes chosen for a hiring step: a posting passes when it has one of them. None: every posting. */
export function stepOutcomes(f: StepLists, key: string): StepOutcome[] {
  return OUTCOMES.filter((o) => f[OUTCOME_LISTS[o]].includes(key));
}

/** Chooses or unchooses one outcome of a step; null unchooses them all. All three count as none. */
export function toggleStepOutcome(f: StepLists, key: string, outcome: StepOutcome | null): StepLists {
  const chosen = new Set(outcome === null ? [] : stepOutcomes(f, key));
  if (outcome !== null && !chosen.delete(outcome)) chosen.add(outcome);
  if (chosen.size === OUTCOMES.length) chosen.clear();
  const list = (o: StepOutcome) => {
    const now = f[OUTCOME_LISTS[o]];
    if (!chosen.has(o)) return now.filter((k) => k !== key);
    return now.includes(key) ? now : [...now, key];
  };
  return { steps: list("has"), noSteps: list("lacks"), unknownSteps: list("unknown") };
}

/** The arguments of public.search_jobs. */
export function searchArgs(f: Filters, size: number) {
  return {
    p_q: f.q || null,
    p_exclude: f.exclude || null,
    p_title_only: f.titleOnly,
    p_regions: f.region.length ? f.region : null,
    p_districts: f.district.length ? f.district : null,
    p_years: f.years === "" ? null : Number(f.years),
    p_sources: f.source.length ? f.source : null,
    p_days: f.days ? Number(f.days) : null,
    p_stacks: f.stack.length ? f.stack : null,
    p_steps: f.steps.length ? f.steps : null,
    p_no_steps: f.noSteps.length ? f.noSteps : null,
    p_unknown_steps: f.unknownSteps.length ? f.unknownSteps : null,
    p_sort: f.sort,
    p_dedupe: f.dedupe,
    p_page: f.page,
    p_size: size,
  };
}
