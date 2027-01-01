import React, { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { PASSWORD_RULES } from "../../shared/validation.mjs";
import { useTheme } from "../theme";
import { Icon } from "../ui";

export function PasswordField({
  label,
  value,
  onChangeText,
  placeholder = "Password",
  showChecklist = false,
  hasError = false,
  onSubmitEditing,
  returnKeyType = "done",
}: {
  label?: string;
  value: string;
  onChangeText: (next: string) => void;
  placeholder?: string;
  showChecklist?: boolean;
  hasError?: boolean;
  onSubmitEditing?: () => void;
  returnKeyType?: "done" | "go" | "next" | "send";
}) {
  const { palette } = useTheme();
  const [hidden, setHidden] = useState(true);

  return (
    <View style={{ gap: 6 }}>
      {!!label && (
        <Text style={{ fontSize: 12, fontWeight: "700", color: palette.ink }}>
          {label}
        </Text>
      )}
      <View
        style={[
          s.wrap,
          {
            backgroundColor: palette.surface,
            borderColor: hasError ? palette.error : palette.border,
          },
        ]}
      >
        <TextInput
          accessibilityLabel={label || placeholder}
          placeholder={placeholder}
          placeholderTextColor={palette.muted}
          value={value}
          onChangeText={onChangeText}
          secureTextEntry={hidden}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          importantForAutofill="no"
          maxLength={128}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          style={[s.input, { color: palette.ink }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={hidden ? "Show password" : "Hide password"}
          onPress={() => setHidden((v) => !v)}
          style={s.eyeBtn}
        >
          <Icon
            name={hidden ? "eye" : "eye-off"}
            size={18}
            color={palette.muted}
          />
        </Pressable>
      </View>

      {showChecklist && (
        <View style={s.rules}>
          {PASSWORD_RULES.map((rule) => {
            const ok = rule.test(value);
            return (
              <View key={rule.id} style={s.ruleRow}>
                <Icon
                  name={ok ? "check-circle" : "circle"}
                  size={12}
                  color={ok ? palette.success : palette.muted}
                />
                <Text
                  style={{
                    fontSize: 11.5,
                    color: ok ? palette.success : palette.muted,
                    fontWeight: ok ? "600" : "400",
                  }}
                >
                  {rule.label}
                </Text>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 14,
    overflow: "hidden",
  },
  input: {
    flex: 1,
    backgroundColor: "transparent",
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
  },
  eyeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  rules: { gap: 3, paddingHorizontal: 4, paddingTop: 2 },
  ruleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
});
