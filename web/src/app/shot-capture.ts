// Temporary 3D camera capture mode: lets the visual Lua cutscene builder (or any Lua script)
// jump to the open galaxy's 3D view, fly to the exact camera framing wanted, and capture eye/target/fov.
import * as React from "react";
import { ed, type Workspace } from "./editor";

export interface CapturedShot {
  eye: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface CaptureJob {
  label: string;
  returnTo: Workspace;
  onCapture: (shot: CapturedShot) => void;
  onCancel?: () => void;
}

/** Reads the current 3D viewport camera as { eye, target, fov } using raycast depth for natural look-at distance. */
export function readCurrentShot(): CapturedShot | null {
  const v = ed.viewport;
  if (!v) return null;
  const p = v.pose();
  const look = p.target.clone().sub(p.eye).normalize();
  const hit = v.castRay(p.eye, look.clone());
  const d = hit ? hit.point.distanceTo(p.eye) : p.eye.distanceTo(p.target) || 1500;
  const target = p.eye.clone().addScaledVector(look, Math.min(60000, Math.max(150, d)));
  return {
    eye: [Math.round(p.eye.x), Math.round(p.eye.y), Math.round(p.eye.z)],
    target: [Math.round(target.x), Math.round(target.y), Math.round(target.z)],
    fov: Math.round((p.fov || 45) * 10) / 10,
  };
}

class ShotCapture {
  version = 0;
  #listeners = new Set<() => void>();
  subscribe = (fn: () => void) => { this.#listeners.add(fn); return () => { this.#listeners.delete(fn); }; };
  bump() { this.version++; for (const fn of [...this.#listeners]) fn(); }

  job: CaptureJob | null = null;

  start(opts: { label: string; onCapture: (shot: CapturedShot) => void; onCancel?: () => void }) {
    if (!ed.stage) return false;
    this.job = { label: opts.label, returnTo: ed.workspace, onCapture: opts.onCapture, onCancel: opts.onCancel };
    ed.setWorkspace("level");
    this.bump();
    return true;
  }

  capture() {
    const j = this.job;
    if (!j) return;
    const shot = readCurrentShot();
    this.job = null;
    if (j.returnTo !== "level") ed.setWorkspace(j.returnTo, { again: true });
    this.bump();
    if (shot) j.onCapture(shot);
  }

  cancel() {
    const j = this.job;
    if (!j) return;
    this.job = null;
    if (j.returnTo !== "level") ed.setWorkspace(j.returnTo, { again: true });
    this.bump();
    j.onCancel?.();
  }
}

export const shotCapture = new ShotCapture();
export function useShotCapture() {
  React.useSyncExternalStore(shotCapture.subscribe, () => shotCapture.version);
  return shotCapture.job;
}
