import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { ChatTokens, Fonts } from "../../constants/theme";

export default function GroupConfirmSheet({ visible, title, message, confirmLabel = "Confirm", destructive = false, onCancel, onConfirm }) {
  return <Modal animationType="fade" onRequestClose={onCancel} transparent visible={visible}><View style={styles.overlay}><View style={styles.sheet}><Text style={styles.title}>{title}</Text><Text style={styles.message}>{message}</Text><View style={styles.actions}><Pressable accessibilityRole="button" onPress={onCancel} style={styles.cancel}><Text style={styles.cancelText}>Cancel</Text></Pressable><Pressable accessibilityRole="button" onPress={onConfirm} style={[styles.confirm, destructive && styles.destructive]}><Text style={styles.confirmText}>{confirmLabel}</Text></Pressable></View></View></View></Modal>;
}

const styles = StyleSheet.create({
  overlay: { alignItems: "center", backgroundColor: "rgba(17,24,28,0.42)", flex: 1, justifyContent: "center", padding: 24 },
  sheet: { backgroundColor: ChatTokens.surface, borderRadius: 16, padding: 24, width: "100%" },
  title: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontSize: 18, fontWeight: "700" },
  message: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 14, lineHeight: 20, marginTop: 8 },
  actions: { flexDirection: "row", gap: 10, justifyContent: "flex-end", marginTop: 24 },
  cancel: { alignItems: "center", borderColor: ChatTokens.border, borderRadius: ChatTokens.radiusControl, borderWidth: 1, justifyContent: "center", minHeight: 44, paddingHorizontal: 16 },
  cancelText: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontWeight: "700" },
  confirm: { alignItems: "center", backgroundColor: ChatTokens.primary, borderRadius: ChatTokens.radiusControl, justifyContent: "center", minHeight: 44, paddingHorizontal: 16 },
  destructive: { backgroundColor: ChatTokens.danger },
  confirmText: { color: "#FFFFFF", fontFamily: Fonts?.sans, fontWeight: "700" },
});
