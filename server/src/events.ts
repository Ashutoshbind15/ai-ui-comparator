import type { Response } from "express";
import type {
  Event as OpencodeEvent,
  EventMessageUpdated,
  EventSessionStatus,
  EventMessagePartUpdated,
  EventCommandExecuted,
  EventTodoUpdated,
  EventSessionError,
  EventPtyExited,
  EventFileEdited,
} from "@opencode-ai/sdk";
import { opencodeClient } from "./lib";
import { getOpencodeErrorMessage } from "./opencode-errors";

// ---------------------------------------------------------------------------
// Event Mapper – transforms raw opencode SDK events into simple user-facing
// step messages.  Returns null for events we don't care about.
// ---------------------------------------------------------------------------

type MappedEvent = { type: string; message: string; timestamp: number };

function eventMapper(event: OpencodeEvent): MappedEvent | null {
  const ts = Date.now();

  switch (event.type) {
    case "session.status": {
      const { status } = (event as EventSessionStatus).properties;
      if (status.type === "busy")
        return { type: "status", message: "Thinking...", timestamp: ts };
      if (status.type === "idle")
        return { type: "status", message: "Idle", timestamp: ts };
      if (status.type === "retry") {
        return {
          type: "status",
          message: `Retrying... (attempt ${status.attempt})`,
          timestamp: ts,
        };
      }
      return null;
    }

    case "message.part.updated": {
      const { part } = (event as EventMessagePartUpdated).properties;
      if (part.type === "text")
        return {
          type: "assistant",
          message: "Writing response...",
          timestamp: ts,
        };
      if (part.type === "tool") {
        return {
          type: "tool",
          message: `Using tool: ${part.tool}`,
          timestamp: ts,
        };
      }
      return null;
    }

    case "message.updated": {
      const { info } = (event as EventMessageUpdated).properties;
      if (info.role !== "assistant" || !info.error) {
        return null;
      }
      return {
        type: "error",
        message: `Error: ${getOpencodeErrorMessage(info.error)}`,
        timestamp: ts,
      };
    }

    case "command.executed": {
      const { name } = (event as EventCommandExecuted).properties;
      return { type: "command", message: `Running: ${name}`, timestamp: ts };
    }

    case "todo.updated": {
      const { todos } = (event as EventTodoUpdated).properties;
      return {
        type: "todos",
        message: `Updated task list (${todos.length} items)`,
        timestamp: ts,
      };
    }

    case "session.error": {
      const { error } = (event as EventSessionError).properties;
      const message = getOpencodeErrorMessage(error);
      return { type: "error", message: `Error: ${message}`, timestamp: ts };
    }

    case "file.edited": {
      const { file } = (event as EventFileEdited).properties;
      return { type: "file", message: `Editing: ${file}`, timestamp: ts };
    }

    case "pty.created":
      return {
        type: "terminal",
        message: "Running terminal command...",
        timestamp: ts,
      };

    case "pty.exited": {
      const { exitCode } = (event as EventPtyExited).properties;
      return {
        type: "terminal",
        message: `Command finished (exit ${exitCode})`,
        timestamp: ts,
      };
    }

    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// SSE helpers
// ---------------------------------------------------------------------------

function writeSseEvent(res: Response, event: MappedEvent): void {
  res.write(
    `event: ${event.type}\ndata: ${JSON.stringify({ message: event.message, timestamp: event.timestamp })}\n\n`,
  );
}

function writeSseComment(res: Response, comment: string): void {
  res.write(`:${comment}\n\n`);
}

// ---------------------------------------------------------------------------
// Per-session state
// ---------------------------------------------------------------------------

interface SessionStream {
  abortController: AbortController;
  client: Response | null;
  keepaliveTimer: ReturnType<typeof setInterval> | null;
  directory: string;
  status: "listening" | "stopped";
  sessionFailure: string | null;
  completionSettled: boolean;
  /** Tracks whether we've seen a "busy" status for the current prompt. */
  seenBusy: boolean;
  /** Resolves when the session transitions from busy → idle (prompt complete). */
  completionPromise: Promise<void>;
  completionResolve: () => void;
  completionReject: (err: Error) => void;
}

// ---------------------------------------------------------------------------
// SessionEventManager (singleton)
// ---------------------------------------------------------------------------

class SessionEventManager {
  private streams = new Map<number, SessionStream>();

  /**
   * Start consuming the opencode event stream for the given session directory.
   * This runs an async loop in the background — it does NOT block.
   */
  startListening(sessionId: number, directory: string): void {
    // If already listening for this session, bail out
    if (this.streams.has(sessionId)) return;

    const abortController = new AbortController();

    // Create completion promise that resolves when the agent finishes (busy → idle)
    let completionResolve!: () => void;
    let completionReject!: (err: Error) => void;
    const completionPromise = new Promise<void>((resolve, reject) => {
      completionResolve = resolve;
      completionReject = reject;
    });

    const entry: SessionStream = {
      abortController,
      client: null,
      keepaliveTimer: null,
      directory,
      status: "listening",
      sessionFailure: null,
      completionSettled: false,
      seenBusy: false,
      completionPromise,
      completionResolve,
      completionReject,
    };
    this.streams.set(sessionId, entry);

    // Fire-and-forget: consume events in the background
    this.consumeEvents(sessionId, entry).catch((err) => {
      console.error(
        `[events] Session ${sessionId} consume loop error:`,
        err instanceof Error ? err.message : err,
      );
    });

    console.log(
      `[events] Started listening for session ${sessionId} (dir: ${directory})`,
    );
  }

  /**
   * Stop consuming events for a session and notify the connected client.
   */
  stopListening(sessionId: number, finalMessage: string = "Session completed"): void {
    const entry = this.streams.get(sessionId);
    if (!entry) return;

    entry.status = "stopped";
    entry.abortController.abort();

    // Send final event to client
    if (entry.client) {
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
   * Attach an SSE client response to a session.  Events will start flowing
   * to this response as they arrive from the opencode stream.
   */
  setClient(sessionId: number, res: Response): void {
    const entry = this.streams.get(sessionId);
    if (!entry) {
      // No active listener — session may have already completed.  Send an
      // immediate stream.ended so the client knows not to wait.
      writeSseEvent(res, {
        type: "stream.ended",
        message: "Session not active",
        timestamp: Date.now(),
      });
      return;
    }

    entry.client = res;

    // Keepalive every 15s
    entry.keepaliveTimer = setInterval(() => {
      if (entry.client && !entry.client.writableEnded) {
        writeSseComment(entry.client, "keepalive");
      }
    }, 15_000);
  }

  /**
   * Detach the SSE client from a session (e.g. on disconnect).
   */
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

  /**
   * Wait for the agent to finish processing a prompt (busy → idle transition).
   * Returns a promise that resolves when the agent is done, or rejects on error
   * or timeout.
   *
   * @param timeoutMs Maximum time to wait (default: 30 minutes).
   */
  waitForCompletion(
    sessionId: number,
    timeoutMs: number = 30 * 60 * 1000,
  ): Promise<void> {
    const entry = this.streams.get(sessionId);
    if (!entry) {
      return Promise.reject(
        new Error(`No active listener for session ${sessionId}`),
      );
    }

    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(
          new Error(
            `waitForCompletion timed out after ${timeoutMs / 1000}s for session ${sessionId}`,
          ),
        );
      }, timeoutMs);

      entry.completionPromise
        .then(() => {
          clearTimeout(timer);
          resolve();
        })
        .catch((err) => {
          clearTimeout(timer);
          reject(err);
        });
    });
  }

  // -----------------------------------------------------------------------
  // Internal
  // -----------------------------------------------------------------------

  private async consumeEvents(
    sessionId: number,
    entry: SessionStream,
  ): Promise<void> {
    try {
      const result = await opencodeClient.event.subscribe({
        query: { directory: entry.directory },
        signal: entry.abortController.signal,
      });

      for await (const event of result.stream) {
        // If we've been told to stop, break out
        if (entry.status === "stopped") break;

        // Track busy → idle transitions for completion detection
        if (event.type === "session.status") {
          const { status } = (event as EventSessionStatus).properties;
          if (status.type === "busy") {
            entry.seenBusy = true;
          } else if (status.type === "idle" && entry.seenBusy) {
            // Agent finished: busy → idle transition detected
            this.resolveCompletion(entry);
          }
        }

        if (event.type === "message.updated") {
          const { info } = (event as EventMessageUpdated).properties;
          if (info.role === "assistant" && info.error) {
            const message = getOpencodeErrorMessage(info.error);
            entry.sessionFailure = message;
            this.rejectCompletion(entry, new Error(message));
          }
        }

        if (event.type === "session.error") {
          const { error } = (event as EventSessionError).properties;
          const message = getOpencodeErrorMessage(error);
          entry.sessionFailure = message;
          this.rejectCompletion(entry, new Error(message));
        }

        const mapped = eventMapper(event);
        if (!mapped) continue;

        // Forward to the connected SSE client
        if (entry.client && !entry.client.writableEnded) {
          writeSseEvent(entry.client, mapped);
        }
      }

      // If the stream ended without a busy→idle transition, reject so the
      // caller isn't left hanging forever.
      this.rejectCompletion(
        entry,
        new Error("Event stream ended before completion was detected"),
      );
    } catch (err: unknown) {
      // AbortError is expected when we call stopListening()
      if (err instanceof Error && err.name === "AbortError") {
        // Don't reject — stopListening() handles its own cleanup
        return;
      }
      console.error(
        `[events] Session ${sessionId} stream error:`,
        err instanceof Error ? err.message : err,
      );
      this.rejectCompletion(
        entry,
        err instanceof Error ? err : new Error(String(err)),
      );
    }
  }

  private resolveCompletion(entry: SessionStream): void {
    if (entry.completionSettled) return;
    entry.completionSettled = true;
    entry.completionResolve();
  }

  private rejectCompletion(entry: SessionStream, error: Error): void {
    if (entry.completionSettled) return;
    entry.completionSettled = true;
    entry.completionReject(error);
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

// Export singleton
export const sessionEventManager = new SessionEventManager();
