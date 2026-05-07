import {
  useRunSession,
  useStartDevServer,
  useStopDevServer,
  type Session,
} from "@/hooks/queries";
import { useSessionEvents } from "@/hooks/useSessionEvents";
import { SessionCardActions } from "./SessionCardActions";
import { SessionCardMeta } from "./SessionCardMeta";
import { SessionInfoView } from "./SessionInfoView";

export type SessionCardProps = {
  session: Session;
  expanded: boolean;
  onExpand: () => void;
  showBatchName?: boolean;
  onRequestDeleteSession: (session: Session) => void;
  isDeletePending: boolean;
};

export function SessionCard({
  session,
  expanded,
  onExpand,
  showBatchName,
  onRequestDeleteSession,
  isDeletePending,
}: SessionCardProps) {
  const previewScale = 1.25;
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
    <div className="flex flex-col rounded-xl border bg-card shadow-sm overflow-hidden ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
      <div className="flex items-center justify-between px-4 py-2 bg-muted/30 shrink-0">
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
        className="relative flex min-h-0 flex-col overflow-hidden bg-background group shrink-0 h-96"
      >
        {isDevRunning && session.port ? (
          <iframe
            key={`${session.id}-${session.port}`}
            src={`http://localhost:${session.port}`}
            className="block border-0"
            style={{
              width: `${100 / previewScale}%`,
              height: `${100 / previewScale}%`,
              transform: `scale(${previewScale})`,
              transformOrigin: "top left",
            }}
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
    </div>
  );
}
