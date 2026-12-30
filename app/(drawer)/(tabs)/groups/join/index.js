import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChatTokens, Fonts } from "../../../../../constants/theme";
import GroupAvatar from "../../../../../components/groups/GroupAvatar";
import GroupPrimaryButton from "../../../../../components/groups/GroupPrimaryButton";
import GroupScreenHeader from "../../../../../components/groups/GroupScreenHeader";
import {
  joinGroupByInvitation,
  previewGroupInvitation,
} from "../../../../../services/groups";
import { formatGroupMemberCount } from "../../../../../services/groupFormatters";

export default function GroupJoinScreen() {
  const router = useRouter();
  const { token } = useLocalSearchParams();
  const inviteToken = String(token || "");
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [joined, setJoined] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!inviteToken) {
      setError("This invitation link is incomplete.");
      setLoading(false);
      return;
    }
    try {
      const response = await previewGroupInvitation(inviteToken);
      setPreview(response.group || null);
      setError("");
    } catch (requestError) {
      setError(
        requestError.message || "This invitation link is no longer available.",
      );
    } finally {
      setLoading(false);
    }
  }, [inviteToken]);

  useState(() => {
    load();
  }, [load]);

  const join = async () => {
    setJoining(true);
    setError("");
    try {
      const response = await joinGroupByInvitation(inviteToken);
      if (response.pending) {
        setPending(true);
      } else {
        setJoined(true);
      }
    } catch (requestError) {
      setError(requestError.message || "Could not join this group.");
    } finally {
      setJoining(false);
    }
  };

  const finish = () => {
    router.replace("/(drawer)/(tabs)/home");
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <GroupScreenHeader title="Group invitation" onBack={finish} />
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={ChatTokens.primary} size="large" />
        </View>
      ) : joined ? (
        <View style={styles.center}>
          <Text style={styles.title}>Welcome to the group!</Text>
          {preview ? (
            <Text style={styles.muted}>You joined {preview.name}.</Text>
          ) : null}
          <View style={styles.buttonWrap}>
            <GroupPrimaryButton label="Open the group" onPress={finish} />
          </View>
        </View>
      ) : pending ? (
        <View style={styles.center}>
          <Text style={styles.title}>Request sent</Text>
          <Text style={styles.muted}>
            An administrator will review your request to join this group.
          </Text>
          <View style={styles.buttonWrap}>
            <GroupPrimaryButton label="Back to chats" onPress={finish} />
          </View>
        </View>
      ) : error && !preview ? (
        <View style={styles.center}>
          <Text style={styles.title}>Invitation unavailable</Text>
          <Text style={styles.error}>{error}</Text>
          <View style={styles.buttonWrap}>
            <GroupPrimaryButton label="Back to chats" onPress={finish} />
          </View>
        </View>
      ) : preview ? (
        <View style={styles.content}>
          <View style={styles.card}>
            <View style={styles.identity}>
              <GroupAvatar uri={preview.picture?.url} size={84} />
              <Text style={styles.groupName}>{preview.name}</Text>
              {preview.description ? (
                <Text style={styles.description}>{preview.description}</Text>
              ) : null}
              <Text style={styles.meta}>
                {formatGroupMemberCount(preview.memberCount)}
              </Text>
            </View>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <GroupPrimaryButton
              label={
                preview.requiresApproval ? "Request to join" : "Join group"
              }
              loading={joining}
              onPress={join}
            />
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: ChatTokens.background, flex: 1 },
  content: { flex: 1, padding: 24 },
  card: { backgroundColor: ChatTokens.surface, borderRadius: 18, padding: 24 },
  identity: { alignItems: "center", marginBottom: 22 },
  groupName: {
    color: ChatTokens.text,
    fontFamily: Fonts?.sans,
    fontSize: 19,
    fontWeight: "700",
    marginTop: 12,
  },
  description: {
    color: ChatTokens.muted,
    fontFamily: Fonts?.sans,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
    textAlign: "center",
  },
  meta: {
    color: ChatTokens.muted,
    fontFamily: Fonts?.sans,
    fontSize: 13,
    marginTop: 6,
  },
  center: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    padding: 28,
  },
  title: {
    color: ChatTokens.text,
    fontFamily: Fonts?.sans,
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 8,
  },
  muted: {
    color: ChatTokens.muted,
    fontFamily: Fonts?.sans,
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
  },
  error: {
    color: ChatTokens.danger,
    fontFamily: Fonts?.sans,
    fontSize: 14,
    marginBottom: 14,
    textAlign: "center",
  },
  buttonWrap: { alignSelf: "stretch", marginTop: 8 },
});


