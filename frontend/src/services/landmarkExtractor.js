/**
 * Reusable hand landmark extraction and normalization service.
 * Keeps raw landmarks for visualization while computing shared wrist-relative,
 * scale-normalized 3D coordinates that preserve two-hand relative geometry.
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
 * Normalize 1 or 2 hands jointly so two-hand relative geometry is preserved.
 * @param {Array<Array<{x: number, y: number, z: number}>>} handsLandmarks
 * @returns {Array<Array<{x: number, y: number, z: number}>>}
 */
export function normalizeHandGroup(handsLandmarks) {
  if (!handsLandmarks?.length) return [];
  if (handsLandmarks.length === 1) {
    return [normalizeHandLandmarks(handsLandmarks[0])];
  }

  const firstWrist = handsLandmarks[0][0];
  const secondWrist = handsLandmarks[1][0];
  const origin = {
    x: (firstWrist.x + secondWrist.x) * 0.5,
    y: (firstWrist.y + secondWrist.y) * 0.5,
    z: (firstWrist.z + secondWrist.z) * 0.5,
  };

  let maxDistance = 0;
  const centeredHands = handsLandmarks.map((hand) =>
    hand.map((point) => {
      const cx = point.x - origin.x;
      const cy = point.y - origin.y;
      const cz = point.z - origin.z;
      const dist = Math.hypot(cx, cy, cz);
      if (dist > maxDistance) {
        maxDistance = dist;
      }
      return { x: cx, y: cy, z: cz };
    })
  );

  const scale = maxDistance > 1e-6 ? maxDistance : 1;

  return centeredHands.map((hand) =>
    hand.map((point) => ({
      x: roundCoord(point.x / scale),
      y: roundCoord(point.y / scale),
      z: roundCoord(point.z / scale),
    }))
  );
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

  const rawHands = detectedHands.slice(0, 2).map((rawPoints) =>
    rawPoints.map((pt) => ({
      x: roundCoord(pt.x),
      y: roundCoord(pt.y),
      z: roundCoord(pt.z ?? 0),
    }))
  );

  const normalizedGroup = normalizeHandGroup(rawHands);

  const hands = rawHands.map((landmarks, index) => {
    const classification = handednessList[index]?.[0];
    const handedness = classification?.categoryName || "Unknown";
    const score = Number((classification?.score ?? 0).toFixed(4));

    return {
      handIndex: index,
      handedness,
      score,
      landmarks,
      normalizedLandmarks: normalizedGroup[index],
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
