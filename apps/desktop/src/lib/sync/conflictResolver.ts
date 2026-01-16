export interface ConflictResolution {
  strategy: "local-wins" | "remote-wins" | "merge" | "manual";
  resolve: (local: unknown, remote: unknown) => unknown;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null;
  return value as Record<string, unknown>;
}

function parseTimestamp(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function resolveRemoteWins(): ConflictResolution {
  return {
    strategy: "remote-wins",
    resolve: (_local: unknown, remote: unknown) => remote,
  };
}

export function resolveLocalWins(): ConflictResolution {
  return {
    strategy: "local-wins",
    resolve: (local: unknown, _remote: unknown) => local,
  };
}

export function resolveMergeShallow(): ConflictResolution {
  return {
    strategy: "merge",
    resolve: (local: unknown, remote: unknown) => {
      const l = asRecord(local);
      const r = asRecord(remote);
      if (!l || !r) return remote;
      return { ...l, ...r };
    },
  };
}

type TimestampField = "updated_at" | "updatedAt" | "created_at" | "createdAt";

export function resolveLastWriteWins(fields: TimestampField[] = ["updated_at", "updatedAt", "created_at", "createdAt"]): ConflictResolution {
  return {
    strategy: "merge",
    resolve: (local: unknown, remote: unknown) => {
      const l = asRecord(local);
      const r = asRecord(remote);
      if (!l || !r) return remote;

      const localTs =
        fields.map((f) => parseTimestamp(l[f])).find((ts) => typeof ts === "number") ?? null;
      const remoteTs =
        fields.map((f) => parseTimestamp(r[f])).find((ts) => typeof ts === "number") ?? null;

      if (localTs !== null && remoteTs !== null) {
        return localTs >= remoteTs ? local : remote;
      }

      return remote;
    },
  };
}

export const conflictResolver = {
  resolveRemoteWins,
  resolveLocalWins,
  resolveMergeShallow,
  resolveLastWriteWins,
};

export default conflictResolver;
