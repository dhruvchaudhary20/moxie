import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import { View } from "react-native";
import { WebView } from "react-native-webview";
import { detectorHtml } from "../generated/detector";
import type { DetectorHandle, DetectorProps } from "./types";
import { readModelChunk } from "./readModelChunk";
const source = { html: detectorHtml, baseUrl: "about:blank" };
export const Detector = forwardRef<DetectorHandle, DetectorProps>(
  ({ onMessage }, ref) => {
    const web = useRef<WebView<object>>(null);
    const alive = useRef(true);
    useEffect(() => {
      alive.current = true;
      return () => {
        alive.current = false;
      };
    }, []);
    useImperativeHandle(ref, () => ({
      analyze(data, id) {
        web.current?.injectJavaScript(
          `window.analyzePhoto(${JSON.stringify({ data, id })}); true;`,
        );
      },
    }));
    return (
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ position: "absolute", width: 2, height: 2, opacity: 0.01 }}
      >
        <WebView<object>
          ref={web}
          source={source}
          originWhitelist={["about:*"]}
          javaScriptEnabled
          scrollEnabled={false}
          onShouldStartLoadWithRequest={(request) =>
            request.url === "about:blank"
          }
          onMessage={async (event) => {
            try {
              const message = JSON.parse(event.nativeEvent.data);
              if (message.channel !== "moxie-detector") return;
              if (message.type === "asset-request") {
                const chunk = await readModelChunk(
                  message.name,
                  message.offset,
                );
                if (alive.current)
                  web.current?.injectJavaScript(
                    `window.receiveAssetChunk(${JSON.stringify(chunk)}); true;`,
                  );
              } else onMessage(message);
            } catch {
              if (alive.current)
                onMessage({
                  channel: "moxie-detector",
                  type: "error",
                  code: "model",
                  message:
                    "Could not load the on-device expression model. Please reopen the camera to retry.",
                });
            }
          }}
          onError={() =>
            onMessage({
              channel: "moxie-detector",
              type: "error",
              code: "model",
              message:
                "The expression reader could not start. You can still choose your mood.",
            })
          }
          onContentProcessDidTerminate={() =>
            onMessage({
              channel: "moxie-detector",
              type: "error",
              code: "model",
              message:
                "The expression reader stopped. Please reopen the camera.",
            })
          }
        />
      </View>
    );
  },
);
Detector.displayName = "Detector";
