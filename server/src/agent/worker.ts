/**
 * Agent worker entrypoint. Runs in a child process under srt.
 *
 * Transport: NDJSON on stdout. Parent sends one start line on stdin.
 * Logging must go to stderr so stdout stays machine-parseable.
 */
import type { Agent, AgentEvent } from "@earendil-works/pi-agent-core";
import { createInterface } from "node:readline";
import { createAgent } from "./agent.js";
import {
  parseWorkerStartMessage,
  type WorkerAgentEvent,
  type WorkerIpcMessage,
  type WorkerStartMessage,
} from "./ipc-protocol.js";

function send(msg: WorkerIpcMessage): void {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

function toWorkerEvent(
  event: AgentEvent,
  agent: Agent,
): WorkerAgentEvent | null {
  switch (event.type) {
    case "tool_execution_start":
      return { type: "tool_execution_start", toolName: event.toolName };
    case "tool_execution_end":
      return {
        type: "tool_execution_end",
        toolName: event.toolName,
        isError: event.isError,
      };
    case "message_end":
      return { type: "message_end" };
    case "agent_end": {
      const errorMessage = agent.state.errorMessage ?? undefined;
      return errorMessage
        ? { type: "agent_end", errorMessage }
        : { type: "agent_end" };
    }
    default:
      return null;
  }
}

async function runStart(msg: WorkerStartMessage): Promise<void> {
  const agent = createAgent({
    workingDir: msg.workingDir,
    modelId: msg.modelId,
    thinkingLevel: msg.thinkingLevel,
    systemPrompt: msg.systemPrompt,
  });

  agent.subscribe((event) => {
    const slim = toWorkerEvent(event, agent);
    if (!slim) return;
    send({ type: "event", sessionId: msg.sessionId, event: slim });
  });

  try {
    await agent.prompt(msg.prompt);
    const errorMessage = agent.state.errorMessage ?? undefined;
    send({
      type: "done",
      sessionId: msg.sessionId,
      ...(errorMessage ? { errorMessage } : {}),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown worker error";
    send({ type: "error", sessionId: msg.sessionId, message });
  }
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
const first = await rl[Symbol.asyncIterator]().next();
rl.close();

if (first.done || !first.value?.trim()) {
  console.error("[agent-worker] stdin closed before start message");
  process.exit(1);
}

const trimmed = first.value.trim();

let raw: unknown;
try {
  raw = JSON.parse(trimmed);
} catch {
  console.error(
    "[agent-worker] Invalid JSON on stdin:",
    trimmed.slice(0, 200),
  );
  process.exit(1);
}

let msg: WorkerStartMessage;
try {
  msg = parseWorkerStartMessage(raw);
} catch (err) {
  console.error(
    "[agent-worker] Invalid start message:",
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
}

await runStart(msg);
process.exit(0);
