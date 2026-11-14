import { ArrowLeft } from "lucide-react-native";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChatTokens, Fonts } from "../../constants/theme";

export default function ChatHeader({
  receiverName,
  profilePic,
  status,
  onBack,
  onOpenProfile,
}) {
  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <View style={styles.header}>
        <Pressable
          accessibilityLabel="Go back"
          accessibilityRole="button"
          hitSlop={6}
          onPress={onBack}
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
        >
          <ArrowLeft color={ChatTokens.text} size={22} strokeWidth={2.2} />
        </Pressable>
        <Pressable
          accessibilityLabel={`Open profile for ${receiverName || "user"}`}
          accessibilityRole="button"
          onPress={onOpenProfile}
          style={({ pressed }) => [styles.profileButton, pressed && styles.pressed]}
        >
          <Image
            source={
              profilePic
                ? { uri: profilePic }
                : require("../../assets/images/profile.png")
            }
            style={styles.avatar}
          />
          <View style={styles.identity}>
            <Text numberOfLines={1} style={styles.name}>
              {receiverName || "User"}
            </Text>
            <Text numberOfLines={1} style={styles.status}>
              {status}
            </Text>
          </View>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: ChatTokens.surface,
  },
  header: {
    alignItems: "center",
    backgroundColor: ChatTokens.surface,
    borderBottomColor: ChatTokens.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    minHeight: ChatTokens.headerHeight,
    paddingHorizontal: ChatTokens.pageHorizontal,
  },
  backButton: {
    alignItems: "center",
    height: ChatTokens.minimumTouchTarget,
    justifyContent: "center",
    marginRight: 4,
    width: ChatTokens.minimumTouchTarget,
  },
  profileButton: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    minHeight: ChatTokens.minimumTouchTarget,
  },
  avatar: {
    backgroundColor: "#EEF2EF",
    borderRadius: 22,
    height: 44,
    marginRight: 10,
    width: 44,
  },
  identity: {
    flex: 1,
    justifyContent: "center",
  },
  name: {
    color: ChatTokens.text,
    fontFamily: Fonts?.sans,
    fontSize: 16,
    fontWeight: "700",
    lineHeight: 20,
  },
  status: {
    color: ChatTokens.muted,
    fontFamily: Fonts?.sans,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  pressed: {
    opacity: 0.65,
  },
});
