import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "axios";

const API_BASE = "http://localhost:3000";

// ==================== TYPES ====================

export type SessionStatus =
  | "uninitialized"
  | "setup_pending"
  | "setup_failed"
  | "ready"
  | "prompting"
  | "completed"
  | "failed";

export type DevServerStatus = "stopped" | "starting" | "running" | "error";

export type BatchKind =
  | "empty"
  | "single_session"
  | "single_input_many_models"
  | "single_model_many_inputs"
  | "mixed";

export interface BatchInputGroup {
  promptId: number;
  promptTitle: string;
  promptText: string;
  starterTemplate: string;
  sessionCount: number;
}

export interface BatchModelGroup {
  providerId: string;
  modelId: string;
  sessionCount: number;
}

export interface BatchSummary {
  kind: BatchKind;
  inputGroups: BatchInputGroup[];
  models: BatchModelGroup[];
}

export type ThinkingLevel =
  | "off"
  | "minimal"
  | "low"
  | "medium"
  | "high"
  | "xhigh";

/** Canonical session contract shared by batch create/add/read and running-session APIs. */
export interface Session {
  id: number;
  batchId: number | null;
  batchName?: string | null;
  agentInputSetId: number;
  promptId: number;
  promptTitle: string;
  promptText: string;
  opencodeSessionId: string | null;
  modelId: string;
  providerId: string;
  /** Stored reasoning level ("off" for non-reasoning models). */
  thinkingLevel: string;
  starterTemplate: string;
  status: SessionStatus;
  error: string | null;
  port: number | null;
  devServerStatus: DevServerStatus;
}

export interface BatchWithoutSessions {
  id: number;
  name: string | null;
  createdAt: string;
  sessionCount?: number;
}

export interface Batch {
  id: number;
  name: string | null;
  createdAt: string;
  sessions: Session[];
  summary: BatchSummary;
}

export interface ModelConfig {
  id: string;
  modelName: string;
  providerId: string;
  providerName: string;
  supportsReasoning: boolean;
  supportsXhigh: boolean;
}

export interface StarterTemplate {
  id: string;
  name: string;
  description: string;
  metadata?: Record<string, unknown>;
}

// ==================== PROMPTS ====================

/** Library entry: `id` is the canonical prompt id; `libraryId` removes it from the library view only. */
export interface Prompt {
  libraryId: number;
  id: number;
  title: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export const usePrompts = () => {
  return useQuery({
    queryKey: ["prompt-lib"],
    queryFn: async () => {
      try {
        const { data } = await axios.get(`${API_BASE}/prompt-lib`);
        if (data.success) {
          return {
            prompts: data.data as Prompt[],
            success: true as const,
          };
        }
        return {
          prompts: [] as Prompt[],
          success: false as const,
          error: data.error as string,
        };
      } catch (error) {
        console.error("Error fetching prompt library:", error);
        return {
          prompts: [] as Prompt[],
          success: false as const,
          error: "Failed to fetch prompt library",
        };
      }
    },
  });
};

export const useCreatePrompt = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      title,
      description,
    }: {
      title: string;
      description: string;
    }) => {
      const { data } = await axios.post(`${API_BASE}/prompt-lib`, {
        title,
        description,
      });
      if (data.success) {
        return data.data as Prompt;
      }
      throw new Error(data.error);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["prompt-lib"] });
    },
  });
};

export const useUpdatePrompt = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      title,
      description,
    }: {
      id: number;
      title: string;
      description: string;
    }) => {
      const { data } = await axios.put(`${API_BASE}/prompt-lib/${id}`, {
        title,
        description,
      });
      if (data.success) {
        return data.data as Prompt;
      }
      throw new Error(data.error);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["prompt-lib"] });
    },
  });
};

export const useDeletePrompt = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (libraryId: number) => {
      const { data } = await axios.delete(
        `${API_BASE}/prompt-lib/${libraryId}`,
        {
          validateStatus: (s) => (s >= 200 && s < 300) || s === 404,
        },
      );
      if (data.success) {
        return true;
      }
      throw new Error(data.error ?? "Failed to remove prompt from library");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["prompt-lib"] });
    },
  });
};

// ==================== MODELS ====================

