// What becomes of several modules in C++ at once: which script each goes into, and what happens to the
// scripts that were made from C++ before.
import { convertModules, madeFrom, together } from "./index.js";
import { clashes } from "../kamek.js";

const same = (a, b) => a.trimEnd() === b.trimEnd(), touch = (r, k) => clashes([{ name: "a", kamek: r.kamek }, { name: "b", kamek: k.kamek, objects: k.objects }]).length > 0;
/** A field of ModuleInfo.json as text: some modules have a list of authors. */
export const said = (v) => [v].flat().filter((x) => typeof x === "string").join(", ").trim();
/** What a pack says about itself when it is made from modules. */
export function infoOf(modules) {
  const one = (k) => [...new Set(modules.map((m) => said(m.info?.[k])).filter(Boolean))]; return { version: modules.length === 1 ? one("Version")[0] || "" : "", author: one("Author").join(", "), description: modules.length === 1 ? one("Description")[0] || "" : modules.map((m) => `${m.name}: ${said(m.info?.Description).split("\n")[0]}`.replace(/: $/, "")).join("\n") };
}
/**
 * list: [{ m, r }] with what convertModule gave. kept: the scripts that go into the game, [{ name, text, kamek, objects }].
 * → { jobs: [{ parts: [{ m, r }], modules, r, into, again, shared, against }], inside: [module] }
 * into: the script that is there already and gets the new text, because it was made from the same module or has the same library in it.
 * again: only the same module once more. against: scripts it cannot live with, which somebody has to look at.
 */
export function plan(list, { kept = [], ...o }) {
  const { groups, inside } = together(list), make = (modules, one) => (modules.length === 1 && one ? one : convertModules(modules, o)), left = kept.map((k) => ({ ...k, from: madeFrom(k.text) }));
  const jobs = groups.map((parts) => ({ parts, modules: parts.map((x) => x.m), r: make(parts.map((x) => x.m), parts[0].r), into: null, again: false, against: [] }));
  for (const job of jobs) {
    for (const k of left) {
      if (k.used || k === job.into) continue; const twice = !!k.from && k.from.some((n) => job.parts.some((x) => x.m.name === n)); if (!twice && !touch(job.r, k)) continue;
      const old = k.from?.map((n) => job.modules.find((m) => m.name === n) || o.all.find((m) => m.name === n)), all = old?.every(Boolean) ? [...new Set([...old, ...job.modules])] : null;
      // A script somebody wrote in by hand is left as it is, unless it is the very same module once more.
      if (!all || job.into || (all.length > job.modules.length && !same(make(old).text, k.text))) { job.against.push(k.name); continue; }
      job.into = k; job.again = all.length === old.length; k.used = true; if (all.length !== job.modules.length || old.some((m, i) => m !== job.modules[i])) { job.modules = all; job.r = make(all); }
    }
    job.into = job.into?.name || null; job.shared = job.modules.length > 1 ? job.r.with : [];
  }
  return { jobs, inside: inside.map((x) => x.m) };
}
/** A name for the script of a job, free among those taken. */
export function nameOfJob(modules) { const [a, b] = modules.map((m) => m.name.trim()); return modules.length === 1 ? a : modules.length === 2 && a.length + b.length < 30 ? `${a} and ${b}` : `${a.slice(0, 24)} and others`; }
