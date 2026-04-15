import Docker from "dockerode";
import path from "path";

const docker = new Docker();

/** Absolute path to `images/coderunner` in the repo (independent of process cwd). */
const coderunnerContextDir = path.resolve(
  import.meta.dirname,
  "..",
  "..",
  "..",
  "images",
  "coderunner",
);

export const getContainers = () => docker.listContainers({ all: true });

/**
 * Builds the local `coderunner` image from `images/coderunner`.
 * Uses an absolute build context so it works no matter where the server is started from.
 */
export async function ensureCodeRunnerImageBuilt(): Promise<void> {
  const stream = await docker.buildImage(
    {
      context: coderunnerContextDir,
      src: ["Dockerfile", "package.json", "src", "entrypoint.sh"],
    },
    { t: "coderunner" },
  );

  await new Promise<void>((resolve, reject) => {
    docker.modem.followProgress(stream, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

/* to be called when a session is created */
export const createContainer = async (sessionId: string) => {
  const container = await docker.createContainer({
    Image: "coderunner",
    Env: [
      //   "OPENCODE_API_KEY=...",
      "MODEL_ID=gpt-4o",
      "PROVIDER_ID=opencode",
      "PROMPT=Hello, world!",
      "STARTER_TEMPLATE=react-ts-vite-tailwind-v4",
    ],
    name: `coderunner-${sessionId}`,
  });
  return container;
};

export const listCodeRunnerContainers = async () => {
  const containers = await docker.listContainers({ all: true });
  return containers.filter((container) =>
    container.Names.some((name) => name.includes("coderunner-")),
  );
};

export const startContainer = async (containerName: string) => {
  const container = docker.getContainer(containerName);
  await container.start();
};

// await createContainer("1");

const envListToMap = (env: string[]): Record<string, string> => {
  const map: Record<string, string> = {};
  for (const entry of env) {
    const idx = entry.indexOf("=");
    if (idx === -1) map[entry] = "";
    else map[entry.slice(0, idx)] = entry.slice(idx + 1);
  }
  return map;
};

export const getContainerEnv = async (containerId: string) => {
  const container = docker.getContainer(containerId);
  const inspect = await container.inspect();
  return envListToMap(inspect.Config.Env);
};
