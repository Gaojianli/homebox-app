import React, { useEffect, useRef } from 'react';
import { Animated, BackHandler, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Portal, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { c, Icon, type Glyph } from './ui';

export const tabOrder = ['items', 'places', 'tags', 'settings'] as const;
export type Tab = (typeof tabOrder)[number];
export type Kind = 'item' | 'place' | 'tag';
export const titles: Record<Tab, string> = { items: '物品', places: '地点', tags: '标签', settings: '设置' };
const icons: Record<Tab, Glyph> = {
  items: 'package-variant',
  places: 'map-marker-outline',
  tags: 'tag-outline',
  settings: 'cog-outline',
};
const actions: { kind: Kind; label: string; icon: Glyph; x: number; y: number }[] = [
  { kind: 'item', label: '新增物品', icon: icons.items, x: -0.86, y: 0.57 },
  { kind: 'place', label: '新增地点', icon: icons.places, x: 0, y: 1.18 },
  { kind: 'tag', label: '新增标签', icon: icons.tags, x: 0.86, y: 0.57 },
];

export function Navigation({
  tab,
  change,
  tabProgress,
  open,
  setOpen,
  create,
}: {
  tab: Tab;
  change: (t: Tab) => void;
  tabProgress: Animated.Value;
  open: boolean;
  setOpen: (v: boolean) => void;
  create: (k: Kind) => void;
}) {
  const { width, height } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const progress = useRef(new Animated.Value(0)).current;
  const radius = Math.min(152, (width - 94) / 2, (height - 130) / 1.5);
  useEffect(() => {
    Animated.timing(progress, { toValue: open ? 1 : 0, duration: 160, useNativeDriver: true }).start();
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [open, progress, setOpen]);
  function toggle(overlay: boolean) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={overlay ? '收起新增菜单' : '展开新增菜单'}
        accessibilityState={{ expanded: overlay }}
        onPress={() => setOpen(!open)}
        style={[
          styles.plus,
          overlay ? { position: 'absolute', bottom: bottom + 11, alignSelf: 'center' } : { marginTop: -12 },
        ]}
      >
        <Animated.View
          style={{
            transform: [
              { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] }) },
            ],
          }}
        >
          <Icon name="plus" color="white" size={37} />
        </Animated.View>
      </Pressable>
    );
  }
  function entry(t: Tab) {
    const active = tab === t;
    return (
      <Pressable
        accessibilityRole="tab"
        accessibilityLabel={titles[t]}
        accessibilityState={{ selected: active }}
        onPress={() => change(t)}
        style={styles.tab}
      >
        <View style={styles.indicator}>
          {active && (
            <Animated.View pointerEvents="none" style={[styles.highlight, {
              opacity: tabProgress,
              transform: [{ scale: tabProgress.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }],
            }]} />
          )}
          <Icon name={icons[t]} color={active ? c.accent : c.muted} />
        </View>
        <Text
          style={{ fontSize: 12, color: active ? c.accent : c.muted, fontWeight: active ? '700' : '400' }}
        >
          {titles[t]}
        </Text>
      </Pressable>
    );
  }
  return (
    <>
      <View
        importantForAccessibility={open ? 'no-hide-descendants' : 'auto'}
        style={[styles.bar, { paddingBottom: bottom, height: 68 + bottom }]}
      >
        {entry('items')}
        {entry('places')}
        {toggle(false)}
        {entry('tags')}
        {entry('settings')}
      </View>
      {open && (
        <Portal>
          <View accessibilityViewIsModal style={StyleSheet.absoluteFill}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="关闭菜单"
              onPress={() => setOpen(false)}
              style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(14,32,25,0.58)' }]}
            />
            {actions.map((a) => (
              <Animated.View
                key={a.kind}
                style={{
                  position: 'absolute',
                  left: width / 2 - 45,
                  bottom: bottom + 78,
                  opacity: progress,
                  transform: [
                    { translateX: Animated.multiply(progress, a.x * radius) },
                    { translateY: Animated.multiply(progress, -a.y * radius) },
                  ],
                }}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={a.label}
                  style={{ alignItems: 'center', width: 90, gap: 6 }}
                  onPress={() => {
                    setOpen(false);
                    create(a.kind);
                  }}
                >
                  <View style={[styles.action, a.kind === 'item' && { backgroundColor: c.amber }]}>
                    <Icon name={a.icon} size={27} />
                  </View>
                  <Text style={{ color: 'white', fontWeight: '700' }}>{a.label}</Text>
                </Pressable>
              </Animated.View>
            ))}
            {toggle(true)}
          </View>
        </Portal>
      )}
    </>
  );
}
const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.paper,
    borderTopColor: c.line,
    borderTopWidth: 1,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, height: 62 },
  indicator: { width: 36, height: 36, borderRadius: 18, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  highlight: { ...StyleSheet.absoluteFill, borderRadius: 18, backgroundColor: c.soft },
  plus: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: c.accent,
    elevation: 3,
  },
  action: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: c.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
