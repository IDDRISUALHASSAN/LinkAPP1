/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import { Platform } from 'react-native';

const tintColorLight = '#0a7ea4';
const tintColorDark = '#fff';

export const Colors = {
  light: {
    text: '#11181C',
    background: '#fff',
    tint: tintColorLight,
    icon: '#687076',
    tabIconDefault: '#687076',
    tabIconSelected: tintColorLight,
  },
  dark: {
    text: '#ECEDEE',
    background: '#151718',
    tint: tintColorDark,
    icon: '#9BA1A6',
    tabIconDefault: '#9BA1A6',
    tabIconSelected: tintColorDark,
  },
};

export const AuthTokens = {
  background: '#F8FAF9',
  surface: '#FFFFFF',
  text: '#11181C',
  muted: '#687076',
  border: '#D9E1DC',
  borderFocused: '#05A31D',
  primary: '#2E7D32',
  primaryPressed: '#256B2A',
  error: '#B42318',
  success: '#2E7D32',
  disabled: '#A7B0AA',
  inputBackground: '#FFFFFF',
  spacing: 4,
  pageHorizontal: 24,
  region: 24,
  fieldGap: 16,
  labelGap: 8,
  controlHeight: 52,
  minimumTouchTarget: 44,
  radiusField: 10,
  radiusButton: 10,
};

export const ChatTokens = {
  background: '#F8FAF9',
  surface: '#FFFFFF',
  text: '#11181C',
  muted: '#687076',
  border: '#D9E1DC',
  primary: '#05A31D',
  primaryPressed: '#256B2A',
  incomingSurface: '#FFFFFF',
  outgoingSurface: '#E6F4E9',
  composerSurface: '#FFFFFF',
  disabled: '#A7B0AA',
  danger: '#B42318',
  headerHeight: 72,
  pageHorizontal: 12,
  messageGap: 8,
  senderGroupGap: 16,
  bubblePadding: 12,
  bubbleRadius: 16,
  ownerCornerRadius: 6,
  controlHeight: 52,
  minimumTouchTarget: 44,
  composerMaxHeight: 120,
  attachmentRowHeight: 52,
  radiusControl: 10,
  radiusAttachment: 8,
};

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
