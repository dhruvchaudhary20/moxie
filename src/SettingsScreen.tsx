import React, { useEffect, useState } from "react";
import {
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LANGUAGES, useI18n } from "./i18n";
import { api, type UserProfile } from "./services/api";
import {
  isHapticsEnabled,
  setHapticsEnabled,
  triggerHaptic,
} from "./services/haptics";
import { getSession } from "./services/session";
import {
  loadLockPrefs,
  LOCK_TIMEOUT_OPTIONS,
  saveAppLockPin,
  setAppLockBiometrics,
  setAppLockEnabled,
  setAppLockTimeout,
  type LockPrefs,
} from "./components/AppLockGate";
import { AvatarView } from "./components/AvatarView";
import { PrivacyPolicyModal } from "./components/PrivacyPolicyModal";
import { SupportModal } from "./components/SupportModal";
import { useTheme } from "./theme";
import { Button, cardShadow, Icon, serif, useLayout } from "./ui";

const NOTIF_SILENT_KEY = "moxie.notifications.silent.v1";
const APP_VERSION = "1.6.1";
const RELEASES_URL = "https://github.com/dhruvchaudhary20/moxie/releases/latest";
const RELEASES_API = "https://api.github.com/repos/dhruvchaudhary20/moxie/releases/latest";
const WEBSITE_URL = "https://moxie-web.onrender.com";

function isNewerVersion(latestRaw: string, currentRaw: string) {
  const parse = (v: string) =>
    v.replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const a = parse(latestRaw);
  const b = parse(currentRaw);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] ?? 0) > (b[i] ?? 0)) return true;
    if ((a[i] ?? 0) < (b[i] ?? 0)) return false;
  }
  return false;
}

function SettingRow({
  icon,
  title,
  subtitle,
  right,
  onPress,
  iconBg,
  iconColor,
}: {
  icon: React.ComponentProps<typeof Icon>["name"];
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  iconBg: string;
  iconColor: string;
}) {
  const { palette } = useTheme();
  const body = (
    <View style={s.row}>
      <View style={[s.rowIcon, { backgroundColor: iconBg }]}>
        <Icon name={icon} size={17} color={iconColor} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text
          numberOfLines={1}
          style={{ fontSize: 14, fontWeight: "700", color: palette.ink }}
        >
          {title}
        </Text>
        {!!subtitle && (
          <Text
            numberOfLines={2}
            style={{ fontSize: 11.5, color: palette.muted, lineHeight: 16 }}
          >
            {subtitle}
          </Text>
        )}
      </View>
      {right ?? <Icon name="chevron-right" size={18} color={palette.muted} />}
    </View>
  );

  if (!onPress) return body;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        void triggerHaptic("selection");
        onPress();
      }}
      style={({ pressed }) => [pressed && { opacity: 0.72 }]}
    >
      {body}
    </Pressable>
  );
}