export const useModels = () => {
  const { data, isLoading, error } = useQuery({
    queryKey: ["models"],
    queryFn: async () => {
      try {
        const { data } = await axios.get(`${API_BASE}/modelconfigs`);
        if (data.success) {
          return {
            models: (data.data as ModelConfig[]).map((m) => ({
              ...m,
              supportsReasoning: m.supportsReasoning ?? false,
              supportsXhigh: m.supportsXhigh ?? false,
            })),
            success: true,
          };
        } else {
          return {
            models: [] as ModelConfig[],
            success: false,
            error: data.error,
          };
        }
      } catch (error) {
        console.error("Error fetching models:", error);
        return {
          models: [] as ModelConfig[],
          success: false,
          error: "Failed to fetch models",
        };
      }
    },
  });
  return { data, isLoading, error };
};

export const useStarters = () => {
  return useQuery({
    queryKey: ["starters"],
    queryFn: async () => {
      const { data } = await axios.get(`${API_BASE}/starters`);
      if (data.success) {
        return data.data as StarterTemplate[];
      }
      throw new Error(data.error);
    },
  });
};

// ==================== PORTS ====================

export const useAvailablePorts = () => {
  return useQuery({
    queryKey: ["ports", "available"],
    queryFn: async () => {
      const { data } = await axios.get(`${API_BASE}/ports/available`);
      if (data.success) {
        return data.data as {
          available: number[];
          used: number[];
          total: number;
        };
      }
      throw new Error(data.error);
    },
    refetchInterval: 5000, // Refresh every 5 seconds
  });
};

// ==================== BATCHES ====================

export const useBatches = () => {
  return useQuery({
    queryKey: ["batches"],
    queryFn: async () => {
      const { data } = await axios.get(`${API_BASE}/batches`);
      if (data.success) {
        return data.data as BatchWithoutSessions[];
      }
      throw new Error(data.error);
    },
  });
};

export const useBatch = (batchId: number | null) => {
  return useQuery({
    queryKey: ["batches", batchId],
    queryFn: async () => {
      if (!batchId) return null;
      const { data } = await axios.get(`${API_BASE}/batches/${batchId}`);
      if (data.success) {
        return data.data as Batch;
      }
      throw new Error(data.error);
    },
    enabled: !!batchId,
    refetchInterval: 3000,
  });
};

export type CreateBatchResponse = {
  batchId: number;
  sessions: Session[];
};

export type SessionDefinitionPayload = {
  modelConfig: { providerId: string; id: string };
  promptId: number;
  starterTemplate: string;
  thinkingLevel?: ThinkingLevel;
};

export const useCreateBatch = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ sessions }: { sessions: SessionDefinitionPayload[] }) => {
      const { data } = await axios.post(`${API_BASE}/batches`, {
        sessions,
      });
      if (data.success) {
        return data.data as CreateBatchResponse;
      }
      throw new Error(data.error);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["batches"] });
    },
  });
};

export type AddBatchSessionsResponse = {
  batchId: number;
  added: Session[];
  skippedDuplicates: {
    providerId: string;
    modelId: string;
    promptId: number;
    starterTemplate: string;
    thinkingLevel: string;
  }[];
};

async function invalidateRunsQueries(queryClient: ReturnType<typeof useQueryClient>) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["batches"] }),
    queryClient.invalidateQueries({ queryKey: ["sessions"] }),
    queryClient.invalidateQueries({ queryKey: ["ports"] }),
  ]);
}

export const useAddBatchSessions = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      batchId,
      sessions,
    }: {
      batchId: number;
      sessions: SessionDefinitionPayload[];
    }) => {
      const { data } = await axios.post(
        `${API_BASE}/batches/${batchId}/sessions`,
        { sessions },
      );
      if (data.success) {
        return data.data as AddBatchSessionsResponse;
      }
      throw new Error(data.error);
    },
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ["batches", vars.batchId] });
      invalidateRunsQueries(queryClient);
    },
  });
};

export type RunBatchResponse = {
  batchId: number;
  results: (
    | { sessionId: number; status: "started" }
    | { sessionId: number; status: "failed"; error: string }
  )[];
  skippedNotRunnable: number;
};

