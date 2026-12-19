"use client";

import { Landmark } from "lucide-react";

export function MockStepUpload() {
  return (
    <div className="rounded-lg border border-dashed border-border bg-muted/30 px-3 py-4">
      <div className="flex flex-col items-center text-center">
        <Landmark className="h-5 w-5 animate-pulse text-accent" />
        <p className="mt-2 text-xs font-medium text-foreground">Connect bank</p>
        <p className="mt-1 truncate font-mono text-[10px] text-muted-foreground">
          Read-only Open Banking · ~60 sec
        </p>
      </div>
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-muted">
        <div className="h-full w-2/3 animate-bar-grow rounded-full bg-soft" />
      </div>
    </div>
  );
}
