import { Landmark } from "lucide-react";

export function MockUploadDropzone() {
  return (
    <div className="rounded-lg border border-dashed border-border bg-muted/30 px-3 py-4">
      <div className="flex flex-col items-center text-center">
        <Landmark className="h-6 w-6 text-accent" />
        <p className="mt-2 text-xs font-medium text-foreground">Connect bank</p>
        <p className="mt-1 font-mono text-xs text-muted-foreground">Read-only · ~60 seconds</p>
      </div>
    </div>
  );
}