export function SettingsScreen({
  user,
  onAuthChange,
  onOpenAccount,
  localDataLoaded,
  completedCount,
  savedCount,
  onResetLocalData,
}: {
  user: UserProfile | null;
  onAuthChange: (next: UserProfile | null) => void;
  onOpenAccount: () => void;
  localDataLoaded: boolean;
  completedCount: number;
  savedCount: number;
  onResetLocalData: () => void;
}) {
  const { palette, isDark, toggleTheme } = useTheme();
  const { lang, setLang, t } = useI18n();
  const { isWide } = useLayout();

  const [token, setToken] = useState<string | null>(null);
  const [silent, setSilent] = useState(Boolean(user?.notificationsSilent));
  const [haptics, setHaptics] = useState(isHapticsEnabled());
  const [lock, setLock] = useState<LockPrefs>({
    enabled: false,
    hasPin: false,
    biometrics: true,
    biometricType: Platform.OS === "web" ? "Not available on web" : "Checking…",
    timeoutMs: 60_000,
  });

  const [langModal, setLangModal] = useState(false);
  const [pinModal, setPinModal] = useState(false);
  const [pinDraft, setPinDraft] = useState("");
  const [pinConfirm, setPinConfirm] = useState("");
  const [pinError, setPinError] = useState("");
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<{
    available: boolean;
    version: string;
    url: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([
      getSession().catch(() => null),
      AsyncStorage.getItem(NOTIF_SILENT_KEY).catch(() => null),
      loadLockPrefs(),
    ]).then(([savedTok, savedSilent, lockPrefs]) => {
      if (!active) return;
      setToken(savedTok);
      setHaptics(isHapticsEnabled());
      setLock(lockPrefs);
      if (user) {
        setSilent(Boolean(user.notificationsSilent));
      } else if (savedSilent === "1") {
        setSilent(true);
      }
    });
    return () => {
      active = false;
    };
  }, [user]);

  const currentLang = LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0];
  const bioSupported =
    Platform.OS !== "web" &&
    !lock.biometricType.toLowerCase().includes("unavailable");

  const handleToggleSilent = async (next: boolean) => {
    void triggerHaptic("selection");
    setSilent(next);
    setStatusMsg("");
    await AsyncStorage.setItem(NOTIF_SILENT_KEY, next ? "1" : "0").catch(() => {});
    if (token && user) {
      try {
        const updated = await api<UserProfile>("/api/me", {
          method: "PATCH",
          token,
          body: { notificationsSilent: next },
        });
        onAuthChange(updated);
      } catch {
        // Local preference already persisted
      }
    }
    setStatusMsg(next ? "Notifications silenced." : "Notifications enabled.");
  };

  const handleToggleHaptics = async (next: boolean) => {
    setHaptics(next);
    await setHapticsEnabled(next);
    if (next) void triggerHaptic("medium");
  };

  const handleToggleLock = async (next: boolean) => {
    void triggerHaptic("selection");
    if (next && !lock.hasPin) {
      setPinDraft("");
      setPinConfirm("");
      setPinError("");
      setPinModal(true);
      return;
    }
    await setAppLockEnabled(next);
    setLock((prev) => ({ ...prev, enabled: next }));
    setStatusMsg(next ? "App Lock enabled." : "App Lock disabled.");
  };

  const handleSavePin = async () => {
    const p1 = pinDraft.replace(/\D/g, "");
    const p2 = pinConfirm.replace(/\D/g, "");
    if (p1.length !== 4) {
      setPinError("Enter a 4-digit passcode.");
      void triggerHaptic("error");
      return;
    }
    if (p1 !== p2) {
      setPinError("Passcodes do not match.");
      void triggerHaptic("error");
      return;
    }
    await saveAppLockPin(p1);
    setLock((prev) => ({ ...prev, enabled: true, hasPin: true }));
    setPinModal(false);
    setPinDraft("");
    setPinConfirm("");
    setPinError("");
    void triggerHaptic("success");
    setStatusMsg("4-digit App Lock passcode saved.");
  };

  const handleToggleBio = async (next: boolean) => {
    void triggerHaptic("selection");
    await setAppLockBiometrics(next);
    setLock((prev) => ({ ...prev, biometrics: next }));
  };

  const handleSetTimeout = async (ms: number) => {
    void triggerHaptic("selection");
    await setAppLockTimeout(ms);
    setLock((prev) => ({ ...prev, timeoutMs: ms }));
  };

  const handleCheckUpdates = async () => {
    void triggerHaptic("selection");
    setUpdateChecking(true);
    setStatusMsg("");
    try {
      const res = await fetch(RELEASES_API, {
        headers: { Accept: "application/vnd.github+json" },
      });
      if (!res.ok) throw new Error("Could not check updates");
      const data = (await res.json()) as { tag_name?: string; html_url?: string };
      const tag = String(data.tag_name || "").replace(/^v/i, "");
      if (tag && isNewerVersion(tag, APP_VERSION)) {
        setUpdateInfo({
          available: true,
          version: tag,
          url: data.html_url || RELEASES_URL,
        });
      } else {
        setUpdateInfo({ available: false, version: APP_VERSION, url: RELEASES_URL });
        setStatusMsg(`You're on the latest version (v${APP_VERSION}).`);
      }
    } catch {
      void Linking.openURL(RELEASES_URL).catch(() => {});
    } finally {
      setUpdateChecking(false);
    }
  };

  const switchColors = {
    thumb: (val: boolean) => (val ? "#FFFBF0" : isDark ? "#B4A491" : "#FAF6E6"),
    track: {
      false: isDark ? "#3B3128" : "#D6CEB4",
      true: palette.accent,
    },
  };

  const cardStyle = [
    s.card,
    { backgroundColor: palette.surface, borderColor: palette.border },
  ];

  return (
    <View style={[{ gap: 18 }, isWide && { maxWidth: 680 }]}>
      <Text style={[s.heading, { color: palette.ink }]}>{t.settings}</Text>

      {!!statusMsg && (
        <View
          style={[
            s.notice,
            { backgroundColor: palette.sageMist, borderColor: palette.accent },
          ]}
        >
          <Icon name="check-circle" size={14} color={palette.accent} />
          <Text style={{ fontSize: 12.5, fontWeight: "600", color: palette.ink }}>
            {statusMsg}
          </Text>
        </View>
      )}

      {/* Account */}
      <View style={cardStyle}>
        <Text style={[s.sectionLabel, { color: palette.muted }]}>
          {t.account.toUpperCase()}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void triggerHaptic("selection");
            onOpenAccount();
          }}
          style={({ pressed }) => [s.accountRow, pressed && { opacity: 0.78 }]}
        >
          {user ? (
            <AvatarView name={user.name} avatarUrl={user.avatarUrl} size={48} />
          ) : (
            <View
              style={[
                s.guestOrb,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Icon name="user" size={22} color={palette.ink} />
            </View>
          )}
          <View style={{ flex: 1, gap: 2 }}>
            <Text
              numberOfLines={1}
              style={{ fontFamily: serif, fontSize: 18, fontWeight: "700", color: palette.ink }}
            >
              {user ? user.name : t.signInCreateShort}
            </Text>
            <Text
              numberOfLines={1}
              style={{ fontSize: 12, color: palette.muted }}
            >
              {user
                ? user.email || user.phone || "Profile, verification & Guide status"
                : t.syncDesc}
            </Text>
          </View>
          <Icon name="chevron-right" size={19} color={palette.muted} />
        </Pressable>
      </View>

      {/* Appearance & Language */}
      <View style={cardStyle}>
        <Text style={[s.sectionLabel, { color: palette.muted }]}>
          {t.preferences}
        </Text>
        <SettingRow
          icon={isDark ? "moon" : "sun"}
          title={t.theme}
          subtitle={isDark ? t.darkMode : t.lightMode}
          iconBg={palette.amberSoft}
          iconColor={palette.amber}
          onPress={() => {
            void triggerHaptic("light");
            toggleTheme();
          }}
          right={
            <Switch
              value={isDark}
              onValueChange={() => {
                void triggerHaptic("light");
                toggleTheme();
              }}
              thumbColor={switchColors.thumb(isDark)}
              trackColor={switchColors.track}
            />
          }
        />
        <View style={[s.divider, { backgroundColor: palette.border }]} />
        <SettingRow
          icon="globe"
          title={t.language}
          subtitle={`${currentLang.native} · ${currentLang.label}`}
          iconBg={palette.slateSoft}
          iconColor={palette.slate}
          onPress={() => setLangModal(true)}
        />
      </View>

      {/* Notifications & Haptics */}
      <View style={cardStyle}>
        <Text style={[s.sectionLabel, { color: palette.muted }]}>
          {t.experience}
        </Text>
        <SettingRow
          icon={silent ? "bell-off" : "bell"}
          title={t.notifications}
          subtitle={silent ? t.alertsOffDesc : t.alertsOnDesc}
          iconBg={palette.sageMist}
          iconColor={palette.accent}
          right={
            <Switch
              value={!silent}
              onValueChange={(active) => void handleToggleSilent(!active)}
              thumbColor={switchColors.thumb(!silent)}
              trackColor={switchColors.track}
            />
          }
        />
        <View style={[s.divider, { backgroundColor: palette.border }]} />
        <SettingRow
          icon="smartphone"
          title={t.haptics}
          subtitle={
            Platform.OS === "web"
              ? t.mobileOnly
              : haptics
                ? t.hapticsOnDesc
                : t.hapticsOffDesc
          }
          iconBg={palette.plumSoft}
          iconColor={palette.plum}
          right={
            <Switch
              value={haptics}
              disabled={Platform.OS === "web"}
              onValueChange={(next) => void handleToggleHaptics(next)}
              thumbColor={switchColors.thumb(haptics)}
              trackColor={switchColors.track}
            />
          }
        />
      </View>

      {/* Security & App Lock */}
      <View style={cardStyle}>
        <Text style={[s.sectionLabel, { color: palette.muted }]}>
          {t.security.toUpperCase()}
        </Text>
        <SettingRow
          icon="lock"
          title={t.appLockTitle}
          subtitle={lock.enabled ? t.appLockOnDesc : t.appLockOffDesc}
          iconBg={palette.terracottaSoft}
          iconColor={palette.terracotta}
          right={
            <Switch
              value={lock.enabled}
              onValueChange={(next) => void handleToggleLock(next)}
              thumbColor={switchColors.thumb(lock.enabled)}
              trackColor={switchColors.track}
            />
          }
        />
        {lock.hasPin && (
          <>
            <View style={[s.divider, { backgroundColor: palette.border }]} />
            <SettingRow
              icon="key"
              title={t.changePin}
              subtitle="Update your local App Lock PIN"
              iconBg={palette.card}
              iconColor={palette.ink}
              onPress={() => {
                setPinDraft("");
                setPinConfirm("");
                setPinError("");
                setPinModal(true);
              }}
            />
          </>
        )}
        <View style={[s.divider, { backgroundColor: palette.border }]} />
        <SettingRow
          icon="shield"
          title={`Fingerprint unlock`}
          subtitle={
            bioSupported
              ? "Use Fingerprint to unlock Moxie quickly"
              : lock.biometricType
          }
          iconBg={palette.card}
          iconColor={bioSupported ? palette.accent : palette.muted}
          right={
            <Switch
              value={bioSupported && lock.biometrics}
              disabled={!bioSupported || !lock.enabled}
              onValueChange={(next) => void handleToggleBio(next)}
              thumbColor={switchColors.thumb(bioSupported && lock.biometrics)}
              trackColor={switchColors.track}
            />
          }
        />
        <View style={[s.divider, { backgroundColor: palette.border }]} />
        <View style={{ gap: 8, paddingTop: 2 }}>
          <Text style={{ fontSize: 12.5, fontWeight: "700", color: palette.ink }}>
            Auto-lock timer
          </Text>
          <Text style={{ fontSize: 11.5, color: palette.muted, lineHeight: 16 }}>
            Choose how long after leaving Moxie it should ask for your passcode. Switching to file/photo pickers never triggers a lock.
          </Text>
          <View style={s.timeoutRow}>
            {LOCK_TIMEOUT_OPTIONS.map((opt) => {
              const active = lock.timeoutMs === opt.ms;
              return (
                <Pressable
                  key={opt.ms}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  onPress={() => void handleSetTimeout(opt.ms)}
                  style={[
                    s.timeoutChip,
                    {
                      backgroundColor: active ? palette.accent : palette.card,
                      borderColor: active ? palette.accent : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 11.5,
                      fontWeight: "700",
                      color: active ? (isDark ? "#14110E" : "#FFFBF0") : palette.ink,
                    }}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      {/* Privacy, Updates, Support & About */}
      <View style={cardStyle}>
        <Text style={[s.sectionLabel, { color: palette.muted }]}>
          {t.supportLegal}
        </Text>
        <SettingRow
          icon="file-text"
          title={t.privacy}
          subtitle={t.privacyDesc}
          iconBg={palette.sageMist}
          iconColor={palette.accent}
          onPress={() => setPrivacyOpen(true)}
        />
        <View style={[s.divider, { backgroundColor: palette.border }]} />
        <SettingRow
          icon="help-circle"
          title={t.support}
          subtitle={t.supportDesc}
          iconBg={palette.slateSoft}
          iconColor={palette.slate}
          onPress={() => setSupportOpen(true)}
        />
        <View style={[s.divider, { backgroundColor: palette.border }]} />
        <SettingRow
          icon="download"
          title="Check for updates"
          subtitle={
            updateChecking
              ? "Checking GitHub Releases…"
              : updateInfo?.available
                ? `Update v${updateInfo.version} available — tap to download`
                : `Current version v${APP_VERSION}`
          }
          iconBg={palette.amberSoft}
          iconColor={palette.amber}
          onPress={() => {
            if (updateInfo?.available) {
              void Linking.openURL(updateInfo.url).catch(() => {});
            } else {
              void handleCheckUpdates();
            }
          }}
        />
        {updateInfo?.available && (
          <View style={{ flexDirection: "row", gap: 8, paddingTop: 2 }}>
            <View style={{ flex: 1 }}>
              <Button
                compact
                title={`Download v${updateInfo.version} (GitHub)`}
                icon="download"
                onPress={() => void Linking.openURL(updateInfo.url).catch(() => {})}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                compact
                secondary
                title="Open Website"
                icon="globe"
                onPress={() => void Linking.openURL(WEBSITE_URL).catch(() => {})}
              />
            </View>
          </View>
        )}
        <View style={[s.divider, { backgroundColor: palette.border }]} />
        <SettingRow
          icon="info"
          title={t.about}
          subtitle={`Moxie v${APP_VERSION} · Self-care, Circles & E2EE peer chat`}
          iconBg={palette.card}
          iconColor={palette.ink}
          onPress={() => {
            void Linking.openURL(RELEASES_URL).catch(() => {});
          }}
        />
      </View>

      {/* Language Picker Modal (15 languages) */}
      <Modal
        visible={langModal}
        transparent
        animationType="fade"
        onRequestClose={() => setLangModal(false)}
      >
        <View style={s.modalBackdrop}>
          <View
            style={[
              s.modalCard,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <View style={s.modalHead}>
              <Text style={[s.modalTitle, { color: palette.ink }]}>
                {t.language}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close language picker"
                onPress={() => setLangModal(false)}
              >
                <Icon name="x" size={20} color={palette.muted} />
              </Pressable>
            </View>
            <ScrollView
              style={{ maxHeight: 380 }}
              contentContainerStyle={{ gap: 6 }}
              showsVerticalScrollIndicator={false}
            >
              {LANGUAGES.map((item) => {
                const selected = item.code === lang;
                return (
                  <Pressable
                    key={item.code}
                    onPress={() => {
                      void triggerHaptic("selection");
                      setLang(item.code);
                      setLangModal(false);
                    }}
                    style={[
                      s.langOption,
                      {
                        backgroundColor: selected
                          ? palette.sageMist
                          : palette.surface,
                        borderColor: selected
                          ? palette.accent
                          : palette.border,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        numberOfLines={1}
                        style={{
                          fontSize: 14.5,
                          fontWeight: "700",
                          color: palette.ink,
                        }}
                      >
                        {item.native}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={{ fontSize: 11.5, color: palette.muted }}
                      >
                        {item.label}
                      </Text>
                    </View>
                    {selected && (
                      <Icon name="check" size={18} color={palette.accent} />
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Set / Change 4-digit PIN Modal */}
      <Modal
        visible={pinModal}
        transparent
        animationType="fade"
        onRequestClose={() => setPinModal(false)}
      >
        <View style={s.modalBackdrop}>
          <View
            style={[
              s.modalCard,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <View style={s.modalHead}>
              <Text style={[s.modalTitle, { color: palette.ink }]}>
                Set App Lock Passcode
              </Text>
              <Pressable onPress={() => setPinModal(false)}>
                <Icon name="x" size={20} color={palette.muted} />
              </Pressable>
            </View>
            <Text style={{ fontSize: 12.5, color: palette.muted }}>
              Choose a 4-digit passcode stored securely on this device as a SHA-256 hash.
            </Text>
            <TextInput
              value={pinDraft}
              onChangeText={(v) => setPinDraft(v.replace(/\D/g, "").slice(0, 4))}
              placeholder="Enter 4-digit PIN"
              placeholderTextColor={palette.muted}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={4}
              style={[
                s.pinInput,
                {
                  color: palette.ink,
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                },
              ]}
            />
            <TextInput
              value={pinConfirm}
              onChangeText={(v) =>
                setPinConfirm(v.replace(/\D/g, "").slice(0, 4))
              }
              placeholder="Confirm 4-digit PIN"
              placeholderTextColor={palette.muted}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={4}
              returnKeyType="done"
              onSubmitEditing={() => void handleSavePin()}
              style={[
                s.pinInput,
                {
                  color: palette.ink,
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                },
              ]}
            />
            {!!pinError && (
              <Text style={{ fontSize: 12, color: palette.error, fontWeight: "600" }}>
                {pinError}
              </Text>
            )}
            <Button title="Save Passcode" onPress={() => void handleSavePin()} />
          </View>
        </View>
      </Modal>

      <PrivacyPolicyModal
        visible={privacyOpen}
        onClose={() => setPrivacyOpen(false)}
        userName={user?.name ?? null}
        completedCount={completedCount}
        savedCount={savedCount}
        localDataLoaded={localDataLoaded}
        onResetLocalData={onResetLocalData}
      />

      <SupportModal
        visible={supportOpen}
        onClose={() => setSupportOpen(false)}
        token={token}
      />
    </View>
  );
}

const s = StyleSheet.create({
  heading: {
    fontFamily: serif,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "700",
  },
  notice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  card: {
    borderWidth: 1,
    borderRadius: 22,
    padding: 16,
    gap: 12,
    ...cardShadow,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.4,
    paddingHorizontal: 2,
  },
  accountRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  guestOrb: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 4,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 48,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(18, 14, 10, 0.56)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    width: "100%",
    maxWidth: 420,
    borderWidth: 1,
    borderRadius: 24,
    padding: 20,
    gap: 12,
    ...cardShadow,
  },
  modalHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalTitle: {
    fontFamily: serif,
    fontSize: 21,
    fontWeight: "700",
  },
  langOption: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  pinInput: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 18,
    letterSpacing: 6,
    textAlign: "center",
    fontWeight: "700",
  },
  timeoutRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },
  timeoutChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
});
