import { useEffect, useRef, useState } from 'react';
import { openEventStream } from '../api/endpoints.js';

export function useSSE({ enabled = true, onEvent } = {}) {
  const [connected, setConnected] = useState(false);
  const [alerts, setAlerts] = useState([]);
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (!enabled) {
      setConnected(false);
      return undefined;
    }

    const close = openEventStream({
      onConnected: () => setConnected(true),
      onEvent: (eventName, payload) => {
        const entry = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          event: eventName,
          ...payload,
        };
        setAlerts((prev) => [entry, ...prev].slice(0, 30));
        onEventRef.current?.(entry);
      },
      onError: () => setConnected(false),
    });

    return () => close();
  }, [enabled]);

  return { connected, alerts };
}
