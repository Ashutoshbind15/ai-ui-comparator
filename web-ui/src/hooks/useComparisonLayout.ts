import { useState } from "react";

export type ComparisonLayoutMode = "compare" | "grid" | "stack";

export type ComparisonLayoutPreferences = {
  mode: ComparisonLayoutMode;
  columns: number;
};

const DEFAULT_PREFERENCES: ComparisonLayoutPreferences = {
  mode: "compare",
  columns: 2,
};

export function useComparisonLayout() {
  const [preferences, setPreferences] =
    useState<ComparisonLayoutPreferences>(DEFAULT_PREFERENCES);

  return {
    ...preferences,
    setMode: (mode: ComparisonLayoutMode) =>
      setPreferences((current) => ({ ...current, mode })),
    setColumns: (columns: number) =>
      setPreferences((current) => ({ ...current, columns })),
  };
}
