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
import { countries } from "../shared/countries.mjs";
import {
  computeAgeFromDob,
  genderOptions,
  passwordValidationError,
} from "../shared/validation.mjs";
import { api, apiBase, ApiError, type UserProfile } from "./services/api";
import { getOrCreateKeyPair } from "./services/e2ee";
import { clearSession, getSession, saveSession } from "./services/session";
import { CountryPickerButton, type CountryOption } from "./components/CountryPicker";
import { PasswordField } from "./components/PasswordField";
import { pickCredentialDocument, type PickedFile } from "./components/MediaPickers";
import { PrivacyPolicyModal } from "./components/PrivacyPolicyModal";
import { SupportModal } from "./components/SupportModal";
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

type AuthMode = "login" | "register" | "forgot";
type ContactMode = "email" | "phone";

const DEFAULT_COUNTRY = countries[0]; // India (+91)

function LoadingButton({
  title,
  loadingTitle,
  loading,
  disabled,
  onPress,
  icon,
}: {
  title: string;
  loadingTitle: string;
  loading: boolean;
  disabled: boolean;
  onPress: () => void;
  icon?: React.ComponentProps<typeof Icon>["name"];
}) {
  const { palette, isDark } = useTheme();
  const fg = disabled ? (isDark ? "#A99B89" : "#6F6254") : isDark ? "#14110E" : "#FFFBF0";
  const bg = disabled ? (isDark ? "#2A241E" : "#E5DEC8") : palette.accent;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        s.loadBtn,
        {
          backgroundColor: bg,
          borderColor: disabled ? (isDark ? "#40362C" : "#CFC6AA") : palette.accent,
          borderWidth: 1,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : icon ? (
        <Icon name={icon} size={17} color={fg} />
      ) : null}
      <Text style={{ color: fg, fontWeight: "700", fontSize: 14 }}>
        {loading ? loadingTitle : title}
      </Text>
    </Pressable>
  );
}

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
  const [actionLabel, setActionLabel] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [shakeKey, setShakeKey] = useState(0);

  // Modals
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);

  // Auth form state
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [contactMode, setContactMode] = useState<ContactMode>("email");
  const [country, setCountry] = useState<CountryOption>(DEFAULT_COUNTRY);
  const [email, setEmail] = useState("");
  const [phoneDigits, setPhoneDigits] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [name, setName] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState("prefer_not_to_say");
  const [role, setRole] = useState<UserRole>("student");
  const [specialty, setSpecialty] = useState("");
  const [bio, setBio] = useState("");
  const [licenseNumber, setLicenseNumber] = useState("");
  const [credentialDoc, setCredentialDoc] = useState<PickedFile | null>(null);
  const [consent, setConsent] = useState(false);

  // Forgot password state
  const [resetSent, setResetSent] = useState(false);
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");

  // Edit profile state
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editCountry, setEditCountry] = useState<CountryOption>(DEFAULT_COUNTRY);
  const [editPhone, setEditPhone] = useState("");
  const [editDob, setEditDob] = useState("");
  const [editGender, setEditGender] = useState("prefer_not_to_say");
  const [editSpecialty, setEditSpecialty] = useState("");
  const [editBio, setEditBio] = useState("");

  // Verification OTP state
  const [verifyChannel, setVerifyChannel] = useState<"email" | "sms" | null>(null);
  const [verifyCode, setVerifyCode] = useState("");

  // Guide re-apply state
  const [showGuideApply, setShowGuideApply] = useState(false);
  const [applyFullName, setApplyFullName] = useState("");
  const [applySpecialty, setApplySpecialty] = useState("");
  const [applyLicense, setApplyLicense] = useState("");
  const [applyBio, setApplyBio] = useState("");
  const [applyDoc, setApplyDoc] = useState<PickedFile | null>(null);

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

  async function runAction(label: string, work: () => Promise<void>) {
    setBusy(true);
    setActionLabel(label);
    setError("");
    setNotice("");
    try {
      await work();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.");
      setShakeKey((k) => k + 1);
    } finally {
      setBusy(false);
      setActionLabel("");
    }
  }

  const fullPhone = phoneDigits.trim()
    ? `${country.dial}${phoneDigits.replace(/\D/g, "")}`
    : "";

  const splitPhoneForEdit = (e164: string | null) => {
    if (!e164) return { c: DEFAULT_COUNTRY, digits: "" };
    const matched = [...countries]
      .sort((a, b) => b.dial.length - a.dial.length)
      .find((c) => e164.startsWith(c.dial));
    if (matched) {
      return { c: matched, digits: e164.slice(matched.dial.length) };
    }
    return { c: DEFAULT_COUNTRY, digits: e164.replace(/\D/g, "") };
  };

  const initials = (user?.name ?? "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  const roleLabel =
    roles.find((r) => r.id === user?.role)?.label ?? user?.role ?? "";

  const inputWrapStyle = [
    s.inputWrap,
    {
      backgroundColor: palette.surface,
      borderColor: error ? palette.error : palette.border,
    },
  ];
  const cardStyle = [
    s.card,
    { backgroundColor: palette.card, borderColor: palette.border },
  ];

  const passValid = passwordValidationError(password) === null;
  const confirmMismatch =
    confirmPassword.length > 0 && confirmPassword !== password;

  const accountFooter = (
    <View style={[s.footer, { borderTopColor: palette.border }]}>
      <View style={s.footerLinks}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setPrivacyOpen(true)}
          style={s.footerLinkBtn}
        >
          <Icon name="shield" size={13} color={palette.muted} />
          <Text style={[s.footerLinkText, { color: palette.ink }]}>
            Privacy Policy
          </Text>
        </Pressable>
        <Text style={{ color: palette.muted }}>·</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setSupportOpen(true)}
          style={s.footerLinkBtn}
        >
          <Icon name="help-circle" size={13} color={palette.muted} />
          <Text style={[s.footerLinkText, { color: palette.ink }]}>
            Help &amp; Support
          </Text>
        </Pressable>
      </View>
      <Text style={{ fontSize: 11, color: palette.muted, textAlign: "center" }}>
        Moxie v1.1 · Grounded everyday wellness
      </Text>
    </View>
  );

  const mainContent = checking ? (
    <View style={cardStyle}>
      <ActivityIndicator color={palette.accent} />
      <Text style={[ui.body, { color: palette.muted, textAlign: "center" }]}>
        Checking your Moxie account…
      </Text>
    </View>
  ) : !apiBase ? (
    <View style={cardStyle}>
      <Text style={[s.cardTitle, { color: palette.ink }]}>Offline Mode</Text>
      <Text style={[ui.body, { color: palette.muted }]}>
        No backend URL is set in this build. Local check-ins and activities
        remain available on this device.
      </Text>
    </View>
  ) : user && token ? (
    <View style={{ gap: 16 }}>
      {/* Profile Summary Card */}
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
          <View style={{ flex: 1, gap: 4 }}>
            <View style={s.nameRow}>
              <Text style={[s.profileName, { color: palette.ink }]}>
                {user.name}
              </Text>
              {user.isVerifiedGuide && <GuideBadge />}
              {user.verificationStatus === "pending" && (
                <View style={[s.statusPill, { backgroundColor: isDark ? "#3B2D18" : "#F8E8BE" }]}>
                  <Text style={{ fontSize: 11, fontWeight: "700", color: isDark ? palette.amber : "#7A5210" }}>
                    Guide review pending
                  </Text>
                </View>
              )}
              {user.verificationStatus === "rejected" && (
                <View style={[s.statusPill, { backgroundColor: isDark ? "#361F1B" : "#FCF0ED" }]}>
                  <Text style={{ fontSize: 11, fontWeight: "700", color: palette.error }}>
                    Guide update needed
                  </Text>
                </View>
              )}
            </View>
            <Text style={{ fontSize: 12, color: palette.accent, fontWeight: "700" }}>
              {roleLabel}
              {user.specialty ? ` · ${user.specialty}` : ""}
              {user.age ? ` · ${user.age} yrs` : ""}
              {user.gender && user.gender !== "prefer_not_to_say"
                ? ` · ${genderOptions.find((g) => g.id === user.gender)?.label ?? user.gender}`
                : ""}
            </Text>
          </View>
        </View>

        {!!user.bio && !editing && (
          <Text style={[ui.body, { color: palette.muted }]}>{user.bio}</Text>
        )}

        {user.verificationStatus === "pending" && (
          <View style={[s.infoBanner, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Icon name="clock" size={15} color={palette.amber} />
            <Text style={{ flex: 1, fontSize: 12, color: palette.muted, lineHeight: 17 }}>
              Your Guide ID ({user.licenseNumber || "submitted"}) is awaiting manual review. You can use all regular Moxie features while we verify it.
            </Text>
          </View>
        )}

        {user.verificationStatus === "rejected" && (
          <View style={[s.infoBanner, { backgroundColor: isDark ? "#2C1D1A" : "#FCF0ED", borderColor: palette.error }]}>
            <Icon name="alert-circle" size={15} color={palette.error} />
            <Text style={{ flex: 1, fontSize: 12, color: palette.ink, lineHeight: 17 }}>
              {user.verificationNote || "Your credential upload needs updates before approval."}
            </Text>
          </View>
        )}

        {/* Contact & Verification Rows */}
        {!editing && (
          <View style={{ gap: 10 }}>
            <View style={[s.contactRow, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Icon name="mail" size={15} color={palette.muted} />
              <Text style={{ flex: 1, fontSize: 13, color: palette.ink }}>
                {user.email || "No email linked"}
              </Text>
              {user.email && (
                user.emailVerified ? (
                  <Text style={{ fontSize: 11, fontWeight: "700", color: palette.success }}>
                    Verified
                  </Text>
                ) : (
                  <Pressable
                    onPress={() =>
                      void runAction("Sending…", async () => {
                        const res = await api<{ delivered: boolean; devCode?: string }>("/api/me/verify/send", {
                          method: "POST",
                          token,
                          body: { channel: "email" },
                        });
                        setVerifyChannel("email");
                        setVerifyCode("");
                        setNotice(
                          res.delivered
                            ? "Verification code sent to your email."
                            : res.devCode
                              ? `Email provider not configured (dev code: ${res.devCode}).`
                              : "Email sender is not configured on the server yet.",
                        );
                      })
                    }
                  >
                    <Text style={{ fontSize: 12, fontWeight: "700", color: palette.terracotta }}>
                      Verify
                    </Text>
                  </Pressable>
                )
              )}
            </View>

            <View style={[s.contactRow, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Icon name="phone" size={15} color={palette.muted} />
              <Text style={{ flex: 1, fontSize: 13, color: palette.ink }}>
                {user.phone || "No mobile linked"}
              </Text>
              {user.phone && (
                user.phoneVerified ? (
                  <Text style={{ fontSize: 11, fontWeight: "700", color: palette.success }}>
                    Verified
                  </Text>
                ) : (
                  <Pressable
                    onPress={() =>
                      void runAction("Sending…", async () => {
                        const res = await api<{ delivered: boolean; devCode?: string }>("/api/me/verify/send", {
                          method: "POST",
                          token,
                          body: { channel: "sms" },
                        });
                        setVerifyChannel("sms");
                        setVerifyCode("");
                        setNotice(
                          res.delivered
                            ? "Verification code sent via SMS."
                            : res.devCode
                              ? `SMS provider not configured (dev code: ${res.devCode}).`
                              : "SMS sender is not configured on the server yet.",
                        );
                      })
                    }
                  >
                    <Text style={{ fontSize: 12, fontWeight: "700", color: palette.terracotta }}>
                      Verify
                    </Text>
                  </Pressable>
                )
              )}
            </View>

            {verifyChannel && (
              <View style={[s.subBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <Text style={[s.label, { color: palette.ink }]}>
                  Enter 6-digit {verifyChannel === "email" ? "email" : "SMS"} code
                </Text>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <View style={[inputWrapStyle, { flex: 1 }]}>
                    <TextInput
                      placeholder="123456"
                      placeholderTextColor={palette.muted}
                      value={verifyCode}
                      onChangeText={setVerifyCode}
                      keyboardType="number-pad"
                      maxLength={6}
                      style={[s.inputInner, { color: palette.ink }]}
                    />
                  </View>
                  <Button
                    compact
                    title="Confirm"
                    disabled={busy || verifyCode.trim().length < 6}
                    onPress={() =>
                      void runAction("Verifying…", async () => {
                        const updated = await api<UserProfile>("/api/me/verify/confirm", {
                          method: "POST",
                          token,
                          body: { channel: verifyChannel, code: verifyCode.trim() },
                        });
                        onAuthChange(updated);
                        setVerifyChannel(null);
                        setVerifyCode("");
                        setNotice("Verified!");
                      })
                    }
                  />
                </View>
              </View>
            )}

            {/* Notification Preference */}
            <View style={s.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: palette.ink }}>
                  Silent community notifications
                </Text>
                <Text style={{ fontSize: 12, color: palette.muted }}>
                  Keep inbox alerts quiet without push sounds.
                </Text>
              </View>
              <Switch
                value={user.notificationsSilent}
                onValueChange={(next) =>
                  void runAction("Saving…", async () => {
                    const updated = await api<UserProfile>("/api/me", {
                      method: "PATCH",
                      token,
                      body: { notificationsSilent: next },
                    });
                    onAuthChange(updated);
                  })
                }
                thumbColor={user.notificationsSilent ? "#FFFBF0" : isDark ? "#B4A491" : "#FAF6E6"}
                trackColor={{ false: isDark ? "#3B3128" : "#D6CEB4", true: palette.accent }}
              />
            </View>
          </View>
        )}

        {/* Profile Edit Form */}
        {editing ? (
          <View style={{ gap: 12 }}>
            <Text style={[s.label, { color: palette.ink }]}>Display name</Text>
            <View style={inputWrapStyle}>
              <TextInput
                value={editName}
                onChangeText={setEditName}
                maxLength={40}
                style={[s.inputInner, { color: palette.ink }]}
              />
            </View>
            <Text style={[s.label, { color: palette.ink }]}>Email</Text>
            <View style={inputWrapStyle}>
              <TextInput
                value={editEmail}
                onChangeText={setEditEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="you@example.com"
                placeholderTextColor={palette.muted}
                style={[s.inputInner, { color: palette.ink }]}
              />
            </View>
            <Text style={[s.label, { color: palette.ink }]}>Mobile number</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <CountryPickerButton selected={editCountry} onSelect={setEditCountry} />
              <View style={[inputWrapStyle, { flex: 1 }]}>
                <TextInput
                  value={editPhone}
                  onChangeText={setEditPhone}
                  keyboardType="phone-pad"
                  placeholder="9876543210"
                  placeholderTextColor={palette.muted}
                  style={[s.inputInner, { color: palette.ink }]}
                />
              </View>
            </View>
            <Text style={[s.label, { color: palette.ink }]}>
              Date of birth (YYYY-MM-DD)
              {computeAgeFromDob(editDob) !== null ? ` · Age ${computeAgeFromDob(editDob)}` : ""}
            </Text>
            <View style={inputWrapStyle}>
              <TextInput
                value={editDob}
                onChangeText={setEditDob}
                placeholder="2004-05-19"
                placeholderTextColor={palette.muted}
                maxLength={10}
                style={[s.inputInner, { color: palette.ink }]}
              />
            </View>
            <Text style={[s.label, { color: palette.ink }]}>Gender</Text>
            <View style={s.chipWrap}>
              {genderOptions.map((g) => {
                const active = editGender === g.id;
                return (
                  <Pressable
                    key={g.id}
                    onPress={() => setEditGender(g.id)}
                    style={[
                      s.rolePill,
                      {
                        backgroundColor: active ? palette.sageMist : palette.surface,
                        borderColor: active ? palette.accent : palette.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: "700", color: palette.ink }}>
                      {g.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {user.role === "specialist" && (
              <>
                <Text style={[s.label, { color: palette.ink }]}>Specialty</Text>
                <View style={inputWrapStyle}>
                  <TextInput
                    value={editSpecialty}
                    onChangeText={setEditSpecialty}
                    maxLength={60}
                    style={[s.inputInner, { color: palette.ink }]}
                  />
                </View>
              </>
            )}
            <Text style={[s.label, { color: palette.ink }]}>Short bio</Text>
            <View style={inputWrapStyle}>
              <TextInput
                value={editBio}
                onChangeText={setEditBio}
                multiline
                maxLength={300}
                style={[s.inputInner, { color: palette.ink, minHeight: 72 }]}
              />
            </View>
            <View style={s.btnRow}>
              <View style={{ flex: 1 }}>
                <LoadingButton
                  title="Save profile"
                  loadingTitle="Saving…"
                  loading={busy}
                  disabled={!editName.trim()}
                  onPress={() =>
                    void runAction("Saving…", async () => {
                      const nextPhone = editPhone.trim()
                        ? `${editCountry.dial}${editPhone.replace(/\D/g, "")}`
                        : "";
                      const updated = await api<UserProfile>("/api/me", {
                        method: "PATCH",
                        token,
                        body: {
                          name: editName.trim(),
                          email: editEmail.trim(),
                          phone: nextPhone,
                          dob: editDob.trim(),
                          gender: editGender,
                          bio: editBio.trim(),
                          ...(user.role === "specialist"
                            ? { specialty: editSpecialty.trim() }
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
                <Button subtle title="Cancel" onPress={() => setEditing(false)} />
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
                    const split = splitPhoneForEdit(user.phone);
                    setEditName(user.name);
                    setEditEmail(user.email || "");
                    setEditCountry(split.c);
                    setEditPhone(split.digits);
                    setEditDob(user.dob || "");
                    setEditGender(user.gender || "prefer_not_to_say");
                    setEditSpecialty(user.specialty || "");
                    setEditBio(user.bio || "");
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
                    void runAction("Signing out…", async () => {
                      await api("/api/auth/logout", { method: "POST", token }).catch(() => {});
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
            {!user.isVerifiedGuide && (
              <Button
                secondary
                icon="award"
                title={
                  user.verificationStatus === "pending"
                    ? "Update Guide Credential Upload"
                    : "Apply to become a Guide"
                }
                onPress={() => {
                  setApplyFullName(user.name);
                  setApplySpecialty(user.specialty || "");
                  setApplyLicense(user.licenseNumber || "");
                  setApplyBio(user.bio || "");
                  setShowGuideApply((v) => !v);
                }}
              />
            )}
          </View>
        )}

        {/* Guide Re-Apply / Upgrade Form */}
        {showGuideApply && (
          <View style={[s.subBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={[s.cardTitle, { color: palette.ink, fontSize: 17 }]}>
              Guide Verification Application
            </Text>
            <View style={inputWrapStyle}>
              <TextInput
                placeholder="Full legal name"
                placeholderTextColor={palette.muted}
                value={applyFullName}
                onChangeText={setApplyFullName}
                style={[s.inputInner, { color: palette.ink }]}
              />
            </View>
            <View style={inputWrapStyle}>
              <TextInput
                placeholder="Specialization (e.g., Clinical Psychologist)"
                placeholderTextColor={palette.muted}
                value={applySpecialty}
                onChangeText={setApplySpecialty}
                style={[s.inputInner, { color: palette.ink }]}
              />
            </View>
            <View style={inputWrapStyle}>
              <TextInput
                placeholder="Registration / license number (e.g., RCI CRR)"
                placeholderTextColor={palette.muted}
                value={applyLicense}
                onChangeText={setApplyLicense}
                style={[s.inputInner, { color: palette.ink }]}
              />
            </View>
            <View style={inputWrapStyle}>
              <TextInput
                placeholder="Short bio"
                placeholderTextColor={palette.muted}
                value={applyBio}
                onChangeText={setApplyBio}
                multiline
                style={[s.inputInner, { color: palette.ink, minHeight: 60 }]}
              />
            </View>
            <Button
              subtle
              compact
              icon="upload"
              title={applyDoc ? `Selected: ${applyDoc.name}` : "Upload degree / certification (PDF or photo)"}
              onPress={() =>
                void runAction("Reading file…", async () => {
                  const picked = await pickCredentialDocument();
                  if (picked) setApplyDoc(picked);
                })
              }
            />
            <LoadingButton
              title="Submit for Admin Review"
              loadingTitle="Submitting…"
              loading={busy}
              disabled={!applyFullName.trim() || !applySpecialty.trim() || !applyLicense.trim() || !applyDoc}
              onPress={() =>
                void runAction("Submitting…", async () => {
                  const updated = await api<UserProfile>("/api/guide/apply", {
                    method: "POST",
                    token,
                    body: {
                      fullName: applyFullName.trim(),
                      specialty: applySpecialty.trim(),
                      licenseNumber: applyLicense.trim(),
                      bio: applyBio.trim(),
                      docName: applyDoc!.name,
                      docMime: applyDoc!.mime,
                      docData: applyDoc!.dataUrl,
                    },
                  });
                  onAuthChange(updated);
                  setShowGuideApply(false);
                  setApplyDoc(null);
                  setNotice("Guide application submitted! Pending admin review.");
                })
              }
            />
          </View>
        )}

        {/* Danger Zone */}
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
                Permanently delete your account, Circles, connections, and messages?
              </Text>
              <Button
                danger
                title="Permanently delete account"
                disabled={busy}
                onPress={() =>
                  void runAction("Deleting…", async () => {
                    await api("/api/me", { method: "DELETE", token });
                    await clearSession();
                    setToken(null);
                    setDeletePrompt(false);
                    onAuthChange(null);
                    setNotice("Your Moxie account has been deleted.");
                  })
                }
              />
              <Button subtle title="Keep my account" onPress={() => setDeletePrompt(false)} />
            </View>
          )}
        </View>
      </View>
    </View>
  ) : (
    <View style={cardStyle}>
      <Text style={[s.cardTitle, { color: palette.ink }]}>
        {authMode === "login"
          ? "Sign in to Moxie"
          : authMode === "register"
            ? "Create your account"
            : "Reset your password"}
      </Text>

      {authMode !== "forgot" && (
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
                  setNotice("");
                }}
                style={[s.modeTab, active && { backgroundColor: palette.accent }]}
              >
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "700",
                    color: active ? (isDark ? "#14110E" : "#FFFBF0") : palette.ink,
                  }}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {/* Email vs Phone switcher */}
      <View style={{ flexDirection: "row", gap: 8 }}>
        {(["email", "phone"] as const).map((m) => {
          const active = contactMode === m;
          return (
            <Pressable
              key={m}
              onPress={() => setContactMode(m)}
              style={[
                s.rolePill,
                {
                  flex: 1,
                  justifyContent: "center",
                  backgroundColor: active ? palette.sageMist : palette.surface,
                  borderColor: active ? palette.accent : palette.border,
                },
              ]}
            >
              <Icon name={m === "email" ? "mail" : "phone"} size={14} color={palette.ink} />
              <Text style={{ fontSize: 12, fontWeight: "700", color: palette.ink }}>
                {m === "email" ? "Email" : "Mobile number"}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {authMode === "register" && (
        <>
          <Text style={[s.label, { color: palette.ink }]}>What describes you best?</Text>
          <View style={s.chipWrap}>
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
                      backgroundColor: checked ? palette.sageMist : palette.surface,
                      borderColor: checked ? palette.accent : palette.border,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: "700", color: palette.ink }}>
                    {r.label}
                  </Text>
                  {r.id === "specialist" && <GuideBadge />}
                </Pressable>
              );
            })}
          </View>

          <View style={inputWrapStyle}>
            <TextInput
              placeholder={role === "specialist" ? "Full legal name" : "Display name"}
              placeholderTextColor={palette.muted}
              value={name}
              onChangeText={setName}
              maxLength={40}
              style={[s.inputInner, { color: palette.ink }]}
            />
          </View>

          {role === "specialist" && (
            <View style={[s.subBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: palette.terracotta }}>
                Guide Onboarding · Manual Review
              </Text>
              <Text style={{ fontSize: 12, color: palette.muted, lineHeight: 17 }}>
                Your account starts with verification pending. Once an admin verifies your certificate, you can host Circles and share Guidance, videos, and pictures.
              </Text>
              <View style={s.chipWrap}>
                {specialistSuggestions.slice(0, 4).map((item) => (
                  <Pressable
                    key={item}
                    onPress={() => setSpecialty(item)}
                    style={[
                      s.rolePill,
                      {
                        backgroundColor: specialty === item ? palette.accent : palette.card,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: "700", color: specialty === item ? "#FFFBF0" : palette.ink }}>
                      {item}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <View style={inputWrapStyle}>
                <TextInput
                  placeholder="Specialization"
                  placeholderTextColor={palette.muted}
                  value={specialty}
                  onChangeText={setSpecialty}
                  maxLength={60}
                  style={[s.inputInner, { color: palette.ink }]}
                />
              </View>
              <View style={inputWrapStyle}>
                <TextInput
                  placeholder="Registration / license number (e.g., RCI CRR)"
                  placeholderTextColor={palette.muted}
                  value={licenseNumber}
                  onChangeText={setLicenseNumber}
                  maxLength={80}
                  style={[s.inputInner, { color: palette.ink }]}
                />
              </View>
              <View style={inputWrapStyle}>
                <TextInput
                  placeholder="Short bio (optional)"
                  placeholderTextColor={palette.muted}
                  value={bio}
                  onChangeText={setBio}
                  multiline
                  maxLength={300}
                  style={[s.inputInner, { color: palette.ink, minHeight: 60 }]}
                />
              </View>
              <Button
                subtle
                compact
                icon="upload"
                title={
                  credentialDoc
                    ? `Uploaded: ${credentialDoc.name}`
                    : "Upload PDF or photo of certification"
                }
                onPress={() =>
                  void runAction("Reading file…", async () => {
                    const picked = await pickCredentialDocument();
                    if (picked) setCredentialDoc(picked);
                  })
                }
              />
            </View>
          )}
        </>
      )}

      {contactMode === "email" ? (
        <View style={inputWrapStyle}>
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
      ) : (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <CountryPickerButton selected={country} onSelect={setCountry} />
          <View style={[inputWrapStyle, { flex: 1 }]}>
            <TextInput
              accessibilityLabel="Mobile number"
              placeholder="Mobile number"
              placeholderTextColor={palette.muted}
              value={phoneDigits}
              onChangeText={setPhoneDigits}
              keyboardType="phone-pad"
              autoComplete="off"
              importantForAutofill="no"
              style={[s.inputInner, { color: palette.ink }]}
            />
          </View>
        </View>
      )}

      {authMode === "register" && (
        <View style={{ gap: 10 }}>
          <View style={inputWrapStyle}>
            <TextInput
              placeholder="Date of birth (YYYY-MM-DD, optional)"
              placeholderTextColor={palette.muted}
              value={dob}
              onChangeText={setDob}
              maxLength={10}
              style={[s.inputInner, { color: palette.ink }]}
            />
          </View>
          <View style={s.chipWrap}>
            {genderOptions.map((g) => {
              const active = gender === g.id;
              return (
                <Pressable
                  key={g.id}
                  onPress={() => setGender(g.id)}
                  style={[
                    s.rolePill,
                    {
                      backgroundColor: active ? palette.sageMist : palette.surface,
                      borderColor: active ? palette.accent : palette.border,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 11.5, fontWeight: "600", color: palette.ink }}>
                    {g.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {authMode !== "forgot" && (
        <PasswordField
          value={password}
          onChangeText={setPassword}
          placeholder="Password"
          showChecklist={authMode === "register"}
          hasError={Boolean(error)}
        />
      )}

      {authMode === "register" && (
        <>
          <PasswordField
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder="Re-enter password"
            hasError={confirmMismatch}
          />
          {confirmMismatch && (
            <Text style={{ fontSize: 12, color: palette.error }}>
              Passwords do not match.
            </Text>
          )}
          <View style={s.switchRow}>
            <Switch
              value={consent}
              onValueChange={setConsent}
              thumbColor={consent ? "#FFFBF0" : isDark ? "#B4A491" : "#FAF6E6"}
              trackColor={{ false: isDark ? "#3B3128" : "#D6CEB4", true: palette.accent }}
            />
            <Text style={{ flex: 1, fontSize: 12, color: palette.muted, lineHeight: 17 }}>
              I agree to the Moxie{" "}
              <Text
                onPress={() => setPrivacyOpen(true)}
                style={{ color: palette.accent, fontWeight: "700" }}
              >
                Privacy Policy
              </Text>{" "}
              and community storage terms.
            </Text>
          </View>
        </>
      )}

      {authMode === "login" && (
        <Pressable
          onPress={() => {
            setAuthMode("forgot");
            setResetSent(false);
            setError("");
            setNotice("");
          }}
          style={{ alignSelf: "flex-end" }}
        >
          <Text style={{ fontSize: 12, fontWeight: "700", color: palette.terracotta }}>
            Forgot password?
          </Text>
        </Pressable>
      )}

      {authMode === "forgot" && (
        <View style={{ gap: 10 }}>
          {!resetSent ? (
            <LoadingButton
              title="Send reset code"
              loadingTitle="Sending code…"
              loading={busy}
              disabled={contactMode === "email" ? !email.trim() : !fullPhone}
              onPress={() =>
                void runAction("Sending code…", async () => {
                  const idVal = contactMode === "email" ? email.trim() : fullPhone;
                  const res = await api<{ delivered: boolean; devCode?: string }>(
                    "/api/auth/forgot-password",
                    { method: "POST", body: { identifier: idVal } },
                  );
                  setResetSent(true);
                  setNotice(
                    res.delivered
                      ? "Reset code sent."
                      : res.devCode
                        ? `Code ready (dev mode): ${res.devCode}`
                        : "If that account exists, a reset code was generated (email/SMS sender not configured on server yet).",
                  );
                })
              }
            />
          ) : (
            <>
              <View style={inputWrapStyle}>
                <TextInput
                  placeholder="6-digit reset code"
                  placeholderTextColor={palette.muted}
                  value={resetCode}
                  onChangeText={setResetCode}
                  keyboardType="number-pad"
                  maxLength={6}
                  style={[s.inputInner, { color: palette.ink }]}
                />
              </View>
              <PasswordField
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder="New strong password"
                showChecklist
              />
              <LoadingButton
                title="Update password"
                loadingTitle="Updating…"
                loading={busy}
                disabled={
                  resetCode.trim().length < 6 ||
                  passwordValidationError(newPassword) !== null
                }
                onPress={() =>
                  void runAction("Updating…", async () => {
                    const idVal = contactMode === "email" ? email.trim() : fullPhone;
                    await api("/api/auth/reset-password", {
                      method: "POST",
                      body: {
                        identifier: idVal,
                        code: resetCode.trim(),
                        newPassword,
                      },
                    });
                    setAuthMode("login");
                    setResetSent(false);
                    setResetCode("");
                    setNewPassword("");
                    setNotice("Password updated! Sign in with your new password.");
                  })
                }
              />
            </>
          )}
          <Button
            subtle
            title="Back to sign in"
            onPress={() => {
              setAuthMode("login");
              setResetSent(false);
            }}
          />
        </View>
      )}

      {authMode !== "forgot" && (
        <LoadingButton
          title={authMode === "login" ? "Sign in" : "Create Moxie account"}
          loadingTitle={
            actionLabel ||
            (authMode === "login" ? "Signing in…" : "Creating account…")
          }
          loading={busy}
          disabled={
            (contactMode === "email" ? !email.trim() : !fullPhone) ||
            !password ||
            (authMode === "register" &&
              (!name.trim() ||
                !consent ||
                !passValid ||
                password !== confirmPassword ||
                (role === "specialist" &&
                  (!specialty.trim() || !licenseNumber.trim() || !credentialDoc))))
          }
          onPress={() =>
            void runAction(
              authMode === "login" ? "Signing in…" : "Creating account…",
              async () => {
                const idVal = contactMode === "email" ? email.trim() : fullPhone;
                const endpoint =
                  authMode === "login" ? "/api/auth/login" : "/api/auth/register";
                const payload =
                  authMode === "login"
                    ? { identifier: idVal, password }
                    : {
                        ...(contactMode === "email"
                          ? { email: email.trim() }
                          : { phone: fullPhone }),
                        password,
                        name: name.trim(),
                        fullName: name.trim(),
                        role,
                        ...(dob.trim() ? { dob: dob.trim() } : {}),
                        gender,
                        ...(role === "specialist"
                          ? {
                              specialty: specialty.trim(),
                              bio: bio.trim(),
                              licenseNumber: licenseNumber.trim(),
                              docName: credentialDoc!.name,
                              docMime: credentialDoc!.mime,
                              docData: credentialDoc!.dataUrl,
                            }
                          : {}),
                        consent,
                      };
                const data = await api<{ token: string; user: UserProfile }>(
                  endpoint,
                  { method: "POST", body: payload },
                );
                await saveSession(data.token);
                setToken(data.token);
                setPassword("");
                setConfirmPassword("");
                // Generate & upload E2EE public key for 1-on-1 peer chats
                try {
                  const kp = await getOrCreateKeyPair(data.user.id);
                  const synced = await api<UserProfile>("/api/me", {
                    method: "PATCH",
                    token: data.token,
                    body: { publicKey: kp.publicKey },
                  });
                  onAuthChange(synced);
                } catch {
                  onAuthChange(data.user);
                }
                setNotice(
                  authMode === "login"
                    ? `Welcome back, ${data.user.name}.`
                    : role === "specialist"
                      ? "Account created! Your Guide credentials are pending admin review."
                      : `Account created for ${data.user.name}.`,
                );
              },
            )
          }
        />
      )}
    </View>
  );

  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 6 }}>
        <Text style={[ui.eyebrow, { color: palette.terracotta }]}>ACCOUNT</Text>
        <Text style={[s.heading, { color: palette.ink }]}>
          Manage your account.
        </Text>
      </View>

      <AnimatedNotice tone="error" message={error} />
      <AnimatedNotice tone="success" message={notice} />

      <View style={isWide ? { maxWidth: 620 } : undefined}>
        <ShakeView trigger={shakeKey}>{mainContent}</ShakeView>
      </View>

      {accountFooter}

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
  heading: { fontFamily: serif, fontSize: 30, lineHeight: 36, fontWeight: "700" },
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
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  infoBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  subBox: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 4,
  },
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
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  rolePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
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
  loadBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    borderRadius: 999,
    paddingVertical: 14,
    paddingHorizontal: 18,
  },
  footer: {
    borderTopWidth: 1,
    paddingTop: 18,
    marginTop: 10,
    gap: 8,
    alignItems: "center",
  },
  footerLinks: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  footerLinkBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  footerLinkText: { fontSize: 12.5, fontWeight: "700" },
});
