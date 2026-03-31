import { useEffect, useMemo, useState } from "react";
import { useOutletContext, useParams } from "react-router";
import { useBatches, useDeleteSession, type Session } from "@/hooks/queries";
import { AddModelsToBatch } from "@/components/runs/AddModelsToBatch";
import { RunsEmptyState } from "@/components/runs/RunsEmptyState";
import { RunsPromptBanner } from "@/components/runs/RunsPromptBanner";
import { RunsSessionGrid } from "@/components/runs/RunsSessionGrid";
import type { RunsOutletContext } from "./RunsLayout";

export default function RunDetail() {
  const { batchId: batchIdParam } = useParams<{ batchId: string }>();
  const { requestDeleteSession, selectedBatch } =
    useOutletContext<RunsOutletContext>();
  const [expandedRun, setExpandedRun] = useState<number | null>(null);

  const { data: batches } = useBatches();
  const deleteSession = useDeleteSession();

  const inBatchKeys = useMemo(
    () =>
      new Set(
        (selectedBatch?.sessions ?? []).map(
          (s) => `${s.providerId}\0${s.modelId}`,
        ),
      ),
    [selectedBatch?.sessions],
  );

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
    <>
      {selectedBatch != null &&
        (selectedBatch.promptTitle.trim() !== "" ||
          selectedBatch.promptText.trim() !== "") && (
          <RunsPromptBanner
            promptTitle={selectedBatch.promptTitle}
            promptText={selectedBatch.promptText}
          />
        )}

      {batchIdParam && (
        <div className="px-6 py-3 border-b bg-background">
          <AddModelsToBatch batchId={+batchIdParam} inBatchKeys={inBatchKeys} />
        </div>
      )}

      <div className="flex-1 p-4 overflow-auto">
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
    </>
  );
}
