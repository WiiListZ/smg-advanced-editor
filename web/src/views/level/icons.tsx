// The icon of each thing in the lists: by kind, and by what it does for gravity, areas and objects.
import { ArrowDownToLine, Box, CircleDollarSign, CircleOff, CloudFog, Cone, Cuboid, Cylinder, Disc, DoorOpen, Droplets, Eye, Film, Flag, Flower2, Footprints, Gem, Globe, Hand, Lightbulb, MessageSquare, Moon, Mountain, Music, Orbit, Pill, Rocket, Route, Skull, Sparkles, Star, ToggleRight, Torus, UserRound, Video, Volume2, Wind, type LucideIcon } from "lucide-react";
import { KIND_ICON } from "@/app/common";
import { isSky } from "../../../js/data/object-models.js";

const pick = (list: [RegExp, LucideIcon][], other: LucideIcon) => (name: string) => list.find(([re]) => re.test(name))?.[1] || other;
export const gravityIcon = pick([[/^ZeroGravity/, CircleOff], [/InBox/, Box], [/InCylinder|Barrel/, Cylinder], [/Point/, Globe], [/Cube/, Cuboid], [/Segment/, Pill], [/Torus/, Torus], [/Disk/, Disc], [/Cone/, Cone], [/Wire/, Route], [/Plane/, ArrowDownToLine]], ArrowDownToLine);
export const areaIcon = pick([[/^Water|^Ocean|^Falls/, Droplets], [/^BlackHole/, Orbit], [/^Death|^DarkMatter/, Skull], [/^Switch|SwitchArea/, ToggleRight], [/Light|^Bloom|^SimpleBloom|^LensFlare|^Glare/, Lightbulb], [/Bgm/, Music], [/Sound|^Audio|SeCube|SeCylinder/, Volume2], [/Message|Guidance|StoryBook/, MessageSquare], [/Camera/, Video], [/^Restart/, Flag], [/Warp|ChangeStage|SceneChange/, DoorOpen], [/Fog|Haze|DepthOfField|ScreenBlur/, CloudFog], [/ViewGroup|ClipDraw|NonSleep/, Eye], [/PlaneMode|TowerMode|Mercator/, Footprints], [/PullBack|Move|Dash/, Wind], [/Forbid|Prohibit|Cancel/, Hand]], Box);
const objectIcon = pick([[/^MovieStarter$/, Film], [/^BlackHole(Cube)?$/, Orbit], [/Coin/, CircleDollarSign], [/^(Power|Grand|Green)Star(?!Halo)|^ExterminationPowerStar/, Star], [/^StarPiece/, Sparkles], [/SpinDriver|Launcher|RocketTico/, Rocket], [/Planet$|^Asteroid/, Globe], [/Flower|Grass|^Plant|Tree/, Flower2], [/^(Kinopio|Peach|Luigi|Tico|Rosetta|Rabbit|HoneyBee|Penguin|Caretaker|Butler|Luma|Monte|MoonRabbit|Dreamer|Yoshi)/, UserRound], [/Crystal|Gem/, Gem], [/Switch/, ToggleRight], [/Mountain|Rock/, Mountain], [/SignBoard/, MessageSquare]], KIND_ICON.object);
/** The icon of a row of one kind. */
export function iconOf(kind: string, name = ""): LucideIcon {
  if (kind === "gravity") return gravityIcon(name); if (kind === "area") return areaIcon(name); if (kind === "object") return isSky(name) ? Moon : objectIcon(name);
  return KIND_ICON[kind] || Box;
}
