import { describe, expect, it, vi } from "vitest";

const createMock = vi.hoisted(() => vi.fn());

vi.mock("openai", () => {
  class OpenAI {
    public chat: { completions: { create: typeof createMock } };
    constructor() {
      this.chat = { completions: { create: createMock } };
    }
  }
  return { default: OpenAI };
});

describe("ai/agent", () => {
  it("returns assistant message content when no tool calls are required", async () => {
    createMock.mockResolvedValueOnce({
      choices: [{ finish_reason: "stop", message: { content: "ok" } }],
    });

    const { processMessage } = await import("../agent.js");
    const res = await processMessage("0999999999", "hola", []);
    expect(res).toBe("ok");
  });
});

