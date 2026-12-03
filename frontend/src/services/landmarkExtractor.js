/**
 * Reusable hand landmark extraction and normalization service.
 * Keeps raw landmarks for visualization while computing wrist-relative,
 * scale-normalized 3D coordinates for future ML inference.
 */

export const HAND_LANDMARK_COUNT = 21;

function roundCoord(value) {
  return Number(value.toFixed(6));
}

/**
 * Normalize 21 landmarks relative to the wrist (index 0) and hand span.
 * @param {Array<{x: number, y: number, z: number}>} landmarks
 * @returns {Array<{x: number, y: number, z: number}>}
 */
export function normalizeHandLandmarks(landmarks) {
  if (!Array.isArray(landmarks) || landmarks.length !== HAND_LANDMARK_COUNT) {
    throw new Error(
      `Expected ${HAND_LANDMARK_COUNT} landmarks, received ${landmarks?.length ?? 0}.`
    );
  }

  const wrist = landmarks[0];
  const centered = landmarks.map((point) => ({
    x: point.x - wrist.x,
    y: point.y - wrist.y,
    z: point.z - wrist.z,
  }));

  let maxDistance = 0;
  for (const point of centered) {
    const dist = Math.hypot(point.x, point.y, point.z);
    if (dist > maxDistance) {
      maxDistance = dist;
    }
  }

  const scale = maxDistance > 1e-6 ? maxDistance : 1;

  return centered.map((point) => ({
    x: roundCoord(point.x / scale),
    y: roundCoord(point.y / scale),
    z: roundCoord(point.z / scale),
  }));
}

/**
 * Extract structured hand data from a MediaPipe HandLandmarker result.
 * @param {import("@mediapipe/tasks-vision").HandLandmarkerResult | null} result
 */
export function extractHandLandmarks(result) {
  const detectedHands = result?.landmarks ?? [];
  const handednessList = result?.handedness ?? [];

  if (!detectedHands.length) {
    return { handCount: 0, hands: [] };
  }

  const hands = detectedHands.slice(0, 2).map((rawPoints, index) => {
    const landmarks = rawPoints.map((pt) => ({
      x: roundCoord(pt.x),
      y: roundCoord(pt.y),
      z: roundCoord(pt.z ?? 0),
    }));

    const normalizedLandmarks = normalizeHandLandmarks(landmarks);
    const classification = handednessList[index]?.[0];
    const handedness = classification?.categoryName || "Unknown";
    const score = Number((classification?.score ?? 0).toFixed(4));

    return {
      handIndex: index,
      handedness,
      score,
      landmarks,
      normalizedLandmarks,
    };
  });

  return {
    handCount: hands.length,
    hands,
  };
}

/**
 * Format extracted landmarks into the JSON payload expected by /ws/translate and /api/landmarks.
 * @param {{ handCount: number, hands: Array<any> }} extracted
 * @param {number} timestamp
 */
export function buildLandmarkPayload(extracted, timestamp = Date.now()) {
  return {
    type: "landmarks",
    timestamp,
    hand_count: extracted.handCount,
    hands: extracted.hands.map((hand) => ({
      hand_index: hand.handIndex,
      handedness: hand.handedness,
      score: hand.score,
      landmarks: hand.landmarks,
      normalized_landmarks: hand.normalizedLandmarks,
    })),
  };
}
