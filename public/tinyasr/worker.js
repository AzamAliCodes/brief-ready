// Web Worker hosting Telegram's Apache-2.0 TinyASR WebAssembly engine.
// Runs single-threaded tinyasr.wasm (no COOP/COEP headers required) so it
// works out of the box on Vercel, localhost, and mobile browsers.

let x = null;
let MEM = null;
let vad = null;
const models = new Map(); // file -> tinyasr_models pointer
const BEAM = 1; // greedy full-context decoding for fast browser inference

function mem() {
  return new Uint8Array(MEM.buffer);
}

function str(ptr) {
  if (!ptr) return null;
  const m = mem();
  let end = ptr;
  while (m[end]) end++;
  return new TextDecoder().decode(m.slice(ptr, end));
}

function put(bytes) {
  const ptr = x.tinyasr_alloc(bytes.length);
  mem().set(bytes, ptr);
  return [ptr, bytes.length];
}

function cstr(s) {
  return put(new TextEncoder().encode(s + "\0"));
}

function free([ptr, len]) {
  x.tinyasr_dealloc(ptr, len);
}

function withPcm(samples, fn) {
  const ptr = x.tinyasr_alloc(samples.length * 4);
  new Float32Array(MEM.buffer, ptr, samples.length).set(samples);
  try {
    return fn(ptr);
  } finally {
    x.tinyasr_dealloc(ptr, samples.length * 4);
  }
}

function loadModel(file, buf) {
  if (models.has(file)) return;
  const a = put(new Uint8Array(buf));
  const v = put(vad);
  const errPtr = x.tinyasr_alloc(256);
  mem()[errPtr] = 0;
  const handle = x.tinyasr_load(a[0], a[1], v[0], v[1], errPtr, 256);
  free(a);
  free(v);
  const errMsg = str(errPtr);
  x.tinyasr_dealloc(errPtr, 256);
  if (!handle) {
    throw new Error(errMsg || `Could not load TinyASR model (${file}).`);
  }
  models.set(file, handle);
}

self.onmessage = async (ev) => {
  const m = ev.data;
  try {
    if (m.type === "init") {
      vad = new Uint8Array(m.vad);
      const mod = await WebAssembly.compile(m.wasm);
      const inst = new WebAssembly.Instance(mod, {
        env: { now: () => performance.now() / 1000 },
      });
      x = inst.exports;
      MEM = x.memory;
      self.postMessage({ type: "ready" });
    } else if (m.type === "model") {
      loadModel(m.file, m.buf);
      self.postMessage({ type: "loaded", file: m.file });
    } else if (m.type === "transcribe") {
      const modelPtr = models.get(m.file);
      if (!modelPtr) {
        throw new Error("TinyASR model is not loaded yet.");
      }
      const lang = cstr(m.lang || "en");
      const errPtr = x.tinyasr_alloc(512);
      mem()[errPtr] = 0;
      const f = x.tinyasr_file_new(modelPtr, lang[0], BEAM, errPtr, 512);
      const errMsg = str(errPtr);
      free(lang);
      x.tinyasr_dealloc(errPtr, 512);
      if (!f) {
        throw new Error(errMsg || "Could not start TinyASR transcription.");
      }

      const pcm = m.pcm;
      const totalSec = pcm.length / 16000;
      const allWords = [];

      const drain = () => {
        for (let r; (r = x.tinyasr_file_next(f)); ) {
          const parsed = JSON.parse(str(r));
          if (Array.isArray(parsed)) allWords.push(...parsed);
          const pos = x.tinyasr_file_position(f);
          self.postMessage({
            type: "progress",
            done: totalSec > 0 ? Math.min(1, pos / totalSec) : 1,
          });
        }
      };

      const chunkSize = 80000; // 5 seconds at 16 kHz
      for (let off = 0; off < pcm.length; off += chunkSize) {
        const chunk = pcm.subarray(off, Math.min(off + chunkSize, pcm.length));
        withPcm(chunk, (ptr) => x.tinyasr_file_push(f, ptr, chunk.length));
        drain();
      }
      x.tinyasr_file_finish(f);
      drain();
      x.tinyasr_file_free(f);

      self.postMessage({ type: "done", words: allWords });
    }
  } catch (err) {
    self.postMessage({
      type: "error",
      text: err instanceof Error ? err.message : String(err),
    });
  }
};
