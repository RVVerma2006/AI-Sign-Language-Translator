import { useEffect, useRef, useState } from "react";

function Camera() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
  };

  const startCamera = async () => {
    setCameraError("");

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError("Webcam access is not supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setIsCameraActive(true);
    } catch (err) {
      setCameraError(
        err?.name === "NotAllowedError"
          ? "Camera permission denied. Please allow webcam access and try again."
          : "Unable to access webcam. Please check that a camera is connected."
      );
      stopCamera();
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  return (
    <section className="card camera-card" aria-label="Webcam Preview">
      <div className="card-header">
        <h2>Webcam Preview</h2>
        <span className={`badge ${isCameraActive ? "badge-active" : "badge-idle"}`}>
          {isCameraActive ? "Camera On" : "Camera Off"}
        </span>
      </div>

      <div className="video-container">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`video-preview ${isCameraActive ? "visible" : "hidden"}`}
        />
        {!isCameraActive && (
          <div className="video-placeholder">
            <p className="placeholder-title">Camera is currently stopped</p>
            <p className="placeholder-subtitle">
              Click <strong>Start Camera</strong> to preview your webcam feed.
            </p>
          </div>
        )}
      </div>

      {cameraError && (
        <p className="error-banner" role="alert">
          {cameraError}
        </p>
      )}

      <div className="button-group">
        <button
          type="button"
          className="btn btn-primary"
          onClick={startCamera}
          disabled={isCameraActive}
        >
          Start Camera
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={stopCamera}
          disabled={!isCameraActive}
        >
          Stop Camera
        </button>
      </div>
    </section>
  );
}

export default Camera;
