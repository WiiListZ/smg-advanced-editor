// The windows of the editor. Each galaxy opens in one of its own: a second process with its own web
// view, on the server of the first. The server goes on until the last of them is closed.
export class EditorWindows {
  private children = new Set<Promise<number>>();
  private idle: (() => void)[] = [];
  /** command: what starts the editor. Null in a browser, where the page opens the window itself. */
  constructor(private command: string[] | null = null) {}
  get count() { return this.children.size; }

  open(url: string, onExit?: () => void) {
    if (!this.command) return { url };
    const exited = Bun.spawn([...this.command, "--window-url", url], { stdin: "ignore", stdout: "ignore", stderr: "ignore", windowsHide: true }).exited;
    this.children.add(exited);
    void exited.finally(() => { this.children.delete(exited); onExit?.(); if (!this.count) this.idle.splice(0).forEach((done) => done()); });
    return { native: true };
  }
  whenIdle() { return this.count ? new Promise<void>((done) => this.idle.push(done)) : Promise.resolve(); }
}
