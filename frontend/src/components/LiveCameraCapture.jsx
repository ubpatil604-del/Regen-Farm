import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, RotateCcw, Square } from 'lucide-react';

export function LiveCameraCapture({
  disabled = false,
  lowBandwidth = false,
  onCaptureFile,
  t,
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const [isStreaming, setIsStreaming] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [facingMode, setFacingMode] = useState('environment');
  const [cameraError, setCameraError] = useState('');

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsStreaming(false);
    setIsStarting(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const startCamera = useCallback(
    async (requestedFacing = facingMode) => {
      setCameraError('');
      if (typeof window !== 'undefined' && !window.isSecureContext) {
        setCameraError(t('disease.cameraInsecure'));
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(t('disease.cameraUnavailable'));
        return;
      }

      stopCamera();
      setIsStarting(true);

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: requestedFacing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setIsStreaming(true);
      } catch (err) {
        const name = err?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraError(t('disease.cameraDenied'));
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setCameraError(t('disease.cameraUnavailable'));
        } else {
          setCameraError(t('disease.cameraGenericError'));
        }
        stopCamera();
      } finally {
        setIsStarting(false);
      }
    },
    [facingMode, stopCamera, t]
  );

  function handleFlipCamera() {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (isStreaming) {
      startCamera(next);
    }
  }

  function handleCapture(autoAnalyze) {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const maxWidth = lowBandwidth ? 720 : 960;
    const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
    const targetW = Math.max(1, Math.round(video.videoWidth * scale));
    const targetH = Math.max(1, Math.round(video.videoHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, targetW, targetH);
    const quality = lowBandwidth ? 0.78 : 0.9;

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const file = new File([blob], `camera_leaf_${ts}.jpg`, { type: 'image/jpeg' });
        stopCamera();
        onCaptureFile(file, autoAnalyze);
      },
      'image/jpeg',
      quality
    );
  }

  return (
    <div className="camera-panel">
      <div className="camera-viewport">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className="camera-video"
          style={{ display: isStreaming ? 'block' : 'none' }}
        />

        {isStreaming ? (
          <div className="camera-reticle" aria-hidden="true">
            <span className="camera-reticle-label">{t('disease.cameraReticleHint')}</span>
          </div>
        ) : (
          <div className="camera-placeholder">
            <Camera size={22} strokeWidth={1.75} aria-hidden="true" />
            <span>
              {isStarting ? t('disease.cameraLoading') : t('disease.cameraReticleHint')}
            </span>
          </div>
        )}
      </div>

      {lowBandwidth && (
        <div style={{ fontSize: '11.5px', color: 'var(--ink-secondary)' }}>
          {t('disease.cameraLowBwHint')}
        </div>
      )}

      {cameraError && (
        <div className="camera-error-box" role="alert">
          {cameraError}
        </div>
      )}

      <div className="camera-actions">
        {!isStreaming ? (
          <button
            type="button"
            className="secondary-btn"
            style={{ width: '100%', justifyContent: 'center' }}
            disabled={disabled || isStarting}
            onClick={() => startCamera(facingMode)}
          >
            <Camera size={14} aria-hidden="true" />
            <span>{isStarting ? t('disease.cameraLoading') : t('disease.startCamera')}</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              className="primary-btn"
              style={{ flex: '1 1 180px' }}
              disabled={disabled}
              onClick={() => handleCapture(true)}
            >
              {t('disease.captureAndAnalyze')}
            </button>
            <button
              type="button"
              className="secondary-btn"
              disabled={disabled}
              onClick={() => handleCapture(false)}
            >
              {t('disease.captureFrameOnly')}
            </button>
            <button
              type="button"
              className="secondary-btn"
              disabled={disabled}
              onClick={handleFlipCamera}
              title={t('disease.switchCamera')}
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>{t('disease.switchCamera')}</span>
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={stopCamera}
              title={t('disease.stopCamera')}
            >
              <Square size={12} aria-hidden="true" />
              <span>{t('disease.stopCamera')}</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
