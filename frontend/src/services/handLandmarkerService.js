import { DrawingUtils, FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";

const WASM_BASE_PATH = "/wasm";
const LOCAL_MODEL_ASSET_PATH = "/models/hand_landmarker.task";
const CDN_MODEL_ASSET_PATH =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

const HAND_PALETTE = [
  { connector: "#34d399", landmark: "#f8fafc", border: "#059669" },
  { connector: "#38bdf8", landmark: "#f8fafc", border: "#0284c7" },
];

async function hasLocalModelAsset() {
  try {
    const response = await fetch(LOCAL_MODEL_ASSET_PATH, { method: "HEAD" });
    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    return response.ok && !contentType.includes("text/html");
  } catch {
    return false;
  }
}

async function createWithModelPath(vision, modelAssetPath, baseConfig) {
  try {
    return await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath,
        delegate: "GPU",
      },
      ...baseConfig,
    });
  } catch {
    return await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath,
        delegate: "CPU",
      },
      ...baseConfig,
    });
  }
}

/**
 * Create a MediaPipe HandLandmarker instance configured for real-time VIDEO mode.
 * Tries local /models/hand_landmarker.task first and falls back to official CDN
 * (trying GPU delegate first, then CPU) if unavailable.
 */
export async function createHandLandmarker() {
  const vision = await FilesetResolver.forVisionTasks(WASM_BASE_PATH);

  const baseConfig = {
    runningMode: "VIDEO",
    numHands: 2,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  };

  if (await hasLocalModelAsset()) {
    try {
      return await createWithModelPath(vision, LOCAL_MODEL_ASSET_PATH, baseConfig);
    } catch {
      // Fall back to official MediaPipe CDN model if local asset fails to initialize.
    }
  }

  return await createWithModelPath(vision, CDN_MODEL_ASSET_PATH, baseConfig);
}

/**
 * Render detected hand landmarks and skeletal connections onto a 2D canvas overlay.
 * @param {HTMLCanvasElement | null} canvas
 * @param {Array<{ landmarks: Array<{x: number, y: number, z: number}> }>} hands
 * @param {number} width
 * @param {number} height
 */
export function drawHandLandmarks(canvas, hands, width, height) {
  if (!canvas || !width || !height) return;

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, width, height);

  if (!hands?.length) return;

  const drawingUtils = new DrawingUtils(ctx);

  hands.forEach((hand, index) => {
    const palette = HAND_PALETTE[index % HAND_PALETTE.length];
    drawingUtils.drawConnectors(hand.landmarks, HandLandmarker.HAND_CONNECTIONS, {
      color: palette.connector,
      lineWidth: 3,
    });
    drawingUtils.drawLandmarks(hand.landmarks, {
      color: palette.border,
      fillColor: palette.landmark,
      lineWidth: 2,
      radius: 4,
    });
  });
}

/**
 * Clear the landmark canvas overlay completely.
 * @param {HTMLCanvasElement | null} canvas
 */
export function clearLandmarkCanvas(canvas) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
}
