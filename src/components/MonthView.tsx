import { View } from 'react-native';
import { addDays, dayItems, fromKey, key, largo, lastDay, monday, type Items } from '@core';
import { Btn, T } from './ui';
import { color, font } from '@/theme';
import { s } from '@/strings';

type Props = { items: Items; cur: string; today: string; width: number; narrow: boolean; onPick: (k: string) => void };

export function MonthView({ items, cur, today, width, narrow, onPick }: Props) {
  const c = fromKey(cur),
    f = new Date(c.getFullYear(), c.getMonth(), 1),
    start = key(monday(f)),
    n = Math.ceil((((f.getDay() + 6) % 7) + lastDay(f)) / 7) * 7;
  const cells = Array.from({ length: n }, (_, i) => addDays(start, i));
  const cellH = Math.max(58, Math.min(104, width * 0.09));
  const weeks = Array.from({ length: n / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', gap: 4 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {s.weekdaysShort.map((d) => (
          <T key={d} style={{ flex: 1, textAlign: 'center', fontSize: 13, lineHeight: 18, color: color.soft, paddingBottom: 4 }}>
            {d}
          </T>
        ))}
      </View>
      {weeks.map((w) => (
        <View key={w[0]} style={{ flexDirection: 'row', gap: 4 }}>
          {w.map((k) => {
            const d = fromKey(k),
              L = dayItems(items, k),
              cnt = L.length,
              out = d.getMonth() !== c.getMonth(),
              isToday = k === today;
            return (
              <Btn
                key={k}
                onPress={() => onPick(k)}
                accessibilityLabel={s.dayLabel(largo(k), cnt)}
                style={{ flex: 1, minWidth: 0, minHeight: cellH, borderRadius: 18, padding: narrow ? 3 : 5, justifyContent: 'flex-start', alignItems: 'stretch', gap: 3, overflow: 'hidden' }}
              >
                <View style={{ minWidth: 36, minHeight: 34, paddingHorizontal: 3, borderRadius: 13, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', backgroundColor: isToday ? color.wine : undefined }}>
                  <T style={{ fontFamily: font.medium, fontSize: 16, lineHeight: 20, color: isToday ? '#fff' : out ? color.out : color.ink }}>{d.getDate()}</T>
                </View>
                {narrow ? (
                  cnt ? <T style={{ fontFamily: font.semibold, fontSize: 13, lineHeight: 18, color: color.hot, textAlign: 'center' }}>{cnt}</T> : null
                ) : (
                  <>
                    {L.slice(0, 3).map((x) => (
                      <T key={x.id} numberOfLines={1} style={{ fontSize: 13, lineHeight: 17.5, backgroundColor: color.tint, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 1, overflow: 'hidden' }}>
                        {x.t}
                      </T>
                    ))}
                    {cnt > 3 ? (
                      <T numberOfLines={1} style={{ fontSize: 13, lineHeight: 17.5, backgroundColor: color.tint, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 1, overflow: 'hidden' }}>
                        {s.more(cnt - 3)}
                      </T>
                    ) : null}
                  </>
                )}
              </Btn>
            );
          })}
        </View>
      ))}
    </View>
  );
}
