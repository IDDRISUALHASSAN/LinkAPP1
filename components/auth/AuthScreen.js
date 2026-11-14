import { useMemo } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AuthTokens, authStyles } from "./authStyles";

export default function AuthScreen({
  title,
  subtitle,
  children,
  footer,
  loading = false,
  contentStyle,
  testID,
}) {
  const behavior = useMemo(
    () => (Platform.OS === "ios" ? "padding" : "height"),
    [],
  );

  if (loading) {
    return (
      <SafeAreaView style={authStyles.screen} edges={["top", "bottom"]}>
        <View style={authStyles.centerState} testID={testID}>
          <ActivityIndicator size="small" color={AuthTokens.primary} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={authStyles.screen} edges={["top", "bottom"]}>
      <KeyboardAvoidingView style={authStyles.screen} behavior={behavior}>
        <ScrollView
          contentContainerStyle={[authStyles.content, contentStyle]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          testID={testID}
        >
          <View style={authStyles.header}>
            <Text style={authStyles.wordmark}>LinkApp</Text>
          </View>
          <Text accessibilityRole="header" style={authStyles.title}>
            {title}
          </Text>
          {subtitle ? <Text style={authStyles.subtitle}>{subtitle}</Text> : null}
          {children}
          {footer ? <View style={authStyles.footer}>{footer}</View> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
