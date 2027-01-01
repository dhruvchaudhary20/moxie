import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button, cardShadow, Icon, serif } from "./ui";

type Props = {
  children: React.ReactNode;
  scope?: string;
  onReset?: () => void;
};

type State = { hasError: boolean };

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch() {
    // Error is intentionally caught and presented cleanly without crashing the site.
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={s.card}>
          <View style={s.iconOrb}>
            <Icon name="alert-circle" size={26} color="#C8674B" />
          </View>
          <Text style={s.title}>A small hiccup happened</Text>
          <Text style={s.body}>
            {this.props.scope
              ? `We couldn’t load ${this.props.scope} right now, but the rest of Moxie is still working.`
              : "This section ran into a temporary issue. Try refreshing this view."}
          </Text>
          <Button
            secondary
            icon="refresh-cw"
            title="Try again"
            onPress={() => {
              this.setState({ hasError: false });
              this.props.onReset?.();
            }}
          />
        </View>
      );
    }
    return this.props.children;
  }
}

const s = StyleSheet.create({
  card: {
    borderRadius: 24,
    padding: 28,
    margin: 12,
    backgroundColor: "#FBF8EC",
    borderWidth: 1,
    borderColor: "#DDD5BA",
    alignItems: "center",
    gap: 12,
    ...cardShadow,
  },
  iconOrb: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#F5DED4",
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontFamily: serif,
    fontSize: 22,
    fontWeight: "700",
    color: "#4E3A2D",
    textAlign: "center",
  },
  body: {
    fontSize: 14,
    lineHeight: 21,
    color: "#776657",
    textAlign: "center",
    maxWidth: 340,
  },
});