export const useRunBatch = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (batchId: number) => {
      const { data } = await axios.post(`${API_BASE}/batches/${batchId}/run`);
      if (data.success) {
        return data.data as RunBatchResponse;
      }
      throw new Error(data.error);
    },
    onMutate: async (batchId) => {
      await queryClient.cancelQueries({ queryKey: ["batches", batchId] });
      const previousBatch = queryClient.getQueryData<Batch>(["batches", batchId]);
      queryClient.setQueryData<Batch | undefined>(["batches", batchId], (old) => {
        if (!old) return old;
        return {
          ...old,
          sessions: old.sessions.map((s) =>
            s.status === "uninitialized" || s.status === "setup_failed"
              ? { ...s, status: "setup_pending" as const, error: null }
              : s,
          ),
        };
      });
      return { previousBatch, batchId };
    },
    onError: (_err, batchId, context) => {
      const ctx = context as { previousBatch?: Batch } | undefined;
      if (ctx?.previousBatch !== undefined) {
        queryClient.setQueryData(["batches", batchId], ctx.previousBatch);
      }
    },
    onSuccess: (_data, batchId) => {
      queryClient.invalidateQueries({ queryKey: ["batches", batchId] });
      invalidateRunsQueries(queryClient);
    },
  });
};

// ==================== SESSIONS ====================

export const useRunningSessions = () => {
  return useQuery({
    queryKey: ["sessions", "running"],
    queryFn: async () => {
      const { data } = await axios.get(`${API_BASE}/sessions/running`);
      if (data.success) {
        return data.data as Session[];
      }
      throw new Error(data.error);
    },
    refetchInterval: 3000,
  });
};

export type RunSessionVariables = {
  sessionId: number;
  message?: string;
  /** Used for optimistic cache update on the batch detail query. */
  batchId?: number | null;
};

export const useRunSession = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      sessionId,
      message,
    }: RunSessionVariables) => {
      const { data } = await axios.post(
        `${API_BASE}/sessions/${sessionId}/run`,
        {
          message,
        },
      );
      if (data.success) {
        return data.data;
      }
      throw new Error(data.error);
    },
    onMutate: async ({ sessionId, batchId }) => {
      if (batchId == null) return {};

      await queryClient.cancelQueries({ queryKey: ["batches", batchId] });
      const previousBatch = queryClient.getQueryData<Batch>(["batches", batchId]);
      queryClient.setQueryData<Batch | undefined>(["batches", batchId], (old) => {
        if (!old) return old;
        return {
          ...old,
          sessions: old.sessions.map((s) =>
            s.id === sessionId &&
            (s.status === "uninitialized" || s.status === "setup_failed")
              ? { ...s, status: "setup_pending" as const, error: null }
              : s,
          ),
        };
      });
      return { previousBatch, batchId };
    },
    onError: (_err, vars, context) => {
      const ctx = context as
        | { previousBatch?: Batch; batchId?: number }
        | undefined;
      if (ctx?.previousBatch !== undefined && vars.batchId != null) {
        queryClient.setQueryData(["batches", vars.batchId], ctx.previousBatch);
      }
    },
    onSuccess: () => {
      invalidateRunsQueries(queryClient);
    },
  });
};

export type StartDevVariables = {
  sessionId: number;
  batchId?: number | null;
};

export type StartDevResponse = {
  sessionId: number;
  port: number;
  status: "running";
};

