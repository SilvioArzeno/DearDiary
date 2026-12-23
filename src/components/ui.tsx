// Small shared pieces: text with the app fonts, and a pressable with a 44 pt minimum target.
import { Pressable, Text, View, type PressableProps, type TextProps, type StyleProp, type ViewStyle } from 'react-native';
import { color, font, radius } from '@/theme';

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

// A big rounded button. `main` is the one thing to do on a screen.
export function Pill({ label, kind = 'main', style, ...p }: PressableProps & { label: string; kind?: 'main' | 'soft' | 'plain'; style?: StyleProp<ViewStyle> }) {
  const bg = kind === 'main' ? color.hot : kind === 'soft' ? color.tint : 'transparent';
  const fg = kind === 'main' ? '#ffffff' : color.ink;
  return (
    <Btn accessibilityLabel={label} {...p} style={[{ minHeight: 56, borderRadius: radius.seg, backgroundColor: bg, paddingHorizontal: 22, opacity: p.disabled ? 0.5 : 1 }, style]}>
      <Text style={{ fontFamily: font.semibold, fontSize: 18, lineHeight: 24, color: fg, textAlign: 'center', textDecorationLine: kind === 'plain' ? 'underline' : 'none' }}>{label}</Text>
    </Btn>
  );
}

// A yes/no row that reads as a switch to screen readers.
export function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Btn
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 16, paddingVertical: 12, borderTopWidth: 1, borderColor: color.line }}
    >
      <Text style={{ flex: 1, fontFamily: font.medium, fontSize: 17, lineHeight: 24, color: color.ink }}>{label}</Text>
      <View style={{ width: 56, height: 32, borderRadius: 16, padding: 3, backgroundColor: value ? color.hot : color.line, alignItems: value ? 'flex-end' : 'flex-start' }}>
        <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: '#ffffff' }} />
      </View>
    </Btn>
  );
}

// One choice among a few, as pills.
export function Choice<V extends string | number>({ label, value, options, onChange }: { label: string; value: V; options: [V, string][]; onChange: (v: V) => void }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ paddingVertical: 12, borderTopWidth: 1, borderColor: color.line, gap: 10 }}>
      <Text style={{ fontFamily: font.medium, fontSize: 17, lineHeight: 24, color: color.ink }}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map(([v, text]) => (
          <Btn
            key={String(v)}
            accessibilityRole="radio"
            accessibilityState={{ checked: v === value }}
            accessibilityLabel={text}
            onPress={() => onChange(v)}
            style={{ paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: v === value ? color.wine : color.tint }}
          >
            <Text style={{ fontFamily: font.semibold, fontSize: 16, color: v === value ? '#ffffff' : color.ink }}>{text}</Text>
          </Btn>
        ))}
      </View>
    </View>
  );
}
