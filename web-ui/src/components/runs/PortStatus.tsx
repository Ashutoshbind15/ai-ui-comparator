import { useAvailablePorts } from "@/hooks/queries";

export function PortStatus() {
  const { data: ports } = useAvailablePorts();

  if (!ports) return null;

  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      <span className="inline-block w-2 h-2 rounded-full bg-primary/70"></span>
      <span>
        {ports.available.length} ports available / {ports.used.length} in use
      </span>
    </div>
  );
}