export const useStartDevServer = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      sessionId,
    }: StartDevVariables): Promise<StartDevResponse> => {
      const { data } = await axios.post(
        `${API_BASE}/sessions/${sessionId}/start-dev`,
      );
      if (data.success) {
        return data.data;
      }
      throw new Error(data.error);
    },
    onMutate: async ({ sessionId, batchId }) => {
      if (batchId == null) return {};

      await queryClient.cancelQueries({ queryKey: ["batches", batchId] });
      const previousBatch = queryClient.getQueryData<Batch>(["batches", batchId]);
      queryClient.setQueryData<Batch | undefined>(["batches", batchId], (old) => {
        if (!old) return old;
        return {
          ...old,
          sessions: old.sessions.map((s) =>
            s.id === sessionId
              ? { ...s, devServerStatus: "starting" as const, error: null }
              : s,
          ),
        };
      });
      return { previousBatch, batchId };
    },
    onError: (_err, vars, context) => {
      const ctx = context as
        | { previousBatch?: Batch; batchId?: number }
        | undefined;
      if (ctx?.previousBatch !== undefined && vars.batchId != null) {
        queryClient.setQueryData(["batches", vars.batchId], ctx.previousBatch);
      }
    },
    onSuccess: (data, vars) => {
      if (vars.batchId != null) {
        queryClient.setQueryData<Batch | undefined>(
          ["batches", vars.batchId],
          (old) => {
            if (!old) return old;
            return {
              ...old,
              sessions: old.sessions.map((s) =>
                s.id === vars.sessionId
                  ? {
                      ...s,
                      devServerStatus: "running" as const,
                      port: data.port,
                      error: null,
                    }
                  : s,
              ),
            };
          },
        );
      }
      invalidateRunsQueries(queryClient);
    },
  });
};

export const useStopDevServer = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      sessionId,
    }: {
      sessionId: number;
      batchId?: number | null;
    }) => {
      const { data } = await axios.post(
        `${API_BASE}/sessions/${sessionId}/stop-dev`,
      );
      if (data.success) {
        return data.data;
      }
      throw new Error(data.error);
    },
    onMutate: async ({ sessionId, batchId }) => {
      if (batchId == null) return {};

      await queryClient.cancelQueries({ queryKey: ["batches", batchId] });
      const previousBatch = queryClient.getQueryData<Batch>(["batches", batchId]);
      queryClient.setQueryData<Batch | undefined>(["batches", batchId], (old) => {
        if (!old) return old;
        return {
          ...old,
          sessions: old.sessions.map((s) =>
            s.id === sessionId
              ? {
                  ...s,
                  devServerStatus: "stopped" as const,
                  port: null,
                  error: null,
                }
              : s,
          ),
        };
      });
      return { previousBatch, batchId };
    },
    onError: (_err, vars, context) => {
      const ctx = context as
        | { previousBatch?: Batch; batchId?: number }
        | undefined;
      if (ctx?.previousBatch !== undefined && vars.batchId != null) {
        queryClient.setQueryData(["batches", vars.batchId], ctx.previousBatch);
      }
    },
    onSuccess: () => {
      invalidateRunsQueries(queryClient);
    },
  });
};

export const useDeleteSession = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (sessionId: number) => {
      const { data } = await axios.delete(`${API_BASE}/sessions/${sessionId}`);
      if (data.success) {
        return data.data as {
          sessionId: number;
          batchId: number | null;
          batchDeleted: boolean;
        };
      }
      throw new Error(data.error);
    },
    onSuccess: () => {
      invalidateRunsQueries(queryClient);
    },
  });
};

export const useDeleteBatch = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (batchId: number) => {
      const { data } = await axios.delete(`${API_BASE}/batches/${batchId}`);
      if (data.success) {
        return data.data as {
          batchId: number;
          deletedSessionIds: number[];
        };
      }
      throw new Error(data.error);
    },
    onSuccess: () => {
      invalidateRunsQueries(queryClient);
    },
  });
};

// ==================== DEVTOOLS ====================

export type PortEntry =
  | { port: number; status: "free" }
  | {
      port: number;
      status: "session";
      sessionId: number;
      modelId: string;
      providerId: string;
      batchId: number | null;
      devServerStatus: string;
    }
  | { port: number; status: "untracked" };

export interface DevtoolsPorts {
  range: { start: number; end: number };
  ports: PortEntry[];
}

export const useDevtoolsPorts = () => {
  return useQuery({
    queryKey: ["devtools", "ports"],
    queryFn: async () => {
      const { data } = await axios.get(`${API_BASE}/devtools/ports`);
      if (data.success) {
        return data.data as DevtoolsPorts;
      }
      throw new Error(data.error);
    },
    refetchInterval: 3000,
  });
};

export const useTerminatePort = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (port: number) => {
      const { data } = await axios.post(
        `${API_BASE}/devtools/ports/${port}/terminate`,
      );
      if (data.success) {
        return data.data;
      }
      throw new Error(data.error);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["devtools"] });
      invalidateRunsQueries(queryClient);
    },
  });
};
