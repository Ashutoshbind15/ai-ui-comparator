export type RunsEmptyStateProps = {
  hasBatches: boolean;
};

export function RunsEmptyState({ hasBatches }: RunsEmptyStateProps) {
  return (
    <div className="flex items-center justify-center h-full text-muted-foreground">
      <div className="text-center">
        <p className="text-lg mb-2">No sessions to display</p>
        <p className="text-sm">
          {hasBatches
            ? "Select a batch from the dropdown to view sessions"
            : "Create a batch from the Requests page to get started"}
        </p>
      </div>
    </div>
  );
}
