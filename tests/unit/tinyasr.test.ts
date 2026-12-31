import { describe, expect, it } from "vitest";
import {
  formatTinyAsrWords,
  gunzipIfNeeded,
  TINYASR_MODELS,
  TINYASR_VAD_URL,
  TINYASR_WASM_URL,
} from "@/lib/tinyasr";

describe("TinyASR helpers", () => {
  it("joins committed words cleanly respecting join flags and newlines", () => {
    const text = formatTinyAsrWords([
      { text: "Build" },
      { text: "a" },
      { text: "website" },
      { text: ",", join: true },
      { text: "quickly" },
      { text: ".", join: true },
      { text: "\n" },
      { text: "No" },
      { text: "login" },
      { text: ".", join: true },
    ]);
    expect(text).toBe("Build a website, quickly.\nNo login.");
  });

  it("configures official Hugging Face English and Hindi/Hinglish checkpoints", () => {
    expect(TINYASR_WASM_URL).toBe("/tinyasr/tinyasr.wasm");
    expect(TINYASR_VAD_URL).toContain("silero_vad.onnx.gz");
    expect(TINYASR_MODELS.en.url).toContain("en-ru-uk.tzf.gz");
    expect(TINYASR_MODELS.hi.url).toContain("hi-mr-ur.tzf.gz");
  });

  it("passes non-gzipped buffers straight through gunzipIfNeeded", async () => {
    const raw = new TextEncoder().encode("plain-bytes").buffer;
    const out = await gunzipIfNeeded(raw);
    expect(new TextDecoder().decode(out)).toBe("plain-bytes");
  });
});
