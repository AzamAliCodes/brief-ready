// Web Worker hosting Telegram's Apache-2.0 TinyASR WebAssembly engine.
// Runs single-threaded tinyasr.wasm (no COOP/COEP headers required) so it
// works out of the box on Vercel, localhost, and mobile browsers.

let x = null;
let MEM = null;
let vad = null;
let lidPtr = 0;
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

function loadLid(buf) {
  if (lidPtr) return;
  const bytes = new Uint8Array(buf);
  const mPtr = x.tinylid_alloc(bytes.length);
  mem().set(bytes, mPtr);
  const handle = x.tinylid_load(mPtr, bytes.length);
  x.tinylid_dealloc(mPtr, bytes.length);
  if (!handle) {
    throw new Error("Could not load language detector.");
  }
  if (vad) {
    const vPtr = x.tinylid_alloc(vad.length);
    mem().set(vad, vPtr);
    x.tinylid_set_vad(handle, vPtr, vad.length);
    x.tinylid_dealloc(vPtr, vad.length);
  }
  lidPtr = handle;
}

function detectLanguage(pcm, candidates) {
  if (!lidPtr) {
    return { lang: "en", confidence: 0, hasSpeech: true };
  }
  const sampleBytes = pcm.length * 4;
  const aPtr = x.tinylid_alloc(sampleBytes);
  new Float32Array(MEM.buffer, aPtr, pcm.length).set(pcm);

  const candBytes = new TextEncoder().encode((candidates || "en,hi") + "\0");
  const cPtr = x.tinylid_alloc(candBytes.length);
  mem().set(candBytes, cPtr);

  const outLen = 32;
  const langOutPtr = x.tinylid_alloc(outLen);
  mem()[langOutPtr] = 0;
  const pOutPtr = x.tinylid_alloc(4);
  new Float32Array(MEM.buffer, pOutPtr, 1)[0] = 0;

  let ret = 0;
  let lang = "";
  let confidence = 0;
  try {
    ret = x.tinylid_detect(
      lidPtr,
      aPtr,
      pcm.length,
      cPtr,
      langOutPtr,
      outLen,
      pOutPtr
    );
    lang = ret === 1 ? str(langOutPtr) || "" : "";
    confidence = ret === 1 ? new Float32Array(MEM.buffer, pOutPtr, 1)[0] : 0;
  } finally {
    x.tinylid_dealloc(pOutPtr, 4);
    x.tinylid_dealloc(langOutPtr, outLen);
    x.tinylid_dealloc(cPtr, candBytes.length);
    x.tinylid_dealloc(aPtr, sampleBytes);
  }

  return {
    lang: lang || "en",
    confidence,
    hasSpeech: ret !== 0,
  };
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
    } else if (m.type === "lid") {
      loadLid(m.buf);
      self.postMessage({ type: "lid-ready" });
    } else if (m.type === "detect") {
      const result = detectLanguage(m.pcm, m.candidates);
      self.postMessage({ type: "detected", ...result });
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
