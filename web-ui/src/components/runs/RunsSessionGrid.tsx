import type { Session } from "@/hooks/queries";
import { useComparisonLayout } from "@/hooks/useComparisonLayout";
import { cn } from "@/lib/utils";
import { ComparisonLayoutControls } from "./ComparisonLayoutControls";
import { SessionCard } from "./SessionCard";

export type RunsSessionGridProps = {
  /** Pass a user-ordered list here later; avoid deriving order from volatile server fields on each refetch. */
  sessions: Session[];
  expandedSessionId: number | null;
  onToggleExpand: (sessionId: number) => void;
  showBatchName: boolean;
  onRequestDeleteSession: (session: Session) => void;
  isDeletePending: boolean;
};

/**
 * Comparison layout for session cards. Adjust grid/scroll behavior here for many simultaneous previews (>2).
 * Drag-and-drop and stable ordering can wrap this container or map `sessions` from ordered id state.
 */
export function RunsSessionGrid({
  sessions,
  expandedSessionId,
  onToggleExpand,
  showBatchName,
  onRequestDeleteSession,
  isDeletePending,
}: RunsSessionGridProps) {
  const { mode, columns, setMode, setColumns } = useComparisonLayout();
  const visibleSessions = expandedSessionId
    ? sessions.filter((session) => session.id === expandedSessionId)
    : sessions;

  return (
    <section className="flex min-h-full min-w-0 flex-col gap-3">
      <ComparisonLayoutControls
        mode={mode}
        columns={columns}
        sessionCount={sessions.length}
        onModeChange={setMode}
        onColumnsChange={setColumns}
      />

      <div
        className={cn(
          "comparison-grid min-w-0 flex-1 gap-4",
          expandedSessionId && "comparison-grid--expanded",
        )}
        data-mode={mode}
        data-columns={columns}
        data-expanded={expandedSessionId ? "true" : "false"}
      >
        {visibleSessions.map((session) => (
          <SessionCard
            key={session.id}
            session={session}
            expanded={expandedSessionId === session.id}
            layoutMode={mode}
            onExpand={() => onToggleExpand(session.id)}
            showBatchName={showBatchName}
            onRequestDeleteSession={onRequestDeleteSession}
            isDeletePending={isDeletePending}
          />
        ))}
      </div>
    </section>
  );
}
