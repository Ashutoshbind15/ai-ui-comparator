import { useAvailablePorts } from "@/hooks/queries";

export function PortStatusFooter() {
  const { data: ports } = useAvailablePorts();

  if (!ports) return null;

  return (
    <div className="shrink-0 flex justify-end border-t border-border/60 bg-background/80 backdrop-blur-sm px-4 py-2">
      <div className="flex items-center gap-2 rounded-full bg-background/90 backdrop-blur-md border shadow-lg px-3 py-1.5 text-xs text-muted-foreground">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
        </span>
        <span>
          {ports.available.length} available / {ports.used.length} in use
        </span>
      </div>
    </div>
  );
}
