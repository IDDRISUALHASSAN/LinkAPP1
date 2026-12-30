import { useLocalSearchParams, useRouter } from "expo-router";
import { goBackOrFallback } from "../../../../../utils/navigation";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChatTokens, Fonts } from "../../../../../constants/theme";
import GroupFormField from "../../../../../components/groups/GroupFormField";
import GroupPrimaryButton from "../../../../../components/groups/GroupPrimaryButton";
import GroupScreenHeader from "../../../../../components/groups/GroupScreenHeader";
import { getGroup, updateGroup } from "../../../../../services/groups";

export default function GroupEditScreen() {
  const router = useRouter();
  const { groupId } = useLocalSearchParams();
  const id = String(groupId || "");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!loaded) {
    setLoaded(true);
    getGroup(id)
      .then((response) => {
        setName(response.group?.name || "");
        setDescription(response.group?.description || "");
      })
      .catch((requestError) =>
        setError(requestError.message || "Could not load the group."),
      );
  }

  const save = async () => {
    if (!name.trim()) {
      setError("Group name cannot be empty.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await updateGroup(id, {
        name: name.trim(),
        description: description.trim(),
      });
      goBackOrFallback(router, "/(drawer)/(tabs)/groups");
    } catch (requestError) {
      setError(requestError.message || "Could not save group info.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView edges={["bottom"]} style={styles.safeArea}>
      <GroupScreenHeader title="Edit group info" onBack={() => goBackOrFallback(router, "/(drawer)/(tabs)/groups")} />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <GroupFormField
            label="Group name"
            placeholder="Name your group"
            value={name}
            onChangeText={(value) => {
              setName(value);
              setError("");
            }}
            error={error}
          />
          <GroupFormField
            label="Description"
            placeholder="What is this group for?"
            value={description}
            onChangeText={setDescription}
            multiline
          />
          <Text style={styles.helper}>
            Changes are announced to everyone in the group.
          </Text>
        </ScrollView>
        <View style={styles.footer}>
          <GroupPrimaryButton
            label="Save changes"
            loading={saving}
            disabled={!name.trim()}
            onPress={save}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: ChatTokens.background, flex: 1 },
  flex: { flex: 1 },
  content: { padding: 24, paddingBottom: 32 },
  helper: {
    color: ChatTokens.muted,
    fontFamily: Fonts?.sans,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 18,
  },
  footer: {
    backgroundColor: ChatTokens.surface,
    borderTopColor: ChatTokens.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    padding: 16,
  },
});
