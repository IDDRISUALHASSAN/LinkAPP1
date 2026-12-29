import { FileText, Image as ImageIcon, Paperclip, Send } from "lucide-react-native";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { ChatTokens, Fonts } from "../../constants/theme";

export default function ChatComposer({
  value,
  onChangeText,
  onSend,
  onToggleAttachments,
  attachmentMenuVisible,
  onPickImage,
  onPickDocument,
  insetsBottom = 0,
  disabled = false,
  attachmentsDisabled = false,
}) {
  const sendDisabled = disabled || !value.trim();

  return (
    <View style={styles.wrapper}>
      {attachmentMenuVisible ? (
        <View style={styles.attachmentMenu}>
          <Pressable
            accessibilityRole="button"
            disabled={attachmentsDisabled}
            onPress={onPickImage}
            style={({ pressed }) => [
              styles.menuItem,
              attachmentsDisabled && styles.disabledMenuItem,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.menuIcon}>
              <ImageIcon color={ChatTokens.primary} size={19} strokeWidth={2} />
            </View>
            <Text style={styles.menuText}>Photos and videos</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={attachmentsDisabled}
            onPress={onPickDocument}
            style={({ pressed }) => [
              styles.menuItem,
              attachmentsDisabled && styles.disabledMenuItem,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.menuIcon}>
              <FileText color={ChatTokens.primary} size={19} strokeWidth={2} />
            </View>
            <Text style={styles.menuText}>Files</Text>
          </Pressable>
        </View>
      ) : null}
      <View
        style={[
          styles.composer,
          { paddingBottom: Math.max(insetsBottom, 10) },
        ]}
      >
        <Pressable
          accessibilityLabel={
            attachmentMenuVisible ? "Close attachments" : "Choose an attachment"
          }
          accessibilityRole="button"
          accessibilityState={{ disabled: attachmentsDisabled }}
          disabled={attachmentsDisabled}
          onPress={onToggleAttachments}
          style={({ pressed }) => [
            styles.iconButton,
            attachmentsDisabled && styles.disabledIconButton,
            pressed && styles.pressed,
          ]}
        >
          <Paperclip color={ChatTokens.muted} size={21} strokeWidth={2} />
        </Pressable>
        <TextInput
          accessibilityLabel="Message"
          blurOnSubmit={false}
          multiline
          maxLength={500}
          onChangeText={onChangeText}
          placeholder="Write a message"
          placeholderTextColor={ChatTokens.muted}
          style={styles.textInput}
          textAlignVertical="top"
          value={value}
        />
        <Pressable
          accessibilityLabel="Send message"
          accessibilityRole="button"
          accessibilityState={{ disabled: sendDisabled }}
          disabled={sendDisabled}
          onPress={onSend}
          style={({ pressed }) => [
            styles.sendButton,
            sendDisabled && styles.sendButtonDisabled,
            pressed && !sendDisabled && styles.sendButtonPressed,
          ]}
        >
          <Send color="#FFFFFF" size={19} strokeWidth={2.2} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: ChatTokens.composerSurface,
    borderTopColor: ChatTokens.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  composer: {
    alignItems: "flex-end",
    backgroundColor: ChatTokens.composerSurface,
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: ChatTokens.pageHorizontal,
    paddingTop: 10,
  },
  iconButton: {
    alignItems: "center",
    height: ChatTokens.minimumTouchTarget,
    justifyContent: "center",
    width: ChatTokens.minimumTouchTarget,
  },
  textInput: {
    backgroundColor: ChatTokens.background,
    borderColor: ChatTokens.border,
    borderRadius: ChatTokens.radiusControl,
    borderWidth: 1,
    color: ChatTokens.text,
    flex: 1,
    fontFamily: Fonts?.sans,
    fontSize: 16,
    lineHeight: 22,
    maxHeight: ChatTokens.composerMaxHeight,
    minHeight: ChatTokens.controlHeight,
    paddingHorizontal: 15,
    paddingVertical: 14,
  },
  sendButton: {
    alignItems: "center",
    backgroundColor: ChatTokens.primary,
    borderRadius: ChatTokens.radiusControl,
    height: ChatTokens.controlHeight,
    justifyContent: "center",
    width: ChatTokens.controlHeight,
  },
  sendButtonPressed: {
    backgroundColor: ChatTokens.primaryPressed,
  },
  sendButtonDisabled: {
    backgroundColor: ChatTokens.disabled,
  },
  attachmentMenu: {
    alignSelf: "flex-start",
    backgroundColor: ChatTokens.surface,
    borderColor: ChatTokens.border,
    borderRadius: ChatTokens.radiusControl,
    borderWidth: 1,
    marginBottom: 2,
    marginLeft: ChatTokens.pageHorizontal,
    minWidth: 215,
    overflow: "hidden",
    shadowColor: "#1D2A22",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 5,
  },
  menuItem: {
    alignItems: "center",
    flexDirection: "row",
    minHeight: ChatTokens.attachmentRowHeight,
    paddingHorizontal: 12,
  },
  menuIcon: {
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
    width: 24,
  },
  menuText: {
    color: ChatTokens.text,
    fontFamily: Fonts?.sans,
    fontSize: 15,
    fontWeight: "600",
  },
  pressed: {
    opacity: 0.6,
  },
  disabledIconButton: {
    opacity: 0.45,
  },
  disabledMenuItem: {
    opacity: 0.55,
  },
});
