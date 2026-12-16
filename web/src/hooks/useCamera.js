import { useCallback, useEffect, useRef, useState } from 'react';

export function useCamera() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const [devices, setDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [active, setActive] = useState(false);
  const [error, setError] = useState('');

  const stop = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setActive(false);
  }, []);

  useEffect(() => {
    return () => stop();
  }, [stop]);

  const start = useCallback(
    async (deviceIdOverride) => {
      setError('');
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(
          'Camera access requires HTTPS or localhost and a browser supporting getUserMedia.'
        );
        return false;
      }

      try {
        stop();
        const targetId = deviceIdOverride ?? selectedDeviceId;
        const stream = await navigator.mediaDevices.getUserMedia({
          video: targetId ? { deviceId: { exact: targetId } } : { facingMode: 'environment' },
          audio: false,
        });
        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setActive(true);

        const all = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        const videoInputs = all.filter((d) => d.kind === 'videoinput');
        setDevices(videoInputs);

        if (!targetId && videoInputs.length > 0) {
          const trackId = stream.getVideoTracks()[0]?.getSettings?.().deviceId;
          setSelectedDeviceId(trackId || videoInputs[0].deviceId);
        }
        return true;
      } catch (err) {
        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
          setError(
            'Camera permission denied. Allow camera access in your browser site settings or switch to Upload Photo.'
          );
        } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
          setError('No camera device was detected on this device. Use Upload Photo instead.');
        } else {
          setError(err.message || 'Unable to start camera stream.');
        }
        setActive(false);
        return false;
      }
    },
    [selectedDeviceId, stop]
  );

  const captureBlob = useCallback((quality = 0.9) => {
    return new Promise((resolve, reject) => {
      const video = videoRef.current;
      if (!video || !video.videoWidth || !video.videoHeight) {
        reject(new Error('Camera stream is not ready yet.'));
        return;
      }
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          if (!blob) reject(new Error('Failed to encode camera frame.'));
          else resolve({ blob, width: canvas.width, height: canvas.height });
        },
        'image/jpeg',
        quality
      );
    });
  }, []);

  return {
    videoRef,
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    active,
    error,
    start,
    stop,
    captureBlob,
  };
}
