// What the tracks of a cutscene are called, and what one thing on the time line does, in a few words.
import { Camera, Columns2, Film, PersonStanding, Sparkles, Users, Volume2, type LucideIcon } from "lucide-react";
import { ed } from "@/app/editor";
import { nameTitle, placePrefix, scene, type Kind } from "@/app/cutscene";
import { spaced } from "../../../js/core/names.js";
import { actionKind, actionName, wipeName } from "../../../js/data/cutscene-words.js";
import { effectTitle } from "../../../js/formats/sounds.js";
import { trackTitle } from "../../../js/core/music.js";

export const TRACK: Record<Kind, { label: string; one: string; icon: LucideIcon; color: string; text: string }> = {
  time: { label: "Steps", one: "Step", icon: Film, color: "#ff8fa3", text: "What happens one after another. A step has a length, and what begins with it moves along with it." },
  subpart: { label: "Delays", one: "Delay", icon: Columns2, color: "#c9b0ff", text: "For what begins a while after its step does. The editor makes and removes them by itself." },
  camera: { label: "Shots", one: "Shot", icon: Camera, color: "#ff6b6b", text: "What the camera shows, until the next shot." },
  player: { label: "Mario", one: "Mario", icon: PersonStanding, color: "#ffb04d", text: "Where Mario stands and which animation he plays." },
  action: { label: "Characters", one: "Action", icon: Users, color: "#8fd46a", text: "What characters and objects do." },
  sound: { label: "Sound", one: "Sound", icon: Volume2, color: "#ff9dff", text: "Music and sound effects." },
  wipe: { label: "Fades", one: "Fade", icon: Sparkles, color: "#7fc8ff", text: "The picture closes to black or white, and opens again." },
};
const list = (all: any[], none: string) => all.filter(Boolean).join(", ") || none;
/** Places made by moving somebody in the picture have a name only the tables need. */
export const placeTitle = (n: string): string => (scene.item && n.startsWith(String(scene.item.sheet).replace(/[^A-Za-z0-9]/g, "") || "Scene") ? "the place set in the picture" : nameTitle(n));
const goes = (n: string) => { const at = placeTitle(n); return at.startsWith("the place set") ? "changes place" : `changes place (${at})`; };
/** A fade in a few words. */
const fades = (r: any) => { const name = wipeName(r.WipeName), how = r.WipeType >= 2 ? " at once" : ""; return r.WipeType % 2 ? `Closes${how}${name === "Black fade" ? " to black" : name === "White fade" ? " to white" : `: ${name}`}` : `Opens${how}${name === "Black fade" ? " from black" : name === "White fade" ? " from white" : `: ${name}`}`; };
/** What one thing on the time line does, without saying who does it. */
export function doing(kind: Kind, r: any): string {
  if (kind === "time") return nameTitle(r.PartName); if (kind === "subpart") return nameTitle(r.SubPartName);
  if (kind === "camera") return r.AnimCameraName ? (scene.item && r.AnimCameraName.toLowerCase().startsWith(`${placePrefix(scene.item.sheet)}cam`.toLowerCase()) ? "The camera moves" : `Flies: ${spaced(r.AnimCameraName.replace(/\.canm$/i, ""))}`) : `Looks at ${nameTitle(r.CameraTargetName) || "Mario"}`;
  if (kind === "player") return list([r.PosName && goes(r.PosName), r.BckName && `plays ${spaced(r.BckName)}`, r.Visible === 0 && "hidden", r.Visible === 1 && "seen again"], "choose what he does");
  if (kind === "action") { const k = actionKind(ed.game.id, r.ActionType) || "", only = /^only/.test(k); return list([!only && (k === "own" ? "plays its own part" : String(actionName(r.ActionType, ed.game.id)).toLowerCase()), r.AnimName && `plays ${spaced(r.AnimName)}`, r.PosName && goes(r.PosName)], "choose what it does"); }
  if (kind === "sound") return list([r.Bgm && trackTitle(r.Bgm), r.SystemSe && effectTitle(r.SystemSe), r.ActionSe && effectTitle(r.ActionSe), r.BgmWipeoutFrame >= 0 && "music fades out", r.ReturnBgm > 0 && "music comes back", r.AllSoundStopFrame >= 0 && "silence"], "choose a sound");
  return fades(r);
}
export const saying = (kind: Kind, r: any): string => (kind === "player" ? `Mario ${doing(kind, r)}` : kind === "action" ? `${nameTitle(r.CastName) || "Somebody"} ${doing(kind, r)}` : doing(kind, r));
/** The name of its tables, with the names players know instead of the ones the makers used. */
const KNOWN: [RegExp, string][] = [[/Appere|Appear(?!s)|Apr$/g, "Appears"], [/Begoman/g, "Topman"], [/Chiko|Tico/g, "Luma"], [/Ross?etta/g, "Rosalina"], [/Butler/g, "Polari"], [/Koopa ?Jr/g, "BowserJr"], [/Koopa/g, "Bowser"], [/Teresa/g, "Boo"], [/EarthenPipe/g, "WarpPipe"], [/BattanKing/g, "WhompKing"], [/G(cap)?SpinDriver|SpinDriver/g, "SlingStar"], [/GCapture/g, "PullStar"], [/HoneyQueen/g, "QueenBee"], [/MarioFaceShip|MarioFacePlanet/g, "StarshipMario"], [/Demo/g, ""]];
export const titleOfItem = (c: any): string => { if (c.own && c.places?.[0]?.[1]) return c.places[0][1]; let n = String(c.sheet); for (const [a, b] of KNOWN) n = n.replace(a, b); return spaced(n || c.sheet).replace(/^./, (x: string) => x.toUpperCase()); };

/** The videos of Galaxy 1's story, by what they show. */
export const movieTitle = (m: string) => { const luigi = /Luigi$/.test(m), n = m.replace(/Luigi$/, ""); return ((({ PrologueA: "The Star Festival", PrologueB: "Bowser takes the castle", FinalBattle: "Towards the last battle", EpilogueA: "After the last battle", EndingA: "Ending", EndingB: "Ending with Rosalina" }) as any)[n] || spaced(n)) + (luigi ? " (with Luigi)" : ""); };
