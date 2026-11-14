import { StyleSheet } from "react-native";
import { AuthTokens, Fonts } from "../../constants/theme";

export const authStyles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: AuthTokens.background,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: AuthTokens.pageHorizontal,
    paddingTop: 24,
    paddingBottom: 32,
  },
  header: {
    minHeight: 44,
    justifyContent: "center",
    marginBottom: 28,
  },
  wordmark: {
    color: AuthTokens.primary,
    fontFamily: Fonts?.sans,
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  title: {
    color: AuthTokens.text,
    fontFamily: Fonts?.sans,
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.4,
    lineHeight: 34,
    marginBottom: 10,
  },
  subtitle: {
    color: AuthTokens.muted,
    fontFamily: Fonts?.sans,
    fontSize: 15,
    lineHeight: 22,
    marginBottom: AuthTokens.region,
  },
  form: {
    width: "100%",
  },
  fieldGroup: {
    marginBottom: AuthTokens.fieldGap,
  },
  passwordLabelRow: {
    alignItems: "flex-end",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  quietLink: {
    alignItems: "center",
    minHeight: AuthTokens.minimumTouchTarget,
    justifyContent: "center",
    paddingLeft: 12,
  },
  quietLinkText: {
    color: AuthTokens.primary,
    fontFamily: Fonts?.sans,
    fontSize: 14,
    fontWeight: "700",
  },
  footer: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 20,
    minHeight: AuthTokens.minimumTouchTarget,
  },
  footerText: {
    color: AuthTokens.muted,
    fontFamily: Fonts?.sans,
    fontSize: 14,
  },
  footerLink: {
    color: AuthTokens.primary,
    fontFamily: Fonts?.sans,
    fontSize: 14,
    fontWeight: "700",
  },
  context: {
    borderBottomColor: AuthTokens.border,
    borderBottomWidth: 1,
    marginBottom: 24,
    paddingBottom: 16,
  },
  contextLabel: {
    color: AuthTokens.muted,
    fontFamily: Fonts?.sans,
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 5,
  },
  contextValue: {
    color: AuthTokens.text,
    fontFamily: Fonts?.sans,
    fontSize: 16,
    fontWeight: "600",
  },
  centerState: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    padding: 24,
  },
  logoutContent: {
    flexGrow: 1,
    justifyContent: "center",
  },
  logoutTitle: {
    marginBottom: 10,
  },
  logoutCopy: {
    color: AuthTokens.muted,
    fontFamily: Fonts?.sans,
    fontSize: 16,
    lineHeight: 24,
    marginBottom: 28,
  },
  secondaryButton: {
    alignItems: "center",
    borderColor: AuthTokens.border,
    borderRadius: AuthTokens.radiusButton,
    borderWidth: 1,
    height: AuthTokens.controlHeight,
    justifyContent: "center",
    marginTop: 12,
    minHeight: AuthTokens.minimumTouchTarget,
  },
  secondaryButtonText: {
    color: AuthTokens.text,
    fontFamily: Fonts?.sans,
    fontSize: 16,
    fontWeight: "700",
  },
});

export { AuthTokens };
