import { motion } from "motion/react";
import {
  AlertCircle,
  Brain,
  Coffee,
  FileEdit,
  ListTodo,
  MessageSquare,
  PlayCircle,
  RefreshCw,
  Sparkles,
  Terminal,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ProgressStep } from "@/hooks/useSessionEvents";

type StepVisual = {
  Icon: LucideIcon;
  label: string;
  accent: "muted" | "highlight" | "destructive";
};

function stepVisual(kind: string, message: string): StepVisual {
  const lower = message.toLowerCase();
  if (kind === "status") {
    if (lower.includes("idle"))
      return { Icon: Coffee, label: "Idle", accent: "muted" };
    if (lower.includes("retry"))
      return { Icon: RefreshCw, label: "Retry", accent: "muted" };
    return { Icon: Brain, label: "Thinking", accent: "muted" };
  }
  switch (kind) {
    case "assistant":
      return { Icon: Sparkles, label: "Writing", accent: "highlight" };
    case "tool":
      return { Icon: Wrench, label: "Tool", accent: "muted" };
    case "command":
      return { Icon: PlayCircle, label: "Command", accent: "muted" };
    case "todos":
      return { Icon: ListTodo, label: "Tasks", accent: "muted" };
    case "error":
      return { Icon: AlertCircle, label: "Error", accent: "destructive" };
    case "file":
      return { Icon: FileEdit, label: "File", accent: "muted" };
    case "terminal":
      return { Icon: Terminal, label: "Terminal", accent: "muted" };
    default:
      return { Icon: MessageSquare, label: "Activity", accent: "muted" };
  }
}

const accentStyles = {
  muted: {
    icon: "text-muted-foreground",
    label: "text-muted-foreground",
    text: "text-foreground",
  },
  highlight: {
    icon: "text-step-accent",
    label: "text-step-accent",
    text: "text-foreground",
  },
  destructive: {
    icon: "text-destructive",
    label: "text-destructive",
    text: "text-destructive",
  },
};

export function ProgressStepRow({ step }: { step: ProgressStep }) {
  const v = stepVisual(step.kind, step.message);
  const Icon = v.Icon;
  const styles = accentStyles[v.accent];
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.15 }}
      className="w-full"
    >
      <div className="flex items-center gap-3 px-1 py-2">
        <Icon
          className={cn("size-4 mt-0.5 shrink-0", styles.icon)}
          strokeWidth={1.5}
        />
        <div className="min-w-0 flex-1">
          <span
            className={cn(
              "text-[10px] font-semibold uppercase tracking-wider",
              styles.label,
            )}
          >
            {v.label}
          </span>
          <p
            className={cn(
              "text-sm leading-relaxed wrap-break-word",
              styles.text,
            )}
          >
            {step.message}
          </p>
        </div>
      </div>
    </motion.li>
  );
}
