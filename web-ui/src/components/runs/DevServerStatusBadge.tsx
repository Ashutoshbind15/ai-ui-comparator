import { AlertCircle, Loader2, Play, Square } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Session } from "@/hooks/queries";

export function DevServerStatusBadge({
  status,
}: {
  status: Session["devServerStatus"];
}) {
  const statusConfig = {
    stopped: { label: "Stopped", variant: "outline" as const, icon: Square },
    starting: {
      label: "Starting",
      variant: "secondary" as const,
      icon: Loader2,
    },
    running: { label: "Running", variant: "default" as const, icon: Play },
    error: {
      label: "Error",
      variant: "destructive" as const,
      icon: AlertCircle,
    },
  };

  const config = statusConfig[status];
  const Icon = config.icon;

  return (
    <Badge
      variant={config.variant}
      className={`gap-1 ${status === "running" ? "bg-primary text-primary-foreground hover:bg-primary/90" : ""}`}
    >
      <Icon
        className={`w-3 h-3 ${status === "starting" ? "animate-spin" : ""}`}
      />
      {config.label}
    </Badge>
  );
}
