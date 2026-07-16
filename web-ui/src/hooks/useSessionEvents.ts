import { useState, useEffect, useRef } from "react";
import { API_BASE } from "@/lib/api-base";

const MAX_PROGRESS_STEPS = 200;

/** SSE event name from the server (e.g. status, tool, file). */
export type ProgressStep = { id: number; kind: string; message: string };

/**
 * Subscribes to server-sent events for a session's AI generation progress.
 *
 * Connects to GET /data/:sessionId when `enabled` is true.
 * Returns `progressSteps`: each distinct message in order, appending only when
 * the new message differs from the last (no consecutive duplicates).
 * `kind` is the SSE event type for UI styling.
 * `currentStep` is the latest message, or null if none.
 */
export function useSessionEvents(
  sessionId: number | undefined,
  enabled: boolean,
) {
  const [progressSteps, setProgressSteps] = useState<ProgressStep[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const eventSourceRef = useRef<EventSource | null>(null);
  const nextStepIdRef = useRef(1);

  useEffect(() => {
    if (!enabled || !sessionId) {
      // Clean up if we were previously connected
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
        setIsConnected(false);
      }
      setProgressSteps([]);
      nextStepIdRef.current = 1;
      return;
    }

    const url = `${API_BASE}/data/${sessionId}`;
    const es = new EventSource(url);
    eventSourceRef.current = es;
    es.onopen = () => {
      setIsConnected(true);
    };
    es.onerror = () => {
      setIsConnected(false);
    };

    // Listen for all event types we emit from the server
    const eventTypes = [
      "status",
      "assistant",
      "tool",
      "command",
      "todos",
      "error",
      "terminal",
      "file",
      "stream.ended",
    ];

    const handler = (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        if (e.type === "stream.ended") {
          setProgressSteps([]);
          es.close();
          eventSourceRef.current = null;
          setIsConnected(false);
          nextStepIdRef.current = 1;
          return;
        }
        const raw = data.message;
        const msg =
          typeof raw === "string" ? raw.trim() : raw != null ? String(raw) : "";
        if (!msg) return;
        const kind = e.type;
        setProgressSteps((prev) => {
          if (prev.length > 0 && prev[prev.length - 1].message === msg)
            return prev;
          const next = [...prev, { id: nextStepIdRef.current++, kind, message: msg }];
          return next.length > MAX_PROGRESS_STEPS
            ? next.slice(-MAX_PROGRESS_STEPS)
            : next;
        });
      } catch {
        // ignore malformed data
      }
    };

    for (const type of eventTypes) {
      es.addEventListener(type, handler);
    }

    return () => {
      es.close();
      eventSourceRef.current = null;
      setIsConnected(false);
      setProgressSteps([]);
      nextStepIdRef.current = 1;
    };
  }, [sessionId, enabled]);

  const currentStep =
    progressSteps.length > 0
      ? progressSteps[progressSteps.length - 1]!.message
      : null;

  return { progressSteps, currentStep, isConnected };
}
