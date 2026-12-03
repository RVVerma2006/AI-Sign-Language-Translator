import { cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const wasmSrc = resolve(scriptDir, "../node_modules/@mediapipe/tasks-vision/wasm");
const wasmDest = resolve(scriptDir, "../public/wasm");

if (existsSync(wasmSrc)) {
  mkdirSync(wasmDest, { recursive: true });
  cpSync(wasmSrc, wasmDest, { recursive: true });
  console.log("Synced MediaPipe WASM runtime files to public/wasm.");
}
