import { useRouter } from "expo-router";
import { Alert, Linking, Text } from "react-native";
import {
  getInternalRoute,
  normalizeUrl,
  parseSegments,
} from "../utils/linkify";

export default function LinkifiedText({
  text,
  style,
  linkStyle,
  numberOfLines,
  fallbackColor = "#208AEF",
}) {
  const router = useRouter();
  const segments = parseSegments(text);

  const handlePress = async (url) => {
    const internal = getInternalRoute(url);
    if (internal) {
      router.push(internal);
      return;
    }
    const finalUrl = normalizeUrl(url);
    try {
      const supported = await Linking.canOpenURL(finalUrl);
      if (supported) {
        await Linking.openURL(finalUrl);
      } else {
        Alert.alert("Cannot open link", `No app can open ${finalUrl}`);
      }
    } catch (err) {
      console.warn("Failed to open URL:", finalUrl, err);
      Alert.alert("Error", "Could not open this link.");
    }
  };

  if (segments.length === 1 && segments[0].type === "text") {
    return (
      <Text style={style} numberOfLines={numberOfLines}>
        {segments[0].value}
      </Text>
    );
  }

  return (
    <Text style={style} numberOfLines={numberOfLines}>
      {segments.map((seg, i) =>
        seg.type === "link" ? (
          <Text
            key={seg.key || `l-${i}`}
            style={[{ color: fallbackColor }, linkStyle]}
            onPress={() => handlePress(seg.value)}
            suppressHighlighting={false}
          >
            {seg.value}
          </Text>
        ) : (
          <Text key={seg.key || `t-${i}`}>{seg.value}</Text>
        ),
      )}
    </Text>
  );
}
