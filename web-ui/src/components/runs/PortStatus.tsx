import { useAvailablePorts } from "@/hooks/queries";

export function PortStatusFloat() {
  const { data: ports } = useAvailablePorts();

  if (!ports) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-full bg-background/90 backdrop-blur-md border shadow-lg px-3 py-1.5 text-xs text-muted-foreground">
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
      </span>
      <span>
        {ports.available.length} available / {ports.used.length} in use
      </span>
    </div>
  );
}
