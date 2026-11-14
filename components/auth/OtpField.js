import AuthField from "./AuthField";
import { AuthTokens } from "./authStyles";

export default function OtpField({
  value,
  onChangeText,
  label = "Verification code",
  maxLength,
  error,
  ...props
}) {
  const handleChange = (text) => {
    onChangeText?.(text.replace(/[^0-9]/g, ""));
  };

  return (
    <AuthField
      {...props}
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete="sms-otp"
      error={error}
      keyboardType="number-pad"
      label={label}
      maxLength={maxLength}
      onChangeText={handleChange}
      textContentType="oneTimeCode"
      inputStyle={{
        fontFamily: "monospace",
        fontSize: 20,
        letterSpacing: 4,
        paddingRight: 20,
      }}
      value={value}
    />
  );
}

export { AuthTokens };
