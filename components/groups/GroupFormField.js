import { StyleSheet, Text, TextInput, View } from "react-native";
import { AuthTokens, Fonts } from "../../constants/theme";

export default function GroupFormField({ label, value, onChangeText, placeholder, multiline = false, error }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        multiline={multiline}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={AuthTokens.muted}
        style={[styles.input, multiline && styles.multiline, error && styles.errorInput]}
        textAlignVertical={multiline ? "top" : "center"}
        value={value}
      />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { marginBottom: 18 },
  label: { color: AuthTokens.text, fontFamily: Fonts?.sans, fontSize: 14, fontWeight: "700", marginBottom: 8 },
  input: { backgroundColor: AuthTokens.inputBackground, borderColor: AuthTokens.border, borderRadius: AuthTokens.radiusField, borderWidth: 1, color: AuthTokens.text, fontFamily: Fonts?.sans, fontSize: 16, minHeight: AuthTokens.controlHeight, paddingHorizontal: 14 },
  multiline: { minHeight: 120, paddingTop: 14 },
  errorInput: { borderColor: AuthTokens.error },
  error: { color: AuthTokens.error, fontFamily: Fonts?.sans, fontSize: 12, marginTop: 6 },
});
