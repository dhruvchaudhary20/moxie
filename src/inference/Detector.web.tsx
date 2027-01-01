import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import { detectorHtml } from "../generated/detector";
import type { DetectorHandle, DetectorProps } from "./types";
import { readModelChunk } from "./readModelChunk";
export const Detector = forwardRef<DetectorHandle, DetectorProps>(
  ({ onMessage }, ref) => {
    const frame = useRef<HTMLIFrameElement>(null);
    const onMessageRef = useRef(onMessage);
    onMessageRef.current = onMessage;
    useImperativeHandle(ref, () => ({
      analyze(data, id) {
        frame.current?.contentWindow?.postMessage(
          JSON.stringify({ type: "analyze", data, id }),
          "*",
        );
      },
    }));
    useEffect(() => {
      let alive = true;
      const listener = async (event: MessageEvent) => {
        if (event.source !== frame.current?.contentWindow) return;
        try {
          const message = JSON.parse(event.data);
          if (message.channel !== "moxie-detector") return;
          if (message.type === "asset-request") {
            const chunk = await readModelChunk(message.name, message.offset);
            if (alive)
              frame.current?.contentWindow?.postMessage(
                JSON.stringify(chunk),
                "*",
              );
          } else onMessageRef.current(message);
        } catch {
          if (alive)
            onMessageRef.current({
              channel: "moxie-detector",
              type: "error",
              code: "model",
              message:
                "Could not load the on-device expression model. Please reopen the camera to retry.",
            });
        }
      };
      window.addEventListener("message", listener);
      return () => {
        alive = false;
        window.removeEventListener("message", listener);
      };
    }, []);
    return (
      <iframe
        ref={frame}
        title="Private expression reader"
        srcDoc={detectorHtml}
        sandbox="allow-scripts"
        aria-hidden
        tabIndex={-1}
        style={{
          position: "absolute",
          width: 2,
          height: 2,
          border: 0,
          opacity: 0.01,
          pointerEvents: "none",
        }}
      />
    );
  },
);
Detector.displayName = "Detector";
