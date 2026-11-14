import { Eye, EyeOff } from "lucide-react-native";
import { Pressable } from "react-native";
import AuthField from "./AuthField";
import { AuthTokens } from "./authStyles";

export default function PasswordField({
  value,
  onChangeText,
  visible,
  onToggleVisibility,
  label = "Password",
  labelRight,
  error,
  ...props
}) {
  return (
    <AuthField
      {...props}
      autoCapitalize="none"
      autoCorrect={false}
      error={error}
      label={label}
      labelRight={labelRight}
      onChangeText={onChangeText}
      renderRight={() => (
        <Pressable
          accessibilityLabel={visible ? "Hide password" : "Show password"}
          accessibilityRole="button"
          hitSlop={6}
          onPress={onToggleVisibility}
          style={({ pressed }) => ({ opacity: pressed ? 0.55 : 1 })}
        >
          {visible ? (
            <EyeOff color={AuthTokens.muted} size={20} strokeWidth={2} />
          ) : (
            <Eye color={AuthTokens.muted} size={20} strokeWidth={2} />
          )}
        </Pressable>
      )}
      secureTextEntry={!visible}
      value={value}
    />
  );
}
