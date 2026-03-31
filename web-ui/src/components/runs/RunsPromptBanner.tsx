export type RunsPromptBannerProps = {
  promptTitle: string;
  promptText: string;
};

export function RunsPromptBanner({
  promptTitle,
  promptText,
}: RunsPromptBannerProps) {
  return (
    <div className="px-6 py-4 border-b bg-muted/30">
      <div className="space-y-2 text-sm">
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className="font-semibold text-muted-foreground uppercase tracking-wide text-xs shrink-0">
            Prompt
          </span>
          <span className="font-medium text-foreground">{promptTitle}</span>
        </div>
        <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-foreground/90 pl-0">
          {promptText}
        </pre>
      </div>
    </div>
  );
}
