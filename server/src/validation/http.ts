import type { Response } from "express";
import type { z } from "zod";

export function formatZodErrorMessage(error: z.ZodError): string {
  return error.issues.map((i) => i.message).join("; ");
}

export function sendZodError(res: Response, error: z.ZodError): void {
  res.status(400).json({
    success: false,
    error: formatZodErrorMessage(error),
  });
}

export function parseWithSchema<T extends z.ZodType>(
  schema: T,
  data: unknown,
  res: Response,
): z.output<T> | null {
  const result = schema.safeParse(data);
  if (!result.success) {
    sendZodError(res, result.error);
    return null;
  }
  return result.data;
}
