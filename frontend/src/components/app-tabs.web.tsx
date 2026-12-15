import {
  TabList,
  TabSlot,
  TabTrigger,
  Tabs,
  type TabListProps,
  type TabTriggerSlotProps,
} from 'expo-router/ui';
import type { ComponentProps } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/labassist';

export default function AppTabs() {
  return (
    <Tabs>
      <TabSlot style={styles.slot} />
      <TabList asChild>
        <WebTabList>
          <TabTrigger name="index" href="/" asChild>
            <TabButton glyph="⌂">Beranda</TabButton>
          </TabTrigger>
          <TabTrigger name="schedule" href="/schedule" asChild>
            <TabButton glyph="◫">Jadwal</TabButton>
          </TabTrigger>
          <TabTrigger name="history" href="/history" asChild>
            <TabButton glyph="◷">Riwayat</TabButton>
          </TabTrigger>
          <TabTrigger name="profile" href="/profile" asChild>
            <TabButton glyph="◉">Profil</TabButton>
          </TabTrigger>
        </WebTabList>
      </TabList>
    </Tabs>
  );
}

type TabButtonProps = Omit<TabTriggerSlotProps, 'ref'> &
  Pick<ComponentProps<typeof Pressable>, 'ref'> & {
    glyph: string;
  };

function TabButton({ children, isFocused, glyph, ...props }: TabButtonProps) {
  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityState={{ selected: Boolean(isFocused) }}
      style={({ pressed }) => [styles.tabItem, pressed && styles.tabPressed]}>
      <View style={[styles.indicator, isFocused && styles.indicatorActive]} />
      <Text style={[styles.tabGlyph, isFocused && styles.tabGlyphActive]}>{glyph}</Text>
      <Text style={[styles.tabLabel, isFocused && styles.tabLabelActive]}>{children}</Text>
    </Pressable>
  );
}

function WebTabList(props: TabListProps) {
  const safeBottomStyle =
    Platform.OS === 'web'
      ? ({ paddingBottom: 'max(8px, env(safe-area-inset-bottom))' } as unknown as object)
      : undefined;

  return (
    <View {...props} style={[styles.barWrapper, safeBottomStyle]}>
      <View style={styles.barInner}>{props.children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: {
    flex: 1,
  },
  barWrapper: {
    position: 'fixed' as unknown as 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 50,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    paddingTop: 6,
    paddingBottom: 8,
  },
  barInner: {
    width: '100%',
    maxWidth: 540,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 4,
  },
  tabPressed: {
    opacity: 0.72,
  },
  indicator: {
    width: 22,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'transparent',
    marginBottom: 2,
  },
  indicatorActive: {
    backgroundColor: colors.green,
  },
  tabGlyph: {
    color: colors.softMuted,
    fontSize: 16,
    lineHeight: 18,
  },
  tabGlyphActive: {
    color: colors.greenDark,
  },
  tabLabel: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '600',
  },
  tabLabelActive: {
    color: colors.greenDark,
    fontWeight: '800',
  },
});
