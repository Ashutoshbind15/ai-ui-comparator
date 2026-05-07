import { motion } from "motion/react";
import {
  AlertCircle,
  CheckCircle2,
  Lightbulb,
  Loader2,
  Play,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Session } from "@/hooks/queries";
import type { ProgressStep } from "@/hooks/useSessionEvents";
import { ProgressStepRow } from "./SessionProgress";

export type SessionInfoViewProps = {
  session: Session;
  progressSteps: ProgressStep[];
  onStartDev: () => void;
  startDevPending: boolean;
};

/**
 * Non-preview body: setup, agent activity, completed CTA, errors.
 * Iterate on “info” UX here without touching iframe sizing or the action toolbar.
 */
export function SessionInfoView({
  session,
  progressSteps,
  onStartDev,
  startDevPending,
}: SessionInfoViewProps) {
  const hasProgressTimeline =
    session.status === "prompting" && progressSteps.length > 0;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {hasProgressTimeline ? (
        <ul
          className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-6 py-6 text-foreground"
          aria-live="polite"
          aria-label="Agent progress"
        >
          {[...progressSteps].reverse().map((step) => (
            <ProgressStepRow key={step.id} step={step} />
          ))}
        </ul>
      ) : (
        <div className="flex flex-1 items-center justify-center p-8 text-center text-muted-foreground">
          {session.devServerStatus === "starting" ? (
            <div className="flex flex-col items-center justify-center">
              <Loader2 className="w-8 h-8 mx-auto mb-3 animate-spin text-primary/70" />
              <p className="text-sm">Starting dev server...</p>
            </div>
          ) : session.status === "setup_pending" ? (
            <div className="flex flex-col items-center justify-center">
              <Loader2 className="w-8 h-8 mx-auto mb-3 animate-spin text-muted-foreground/50" />
              <p className="text-sm font-medium text-foreground">Run started</p>
              <p className="text-xs text-muted-foreground mt-1 max-w-xs mx-auto">
                Setting up the workspace and agent. This usually takes a few
                seconds.
              </p>
            </div>
          ) : session.status === "prompting" ? (
            <div className="flex flex-col items-center justify-center">
              <motion.div
                animate={{ y: [0, -10, 0], opacity: [1, 0.8, 1] }}
                transition={{
                  duration: 2,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              >
                <Lightbulb className="w-8 h-8 mx-auto mb-3 text-primary" />
              </motion.div>
              <p className="text-sm">AI is coding...</p>
            </div>
          ) : session.status === "failed" ? (
            <div className="flex flex-col items-center justify-center">
              <AlertCircle className="w-8 h-8 mx-auto mb-3 text-destructive" />
              <p className="text-sm text-destructive">Session failed</p>
              {session.error && (
                <p className="text-xs text-muted-foreground mt-2 max-w-xs">
                  {session.error}
                </p>
              )}
            </div>
          ) : session.devServerStatus === "error" ? (
            <div className="flex flex-col items-center justify-center">
              <AlertCircle className="w-8 h-8 mx-auto mb-3 text-destructive" />
              <p className="text-sm text-destructive">Dev server error</p>
            </div>
          ) : session.status === "completed" &&
            session.devServerStatus === "stopped" ? (
            <div className="flex flex-col items-center justify-center">
              <CheckCircle2 className="w-8 h-8 mx-auto mb-3 text-primary" />
              <p className="text-sm mb-3">Session completed</p>
              <Button
                variant="outline"
                size="sm"
                onClick={onStartDev}
                disabled={startDevPending}
              >
                {startDevPending ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Play className="w-4 h-4 mr-2" />
                )}
                Start Dev Server
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
