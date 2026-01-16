import { describe, expect, it } from "vitest";

import { resolveLastWriteWins } from "./conflictResolver";

describe("conflictResolver", () => {
  it("prefers the newest record by updated_at", () => {
    const resolver = resolveLastWriteWins(["updated_at"]);

    const local = { id: "1", updated_at: "2026-01-01T00:00:00.000Z", name: "local" };
    const remote = { id: "1", updated_at: "2026-01-02T00:00:00.000Z", name: "remote" };

    const resolved = resolver.resolve(local, remote) as { name: string };
    expect(resolved.name).toBe("remote");
  });

  it("falls back to remote when timestamps are missing", () => {
    const resolver = resolveLastWriteWins(["updated_at"]);

    const local = { id: "1", name: "local" };
    const remote = { id: "1", name: "remote" };

    const resolved = resolver.resolve(local, remote) as { name: string };
    expect(resolved.name).toBe("remote");
  });
});

