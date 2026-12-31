import { describe, expect, it } from "vitest";
import {
  formatRecordDuration,
  formatTinyAsrWords,
  gunzipIfNeeded,
  resolveDetectedLang,
  TINYASR_AUTO_CANDIDATES,
  TINYASR_LID_URL,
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

  it("configures official Hugging Face VAD, auto-detect LID, and speech checkpoints", () => {
    expect(TINYASR_WASM_URL).toBe("/tinyasr/tinyasr.wasm");
    expect(TINYASR_VAD_URL).toContain("silero_vad.onnx.gz");
    expect(TINYASR_LID_URL).toContain("tinylid.bin.gz");
    expect(TINYASR_AUTO_CANDIDATES).toBe("en,hi");
    expect(TINYASR_MODELS.en.url).toContain("en-ru-uk.tzf.gz");
    expect(TINYASR_MODELS.hi.url).toContain("hi-mr-ur.tzf.gz");
  });

  it("maps auto-detected language codes and formats recording duration", () => {
    expect(resolveDetectedLang("hi")).toBe("hi");
    expect(resolveDetectedLang("hi-Deva")).toBe("hi");
    expect(resolveDetectedLang("en")).toBe("en");
    expect(resolveDetectedLang("")).toBe("en");
    expect(formatRecordDuration(4)).toBe("0:04");
    expect(formatRecordDuration(75)).toBe("1:15");
  });

  it("passes non-gzipped buffers straight through gunzipIfNeeded", async () => {
    const raw = new TextEncoder().encode("plain-bytes").buffer;
    const out = await gunzipIfNeeded(raw);
    expect(new TextDecoder().decode(out)).toBe("plain-bytes");
  });
});
