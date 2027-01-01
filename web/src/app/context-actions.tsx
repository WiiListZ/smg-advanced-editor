// Actions for the right-click menus of the 3D view and the list.
import { ArrowDownToLine, Box, BrickWall, Camera, ClipboardPaste, Copy, CopyPlus, Crosshair, FlipVertical2, Focus, KeyboardMusic, Layers, ListChecks, MessageSquareText, Paintbrush, Play, Plus, Repeat, Rocket, Route, SwatchBook, Trash2, Unplug, FileCode2, Volume2, type LucideIcon } from "lucide-react";
import { openScript } from "@/views/code/Scripts";
import { ARPEGGIO_OF } from "../../js/data/arpeggios.js";
import { OWN } from "../../js/data/own-objects.js";
import { makeUnique } from "@/views/models/Unique";
import { collision } from "./collision";
import { dialogs } from "./dialogs-store";
import { canAddZones, makeZoneUnique, takeZoneOut } from "./zones";
import { canFly, flight } from "./flight";
import { ed } from "./editor";

export interface Action { label?: string; icon?: LucideIcon; shortcut?: string; onSelect?: () => void; disabled?: boolean; destructive?: boolean; separator?: boolean }
function collisionActions(): Action[] {
  const none = !collision.count;
  return [
    { label: "Duplicate the triangles", icon: CopyPlus, shortcut: "Ctrl+D", onSelect: () => collision.duplicate(), disabled: none },
    { label: "Flip normal", icon: FlipVertical2, onSelect: () => collision.flip(), disabled: none },
    { label: "Focus", icon: Crosshair, shortcut: "F", onSelect: () => collision.focus(), disabled: none },
    { label: "Select the joined surface of this type", icon: ListChecks, onSelect: () => collision.grow("fill"), disabled: none },
    { label: "Select the flat area", icon: ListChecks, onSelect: () => collision.grow("plane"), disabled: none },
    { label: "Select the whole material", icon: SwatchBook, onSelect: () => collision.grow("material"), disabled: none },
    { separator: true },
    { label: "Paint collision", icon: Paintbrush, onSelect: () => collision.startPaint() },
    { label: "Close the collision", icon: Box, shortcut: "Esc", onSelect: () => collision.stop() },
    { separator: true },
    { label: "Delete the triangles", icon: Trash2, shortcut: "Del", onSelect: () => collision.remove(), disabled: none },
  ];
}
export function contextActions(): Action[] {
  if (collision.tool === "select" && !collision.stage) return collisionActions();
  const e = ed.selection[0], many = ed.selection.length, items: Action[] = [], modelled = e && ["object", "mappart", "child"].includes(e.kind);
  if (e?.kind === "point" || e?.kind === "path") items.push({ label: e.kind === "point" ? "Add a point after this one" : "Add a point at the end", icon: Plus, shortcut: "A", onSelect: () => ed.addPoint() });
  if (e?.kind === "point") items.push({ label: "Select the whole path", icon: Route, onSelect: () => ed.select([e.path!]) });
  if (e?.kind === "path") items.push({ label: "Turn the path around", icon: Repeat, onSelect: () => ed.reversePath(e) });
  if (many === 1 && canFly(e)) { items.push({ label: "Fly its path", icon: Rocket, onSelect: () => void flight.record(e) }); if (ed.viewport.flightOf(e)) items.push({ label: "Watch its flight", icon: Play, onSelect: () => void flight.watch(e) }); }
  if (e?.kind === "camarea" || (e && e.row.CameraSetId >= 0) || e?.kind === "start") items.push({ label: "Open its camera", icon: Camera, onSelect: () => ed.openCameraOf(e) });
  if (e && e.row.MessageId >= 0) items.push({ label: "Open what it says", icon: MessageSquareText, onSelect: () => void ed.openMessageOf(e) });
  if (e?.kind === "zone") items.push({ label: "Edit this zone alone", icon: Focus, onSelect: () => ed.editZone(e.row.name) });
  if (e?.kind === "zone" && many === 1 && canAddZones()) items.push({ label: "Make it unique…", icon: CopyPlus, onSelect: () => void makeZoneUnique(e.row.name) }, { label: "Take the zone out of the galaxy", icon: Unplug, onSelect: () => takeZoneOut(e.row.name) });
  if (many === 1 && OWN.has(e.row.name)) items.push({ label: "Open its script…", icon: FileCode2, onSelect: () => openScript(e.row.name) });
  if (modelled && many === 1) items.push({ label: "Open its model…", icon: Box, onSelect: () => ed.openModel(e.row.name, [e]) }, { label: "Edit its textures…", icon: Paintbrush, onSelect: () => ed.openTextures(e.row.name, [e]) }, { label: "Edit its sounds…", icon: Volume2, onSelect: () => ed.openSounds(e.row.name, [e]) }, ...(ARPEGGIO_OF[e.row.name] ? [{ label: "Edit its musical effect…", icon: KeyboardMusic, onSelect: () => ed.openArpeggio(ARPEGGIO_OF[e.row.name]) }] : []), { label: "Edit its collision", icon: BrickWall, onSelect: () => void collision.open(e) }, { label: "Edit its collision in a window…", icon: BrickWall, onSelect: () => ed.openCollision(e.row.name, [e]) }, { label: "Add or remove its collision…", icon: BrickWall, onSelect: () => void dialogs.open("objectCollision", { entry: e }) });
  if (modelled && ed.selection.every((x) => x.row.name === e.row.name)) items.push({ label: many > 1 ? `Make these ${many} unique…` : "Make it unique…", icon: CopyPlus, onSelect: () => void makeUnique(e.row.name, [...ed.selection]) });
  if (e && ed.stage && e.kind !== "point" && e.kind !== "path") items.push({ label: `Select every "${ed.titleOf(e)}"`, icon: ListChecks, onSelect: () => ed.selectSame("name") });
  if (items.length) items.push({ separator: true });
  items.push(
    { label: "Copy", icon: Copy, shortcut: "Ctrl+C", onSelect: () => ed.copy(), disabled: !e },
    { label: "Paste", icon: ClipboardPaste, shortcut: "Ctrl+V", onSelect: () => ed.paste(), disabled: !ed.clipboard.length },
    { label: "Duplicate", icon: Plus, shortcut: "Ctrl+D", onSelect: () => ed.duplicate(), disabled: !e },
    { label: "Snap to ground", icon: ArrowDownToLine, shortcut: "G", onSelect: () => ed.drop(), disabled: !e || e.kind === "path" },
    { label: "Focus", icon: Crosshair, shortcut: "F", onSelect: () => ed.viewport.focus(), disabled: !e },
    { label: "Select all of this kind", icon: ListChecks, onSelect: () => ed.selectSame("kind"), disabled: !e },
    { label: "Select everything shown", icon: Layers, shortcut: "Ctrl+A", onSelect: () => ed.selectAll() },
    { separator: true },
    { label: "Delete", icon: Trash2, shortcut: "Del", onSelect: () => ed.removeSelected(), disabled: !e },
  );
  return items;
}
