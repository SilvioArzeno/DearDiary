// Small shared pieces: text with the app fonts, and a pressable with a 44 pt minimum target.
import { Pressable, Text, type PressableProps, type TextProps, type StyleProp, type ViewStyle } from 'react-native';
import { color, font } from '@/theme';

export function T({ style, ...p }: TextProps) {
  return <Text {...p} style={[{ fontFamily: font.regular, color: color.ink, fontSize: 16, lineHeight: 24 }, style]} />;
}

export function Btn({ style, ...p }: PressableProps & { style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={4}
      {...p}
      style={({ pressed }) => [{ minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center', opacity: pressed ? 0.6 : 1 }, style]}
    />
  );
}
