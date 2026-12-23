// "Qué puedo decir": the prototype's <details> block.
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, T } from './ui';
import { color, font } from '@/theme';
import { s } from '@/strings';

export function Help({ wide }: { wide: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ marginVertical: 22 }}>
      <Btn onPress={() => setOpen(!open)} accessibilityState={{ expanded: open }} style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center' }}>
        <T style={{ fontFamily: font.semibold, fontSize: 15, color: color.hot }}>{s.helpTitle}</T>
        <T style={{ fontSize: 20, color: color.hot, marginLeft: 8 }}>{open ? '–' : '+'}</T>
      </Btn>
      {open ? (
        <View style={{ marginTop: 8, flexDirection: wide ? 'row' : 'column', flexWrap: 'wrap', gap: 16, columnGap: 24 }}>
          {s.help.map(([dt, dd]) => (
            <View key={dt} style={wide ? { flexBasis: 280, flexGrow: 1 } : null}>
              <T style={{ fontSize: 14, lineHeight: 21, color: color.soft }}>{dt}</T>
              <T>{dd}</T>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
