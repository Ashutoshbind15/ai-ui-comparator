import {
  useRunSession,
  useStartDevServer,
  useStopDevServer,
  type Session,
} from "@/hooks/queries";
import type { ComparisonLayoutMode } from "@/hooks/useComparisonLayout";
import { useSessionEvents } from "@/hooks/useSessionEvents";
import { cn } from "@/lib/utils";
import { SessionCardActions } from "./SessionCardActions";
import { SessionCardMeta } from "./SessionCardMeta";
import { SessionInfoView } from "./SessionInfoView";

export type SessionCardProps = {
  session: Session;
  expanded: boolean;
  layoutMode: ComparisonLayoutMode;
  onExpand: () => void;
  showBatchName?: boolean;
  onRequestDeleteSession: (session: Session) => void;
  isDeletePending: boolean;
};

export function SessionCard({
  session,
  expanded,
  layoutMode,
  onExpand,
  showBatchName,
  onRequestDeleteSession,
  isDeletePending,
}: SessionCardProps) {
  const runSession = useRunSession();
  const startDev = useStartDevServer();
  const stopDev = useStopDevServer();
  const { progressSteps } = useSessionEvents(
    session.id,
    session.status === "prompting",
  );

  const isDevRunning = session.devServerStatus === "running";

  const handleRunSession = () => {
    runSession.mutate({
      sessionId: session.id,
      batchId: session.batchId,
    });
  };

  const handleStartDev = () => {
    startDev.mutate({ sessionId: session.id, batchId: session.batchId });
  };

  const handleStopDev = () => {
    stopDev.mutate({ sessionId: session.id, batchId: session.batchId });
  };

  return (
    <article
      className="comparison-card flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card shadow-sm ring-offset-background transition-[box-shadow,border-color] focus-within:border-ring/40 focus-within:shadow-md"
      data-layout={layoutMode}
      data-expanded={expanded ? "true" : "false"}
    >
      <div className="flex min-w-0 shrink-0 items-center justify-between gap-2 bg-muted/30 px-3 py-2 sm:px-4">
        <SessionCardMeta session={session} showBatchName={showBatchName} />
        <SessionCardActions
          session={session}
          expanded={expanded}
          onExpand={onExpand}
          onRequestDeleteSession={onRequestDeleteSession}
          isDeletePending={isDeletePending}
          onRun={handleRunSession}
          onStartDev={handleStartDev}
          onStopDev={handleStopDev}
          runPending={runSession.isPending}
          startDevPending={startDev.isPending}
          stopDevPending={stopDev.isPending}
        />
      </div>

      <div
        className={cn(
          "comparison-card__preview group relative flex min-h-0 shrink-0 flex-col overflow-hidden bg-background",
          (layoutMode === "stack" || expanded) && "flex-1",
        )}
      >
        {isDevRunning && session.port ? (
          <iframe
            key={`${session.id}-${session.port}`}
            src={`http://localhost:${session.port}`}
            className="block h-full w-full border-0 bg-white"
            title={`${session.providerId}/${session.modelId} Preview`}
            sandbox="allow-same-origin allow-scripts allow-popups allow-forms"
          />
        ) : (
          <SessionInfoView
            session={session}
            progressSteps={progressSteps}
            onStartDev={handleStartDev}
            startDevPending={startDev.isPending}
          />
        )}
      </div>
    </article>
  );
}
