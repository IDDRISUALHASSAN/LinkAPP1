import { useFocusEffect, useRouter } from "expo-router";
import { goBackOrFallback } from "../../../../utils/navigation";
import { useCallback, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChatTokens, Fonts } from "../../../../constants/theme";
import GroupAvatar from "../../../../components/groups/GroupAvatar";
import GroupFormField from "../../../../components/groups/GroupFormField";
import GroupPrimaryButton from "../../../../components/groups/GroupPrimaryButton";
import GroupScreenHeader from "../../../../components/groups/GroupScreenHeader";
import { createGroup } from "../../../../services/groups";
import { clearGroupCreationDraft, getGroupCreationDraft, saveGroupCreationDraft } from "../../../../services/groupCreationDraft";

export default function NewGroupScreen() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [memberIds, setMemberIds] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useFocusEffect(useCallback(() => {
    let active = true;
    getGroupCreationDraft().then((draft) => {
      if (!active) return;
      setName(draft.name || "");
      setDescription(draft.description || "");
      setMemberIds(Array.isArray(draft.memberIds) ? draft.memberIds : []);
    });
    return () => { active = false; };
  }, []));

  const saveDraft = async () => {
    await saveGroupCreationDraft({ name, description, memberIds });
  };

  const openMemberPicker = async () => {
    await saveDraft();
    router.push("/(drawer)/(tabs)/groups/select-members");
  };

  const submit = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Group name is required.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await createGroup({ name: trimmedName, description: description.trim(), memberIds });
      await clearGroupCreationDraft();
      const groupId = response?.group?._id;
      if (!groupId) throw new Error("The group was created without an ID.");
      router.replace({ pathname: "/(drawer)/(tabs)/groups/[groupId]", params: { groupId: String(groupId) } });
    } catch (requestError) {
      setError(requestError.message || "Could not create group. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView edges={["bottom"]} style={styles.safeArea}>
      <GroupScreenHeader title="Create group" onBack={() => goBackOrFallback(router, "/(drawer)/(tabs)/groups")} />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.pictureRegion}><GroupAvatar size={88} /><Text style={styles.pictureNote}>Group picture can be added later.</Text></View>
          <GroupFormField label="Group name" placeholder="Name your group" value={name} onChangeText={(value) => { setName(value); setError(""); }} error={error} />
          <GroupFormField label="Description" placeholder="What is this group for?" value={description} onChangeText={setDescription} multiline />
          <Pressable accessibilityRole="button" onPress={openMemberPicker} style={({ pressed }) => [styles.membersRow, pressed && styles.pressed]}>
            <View><Text style={styles.membersLabel}>Members</Text><Text style={styles.membersValue}>{memberIds.length ? `${memberIds.length} selected` : "Add members now or later"}</Text></View>
            <Text style={styles.editText}>Select</Text>
          </Pressable>
          <Text style={styles.helper}>You become the group owner. You can create the group without adding anyone else.</Text>
        </ScrollView>
        <View style={styles.footer}><GroupPrimaryButton label="Create group" loading={loading} disabled={!name.trim()} onPress={submit} /></View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: ChatTokens.background, flex: 1 },
  flex: { flex: 1 },
  content: { padding: 24, paddingBottom: 32 },
  pictureRegion: { alignItems: "center", marginBottom: 28 },
  pictureNote: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 12, marginTop: 10 },
  membersRow: { alignItems: "center", borderBottomColor: ChatTokens.border, borderTopColor: ChatTokens.border, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", justifyContent: "space-between", minHeight: 64, paddingVertical: 8 },
  membersLabel: { color: ChatTokens.text, fontFamily: Fonts?.sans, fontSize: 16, fontWeight: "700" },
  membersValue: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 13, marginTop: 4 },
  editText: { color: ChatTokens.primary, fontFamily: Fonts?.sans, fontSize: 14, fontWeight: "700" },
  helper: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 13, lineHeight: 19, marginTop: 18 },
  footer: { backgroundColor: ChatTokens.surface, borderTopColor: ChatTokens.border, borderTopWidth: StyleSheet.hairlineWidth, padding: 16 },
  pressed: { backgroundColor: "#F2F7F3" },
});
