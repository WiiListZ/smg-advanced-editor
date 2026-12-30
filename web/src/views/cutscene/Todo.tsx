// What is still missing in a cutscene, each with the button that does it.
import * as React from "react";
import { Circle, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Todo } from "@/app/cutscene-direct";

export function TodoList({ tasks }: { tasks: Todo[] }) {
  return <div className="flex flex-col gap-1" data-todo>{tasks.slice(0, 30).map((t, i) => <div key={i} className="flex items-center gap-2 py-0.5 text-xs">{t.must ? <TriangleAlert className="size-3.5 shrink-0 text-amber-300" /> : <Circle className="size-3.5 shrink-0 text-muted-foreground" />}<span className="min-w-0 flex-1 leading-snug">{t.text}</span>{t.fix && <Button size="sm" variant="secondary" className="h-6 shrink-0 px-2 text-[11px]" onClick={t.run}>{t.fix}</Button>}</div>)}{tasks.length > 30 && <p className="m-0 text-xs text-muted-foreground">And {tasks.length - 30} more.</p>}</div>;
}
