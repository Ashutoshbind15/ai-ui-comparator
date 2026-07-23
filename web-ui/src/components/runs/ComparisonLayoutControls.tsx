import { Columns3, Grid2X2, Rows3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ComparisonLayoutMode } from "@/hooks/useComparisonLayout";
import { cn } from "@/lib/utils";

type ComparisonLayoutControlsProps = {
  mode: ComparisonLayoutMode;
  columns: number;
  sessionCount: number;
  onModeChange: (mode: ComparisonLayoutMode) => void;
  onColumnsChange: (columns: number) => void;
};

const modes = [
  {
    value: "compare" as const,
    label: "Compare",
    description: "Keep every result side by side",
    icon: Columns3,
  },
  {
    value: "grid" as const,
    label: "Grid",
    description: "Wrap results into a fixed number of columns",
    icon: Grid2X2,
  },
  {
    value: "stack" as const,
    label: "Focus",
    description: "Show one viewport-height result after another",
    icon: Rows3,
  },
];

export function ComparisonLayoutControls({
  mode,
  columns,
  sessionCount,
  onModeChange,
  onColumnsChange,
}: ComparisonLayoutControlsProps) {
  return (
    <div className="sticky top-0 z-10 flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-lg border bg-background/95 p-1.5 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div
        className="flex items-center gap-1"
        role="group"
        aria-label="Comparison layout"
      >
        {modes.map(({ value, label, description, icon: Icon }) => (
          <Button
            key={value}
            type="button"
            variant={mode === value ? "secondary" : "ghost"}
            size="sm"
            className={cn(
              "h-8 gap-1.5 px-2.5 text-muted-foreground",
              mode === value && "text-foreground shadow-xs",
            )}
            aria-pressed={mode === value}
            title={description}
            onClick={() => onModeChange(value)}
          >
            <Icon className="size-3.5" />
            <span className="hidden sm:inline">{label}</span>
          </Button>
        ))}
      </div>

      <div className="flex items-center gap-2">
        {mode === "grid" && (
          <>
            <span className="hidden text-xs text-muted-foreground sm:inline">
              Columns
            </span>
            <Select
              value={String(columns)}
              onValueChange={(value) => onColumnsChange(Number(value))}
            >
              <SelectTrigger
                size="sm"
                className="h-8 w-[4.5rem]"
                aria-label="Grid columns"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                {Array.from({ length: 6 }, (_, index) => index + 1).map(
                  (count) => (
                    <SelectItem key={count} value={String(count)}>
                      {count}
                    </SelectItem>
                  ),
                )}
              </SelectContent>
            </Select>
          </>
        )}
        <span className="pr-1 text-xs tabular-nums text-muted-foreground">
          {sessionCount} result{sessionCount === 1 ? "" : "s"}
        </span>
      </div>
    </div>
  );
}
