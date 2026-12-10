import assert from "node:assert/strict";
import { test } from "node:test";

import {
  districtsWithin,
  filtersToQuery,
  NO_FILTERS,
  parseFilters,
  regionOf,
  searchArgs,
  stepOutcomes,
  toggleStepOutcome,
} from "./filters.ts";

test("no conditions make an empty query and back", () => {
  assert.equal(filtersToQuery(NO_FILTERS), "");
  assert.deepEqual(parseFilters(""), NO_FILTERS);
});

test("conditions survive the round trip through the URL", () => {
  const filters = {
    ...NO_FILTERS,
    q: "kotlin spring",
    exclude: "si",
    titleOnly: true,
    years: "0",
    region: ["서울", "경기"],
    district: ["서울 강남구"],
    source: ["wanted", "jumpit"],
    days: "7",
    stack: ["C++", "Node.js", "C#"],
    steps: ["interview1"],
    noSteps: ["coding", "assignment"],
    unknownSteps: ["coding", "interview1"],
    sort: "deadline" as const,
    dedupe: false,
    page: 3,
  };
  assert.deepEqual(parseFilters(`?${filtersToQuery(filters)}`), filters);
});

test("bad URL values fall back to defaults", () => {
  const f = parseFilters("?page=abc&sort=oldest&region=,서울,,");
  assert.equal(f.page, 1);
  assert.equal(f.sort, "latest");
  assert.deepEqual(f.region, ["서울"]);
  assert.equal(parseFilters("?page=-2").page, 1);
  // A step with all three outcomes chosen narrows nothing, so it is dropped.
  const all = parseFilters("?step=coding,interview1&no_step=coding&unknown_step=coding");
  assert.deepEqual([all.steps, all.noSteps, all.unknownSteps], [["interview1"], [], []]);
});

test("empty conditions reach the database as null, and zero years stays zero", () => {
  const args = searchArgs(NO_FILTERS, 50);
  assert.equal(args.p_q, null);
  assert.equal(args.p_regions, null);
  assert.equal(args.p_years, null);
  assert.equal(args.p_days, null);
  assert.equal(args.p_stacks, null);
  assert.equal(args.p_steps, null);
  assert.equal(args.p_no_steps, null);
  assert.equal(args.p_unknown_steps, null);
  assert.equal(args.p_size, 50);
  assert.equal(searchArgs({ ...NO_FILTERS, years: "0" }, 50).p_years, 0);
});

test("districts stay chosen only while their region is", () => {
  assert.equal(regionOf("경기 성남시"), "경기");
  const districts = ["서울 강남구", "경기 성남시", "서울 마포구"];
  assert.deepEqual(districtsWithin(["서울", "경기"], districts), districts);
  assert.deepEqual(districtsWithin(["서울"], districts), ["서울 강남구", "서울 마포구"]);
  assert.deepEqual(districtsWithin([], districts), []);
});

test("hiring step outcomes are chosen and unchosen one at a time", () => {
  let f = toggleStepOutcome(NO_FILTERS, "coding", "lacks");
  assert.deepEqual(stepOutcomes(f, "coding"), ["lacks"]);
  f = toggleStepOutcome(f, "coding", "unknown");
  assert.deepEqual(stepOutcomes(f, "coding"), ["lacks", "unknown"]);
  assert.deepEqual(stepOutcomes(f, "assignment"), []);
  f = toggleStepOutcome({ ...f, ...toggleStepOutcome(f, "interview1", "has") }, "coding", "lacks");
  assert.deepEqual(f, { steps: ["interview1"], noSteps: [], unknownSteps: ["coding"] });
  // The third outcome makes every posting pass, the same as none.
  const g = toggleStepOutcome(toggleStepOutcome(f, "coding", "has"), "coding", "lacks");
  assert.deepEqual(stepOutcomes(g, "coding"), []);
  assert.deepEqual(g.steps, ["interview1"]);
  // 전체 unchooses them all and leaves other steps alone.
  assert.deepEqual(toggleStepOutcome(f, "coding", null), { steps: ["interview1"], noSteps: [], unknownSteps: [] });
});
