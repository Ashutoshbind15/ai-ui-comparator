import type { Session } from "@/hooks/queries";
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
  return (
    <div
      className={`grid gap-4 min-h-full ${
        expandedSessionId ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2"
      } transition-all duration-300`}
    >
      {sessions.map((session) => {
        if (expandedSessionId && expandedSessionId !== session.id) return null;

        return (
          <SessionCard
            key={session.id}
            session={session}
            expanded={expandedSessionId === session.id}
            onExpand={() => onToggleExpand(session.id)}
            showBatchName={showBatchName}
            onRequestDeleteSession={onRequestDeleteSession}
            isDeletePending={isDeletePending}
          />
        );
      })}
    </div>
  );
}
