import type { Activity, Mood } from "../domain";
import type { ActivityLog } from "../usePreferences";

export type ActivityViewProps = {
  activity: Activity;
  mood: Mood | null;
  initialJournal: string;
  onSaveJournal: (note: string) => void;
  onOpenCommunity?: () => void;
  onFinish: (summary: string, log: ActivityLog) => void;
};
