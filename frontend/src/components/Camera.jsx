import { useCallback, useEffect, useRef, useState } from "react";
import {
  clearLandmarkCanvas,
  createHandLandmarker,
  drawHandLandmarks,
} from "../services/handLandmarkerService";
import {
  buildLandmarkPayload,
  extractHandLandmarks,
} from "../services/landmarkExtractor";

const LANDMARK_SEND_INTERVAL_MS = 75;

function formatCameraError(err) {
  switch (err?.name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return "Camera permission denied. Please allow webcam access and try again.";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "No webcam device found. Please connect a camera and try again.";
    case "NotReadableError":
    case "TrackStartError":
      return "Webcam is already in use by another application.";
    default:
      return "Unable to access webcam. Please check camera permissions and device status.";
  }
}

function buildHandSignature(extracted) {
  if (!extracted.handCount) return "0";
  return extracted.hands
    .map((h) => `${h.handIndex}:${h.handedness}:${Math.round(h.score * 20)}`)
    .join("|");
}

function Camera({ onLandmarksFrame, onDetectionChange }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const mirrorCanvasRef = useRef(null);
  const streamRef = useRef(null);
  const landmarkerRef = useRef(null);
  const rafIdRef = useRef(null);
  const isRunningRef = useRef(false);
  const lastVideoTimeRef = useRef(-1);
  const lastSentTimeRef = useRef(0);
  const lastUiSignatureRef = useRef("0");
  const lastHandCountRef = useRef(0);

  const [cameraStatus, setCameraStatus] = useState("off"); // off | starting | active | error
  const [extractionStatus, setExtractionStatus] = useState("idle"); // idle | loading | ready | no_hands | extracting | error
  const [cameraError, setCameraError] = useState("");
  const [modelError, setModelError] = useState("");
  const [detectedHands, setDetectedHands] = useState([]);

  const updateDetectionUi = useCallback(
    (extracted, statusOverride = null) => {
      const nextStatus =
        statusOverride ?? (extracted.handCount > 0 ? "extracting" : "no_hands");
      const signature = `${nextStatus}::${buildHandSignature(extracted)}`;

      if (signature !== lastUiSignatureRef.current) {
        lastUiSignatureRef.current = signature;
        setExtractionStatus(nextStatus);
        const summary = extracted.hands.map((hand) => ({
          handIndex: hand.handIndex,
          handedness: hand.handedness,
          score: hand.score,
          landmarkCount: hand.landmarks.length,
        }));
        setDetectedHands(summary);
        onDetectionChange?.({
          extractionStatus: nextStatus,
          handCount: extracted.handCount,
          hands: summary,
        });
      }
    },
    [onDetectionChange]
  );

  const stopCamera = useCallback(() => {
    isRunningRef.current = false;

    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    clearLandmarkCanvas(canvasRef.current);
    lastVideoTimeRef.current = -1;
    lastHandCountRef.current = 0;
    lastUiSignatureRef.current = "idle::0";

    setCameraStatus("off");
    setExtractionStatus("idle");
    setDetectedHands([]);
    onDetectionChange?.({
      extractionStatus: "idle",
      handCount: 0,
      hands: [],
    });
  }, [onDetectionChange]);

  const ensureLandmarker = useCallback(async () => {
    if (landmarkerRef.current) {
      return landmarkerRef.current;
    }

    setExtractionStatus("loading");
    setModelError("");

    const instance = await createHandLandmarker();
    landmarkerRef.current = instance;
    return instance;
  }, []);

  const processVideoFrame = useCallback(() => {
    if (!isRunningRef.current) return;

    const video = videoRef.current;
    const landmarker = landmarkerRef.current;

    if (
      video &&
      landmarker &&
      video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
      video.videoWidth > 0 &&
      video.videoHeight > 0
    ) {
      if (video.currentTime !== lastVideoTimeRef.current) {
        lastVideoTimeRef.current = video.currentTime;
        const nowMs = performance.now();
        const width = video.videoWidth;
        const height = video.videoHeight;

        if (!mirrorCanvasRef.current) {
          mirrorCanvasRef.current = document.createElement("canvas");
        }
        const mirrorCanvas = mirrorCanvasRef.current;
        if (mirrorCanvas.width !== width || mirrorCanvas.height !== height) {
          mirrorCanvas.width = width;
          mirrorCanvas.height = height;
        }
        const mirrorCtx = mirrorCanvas.getContext("2d");
        let detectionInput = video;
        if (mirrorCtx) {
          // Pass selfie-mirrored frames into MediaPipe to match training data & MediaPipe handedness
          mirrorCtx.save();
          mirrorCtx.scale(-1, 1);
          mirrorCtx.drawImage(video, -width, 0, width, height);
          mirrorCtx.restore();
          detectionInput = mirrorCanvas;
        }

        const result = landmarker.detectForVideo(detectionInput, nowMs);
        const extracted = extractHandLandmarks(result);

        drawHandLandmarks(
          canvasRef.current,
          extracted.hands,
          width,
          height
        );

        updateDetectionUi(extracted);

        // Stream landmarks to backend only when hands are present or transitioning back to 0
        const elapsedSinceSend = nowMs - lastSentTimeRef.current;
        const transitionedToEmpty =
          extracted.handCount === 0 && lastHandCountRef.current > 0;

        if (
          (extracted.handCount > 0 && elapsedSinceSend >= LANDMARK_SEND_INTERVAL_MS) ||
          transitionedToEmpty
        ) {
          lastSentTimeRef.current = nowMs;
          const payload = buildLandmarkPayload(extracted, Date.now());
          onLandmarksFrame?.(payload);
        }

        lastHandCountRef.current = extracted.handCount;
      }
    }

    if (isRunningRef.current) {
      rafIdRef.current = requestAnimationFrame(processVideoFrame);
    }
  }, [onLandmarksFrame, updateDetectionUi]);

  const startCamera = async () => {
    if (cameraStatus === "starting" || cameraStatus === "active") return;

    setCameraError("");
    setModelError("");

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraStatus("error");
      setCameraError("Webcam access is not supported in this browser.");
      return;
    }

    setCameraStatus("starting");

    try {
      const [mediaResult, landmarkerResult] = await Promise.allSettled([
        navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 360 },
            aspectRatio: { ideal: 16 / 9 },
            facingMode: "user",
          },
          audio: false,
        }),
        ensureLandmarker(),
      ]);

      if (landmarkerResult.status === "rejected") {
        if (mediaResult.status === "fulfilled") {
          mediaResult.value.getTracks().forEach((track) => track.stop());
        }
        setModelError(
          "Hand landmarker model failed to load. Please check your connection and try again."
        );
        setExtractionStatus("error");
      }

      if (mediaResult.status === "rejected") {
        setCameraError(formatCameraError(mediaResult.reason));
        setCameraStatus("error");
        return;
      }

      if (landmarkerResult.status === "rejected") {
        setCameraStatus("off");
        return;
      }

      const stream = mediaResult.value;
      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      video.srcObject = stream;
      await video.play();

      isRunningRef.current = true;
      lastVideoTimeRef.current = -1;
      setCameraStatus("active");
      setExtractionStatus("no_hands");

      rafIdRef.current = requestAnimationFrame(processVideoFrame);
    } catch (err) {
      if (err?.name) {
        setCameraError(formatCameraError(err));
        setCameraStatus("error");
      } else {
        setCameraStatus("off");
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
      if (landmarkerRef.current) {
        landmarkerRef.current.close();
        landmarkerRef.current = null;
      }
    };
  }, [stopCamera]);

  const isCameraActive = cameraStatus === "active";
  const isStarting = cameraStatus === "starting";

  const extractionLabelMap = {
    idle: "Idle",
    loading: "Loading Model...",
    ready: "Ready",
    no_hands: "No Hands",
    extracting: `Tracking (${detectedHands.length})`,
    error: "Model Error",
  };

  return (
    <section className="card camera-card" aria-label="Webcam Preview">
      <div className="card-header">
        <div className="card-title-group">
          <span className="card-icon-badge" aria-hidden="true">
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M23 7l-7 5 7 5V7z" />
              <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
            </svg>
          </span>
          <h2>Webcam &amp; Hand Detection</h2>
        </div>
        <div className="badge-group">
          <span className={`badge ${isCameraActive ? "badge-active" : "badge-idle"}`}>
            {cameraStatus === "starting"
              ? "Starting..."
              : isCameraActive
              ? "Camera On"
              : "Camera Off"}
          </span>
          <span
            className={`badge ${
              extractionStatus === "extracting"
                ? "badge-active"
                : extractionStatus === "error"
                ? "badge-error"
                : "badge-idle"
            }`}
          >
            {extractionLabelMap[extractionStatus] || "Idle"}
          </span>
        </div>
      </div>

      <div className={`video-container ${isCameraActive ? "video-active" : ""}`}>
        {isCameraActive && (
          <div className="video-live-pill">
            <span className="video-live-dot" aria-hidden="true" />
            LIVE
          </div>
        )}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`video-preview ${isCameraActive ? "visible" : "hidden"}`}
        />
        <canvas
          ref={canvasRef}
          className={`landmark-canvas ${isCameraActive ? "visible" : "hidden"}`}
          aria-hidden="true"
        />
        {!isCameraActive && (
          <div className="video-placeholder">
            <span className="placeholder-icon-ring" aria-hidden="true">
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M23 7l-7 5 7 5V7z" />
                <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
              </svg>
            </span>
            <p className="placeholder-title">
              {isStarting ? "Initializing camera and MediaPipe..." : "Camera is currently stopped"}
            </p>
            <p className="placeholder-subtitle">
              Click <strong>Start Camera</strong> to enable real-time 21-point hand landmark
              tracking.
            </p>
          </div>
        )}
      </div>

      {cameraError && (
        <p className="error-banner" role="alert">
          {cameraError}
        </p>
      )}
      {modelError && (
        <p className="error-banner" role="alert">
          {modelError}
        </p>
      )}

      <div className="camera-footer-row">
        <div className="hand-telemetry" aria-live="polite">
          <div className="telemetry-item">
            <span className="telemetry-label">Detected Hands:</span>
            <span className="telemetry-value">{detectedHands.length} / 2</span>
          </div>
          <div className="telemetry-item">
            <span className="telemetry-label">Hands:</span>
            <span className="telemetry-hands">
              {detectedHands.length > 0 ? (
                detectedHands.map((hand) => (
                  <span key={hand.handIndex} className="hand-pill">
                    {hand.handedness} ({Math.round(hand.score * 100)}%) · {hand.landmarkCount} pts
                  </span>
                ))
              ) : (
                <span className="telemetry-muted">None</span>
              )}
            </span>
          </div>
        </div>

        <button
          type="button"
          className={`btn camera-action-btn ${isCameraActive ? "btn-danger" : "btn-primary"}`}
          onClick={isCameraActive ? stopCamera : startCamera}
          disabled={isStarting}
          aria-pressed={isCameraActive}
        >
          {isCameraActive ? (
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="6" y="6" width="12" height="12" rx="2" />
            </svg>
          ) : (
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polygon points="5 3 19 12 5 21 5 3" />
            </svg>
          )}
          {isStarting
            ? "Starting..."
            : isCameraActive
            ? "Stop Camera"
            : "Start Camera"}
        </button>
      </div>
    </section>
  );
}

export default Camera;
