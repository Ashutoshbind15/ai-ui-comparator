import { useState, useEffect, useRef } from "react";

const API_BASE = "http://localhost:3000";

/**
 * Subscribes to server-sent events for a session's AI generation progress.
 *
 * Connects to GET /data/:sessionId when `enabled` is true.
 * Returns a human-readable `currentStep` string (e.g. "Thinking...",
 * "Using tool: file_edit") that updates in real-time.
 */
export function useSessionEvents(
  sessionId: number | undefined,
  enabled: boolean,
) {
  const [currentStep, setCurrentStep] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const eventSourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    if (!enabled || !sessionId) {
      // Clean up if we were previously connected
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
        setIsConnected(false);
      }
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
          setCurrentStep(null);
          es.close();
          eventSourceRef.current = null;
          setIsConnected(false);
          return;
        }
        setCurrentStep(data.message ?? null);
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
      setCurrentStep(null);
    };
  }, [sessionId, enabled]);

  return { currentStep, isConnected };
}
