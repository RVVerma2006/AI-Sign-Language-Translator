import { DrawingUtils, FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";

const WASM_BASE_PATH = "/wasm";
const MODEL_ASSET_PATH = "/models/hand_landmarker.task";

const HAND_PALETTE = [
  { connector: "#34d399", landmark: "#f8fafc", border: "#059669" },
  { connector: "#38bdf8", landmark: "#f8fafc", border: "#0284c7" },
];

/**
 * Create a MediaPipe HandLandmarker instance configured for real-time VIDEO mode.
 * Falls back to CPU delegate automatically if WebGL/GPU delegate fails.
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

  try {
    return await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: MODEL_ASSET_PATH,
        delegate: "GPU",
      },
      ...baseConfig,
    });
  } catch {
    return await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: MODEL_ASSET_PATH,
        delegate: "CPU",
      },
      ...baseConfig,
    });
  }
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
