import { SandboxManager } from "@anthropic-ai/sandbox-runtime";

/**
 * Fail fast when OS tools required by `@anthropic-ai/sandbox-runtime` are missing.
 */
export function assertSandboxDependencies(): void {
  const deps = SandboxManager.checkDependencies();
  if (deps.errors.length > 0) {
    console.error(
      "[sandbox] Dependencies not available (from SandboxManager.checkDependencies):",
    );
    for (const error of deps.errors) {
      console.error(`  • ${error}`);
    }
    console.error(
      "\n[sandbox] Install the tools listed above, then retry. See app README (sandbox tools).",
    );
    process.exit(1);
  }
  for (const warning of deps.warnings) {
    console.warn("[sandbox] Sandbox warning:", warning);
  }
}
