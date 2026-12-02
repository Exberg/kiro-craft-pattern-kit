import { describe, expect, it } from "vitest";
import { SERVER_NAME, coreExports } from "../src/server.js";

describe("mcp skeleton", () => {
  it("loads and resolves @paper-cut-kit/core", () => {
    expect(SERVER_NAME).toBe("paper-cut-kit");
    expect(Array.isArray(coreExports())).toBe(true);
  });
});
