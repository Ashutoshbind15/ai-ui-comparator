import { useNavigate } from "react-router";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { BatchWithoutSessions } from "@/hooks/queries";

const BATCH_SELECT_ALL = "__none__";

export type BatchSelectorProps = {
  batches: BatchWithoutSessions[];
  selectedBatchId: number | null;
};

export function BatchSelector({
  batches,
  selectedBatchId,
}: BatchSelectorProps) {
  const navigate = useNavigate();

  return (
    <div className="flex items-center gap-2">
      <Select
        value={
          selectedBatchId != null ? String(selectedBatchId) : BATCH_SELECT_ALL
        }
        onValueChange={(value) =>
          value === BATCH_SELECT_ALL
            ? navigate("/runs")
            : navigate(`/runs/${parseInt(value, 10)}`)
        }
      >
        <SelectTrigger className="w-[60vw] max-w-[220px] sm:w-[220px]">
          <SelectValue placeholder="Select a batch..." />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={BATCH_SELECT_ALL}>Active sessions</SelectItem>
          {batches.map((batch) => (
            <SelectItem key={batch.id} value={batch.id.toString()}>
              {batch.name} ({batch.sessionCount ?? 0} sessions)
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
