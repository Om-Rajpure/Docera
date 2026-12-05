"use client";

import type { QueueWsEvent } from "@docera/shared-types";
import { useEffect, useRef, useState } from "react";
import { getWsBaseUrl } from "@/lib/api-client";

export type WsConnectionState = "connecting" | "connected" | "reconnecting" | "offline";

interface UseQueueRealtimeOptions {
  wsPath: string | null;
  currentVersion: number | undefined;
  onSyncRequired: () => void;
}

export function useQueueRealtime({
  wsPath,
  currentVersion,
  onSyncRequired,
}: UseQueueRealtimeOptions) {
  const [state, setState] = useState<WsConnectionState>("connecting");
  const lastVersionRef = useRef<number>(currentVersion ?? 0);
  const onSyncRef = useRef(onSyncRequired);
  onSyncRef.current = onSyncRequired;

  useEffect(() => {
    if (typeof currentVersion === "number" && currentVersion > lastVersionRef.current) {
      lastVersionRef.current = currentVersion;
    }
  }, [currentVersion]);

  useEffect(() => {
    if (!wsPath) {
      setState("offline");
      return;
    }

    let cancelled = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let attempt = 0;

    const connect = () => {
      if (cancelled) return;
      setState(attempt === 0 ? "connecting" : "reconnecting");
      const url = `${getWsBaseUrl()}${wsPath}`;
      ws = new WebSocket(url);

      ws.onopen = () => {
        if (cancelled) return;
        const wasReconnect = attempt > 0;
        attempt = 0;
        setState("connected");
        if (wasReconnect) {
          onSyncRef.current();
        }
        pingTimer = setInterval(() => {
          if (ws?.readyState === WebSocket.OPEN) {
            ws.send("ping");
          }
        }, 25_000);
      };

      ws.onmessage = (evt) => {
        if (evt.data === "pong") return;
        try {
          const msg = JSON.parse(evt.data) as QueueWsEvent;
          if (typeof msg.queue_version === "number") {
            const expected = lastVersionRef.current + 1;
            if (msg.event === "queue.snapshot_required" || msg.queue_version > expected) {
              lastVersionRef.current = msg.queue_version;
              onSyncRef.current();
              return;
            }
            if (msg.queue_version > lastVersionRef.current) {
              lastVersionRef.current = msg.queue_version;
            }
          }
          onSyncRef.current();
        } catch {
          onSyncRef.current();
        }
      };

      ws.onclose = (evt) => {
        if (pingTimer) clearInterval(pingTimer);
        if (cancelled) return;
        if (evt.code === 4401 || evt.code === 4403 || evt.code === 4404) {
          setState("offline");
          return;
        }
        setState("reconnecting");
        const baseDelay = Math.min(15_000, 1000 * 2 ** Math.min(attempt, 4));
        const jitter = Math.floor(Math.random() * 500);
        attempt += 1;
        reconnectTimer = setTimeout(connect, baseDelay + jitter);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (pingTimer) clearInterval(pingTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [wsPath]);

  return state;
}
