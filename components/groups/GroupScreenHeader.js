import { ArrowLeft, MoreVertical } from "lucide-react-native";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChatTokens, Fonts } from "../../constants/theme";
import GroupAvatar from "./GroupAvatar";

export default function GroupScreenHeader({
  title,
  subtitle,
  avatarUri,
  onBack,
  onPressIdentity,
  rightIcon = false,
  onPressRight,
}) {
  return (
    <SafeAreaView edges={["top"]} style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable accessibilityLabel="Go back" accessibilityRole="button" hitSlop={8} onPress={onBack} style={styles.back}>
          <ArrowLeft color={ChatTokens.text} size={23} strokeWidth={2.2} />
        </Pressable>
        <Pressable accessibilityRole="button" disabled={!onPressIdentity} onPress={onPressIdentity} style={styles.identity}>
          {avatarUri !== undefined ? <GroupAvatar uri={avatarUri} size={44} /> : null}
          <View style={styles.copy}>
            <Text numberOfLines={1} style={styles.title}>{title}</Text>
            {subtitle ? <Text numberOfLines={1} style={styles.subtitle}>{subtitle}</Text> : null}
          </View>
        </Pressable>
        {rightIcon ? (
          <Pressable accessibilityLabel="More group actions" accessibilityRole="button" hitSlop={8} onPress={onPressRight} style={styles.right}>
            <MoreVertical color={ChatTokens.text} size={22} />
          </Pressable>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: ChatTokens.surface },
  header: { alignItems: "center", backgroundColor: ChatTokens.surface, borderBottomColor: ChatTokens.border, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", minHeight: ChatTokens.headerHeight, paddingHorizontal: ChatTokens.pageHorizontal },
  back: { alignItems: "center", height: ChatTokens.minimumTouchTarget, justifyContent: "center", marginRight: 4, width: ChatTokens.minimumTouchTarget },
  identity: { alignItems: "center", flex: 1, flexDirection: "row", minHeight: ChatTokens.minimumTouchTarget },
  copy: { flex: 1, marginLeft: 10, minWidth: 0 },
  title: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontSize: 16, fontWeight: "700" },
  subtitle: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 13, marginTop: 2 },
  right: { alignItems: "center", height: ChatTokens.minimumTouchTarget, justifyContent: "center", width: ChatTokens.minimumTouchTarget },
});
