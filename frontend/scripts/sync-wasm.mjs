import { cpSync, existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const wasmSrc = resolve(scriptDir, "../node_modules/@mediapipe/tasks-vision/wasm");
const wasmDest = resolve(scriptDir, "../public/wasm");
const modelDest = resolve(scriptDir, "../public/models/hand_landmarker.task");
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

if (existsSync(wasmSrc)) {
  mkdirSync(wasmDest, { recursive: true });
  cpSync(wasmSrc, wasmDest, { recursive: true });
  console.log("Synced MediaPipe WASM runtime files to public/wasm.");
}

async function ensureHandLandmarkerModel() {
  if (existsSync(modelDest) && statSync(modelDest).size > 1024 * 1024) {
    return;
  }

  try {
    const response = await fetch(MODEL_URL);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    mkdirSync(dirname(modelDest), { recursive: true });
    writeFileSync(modelDest, buffer);
    console.log("Downloaded MediaPipe hand_landmarker.task to public/models.");
  } catch (err) {
    console.warn(
      `Warning: could not download hand_landmarker.task (${err?.message || err}); runtime will use CDN fallback.`
    );
  }
}

await ensureHandLandmarkerModel();
