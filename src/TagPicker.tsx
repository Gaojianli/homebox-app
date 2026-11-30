import React, { useCallback, useState } from 'react';
import { FlatList, Keyboard, Modal, Pressable, View } from 'react-native';
import { Button, Checkbox, Searchbar, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HomeBox, type Named } from './api';
import { c, Header, Icon, s, Status, useLoad } from './ui';

type Props = {
  api: HomeBox;
  selected: Named[];
  change: (tags: Named[]) => void;
  disabled: boolean;
};

export function TagPicker({ api, selected, change, disabled }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="选择标签" disabled={disabled}
        style={s.card} onPress={() => { Keyboard.dismiss(); setOpen(true); }}>
        <Text style={s.subtitle}>标签</Text>
        <View style={s.row}>
          <Icon name="tag-multiple-outline" size={20} />
          <Text style={{ flex: 1 }}>{selected.length ? selected.map(t => t.name).join('、') : '选择标签（可多选）'}</Text>
          <Icon name="chevron-down" size={20} />
        </View>
      </Pressable>
      {open && <Modal visible animationType="slide" onRequestClose={() => setOpen(false)}>
        <TagChoices api={api} initial={selected} cancel={() => setOpen(false)}
          apply={tags => { change(tags); setOpen(false); }} />
      </Modal>}
    </>
  );
}

function TagChoices({ api, initial, apply, cancel }: {
  api: HomeBox; initial: Named[]; apply: (tags: Named[]) => void; cancel: () => void;
}) {
  const [chosen, setChosen] = useState(initial);
  const [query, setQuery] = useState('');
  const result = useLoad(useCallback(() => api.tags(), [api]));
  const matching = (result.data ?? []).filter(tag => tag.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <SafeAreaView style={s.fill}>
      <Header title="选择标签" back={cancel} />
      <Searchbar placeholder="搜索标签" value={query} onChangeText={setQuery} style={{ marginHorizontal: 16 }} />
      <FlatList data={matching} keyExtractor={tag => tag.id} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16 }}
        ListEmptyComponent={<Status {...result} empty={query ? '没有匹配的标签' : '还没有标签，可通过底部加号新增'} />}
        renderItem={({ item }) => {
          const checked = chosen.some(t => t.id === item.id);
          return <Checkbox.Item label={item.name} status={checked ? 'checked' : 'unchecked'} color={c.accent}
            onPress={() => setChosen(current => current.some(t => t.id === item.id)
              ? current.filter(t => t.id !== item.id) : [...current, item])} />;
        }} />
      <View style={s.bottom}><Button mode="contained" onPress={() => apply(chosen)}>完成（{chosen.length}）</Button></View>
    </SafeAreaView>
  );
}
