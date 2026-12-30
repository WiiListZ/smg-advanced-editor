// Floating bar over the 3D view while capturing a camera shot for a Lua cutscene script.
import * as React from "react";
import { Camera, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Kbd as Key } from "@/components/ui/kbd";
import { shotCapture, useShotCapture } from "@/app/shot-capture";

export function CaptureBar() {
  const job = useShotCapture();
  if (!job) return null;
  return (
    <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex justify-center" data-capture-bar>
      <div className="pointer-events-auto flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border bg-popover px-3 py-2 text-xs shadow">
        <span className="flex items-center gap-1.5 font-medium"><Camera className="size-4" />Frame the 3D view for {job.label}</span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
          <span>Right-drag: look</span>
          <span>Click view + <Key>W</Key> <Key>A</Key> <Key>S</Key> <Key>D</Key> <Key>Q</Key> <Key>E</Key> fly</span>
        </span>
        <span className="flex items-center gap-1.5">
          <Button size="sm" variant="ghost" className="h-7" onClick={() => shotCapture.cancel()}><X />Cancel (Esc)</Button>
          <Button size="sm" className="h-7" data-capture-confirm onClick={() => shotCapture.capture()}><Check />Capture shot (Enter)</Button>
        </span>
      </div>
    </div>
  );
}
