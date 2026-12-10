"use client";

import { Fragment } from "react";

import { type Filters, type StepOutcome, stepOutcomes } from "@/lib/filters";
import { STEPS, stepLabel } from "@/lib/format";

const STEP_MARKS: Record<StepOutcome, string> = { has: "", lacks: "!", unknown: "?" };

/** The current conditions, written out like a command. */
export default function QueryEcho({ filters: f }: { filters: Filters }) {
  const parts: [string, string][] = [];
  if (f.q) parts.push(["q", `"${f.q}"`]);
  if (f.exclude) parts.push(["not", `"${f.exclude}"`]);
  if (f.titleOnly) parts.push(["in", "title"]);
  if (f.stack.length) parts.push(["stack", f.stack.join(",")]);
  if (f.years !== "") parts.push(["exp", f.years === "0" ? "신입" : `${f.years}y`]);
  // '1차면접,!코딩테스트|?코딩테스트': every step, each in one of its chosen outcomes.
  const stepKeys = new Set([...STEPS.map((s) => s.key), ...f.steps, ...f.noSteps, ...f.unknownSteps]);
  const steps = [...stepKeys]
    .map((key) => stepOutcomes(f, key).map((o) => STEP_MARKS[o] + stepLabel(key)).join("|"))
    .filter(Boolean);
  if (steps.length) parts.push(["step", steps.join(",")]);
  if (f.region.length) parts.push(["region", f.region.join(",")]);
  // With several regions, '중구' alone wouldn't say which one.
  if (f.district.length)
    parts.push(["district", f.district.map((d) => (f.region.length > 1 ? d : d.split(" ")[1])).join(",")]);
  if (f.source.length) parts.push(["site", f.source.join(",")]);
  if (f.days) parts.push(["since", `${f.days}d`]);
  if (f.sort !== "latest") parts.push(["sort", f.sort]);
  if (!f.dedupe) parts.push(["merge", "off"]);
  if (f.page > 1) parts.push(["page", String(f.page)]);
  return (
    <code className="echo">
      <span className="cmd">jobs</span>
      <span className="arrow">▸</span>
      {parts.map(([key, value]) => (
        <Fragment key={key}>
          <span className="k">{key}=</span>
          <span className="v">{value}</span>
        </Fragment>
      ))}
      <span className="cursor"></span>
    </code>
  );
}
