import { Users } from "lucide-react-native";
import { Image, StyleSheet, View } from "react-native";
import { ChatTokens } from "../../constants/theme";

export default function GroupAvatar({ uri, size = 48 }) {
  return uri ? (
    <Image
      source={{ uri }}
      style={[styles.image, { borderRadius: size / 2, height: size, width: size }]}
    />
  ) : (
    <View
      accessibilityLabel="Group avatar"
      style={[styles.fallback, { borderRadius: size / 2, height: size, width: size }]}
    >
      <Users color={ChatTokens.primary} size={Math.round(size * 0.46)} strokeWidth={2} />
    </View>
  );
}

const styles = StyleSheet.create({
  image: { backgroundColor: "#EEF2EF" },
  fallback: {
    alignItems: "center",
    backgroundColor: ChatTokens.outgoingSurface,
    justifyContent: "center",
  },
});
