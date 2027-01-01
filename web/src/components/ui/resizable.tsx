import * as React from "react";
import * as ResizablePrimitive from "react-resizable-panels";
import { cn } from "@/lib/utils";
import { panelStorage } from "@/app/sizes";

// The groups on the screen, by their id: a double click on a line gives the parts beside it the size they had at first.
const groups = new Map<string, ResizablePrimitive.ImperativePanelGroupHandle>();
function asAtFirst(line: HTMLElement) {
  const id = line.getAttribute("data-panel-group-id")!, group = groups.get(id); if (!group) return;
  const panels = [...document.querySelectorAll<HTMLElement>(`[data-panel][data-panel-group-id="${id}"]`)], first = panels.map((p) => Number(p.dataset.first) || 0), open = first.filter((n) => !n).length;
  const left = 100 - first.reduce((a, b) => a + b, 0), sizes = first.map((n) => n || left / open), all = sizes.reduce((a, b) => a + b, 0);
  if (left < 0 || (open && left <= 0)) return; group.setLayout(sizes.map((n) => (n * 100) / all));
}

const ResizablePanelGroup = ({ className, ...props }: React.ComponentProps<typeof ResizablePrimitive.PanelGroup>) => {
  const ref = React.useRef<ResizablePrimitive.ImperativePanelGroupHandle>(null);
  React.useEffect(() => { const g = ref.current, id = g?.getId(); if (!g || !id) return; groups.set(id, g); return () => { groups.delete(id); }; }, []);
  return <ResizablePrimitive.PanelGroup ref={ref} storage={panelStorage} className={cn("flex size-full data-[panel-group-direction=vertical]:flex-col", className)} {...props} />;
};

const ResizablePanel = ({ defaultSize, ...props }: React.ComponentProps<typeof ResizablePrimitive.Panel>) => <ResizablePrimitive.Panel defaultSize={defaultSize} data-first={defaultSize} {...props} />;

const ResizableHandle = ({ className, ...props }: React.ComponentProps<typeof ResizablePrimitive.PanelResizeHandle>) => (
  <div className="contents" onDoubleClick={(e) => { const line = (e.target as HTMLElement).closest<HTMLElement>("[data-panel-resize-handle-id]"); if (line) asAtFirst(line); }}>
    <ResizablePrimitive.PanelResizeHandle
      className={cn(
        "relative z-30 flex w-px items-center justify-center bg-border transition-colors after:absolute after:inset-y-0 after:left-1/2 after:w-2 after:-translate-x-1/2 hover:bg-primary/60 data-[resize-handle-state=drag]:bg-primary focus-visible:outline-none",
        className,
      )}
      {...props}
    />
  </div>
);

export { ResizablePanelGroup, ResizablePanel, ResizableHandle };
