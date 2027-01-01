export type DetectorMessage = {
  channel: string;
  type: "ready" | "result" | "error" | "progress";
  id?: string;
  code?: string;
  message?: string;
  scores?: Record<string, number>;
  consistent?: boolean;
  model?: string;
};
export type DetectorHandle = { analyze: (data: string, id: string) => void };
export type DetectorProps = { onMessage: (message: DetectorMessage) => void };
