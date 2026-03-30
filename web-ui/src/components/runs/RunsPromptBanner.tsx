export type RunsPromptBannerProps = {
  prompt: string;
};

export function RunsPromptBanner({ prompt }: RunsPromptBannerProps) {
  return (
    <div className="px-6 py-4 border-b bg-muted/30">
      <div className="flex items-start gap-3 text-sm">
        <span className="font-semibold text-muted-foreground uppercase tracking-wide text-xs mt-1 shrink-0">
          Prompt:
        </span>
        <p className="text-foreground whitespace-pre-wrap font-mono leading-relaxed">
          {prompt}
        </p>
      </div>
    </div>
  );
}
