// Conditions and actions of a conversation in words. With Galaxy Level Engine what "the character"
// decides or does is a list everyone shares: the first digit of the number says what, the rest how much.
import * as React from "react";
import { ed } from "@/app/editor";
import { Choice, FieldRow, ScrubNumber } from "@/app/fields";
import { CONDITIONS, conditionName, EVENTS, eventName } from "../../../js/formats/flow.js";
import { FLOW_ASKS, FLOW_DOES } from "../../../js/data/gle.js";
import { zoneTable } from "../../../js/core/gle.js";
import { saysChecks } from "../gle/parts";

/** Is this step one the engine reads its own way? */
export const isEngineStep = (n: any) => !!ed.gle && (n.type === "branch" ? n.condition === 1 : n.type === "event" && n.event < 2);
const listOf = (n: any) => (n.type === "branch" ? FLOW_ASKS : FLOW_DOES) as any[], partOf = (n: any) => listOf(n).find((x) => x[0] === n.arg >> 12);
export function stepWords(n: any): string {
  if (isEngineStep(n)) { const p = partOf(n), v = n.arg & 0xfff; if (p) return `${p[1]}${p[3] === null ? (p[0] ? "" : ` (${v})`) : `: ${Array.isArray(p[3]) ? p[3].find(([x]: any) => x === v)?.[1] ?? v : v}`}`; }
  const [names, i, name] = n.type === "branch" ? [CONDITIONS, n.condition, conditionName(n.condition)] : [EVENTS, n.event, eventName(n.event)]; return `${name}${(names as any)[i]?.[2] ? ` (${n.arg})` : ""}`;
}
export function EngineStep({ node, set }: { node: any; set: (v: any, key?: string) => void }) {
  const list = listOf(node), p = partOf(node), v = node.arg & 0xfff, put = (kind: number, value: number) => ((kind << 12) | (value & 0xfff)), main = ed.stage?.main, rows = (p?.[3] === "warp" ? zoneTable(main, "ChangeSceneListInfo") : p?.[3] === "check" ? zoneTable(main, "ScenarioSwitch") : null)?.rows as any[] | undefined;
  return <>
    <FieldRow label={node.type === "branch" ? "What is asked" : "What is done"} help={p?.[2] || undefined}><Choice name="what" number value={node.arg >> 12} options={list.map((x) => [x[0], x[1]])} onValue={(k) => set({ arg: put(k, 0) })} /></FieldRow>
    {(p?.[3] !== null || p?.[0] === 0) && <FieldRow label={Array.isArray(p?.[3]) ? "Which one" : p?.[3] === "warp" ? "Warp" : p?.[3] === "check" ? "Check" : p?.[3] && !["number", "power-up"].includes(p[3]) ? `How many: ${p[3]}` : "Number"} help={p?.[3] === "warp" ? "Its number in the warps of the galaxy." : p?.[3] === "check" ? "Its number in the checks of the galaxy." : undefined}>{Array.isArray(p?.[3]) ? <Choice name="which" number value={v} options={p[3]} onValue={(x) => set({ arg: put(node.arg >> 12, x) })} /> : rows?.length ? <Choice name="which" number value={v} options={rows.map((r, i) => [i, `${i}: ${p[3] === "warp" ? ed.galaxyTitle(r.GalaxyName) : saysChecks(r) || "Always passed"}`])} onValue={(x) => set({ arg: put(node.arg >> 12, x) })} /> : <ScrubNumber name="arg" int min={0} max={4095} value={v} onValue={(x, k) => set({ arg: put(node.arg >> 12, x) }, k)} />}</FieldRow>}
  </>;
}
