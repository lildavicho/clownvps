import { describe, expect, it } from "vitest";

import {
  GREETING_MESSAGE,
  ORDER_CONFIRMATION_TEMPLATE,
  ORDER_PENDING_TEMPLATE,
  ORDER_SUCCESS_TEMPLATE,
  SYSTEM_PROMPT,
} from "../prompts.js";

const hasEmoji = (value: string): boolean => /\p{Extended_Pictographic}/u.test(value);

describe("ai/prompts", () => {
  it("does not contain emojis in prompt templates", () => {
    expect(hasEmoji(SYSTEM_PROMPT)).toBe(false);
    expect(hasEmoji(GREETING_MESSAGE)).toBe(false);

    const confirmation = ORDER_CONFIRMATION_TEMPLATE([{ name: "Producto A", qty: 1, price: 10 }], 10, 0, 10, "efectivo");
    const pending = ORDER_PENDING_TEMPLATE("CLW12345678", 10);
    const success = ORDER_SUCCESS_TEMPLATE("order-id-1", 10, "30-60 minutos");

    expect(hasEmoji(confirmation)).toBe(false);
    expect(hasEmoji(pending)).toBe(false);
    expect(hasEmoji(success)).toBe(false);
  });
});

