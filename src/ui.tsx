import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, FAB, MD3LightTheme, Text, TextInput } from 'react-native-paper';
import MaterialIcon from '@expo/vector-icons/MaterialCommunityIcons';

export const c = {
  ink: '#18382E',
  accent: '#205D49',
  soft: '#E1EDD9',
  bg: '#F7F8F2',
  paper: '#FFFFFF',
  line: '#D9E1D6',
  muted: '#56695E',
  amber: '#F8E5A9',
  danger: '#A23430',
};
export const theme = {
  ...MD3LightTheme,
  roundness: 3,
  colors: {
    ...MD3LightTheme.colors,
    primary: c.accent,
    secondary: c.muted,
    primaryContainer: c.soft,
    secondaryContainer: c.soft,
    background: c.bg,
    surface: c.paper,
    surfaceVariant: '#EBEFE7',
    onSurface: c.ink,
    onSurfaceVariant: c.muted,
    outline: '#84938A',
    error: c.danger,
  },
};
export const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: c.bg },
  pad: { padding: 20, gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  card: {
    backgroundColor: c.paper,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 16,
    padding: 16,
    gap: 10,
  },
  title: { color: c.ink, fontSize: 30, fontWeight: '700' },
  subtitle: { color: c.muted, fontSize: 14 },
  error: { color: c.danger, lineHeight: 21 },
  center: { padding: 28, alignItems: 'center', gap: 12 },
  bottom: {
    padding: 12,
    paddingHorizontal: 20,
    backgroundColor: c.paper,
    borderTopColor: c.line,
    borderTopWidth: 1,
  },
});
export type Glyph = keyof typeof MaterialIcon.glyphMap;
export function Icon({ name, size = 24, color = c.accent }: { name: Glyph; size?: number; color?: string }) {
  return <MaterialIcon name={name} size={size} color={color} />;
}
export function Header({
  title,
  back,
  action,
  disabled,
}: {
  title: string;
  back?: () => void;
  action?: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, gap: 5 }}>
      <View style={s.row}>
        {back ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="返回"
            disabled={disabled}
            onPress={back}
            style={{ minHeight: 44, minWidth: 48, justifyContent: 'center' }}
          >
            <Icon name="arrow-left" />
          </Pressable>
        ) : (
          <View style={[s.row, { gap: 7 }]}>
            <Icon name="package-variant" size={19} />
            <Text style={{ color: c.accent, fontWeight: '700', letterSpacing: 1 }}>Home Box</Text>
          </View>
        )}
      </View>
      <View style={[s.row, { justifyContent: 'space-between' }]}>
        <Text accessibilityRole="header" style={[s.title, { flex: 1 }]}>
          {title}
        </Text>
        {action}
      </View>
    </View>
  );
}
export function Field(props: React.ComponentProps<typeof TextInput>) {
  return <TextInput mode="outlined" outlineColor={c.line} style={{ backgroundColor: c.paper }} {...props} />;
}
export function ErrorLine({ message }: { message: string }) {
  return message ? (
    <Text accessibilityLiveRegion="polite" style={s.error}>
      {message}
    </Text>
  ) : null;
}
export function Status({
  loading,
  error,
  retry,
  empty,
}: {
  loading?: boolean;
  error?: string;
  retry?: () => void;
  empty?: string;
}) {
  if (!loading && !error && !empty) return null;
  return (
    <View style={s.center}>
      {loading ? (
        <ActivityIndicator />
      ) : error ? (
        <>
          <ErrorLine message={error} />
          {retry && <Button onPress={retry}>重试</Button>}
        </>
      ) : (
        <Text style={s.subtitle}>{empty}</Text>
      )}
    </View>
  );
}
export function errorText(err: unknown) {
  return err instanceof Error ? err.message : '操作失败，请重试。';
}
export function useLoad<T>(load: () => Promise<T>) {
  const [version, setVersion] = useState(0);
  const [state, set] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  const retry = useCallback(() => setVersion((n) => n + 1), []);
  useEffect(() => {
    let active = true;
    set({ loading: true });
    load().then(
      (data) => {
        if (active) set({ data, loading: false });
      },
      (err) => {
        if (active) set({ error: errorText(err), loading: false });
      },
    );
    return () => {
      active = false;
    };
  }, [load, version]);
  return { ...state, retry };
}

export function ActionFab({ icon, label, disabled, loading, press }: {
  icon: Glyph; label: string; disabled?: boolean; loading?: boolean; press: () => void;
}) {
  return <FAB icon={icon} accessibilityLabel={label} disabled={disabled} loading={loading}
    color="white" onPress={press}
    style={{ position: 'absolute', right: 20, bottom: 16, borderRadius: 28, backgroundColor: disabled ? c.muted : c.accent }} />;
}

export function confirmItemRemoval(name: string, remove: () => void) {
  Alert.alert('删除物品', '确定删除“' + name + '”？', [
    { text: '取消', style: 'cancel' },
    { text: '删除', style: 'destructive', onPress: remove },
  ]);
}
