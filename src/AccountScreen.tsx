import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  roles,
  specialistSuggestions,
  type UserRole,
} from "../shared/community.mjs";
import { api, apiBase, ApiError, type UserProfile } from "./services/api";
import { clearSession, getSession, saveSession } from "./services/session";
import { useTheme } from "./theme";
import {
  AnimatedNotice,
  Button,
  cardShadow,
  GuideBadge,
  Icon,
  serif,
  ShakeView,
  styles as ui,
  useLayout,
} from "./ui";

type AuthMode = "login" | "register";

export function AccountScreen({
  user,
  onAuthChange,
  localDataLoaded,
  completedCount,
  savedCount,
  onResetLocalData,
  onOpenCommunity,
}: {
  user: UserProfile | null;
  onAuthChange: (next: UserProfile | null) => void;
  localDataLoaded: boolean;
  completedCount: number;
  savedCount: number;
  onResetLocalData: () => void;
  onOpenCommunity: () => void;
}) {
  const { palette, isDark } = useTheme();
  const { isWide } = useLayout();

  const [token, setToken] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [shakeKey, setShakeKey] = useState(0);

  // Sign-in / Register state
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<UserRole>("student");
  const [specialty, setSpecialty] = useState("");
  const [bio, setBio] = useState("");
  const [consent, setConsent] = useState(false);

  // Signed-in profile edit state
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(user?.name ?? "");
  const [editSpecialty, setEditSpecialty] = useState(user?.specialty ?? "");
  const [editBio, setEditBio] = useState(user?.bio ?? "");

  // Confirmations
  const [clearPrompt, setClearPrompt] = useState(false);
  const [deletePrompt, setDeletePrompt] = useState(false);

  useEffect(() => {
    let live = true;
    getSession()
      .then(async (saved) => {
        if (!live) return;
        setToken(saved);
        if (saved && apiBase) {
          try {
            const me = await api<UserProfile>("/api/me", { token: saved });
            if (live) onAuthChange(me);
          } catch (err) {
            if (live && err instanceof ApiError && err.status === 401) {
              await clearSession().catch(() => {});
              setToken(null);
              onAuthChange(null);
            }
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (live) setChecking(false);
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const initials = (user?.name ?? "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  const roleLabel =
    roles.find((r) => r.id === user?.role)?.label ?? user?.role ?? "";

  async function runAction(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.");
      setShakeKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  }

  const inputStyle = [
    s.input,
    {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      color: palette.ink,
    },
  ];

  const cardStyle = [
    s.card,
    { backgroundColor: palette.card, borderColor: palette.border },
  ];

  const accountSection = checking ? (
    <View style={cardStyle}>
      <ActivityIndicator color={palette.accent} />
      <Text style={[ui.body, { color: palette.muted, textAlign: "center" }]}>
        Checking your Moxie account…
      </Text>
    </View>
  ) : !apiBase ? (
    <View style={cardStyle}>
      <Text style={[s.cardTitle, { color: palette.ink }]}>
        Offline / Local Mode
      </Text>
      <Text style={[ui.body, { color: palette.muted }]}>
        No backend URL is configured in this build, so account sync is paused.
        All check-ins, journals, and bookmarks remain saved privately on this
        device.
      </Text>
    </View>
  ) : user && token ? (
    <View style={cardStyle}>
      <View style={s.profileTop}>
        <View style={[s.bigAvatar, { backgroundColor: palette.accent }]}>
          <Text
            style={{
              fontSize: 20,
              fontWeight: "700",
              color: isDark ? "#14110E" : "#FFFBF0",
            }}
          >
            {initials || "M"}
          </Text>
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <View style={s.nameRow}>
            <Text style={[s.profileName, { color: palette.ink }]}>
              {user.name}
            </Text>
            {user.isVerifiedGuide && <GuideBadge />}
          </View>
          <Text style={{ fontSize: 13, color: palette.muted }}>
            {user.email}
          </Text>
          <Text style={{ fontSize: 12, color: palette.accent, fontWeight: "700" }}>
            {roleLabel}
            {user.specialty ? ` · ${user.specialty}` : ""}
          </Text>
        </View>
      </View>

      {!!user.bio && !editing && (
        <Text style={[ui.body, { color: palette.muted }]}>{user.bio}</Text>
      )}

      {editing ? (
        <View style={{ gap: 10 }}>
          <Text style={[s.label, { color: palette.ink }]}>Display name</Text>
          <TextInput
            accessibilityLabel="Display name"
            value={editName}
            onChangeText={setEditName}
            maxLength={30}
            style={inputStyle}
          />
          {user.role === "specialist" && (
            <>
              <Text style={[s.label, { color: palette.ink }]}>Specialty</Text>
              <TextInput
                accessibilityLabel="Specialty"
                value={editSpecialty}
                onChangeText={setEditSpecialty}
                maxLength={60}
                style={inputStyle}
              />
              <Text style={[s.label, { color: palette.ink }]}>Short bio</Text>
              <TextInput
                accessibilityLabel="Bio"
                value={editBio}
                onChangeText={setEditBio}
                maxLength={300}
                multiline
                style={[inputStyle, { minHeight: 72 }]}
              />
            </>
          )}
          <View style={s.btnRow}>
            <View style={{ flex: 1 }}>
              <Button
                title="Save profile"
                disabled={busy || !editName.trim()}
                onPress={() =>
                  void runAction(async () => {
                    const updated = await api<UserProfile>("/api/me", {
                      method: "PATCH",
                      token,
                      body: {
                        name: editName.trim(),
                        ...(user.role === "specialist"
                          ? {
                              specialty: editSpecialty.trim(),
                              bio: editBio.trim(),
                            }
                          : {}),
                      },
                    });
                    onAuthChange(updated);
                    setEditing(false);
                    setNotice("Profile updated.");
                  })
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                subtle
                title="Cancel"
                onPress={() => setEditing(false)}
              />
            </View>
          </View>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <View style={s.btnRow}>
            <View style={{ flex: 1 }}>
              <Button
                secondary
                icon="edit-2"
                title="Edit profile"
                onPress={() => {
                  setEditName(user.name);
                  setEditSpecialty(user.specialty ?? "");
                  setEditBio(user.bio ?? "");
                  setEditing(true);
                }}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                subtle
                icon="log-out"
                title="Sign out"
                disabled={busy}
                onPress={() =>
                  void runAction(async () => {
                    await api("/api/auth/logout", {
                      method: "POST",
                      token,
                    }).catch(() => {});
                    await clearSession();
                    setToken(null);
                    setDeletePrompt(false);
                    onAuthChange(null);
                    setNotice("Signed out cleanly.");
                  })
                }
              />
            </View>
          </View>
          <Button
            subtle
            icon="users"
            title="Go to Community"
            onPress={onOpenCommunity}
          />
        </View>
      )}

      {/* Danger Zone: Delete Account */}
      <View
        style={[
          s.dangerBox,
          {
            borderColor: palette.error,
            backgroundColor: isDark ? "#2A1B19" : "#FCF1EE",
          },
        ]}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
          <Icon name="alert-triangle" size={15} color={palette.error} />
          <Text style={[s.dangerTitle, { color: palette.error }]}>
            Danger zone
          </Text>
        </View>
        {!deletePrompt ? (
          <Button
            danger
            title="Delete my Moxie account"
            onPress={() => setDeletePrompt(true)}
          />
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={[ui.body, { color: palette.ink }]}>
              Permanently delete your account, Circles you created, connections,
              invites, and messages from the Moxie database? This cannot be
              undone.
            </Text>
            <Button
              danger
              title="Permanently delete account"
              disabled={busy}
              onPress={() =>
                void runAction(async () => {
                  await api("/api/me", { method: "DELETE", token });
                  await clearSession();
                  setToken(null);
                  setDeletePrompt(false);
                  onAuthChange(null);
                  setNotice("Your Moxie account has been deleted.");
                })
              }
            />
            <Button
              subtle
              title="Keep my account"
              onPress={() => setDeletePrompt(false)}
            />
          </View>
        )}
      </View>
    </View>
  ) : (
    <View style={cardStyle}>
      <Text style={[s.cardTitle, { color: palette.ink }]}>
        {authMode === "login" ? "Sign in to Moxie" : "Create your account"}
      </Text>
      <Text style={[ui.body, { color: palette.muted }]}>
        Your login credentials are verified against the Moxie SQLite database
        with salted scrypt password hashing so only you can access your account
        and separate local data.
      </Text>

      <View
        style={[
          s.modeBar,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        {(
          [
            { id: "login", label: "Sign in" },
            { id: "register", label: "Create account" },
          ] as const
        ).map((tab) => {
          const active = authMode === tab.id;
          return (
            <Pressable
              key={tab.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => {
                setAuthMode(tab.id);
                setError("");
              }}
              style={[
                s.modeTab,
                active && { backgroundColor: palette.accent },
              ]}
            >
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: "700",
                  color: active
                    ? isDark
                      ? "#14110E"
                      : "#FFFBF0"
                    : palette.ink,
                }}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {authMode === "register" && (
        <>
          <Text style={[s.label, { color: palette.ink }]}>
            What describes you best?
          </Text>
          <View style={s.roleWrap}>
            {roles.map((r) => {
              const checked = role === r.id;
              return (
                <Pressable
                  key={r.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked }}
                  onPress={() => setRole(r.id)}
                  style={[
                    s.rolePill,
                    {
                      backgroundColor: checked
                        ? palette.sageMist
                        : palette.surface,
                      borderColor: checked ? palette.accent : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "700",
                      color: palette.ink,
                    }}
                  >
                    {r.label}
                  </Text>
                  {r.id === "specialist" && <GuideBadge />}
                </Pressable>
              );
            })}
          </View>
          {role === "specialist" && (
            <Text style={{ fontSize: 12, color: palette.muted, lineHeight: 17 }}>
              Guides use every regular feature (Rooms, Peers, Circles) plus
              exclusive ability to create Circles and post pinned Guidance Cards.
            </Text>
          )}
          <TextInput
            accessibilityLabel="Display name"
            placeholder="Display name"
            placeholderTextColor={palette.muted}
            value={name}
            onChangeText={setName}
            maxLength={30}
            style={inputStyle}
          />
          {role === "specialist" && (
            <>
              <TextInput
                accessibilityLabel="Specialty"
                placeholder={`Specialty (e.g., ${specialistSuggestions[0]})`}
                placeholderTextColor={palette.muted}
                value={specialty}
                onChangeText={setSpecialty}
                maxLength={60}
                style={inputStyle}
              />
              <TextInput
                accessibilityLabel="Bio"
                placeholder="Short bio (optional)"
                placeholderTextColor={palette.muted}
                value={bio}
                onChangeText={setBio}
                maxLength={300}
                multiline
                style={[inputStyle, { minHeight: 68 }]}
              />
            </>
          )}
        </>
      )}

      <View
        style={[
          s.inputWrap,
          {
            backgroundColor: palette.surface,
            borderColor: error ? palette.error : palette.border,
          },
        ]}
      >
        <TextInput
          accessibilityLabel="Email"
          placeholder="Email address"
          placeholderTextColor={palette.muted}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          importantForAutofill="no"
          keyboardType="email-address"
          style={[s.inputInner, { color: palette.ink }]}
        />
      </View>
      <View
        style={[
          s.inputWrap,
          {
            backgroundColor: palette.surface,
            borderColor: error ? palette.error : palette.border,
          },
        ]}
      >
        <TextInput
          accessibilityLabel="Password"
          placeholder="Password (8+ characters)"
          placeholderTextColor={palette.muted}
          value={password}
          onChangeText={setPassword}
          autoComplete="off"
          importantForAutofill="no"
          secureTextEntry
          style={[s.inputInner, { color: palette.ink }]}
        />
      </View>

      {authMode === "register" && (
        <View style={s.consentRow}>
          <Switch
            accessibilityLabel="Agree to Moxie community storage"
            value={consent}
            onValueChange={setConsent}
            thumbColor={consent ? "#FFFBF0" : isDark ? "#B4A491" : "#FAF6E6"}
            trackColor={{
              false: isDark ? "#3B3128" : "#D6CEB4",
              true: palette.accent,
            }}
          />
          <Text style={{ flex: 1, fontSize: 12, color: palette.muted, lineHeight: 17 }}>
            I agree to store my account email, hashed password, and Community
            activity on the Moxie server (Turso + Render).
          </Text>
        </View>
      )}

      <Button
        title={authMode === "login" ? "Sign in" : "Create Moxie account"}
        disabled={
          busy ||
          !email.trim() ||
          !password ||
          (authMode === "register" && (!name.trim() || !consent))
        }
        onPress={() =>
          void runAction(async () => {
            const path =
              authMode === "login" ? "/api/auth/login" : "/api/auth/register";
            const body =
              authMode === "login"
                ? { email: email.trim(), password }
                : {
                    email: email.trim(),
                    password,
                    name: name.trim(),
                    role,
                    ...(role === "specialist"
                      ? { specialty: specialty.trim(), bio: bio.trim() }
                      : {}),
                    consent,
                  };
            const data = await api<{ token: string; user: UserProfile }>(path, {
              method: "POST",
              body,
            });
            await saveSession(data.token);
            setToken(data.token);
            setPassword("");
            onAuthChange(data.user);
            setNotice(
              authMode === "login"
                ? `Welcome back, ${data.user.name}.`
                : `Account created for ${data.user.name}.`,
            );
          })
        }
      />
    </View>
  );

  const dataSection = (
    <View style={{ gap: 16 }}>
      <View style={cardStyle}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Icon name="shield" size={18} color={palette.accent} />
          <Text style={[s.cardTitle, { color: palette.ink }]}>
            Security & data separation
          </Text>
        </View>
        {[
          {
            icon: "database" as const,
            title: "Verified SQLite login",
            text: "Passwords are hashed with scrypt + random salt and checked in constant time. Sessions use SHA-256 hashed 90-day tokens.",
          },
          {
            icon: "layers" as const,
            title: user
              ? `Scoped to ${user.name}`
              : "Guest device storage",
            text: user
              ? "Your local check-ins, journals, streaks, and saved items are stored under your account’s separate key on this device so other accounts cannot see them."
              : "Sign in to isolate your personal history and bookmarks from other users who share this device.",
          },
          {
            icon: "lock" as const,
            title: "On-device privacy",
            text: "Selfies, GPS walks, doodles, grounding logs, and micro-journals never leave this device.",
          },
        ].map((item) => (
          <View key={item.title} style={s.infoRow}>
            <View
              style={[s.infoIcon, { backgroundColor: palette.sageMist }]}
            >
              <Icon name={item.icon} size={15} color={palette.accent} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontSize: 13, fontWeight: "700", color: palette.ink }}>
                {item.title}
              </Text>
              <Text style={{ fontSize: 12, color: palette.muted, lineHeight: 17 }}>
                {item.text}
              </Text>
            </View>
          </View>
        ))}
      </View>

      <View style={cardStyle}>
        <Text style={[s.cardTitle, { color: palette.ink }]}>
          Local device data
        </Text>
        <Text style={{ fontSize: 12, color: palette.muted, lineHeight: 18 }}>
          {completedCount} completed{" "}
          {completedCount === 1 ? "moment" : "moments"} · {savedCount} saved{" "}
          {savedCount === 1 ? "activity" : "activities"} currently stored for{" "}
          {user ? user.name : "this guest profile"}.
        </Text>
        {!clearPrompt ? (
          <Button
            subtle
            title="Reset local check-ins, journal & saved data"
            disabled={!localDataLoaded}
            onPress={() => setClearPrompt(true)}
          />
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={[ui.body, { color: palette.muted }]}>
              Remove bookmarks, completed count, 7-day history, activity logs,
              and micro-journal notes for {user ? user.name : "this device"}?
            </Text>
            <Button
              danger
              title="Yes, reset my local data"
              onPress={() => {
                onResetLocalData();
                setClearPrompt(false);
                setNotice("Local data cleared.");
              }}
            />
            <Button
              subtle
              title="Keep my data"
              onPress={() => setClearPrompt(false)}
            />
          </View>
        )}
        <Text
          style={{
            fontSize: 11,
            color: palette.muted,
            textAlign: "center",
            lineHeight: 17,
            marginTop: 4,
          }}
        >
          Moxie 1.0 · Daylight & Candlelit edition{"\n"}
          Expression model: EmotiEffNet-B2 (Apache 2.0) · Face detector:
          face-api.js (MIT)
        </Text>
      </View>
    </View>
  );

  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 6 }}>
        <Text style={[ui.eyebrow, { color: palette.terracotta }]}>
          ACCOUNT & PRIVACY
        </Text>
        <Text style={[s.heading, { color: palette.ink }]}>
          Manage your account & data.
        </Text>
      </View>

      <AnimatedNotice tone="error" message={error} />
      <AnimatedNotice tone="success" message={notice} />

      <View style={[isWide && s.twoCol]}>
        <View style={isWide ? { flex: 1.08 } : undefined}>
          <ShakeView trigger={shakeKey}>{accountSection}</ShakeView>
        </View>
        <View style={isWide ? { flex: 0.92 } : undefined}>{dataSection}</View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  heading: { fontFamily: serif, fontSize: 30, lineHeight: 36, fontWeight: "700" },
  twoCol: { flexDirection: "row", alignItems: "flex-start", gap: 20 },
  card: {
    borderWidth: 1,
    borderRadius: 24,
    padding: 20,
    gap: 14,
    ...cardShadow,
  },
  cardTitle: { fontFamily: serif, fontSize: 20, fontWeight: "700" },
  profileTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  bigAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  nameRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  profileName: { fontFamily: serif, fontSize: 22, fontWeight: "700" },
  btnRow: { flexDirection: "row", gap: 10 },
  dangerBox: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    gap: 10,
    marginTop: 4,
  },
  dangerTitle: { fontSize: 12, fontWeight: "700", letterSpacing: 0.4 },
  modeBar: {
    flexDirection: "row",
    borderWidth: 1,
    borderRadius: 999,
    padding: 4,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 999,
    alignItems: "center",
  },
  roleWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  rolePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  label: { fontSize: 12, fontWeight: "700" },
  inputWrap: {
    borderWidth: 1,
    borderRadius: 14,
    overflow: "hidden",
  },
  inputInner: {
    backgroundColor: "transparent",
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
  },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
  },
  consentRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  infoRow: { flexDirection: "row", alignItems: "flex-start", gap: 11 },
  infoIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
});
