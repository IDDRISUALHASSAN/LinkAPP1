import { forwardRef, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { AuthTokens } from "./authStyles";

const AuthField = forwardRef(function AuthField(
  {
    label,
    labelRight,
    error,
    helperText,
    renderRight,
    inputStyle,
    containerStyle,
    style,
    onFocus,
    onBlur,
    ...inputProps
  },
  ref,
) {
  const [focused, setFocused] = useState(false);
  const hasError = Boolean(error);

  return (
    <View style={[styles.group, containerStyle]}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>{label}</Text>
        {labelRight ? <View>{labelRight}</View> : null}
      </View>
      <View
        style={[
          styles.control,
          focused && styles.controlFocused,
          hasError && styles.controlError,
          style,
        ]}
      >
        <TextInput
          ref={ref}
          {...inputProps}
          accessibilityLabel={inputProps.accessibilityLabel || label}
          placeholderTextColor={AuthTokens.muted}
          style={[styles.input, inputStyle]}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
        />
        {renderRight ? <View style={styles.right}>{renderRight()}</View> : null}
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : helperText ? (
        <Text style={styles.helper}>{helperText}</Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  group: {
    width: "100%",
  },
  labelRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: AuthTokens.labelGap,
  },
  label: {
    color: AuthTokens.text,
    flex: 1,
    fontSize: 15,
    fontWeight: "700",
  },
  control: {
    alignItems: "center",
    backgroundColor: AuthTokens.inputBackground,
    borderColor: AuthTokens.border,
    borderRadius: AuthTokens.radiusField,
    borderWidth: 1,
    flexDirection: "row",
    minHeight: AuthTokens.controlHeight,
  },
  controlFocused: {
    borderColor: AuthTokens.borderFocused,
    borderWidth: 2,
  },
  controlError: {
    borderColor: AuthTokens.error,
  },
  input: {
    color: AuthTokens.text,
    flex: 1,
    fontSize: 16,
    minHeight: AuthTokens.controlHeight - 2,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  right: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: AuthTokens.minimumTouchTarget,
    minWidth: AuthTokens.minimumTouchTarget,
  },
  error: {
    color: AuthTokens.error,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 6,
  },
  helper: {
    color: AuthTokens.muted,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 6,
  },
});

export default AuthField;
