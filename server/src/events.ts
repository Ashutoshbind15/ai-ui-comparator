import type { Response } from "express";
import type { Agent, AgentEvent } from "@earendil-works/pi-agent-core";

// ---------------------------------------------------------------------------
// Event Mapper – transforms raw agent events into simple user-facing
// step messages. Returns null for events we don't care about.
//
// We only surface the handful of events useful for a live status stream:
// message_end, tool_execution_start, tool_execution_end.
// ---------------------------------------------------------------------------

type MappedEvent = { type: string; message: string; timestamp: number };

function eventMapper(event: AgentEvent): MappedEvent | null {
  const ts = Date.now();

  switch (event.type) {
    case "tool_execution_start":
      return {
        type: "tool",
        message: `Using tool: ${event.toolName}`,
        timestamp: ts,
      };

    case "tool_execution_end":
      if (event.isError) {
        return {
          type: "error",
          message: `Tool ${event.toolName} failed`,
          timestamp: ts,
        };
      }
      return {
        type: "tool",
        message: `Tool ${event.toolName} finished`,
        timestamp: ts,
      };

    case "message_end":
      return {
        type: "assistant",
        message: "Assistant message complete",
        timestamp: ts,
      };

    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// SSE helpers
// ---------------------------------------------------------------------------

function writeSseEvent(res: Response, event: MappedEvent): void {
  res.write(
    `event: ${event.type}\ndata: ${JSON.stringify({
      message: event.message,
      timestamp: event.timestamp,
    })}\n\n`,
  );
}

function writeSseComment(res: Response, comment: string): void {
  res.write(`:${comment}\n\n`);
}

// ---------------------------------------------------------------------------
// Per-session state
// ---------------------------------------------------------------------------

interface SessionStream {
  agent: Agent;
  unsubscribe: () => void;
  client: Response | null;
  keepaliveTimer: ReturnType<typeof setInterval> | null;
  status: "listening" | "stopped";
  sessionFailure: string | null;
}

// ---------------------------------------------------------------------------
// SessionEventManager (singleton)
// ---------------------------------------------------------------------------

class SessionEventManager {
  private streams = new Map<number, SessionStream>();

  /**
   * Subscribe to an agent's event stream for the given session.
   * Forwarded events are pushed to the attached SSE client (if any).
   */
  startListening(sessionId: number, agent: Agent): void {
    if (this.streams.has(sessionId)) return;

    const entry: SessionStream = {
      agent,
      unsubscribe: () => {},
      client: null,
      keepaliveTimer: null,
      status: "listening",
      sessionFailure: null,
    };
    this.streams.set(sessionId, entry);

    entry.unsubscribe = agent.subscribe((event) => {
      if (entry.status === "stopped") return;

      // Capture the first observed failure so the run can surface it.
      if (event.type === "tool_execution_end" && event.isError) {
        entry.sessionFailure ??= `Tool ${event.toolName} failed`;
      }
      if (event.type === "agent_end") {
        const stateError = agent.state.errorMessage;
        if (stateError) {
          entry.sessionFailure ??= stateError;
        }
      }

      const mapped = eventMapper(event);
      if (!mapped) return;

      if (entry.client && !entry.client.writableEnded) {
        writeSseEvent(entry.client, mapped);
      }
    });

    console.log(`[events] Started listening for session ${sessionId}`);
  }

  /**
   * Stop forwarding events for a session and notify the connected client.
   * Safe to call multiple times.
   */
  stopListening(
    sessionId: number,
    finalMessage: string = "Session completed",
  ): void {
    const entry = this.streams.get(sessionId);
    if (!entry) return;

    entry.status = "stopped";
    entry.unsubscribe();

    if (entry.client && !entry.client.writableEnded) {
      writeSseEvent(entry.client, {
        type: "stream.ended",
        message: finalMessage,
        timestamp: Date.now(),
      });
    }

    this.cleanup(sessionId);
    console.log(`[events] Stopped listening for session ${sessionId}`);
  }

  /**
   * Attach an SSE client response to a session. Events will start flowing
   * to this response as they arrive from the agent.
   */
  setClient(sessionId: number, res: Response): void {
    const entry = this.streams.get(sessionId);
    if (!entry) {
      // No active listener — the session may have already completed. Send
      // an immediate stream.ended so the client knows not to wait.
      writeSseEvent(res, {
        type: "stream.ended",
        message: "Session not active",
        timestamp: Date.now(),
      });
      return;
    }

    entry.client = res;

    entry.keepaliveTimer = setInterval(() => {
      if (entry.client && !entry.client.writableEnded) {
        writeSseComment(entry.client, "keepalive");
      }
    }, 15_000);
  }

  /** Detach the SSE client from a session (e.g. on disconnect). */
  removeClient(sessionId: number): void {
    const entry = this.streams.get(sessionId);
    if (!entry) return;

    if (entry.keepaliveTimer) {
      clearInterval(entry.keepaliveTimer);
      entry.keepaliveTimer = null;
    }
    entry.client = null;
  }

  getSessionFailure(sessionId: number): string | null {
    return this.streams.get(sessionId)?.sessionFailure ?? null;
  }

  private cleanup(sessionId: number): void {
    const entry = this.streams.get(sessionId);
    if (!entry) return;

    if (entry.keepaliveTimer) {
      clearInterval(entry.keepaliveTimer);
    }
    this.streams.delete(sessionId);
  }
}

export const sessionEventManager = new SessionEventManager();
