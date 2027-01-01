// Undo and redo for every editor. A target is anything with snapshot(), restore(snapshot) and
// touch(): tables, archives, message files and loose files all follow this. settle(), when there is one, puts it in
// order after an edit.
// Bytes a step keeps alive: files that are not the same ones before and after it.
const weightOf = (before, after) => before.reduce((n, b, i) => { const a = after[i]; if (b instanceof Uint8Array) return n + (b === a ? 0 : b.length); if (!b?.files || !a?.files) return n; const now = new Set(a.files.map((f) => f.data)); return n + b.files.reduce((m, f) => m + (f.data && !now.has(f.data) ? f.data.length : 0), 0); }, 0);
const MOST = 512 * 1024 * 1024;

export class History {
  #joined = null; #mine = false; #apart = new Set();
  constructor(onChange) { this.undoStack = []; this.redoStack = []; this.saved = null; this.onChange = onChange; this.limit = 200; this.version = 0; }
  get top() { return this.undoStack.at(-1) || null; }
  get dirty() { return this.top !== this.saved; }
  #touch(targets) { this.#mine = true; try { for (const t of targets) t.touch(); } finally { this.#mine = false; } }
  /** A file says that it was changed. What no step of this knows of cannot be undone: it stays changed until it is saved. */
  noted(file) { if (!this.#mine) this.#apart.add(file); }
  knows(file) { return !this.#apart.has(file); }
  /** Is there a step that changed it? */
  has(target) { return [...this.undoStack, ...this.redoStack].some((e) => e.targets.includes(target)); }
  /** Runs fn and records what it changed in the targets. Same `merge` key: one undo step. */
  edit(label, targets, fn, merge = null) {
    targets = [...new Set(targets)].filter(Boolean);
    const before = targets.map((t) => t.snapshot()), apart = new Set(this.#apart);
    let result;
    try { result = fn(); for (const t of targets) t.settle?.(); } catch (e) { targets.forEach((t, i) => t.restore(before[i])); throw e; }
    const step = { label, targets, before, after: targets.map((t) => t.snapshot()), merge };
    this.#touch(targets); for (const d of this.#apart) if (!apart.has(d) && targets.some((t) => t === d || t.doc === d)) this.#apart.delete(d);
    if (this.#joined) this.#joined.push(step); else this.#push(step);
    return result;
  }
  #push(step) {
    const { label, targets, before, after, merge } = step, last = this.top;
    if (merge && last && last.merge === merge && last !== this.saved && !this.redoStack.length && targets.every((t) => last.targets.includes(t))) last.after = last.targets.map((t, i) => (targets.includes(t) ? after[targets.indexOf(t)] : last.after[i]));
    else { this.undoStack.push({ ...step, weight: weightOf(before, after) }); this.#trim(); }
    this.redoStack = []; this.version++;
    this.onChange?.(label);
  }
  /** Everything fn edits becomes one undo step, with the name and the merge key of the last edit. When fn fails, nothing of it stays. */
  join(fn) {
    if (this.#joined) return fn(); const steps = this.#joined = []; let result;
    try { result = fn(); } catch (e) { for (const s of steps.reverse()) s.targets.forEach((t, i) => { t.restore(s.before[i]); this.#touch([t]); }); throw e; } finally { this.#joined = null; }
    if (!steps.length) return result; const targets = [...new Set(steps.flatMap((s) => s.targets))], first = (t) => { const s = steps.find((x) => x.targets.includes(t)); return s.before[s.targets.indexOf(t)]; }, final = (t) => { const s = steps.findLast((x) => x.targets.includes(t)); return s.after[s.targets.indexOf(t)]; }, { label, merge } = steps.at(-1);
    this.#push({ label, targets, before: targets.map(first), after: targets.map(final), merge }); return result;
  }
  /** Everything done after a step (null: from the beginning) becomes one undo step: for work that has to wait in between. */
  fold(from, label) {
    const at = from ? this.undoStack.indexOf(from) + 1 : 0, steps = this.undoStack.slice(at); if ((from && !at) || steps.length < 2 || steps.slice(0, -1).includes(this.saved)) return;
    const all = steps.flatMap((s) => s.steps || [s]), last = steps.at(-1), one = { label, merge: null, steps: all, targets: [...new Set(all.flatMap((s) => s.targets))], weight: steps.reduce((n, s) => n + (s.weight || 0), 0) }; this.undoStack.splice(at, steps.length, one); if (this.saved === last) this.saved = one; this.version++; this.onChange?.(label);
  }
  // Painting a big model makes steps of many megabytes: the oldest ones go first.
  #trim() { let sum = this.undoStack.reduce((n, e) => n + (e.weight || 0), 0); while (this.undoStack.length > this.limit || (sum > MOST && this.undoStack.length > 10)) sum -= this.#forgetFirst(); }
  // Without a step that was never saved there is no way back to what is on the disk.
  #forgetFirst() { const e = this.undoStack.shift(); if (e === this.saved) this.saved = null; else if (!this.saved) this.saved = {}; return e.weight || 0; }
  /** Is something different from when it was saved? touches(target): is it about that? null when nobody can know any more. */
  differs(touches) {
    const { undoStack: u, redoStack: r, saved } = this, i = saved ? u.indexOf(saved) : -1, j = saved && i < 0 ? r.indexOf(saved) : -1; if (saved && i < 0 && j < 0) return null;
    return (j >= 0 ? r.slice(j) : u.slice(i + 1)).some((e) => e.targets.some(touches));
  }
  #apply(from, to, side) {
    const e = from.pop();
    if (!e) return null;
    for (const s of !e.steps ? [e] : side === 'before' ? e.steps.toReversed() : e.steps) s.targets.forEach((t, i) => { t.restore(s[side][i]); this.#touch([t]); });
    to.push(e); this.version++; this.onSteps?.();
    this.onChange?.(e.label);
    return e;
  }
  undo() { return this.#apply(this.undoStack, this.redoStack, 'before'); }
  redo() { return this.#apply(this.redoStack, this.undoStack, 'after'); }
  /** Takes back what was done since a mark ({ steps, top }: the steps there were then, and the last one), or since it was saved when
   *  that is later. Steps that were taken back since then are done again. Returns how many were taken back. */
  backTo({ steps, top }) {
    let n = 0; if (this.saved && this.redoStack.includes(this.saved)) { while (this.dirty) this.redo(); return 0; }
    while (this.top && this.dirty && !steps.has(this.top)) { this.undo(); n++; } if (!n && this.dirty && top && this.redoStack.includes(top)) while (this.top !== top && this.dirty) this.redo(); return n;
  }
  endMerge() { if (this.top) this.top.merge = null; }
  /** Only a part of it reached the disk: no step is what is there. */
  halfSaved() { this.saved = {}; }
  markSaved() { this.saved = this.top; this.#apart.clear(); this.endMerge(); }
  /** Forgets the steps that touched something that is about to be read again. */
  drop(target) { if (![...this.undoStack, ...this.redoStack].some((e) => e.targets.includes(target) || e.targets.some((t) => t.doc === target))) return; const dirty = this.dirty; this.clear(); if (dirty) this.saved = {}; }
  clear() { this.undoStack = []; this.redoStack = []; this.saved = null; this.version++; this.onChange?.(''); }
}
