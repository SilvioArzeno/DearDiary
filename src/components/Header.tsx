import { View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Branch } from './Branch';
import { Icon } from './Icon';
import { Btn, T } from './ui';
import { color, font, radius, space } from '@/theme';
import { s } from '@/strings';

type Props = {
  title: string;
  subtitle: string;
  month: boolean;
  onPrev: () => void;
  onToday: () => void;
  onNext: () => void;
  onWeek: () => void;
  onMonth: () => void;
  onSettings: () => void;
};

export function Header(p: Props) {
  const { width } = useWindowDimensions();
  const top = useSafeAreaInsets().top;
  const inner = Math.min(width, 1240);
  const titleSize = Math.max(32, Math.min(44, width * 0.075));
  return (
    <View style={{ width: '100%', maxWidth: 1240, alignSelf: 'center', paddingTop: 34 + top, paddingHorizontal: space.side, paddingBottom: 22 }}>
      <View pointerEvents="none" style={{ position: 'absolute', right: 0, top: top - 12 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Branch width={Math.min(inner * 0.38, 210)} />
      </View>
      <T
        accessibilityRole="header"
        style={{ fontFamily: font.display, fontSize: titleSize, lineHeight: titleSize * 1.05, maxWidth: '62%' }}
      >
        {p.title.charAt(0).toUpperCase() + p.title.slice(1)}
      </T>
      <T style={{ marginTop: 6, marginBottom: 20, color: color.soft, maxWidth: '62%' }}>{p.subtitle}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 2, marginLeft: -10 }}>
        <Btn onPress={p.onPrev} accessibilityLabel={p.month ? s.prevMonth : s.prevWeek} style={{ borderRadius: radius.pill, paddingHorizontal: 11 }}>
          <Icon name="prev" color={color.ink} />
        </Btn>
        <Btn onPress={p.onToday} style={{ borderRadius: radius.pill, paddingHorizontal: 12 }}>
          <T style={{ fontFamily: font.semibold, fontSize: 15, color: color.hot }}>{s.today}</T>
        </Btn>
        <Btn onPress={p.onNext} accessibilityLabel={p.month ? s.nextMonth : s.nextWeek} style={{ borderRadius: radius.pill, paddingHorizontal: 11 }}>
          <Icon name="next" color={color.ink} />
        </Btn>
        <Btn onPress={p.onSettings} accessibilityLabel={s.settings} style={{ borderRadius: radius.pill, paddingHorizontal: 11 }}>
          <Icon name="settings" size={20} color={color.soft} />
        </Btn>
        <View style={{ flexDirection: 'row', marginLeft: 'auto', backgroundColor: color.tint, borderRadius: radius.seg, padding: 3 }}>
          {[
            [s.week, !p.month, p.onWeek],
            [s.month, p.month, p.onMonth],
          ].map(([label, on, press]) => (
            <Btn
              key={label as string}
              onPress={press as () => void}
              accessibilityState={{ selected: on as boolean }}
              style={[
                { minHeight: 40, paddingHorizontal: 16, borderRadius: radius.pill },
                on ? { backgroundColor: '#fff', boxShadow: '0 1px 5px #5b123922' } : null,
              ]}
            >
              <T style={{ fontFamily: font.semibold, fontSize: 15, color: on ? color.ink : color.soft }}>{label as string}</T>
            </Btn>
          ))}
        </View>
      </View>
    </View>
  );
}
