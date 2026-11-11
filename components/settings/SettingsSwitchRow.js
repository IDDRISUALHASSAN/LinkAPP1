import { Switch } from "react-native";
import SettingsRow from "./SettingsRow";

export default function SettingsSwitchRow(props) {
  const { value, onValueChange, disabled } = props;
  return (
    <SettingsRow
      {...props}
      onPress={undefined}
      showChevron={false}
      right={
        <Switch
          value={!!value}
          onValueChange={onValueChange}
          disabled={disabled}
          trackColor={{ false: "#767577", true: "#7fdc8a" }}
          thumbColor={value ? "#05a31dff" : "#f4f3f4"}
        />
      }
    />
  );
}
