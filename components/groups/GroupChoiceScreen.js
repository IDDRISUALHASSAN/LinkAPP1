import { useRouter } from "expo-router";
import { goBackOrFallback } from "../../utils/navigation";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChatTokens, Fonts } from "../../constants/theme";
import GroupChoiceRow from "./GroupChoiceRow";
import GroupScreenHeader from "./GroupScreenHeader";

export default function GroupChoiceScreen({ title, value, choices, onSelect }) {
  const router = useRouter();
  return <SafeAreaView style={styles.safeArea}><GroupScreenHeader title={title} onBack={() => goBackOrFallback(router, "/(drawer)/(tabs)/groups")} /><ScrollView contentContainerStyle={styles.content}>{choices.map((choice) => <GroupChoiceRow key={choice.value} label={choice.label} description={choice.description} selected={value === choice.value} onPress={() => onSelect(choice.value)} />)}</ScrollView><View style={styles.note}><Text style={styles.noteText}>Changes apply after the server confirms your selection.</Text></View></SafeAreaView>;
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: ChatTokens.background, flex: 1 },
  content: { paddingVertical: 8 },
  note: { padding: 16 },
  noteText: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 12, lineHeight: 18 },
});
