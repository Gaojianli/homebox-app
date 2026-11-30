import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import type { Place } from './api';
import { visiblePlaces } from './placeRows';
import { c, Icon } from './ui';

type Props = {
  places: Place[];
  selected?: string;
  query?: string;
  onSelect: (place: Place) => void;
  onRefresh?: () => void;
  refreshing?: boolean;
  header?: React.ReactElement;
  empty: React.ReactElement;
};

export function PlaceTree({ places, selected, query = '', onSelect, onRefresh, refreshing, header, empty }: Props) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const rows = useMemo(() => visiblePlaces(places, expandedIds, query), [places, expandedIds, query]);
  const searching = !!query.trim();

  function toggle(id: string) {
    setExpandedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <FlatList
      data={rows}
      keyExtractor={(place) => place.id}
      refreshing={refreshing}
      onRefresh={onRefresh}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.list}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      renderItem={({ item }) => {
        const expanded = searching || expandedIds.has(item.id);
        const toggleable = item.hasChildren && !searching;
        
        const checked = selected === item.id;
        return (
          <View style={[styles.row, { paddingLeft: 4 + Math.min(item.depth, 7) * 14 }, checked && styles.selected]}>
            <View style={styles.disclosure}>
              {toggleable ? (
                <Pressable accessibilityRole="button" accessibilityLabel={(expanded ? '收起' : '展开') + item.name}
                  accessibilityState={{ expanded }} style={styles.disclosure} onPress={() => toggle(item.id)}>
                  <Icon name={expanded ? 'chevron-down' : 'chevron-right'} size={22} />
                </Pressable>
              ) : item.depth > 0 ? <View style={styles.elbow} /> : null}
            </View>
            <Pressable style={styles.label} onPress={() => onSelect(item)}
              accessibilityLabel={item.path}
              accessibilityRole="button"
              accessibilityState={selected !== undefined ? { selected: checked } : undefined}>
              <Icon name={item.hasChildren ? (expanded ? 'folder-open-outline' : 'folder-outline') : 'map-marker-outline'} size={21} />
              <Text style={styles.name} variant={item.depth === 0 ? 'titleMedium' : 'bodyLarge'}>{item.name}</Text>
              {checked && <Icon name="check" size={20} />}
            </Pressable>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 16, paddingBottom: 24 },
  row: { backgroundColor: c.paper, flexDirection: 'row', alignItems: 'center', minHeight: 50,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line },
  selected: { backgroundColor: c.soft },
  disclosure: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  elbow: { width: 10, height: 12, marginTop: -10, borderBottomWidth: 1, borderLeftWidth: 1, borderColor: c.line },
  label: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingVertical: 6, paddingRight: 12, gap: 9 },
  name: { flex: 1, color: c.ink },
});
