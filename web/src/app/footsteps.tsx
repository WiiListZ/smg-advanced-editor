// The footsteps of a surface, heard with the recordings of the open game.
import * as React from "react";
import { Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Hint } from "@/app/common";
import { ed } from "@/app/editor";
import { oneShot } from "@/app/player";
import { Sounds } from "../../js/core/sounds.js";
import { codesIn, SOUND_CODES } from "../../js/formats/pa.js";

const open = new WeakMap<any, Promise<any>>(), PACE = 0.32;
const sounds = (game: any) => { if (!open.has(game)) { const p = new Sounds(game).load(); open.set(game, p); p.catch(() => open.delete(game)); } return open.get(game)!; };
let stops: (() => void)[] = [], turn = 0;
/** Four steps on a surface. False: the game has none for it. */
export async function playSteps(code: number) {
  const mine = ++turn; stops.forEach((f) => f()); stops = []; const s = await sounds(ed.game); if (!s.hasStep(code)) return false;
  const steps = await Promise.all([0, 1, 2, 3].map((i) => s.step(code, i % 2 === 1))); if (mine !== turn) return true;
  steps.forEach((parts: any[], i) => { for (const p of parts) stops.push(oneShot(p.pcm, p.rate, { volume: p.volume, after: 0.02 + i * PACE })); }); return true;
}
/** The button that plays the steps of a surface. */
export function StepsButton({ code, className, disabled }: { code: number | null; className?: string; disabled?: boolean }) {
  const [on, setOn] = React.useState(false), [none, setNone] = React.useState(false), name = codesIn(SOUND_CODES, ed.game?.id).find((c: any) => c.value === code)?.name || "";
  React.useEffect(() => { let off = false; if (code !== null && ed.game) void sounds(ed.game).then((s) => { if (!off) setNone(!s.hasStep(code)); }).catch(() => { if (!off) setNone(true); }); return () => { off = true; }; }, [code, ed.game]);
  const play = async () => { if (code === null) return; try { if (await playSteps(code)) { setOn(true); setTimeout(() => setOn(false), PACE * 4000); } } catch (e) { ed.fail("The footsteps could not be played", e); } };
  return <Hint title={none ? "No footsteps" : "Hear the footsteps"} text={none ? `The game has no recording for ${name || "this surface"}.` : code === 0 ? "Without a choice the game uses the ones of Soil." : "Four steps, with the recordings of the game."}><span className={cn("inline-flex", className)}><Button type="button" size="icon-sm" variant="outline" data-play-steps={code ?? ""} aria-label={`Hear the footsteps${name ? ` of ${name}` : ""}`} disabled={disabled || none || code === null} onClick={() => void play()} className={cn("size-8", on && "border-foreground/50 bg-accent")}><Volume2 /></Button></span></Hint>;
}
