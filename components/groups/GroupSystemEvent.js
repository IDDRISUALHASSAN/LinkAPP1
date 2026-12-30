import { StyleSheet, Text, View } from "react-native";
import { ChatTokens, Fonts } from "../../constants/theme";

const eventCopy = {
  member_joined: "A member joined the group",
  member_left: "A member left the group",
  member_removed: "A member was removed from the group",
  admin_promoted: "A member became an administrator",
  admin_demoted: "An administrator role was removed",
  group_name_changed: "The group name was changed",
  group_picture_changed: "The group picture was changed",
  group_description_changed: "The group description was changed",
  group_permissions_changed: "Group permissions were changed",
  group_created: "A group was created",
};

export default function GroupSystemEvent({ message }) {
  const text = message?.text || eventCopy[message?.systemEvent?.type] || "Group activity";
  return <View style={styles.wrapper}><Text style={styles.text}>{text}</Text></View>;
}

const styles = StyleSheet.create({
  wrapper: { alignItems: "center", paddingHorizontal: 24, paddingVertical: 10 },
  text: { color: ChatTokens.muted, fontFamily: Fonts?.sans, fontSize: 13, textAlign: "center" },
});
