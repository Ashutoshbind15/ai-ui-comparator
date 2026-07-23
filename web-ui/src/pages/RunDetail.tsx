import { useEffect, useState } from "react";
import { useOutletContext } from "react-router";
import { useBatches, useDeleteSession, type Session } from "@/hooks/queries";
import { RunsEmptyState } from "@/components/runs/RunsEmptyState";
import { RunsSessionGrid } from "@/components/runs/RunsSessionGrid";
import type { RunsOutletContext } from "./RunsLayout";

export default function RunDetail() {
  const { requestDeleteSession, selectedBatch } =
    useOutletContext<RunsOutletContext>();
  const [expandedRun, setExpandedRun] = useState<number | null>(null);

  const { data: batches } = useBatches();
  const deleteSession = useDeleteSession();

  const sessionsToShow: Session[] = selectedBatch?.sessions ?? [];

  useEffect(() => {
    if (
      expandedRun !== null &&
      !sessionsToShow.some((s) => s.id === expandedRun)
    ) {
      setExpandedRun(null);
    }
  }, [sessionsToShow, expandedRun]);

  const handleToggleExpand = (id: number) => {
    setExpandedRun((prev) => (prev === id ? null : id));
  };

  return (
    <div className="runs-scroll-area min-h-0 flex-1 overflow-y-auto p-2 sm:p-4">
      {sessionsToShow.length === 0 ? (
        <RunsEmptyState hasBatches={!!batches && batches.length > 0} />
      ) : (
        <RunsSessionGrid
          sessions={sessionsToShow}
          expandedSessionId={expandedRun}
          onToggleExpand={handleToggleExpand}
          showBatchName={false}
          onRequestDeleteSession={requestDeleteSession}
          isDeletePending={deleteSession.isPending}
        />
      )}
    </div>
  );
}
