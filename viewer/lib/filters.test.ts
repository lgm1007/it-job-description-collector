import assert from "node:assert/strict";
import { test } from "node:test";

import { districtsWithin, filtersToQuery, NO_FILTERS, parseFilters, regionOf, searchArgs } from "./filters.ts";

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
  // A step can't be both required and ruled out.
  assert.deepEqual(parseFilters("?step=coding&no_step=coding,assignment").noSteps, ["assignment"]);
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
