import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { DIA, addDays, dayItems, fromKey, hora, isDone, repText, type Item, type Items } from '@core';
import { Icon } from './Icon';
import { Btn, T } from './ui';
import { color, font, radius } from '@/theme';
import { s } from '@/strings';

type Props = {
  items: Items;
  mondayKey: string;
  today: string;
  hot: ReadonlySet<string>;
  wide: boolean;
  onDone: (x: Item, day: string) => void;
  onDelete: (x: Item, day: string) => void;
};

export function WeekView(p: Props) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(p.mondayKey, i));
  return (
    <View style={p.wide ? { flexDirection: 'row', gap: 8 } : null}>
      {days.map((k, i) => (
        <Day key={k} k={k} first={i === 0} {...p} />
      ))}
    </View>
  );
}

function Day({ k, first, items, today, hot, wide, onDone, onDelete }: Props & { k: string; first: boolean }) {
  const d = fromKey(k),
    isToday = k === today,
    list = dayItems(items, k);
  const badge = (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={s.dayHeader(`${DIA[d.getDay()]} ${d.getDate()}`, isToday)}
      style={{ alignItems: 'center', marginBottom: wide ? 14 : 0 }}
    >
      <View
        style={{
          minWidth: 42,
          minHeight: 40,
          paddingHorizontal: 4,
          borderRadius: radius.badge,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 1,
          backgroundColor: isToday ? color.wine : undefined,
        }}
      >
        <T style={{ fontFamily: font.medium, fontSize: 20, lineHeight: 24, color: isToday ? '#fff' : color.ink }}>{d.getDate()}</T>
      </View>
      <T style={{ fontFamily: font.medium, fontSize: 13, lineHeight: 16, color: color.soft, textAlign: 'center' }}>{DIA[d.getDay()]}</T>
    </View>
  );
  const rows = list.length ? (
    <View>
      {list.map((x) => (
        <Row key={x.id} x={x} k={k} hot={hot.has(x.id)} wide={wide} isTodayCol={isToday} onDone={onDone} onDelete={onDelete} />
      ))}
    </View>
  ) : (
    <T style={{ color: color.soft, fontSize: 15, alignSelf: wide ? 'center' : 'auto' }}>{s.free}</T>
  );
  if (wide)
    return (
      <View style={{ flex: 1, minWidth: 0, borderRadius: radius.card, paddingVertical: 16, paddingHorizontal: 8, minHeight: 320, backgroundColor: isToday ? color.tint : undefined }}>
        {badge}
        {rows}
      </View>
    );
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 16,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: color.line,
        paddingVertical: 12,
        minHeight: 70,
      }}
    >
      <View style={{ width: 54 }}>{badge}</View>
      <View style={{ flex: 1, minWidth: 0, justifyContent: 'center' }}>{rows}</View>
    </View>
  );
}

function Row({ x, k, hot, wide, isTodayCol, onDone, onDelete }: { x: Item; k: string; hot: boolean; wide: boolean; isTodayCol: boolean; onDone: Props['onDone']; onDelete: Props['onDelete'] }) {
  const done = isDone(x, k);
  // Wide screens hide the delete button until the item is tapped, like the prototype's hover.
  const [open, setOpen] = useState(false);
  const bg = hot ? (wide && isTodayCol ? '#fff' : color.tint) : undefined;
  const textColor = done ? color.soft : color.ink;
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', minHeight: 46, borderRadius: radius.row, backgroundColor: bg }}
      accessibilityActions={wide ? [{ name: 'delete', label: s.remove(x.t) }] : undefined}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === 'delete' && onDelete(x, k)}
    >
      <Btn
        onPress={() => onDone(x, k)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={done ? s.markPending(x.t) : s.markDone(x.t)}
        hitSlop={{ left: 4, right: wide ? 10 : 4, top: 0, bottom: 0 }}
        style={{ width: wide ? 30 : 36, minWidth: 0, alignSelf: 'stretch' }}
      >
        {done ? (
          <View style={{ width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: color.soft }} />
        ) : (
          <View style={{ width: 21, height: 21, borderRadius: 11, backgroundColor: '#cf17592b', alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: color.hot }} />
          </View>
        )}
      </Btn>
      <Pressable
        disabled={!wide}
        onPress={() => setOpen(!open)}
        accessible={false}
        style={{ flex: 1, minWidth: 0, paddingVertical: 5, paddingHorizontal: 2 }}
      >
        {x.h ? <T style={{ fontSize: 13, lineHeight: 18, fontFamily: font.semibold, color: color.hot }}>{hora(x.h)}</T> : null}
        <T style={{ fontSize: wide ? 16 : 17, lineHeight: wide ? 21 : 22, color: textColor, textDecorationLine: done ? 'line-through' : 'none' }}>{x.t}</T>
        {x.rep ? <T style={{ fontSize: 13, lineHeight: 18, fontFamily: font.semibold, color: color.hot }}>{repText(x)}</T> : null}
        {wide && open ? (
          <Btn onPress={() => onDelete(x, k)} accessibilityLabel={s.remove(x.t)} style={{ alignSelf: 'flex-start' }}>
            <Icon name="trash" size={18} color={color.soft} />
          </Btn>
        ) : null}
      </Pressable>
      {wide ? null : (
        <Btn onPress={() => onDelete(x, k)} accessibilityLabel={s.remove(x.t)} style={{ width: 40, alignSelf: 'stretch' }}>
          <Icon name="trash" color={color.soft} />
        </Btn>
      )}
    </View>
  );
}
