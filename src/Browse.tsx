import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { FlatList, Image, Pressable, ScrollView, View } from 'react-native';
import { Chip, IconButton, Menu, Searchbar, Text } from 'react-native-paper';
import { SavedPhotos } from './SavedPhotos';
import { ItemPages } from './itemPages';
import { PlaceTree } from './PlaceTree';
import { HomeBox, type Entity, type Named, type Place, type Summary } from './api';
import { ActionFab, confirmItemRemoval, c, errorText, ErrorLine, Header, Icon, s, Status, useLoad } from './ui';

function Thumbnail({ api, item }: { api: HomeBox; item: Summary }) {
  const file = item.thumbnailId || item.imageId;
  return (
    <View
      style={{
        width: 54,
        height: 54,
        backgroundColor: c.soft,
        borderRadius: 12,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name="package-variant" />
      {file && (
        <Image source={api.image(item.id, file)} style={{ width: 54, height: 54, position: 'absolute' }} />
      )}
    </View>
  );
}
export function Items({
  api,
  active,
  revision,
  select,
  place,
  tag,
  back,
}: {
  api: HomeBox;
  active: boolean;
  revision: number;
  select: (item: string) => void;
  place?: Place;
  tag?: Named;
  back?: () => void;
}) {
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim()), 280);
    return () => clearTimeout(timer);
  }, [input]);
  const placeId = place?.id;
  const tagId = tag?.id;
  const pages = useMemo(() => new ItemPages(page => api.items(query, page, placeId, tagId)),
    [api, query, placeId, tagId, revision]);
  const result = useSyncExternalStore(pages.subscribe, pages.snapshot);
  useEffect(() => {
    if (active && pages.snapshot().total === undefined) void pages.more();
  }, [active, pages]);
  return (
    <View style={s.fill}>
      <Header title={tag?.name ?? place?.name ?? '物品'} back={back} action={result.total !== undefined && <Chip compact>{result.total} 件</Chip>} />
      <View style={{ paddingHorizontal: 18, paddingBottom: 12 }}>
        {place && place.depth > 0 && <Text style={[s.subtitle, { marginBottom: 8 }]}>{place.path}</Text>}
        <Searchbar
          accessibilityLabel="搜索物品"
          placeholder="搜索名称或 #资产编号"
          value={input}
          onChangeText={setInput}
          style={{ backgroundColor: '#E9EEE5' }}
        />
      </View>
      <FlatList
        key={JSON.stringify([query, placeId, tagId, revision])}
        data={result.items}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 24, gap: 8 }}
        keyboardShouldPersistTaps="handled"
        refreshing={result.loading === 'refresh' && result.items.length > 0}
        onRefresh={pages.refresh}
        onEndReached={active && input.trim() === query ? pages.more : undefined}
        onEndReachedThreshold={0.4}
        ListEmptyComponent={
          <Status loading={result.loading === 'refresh' || (result.total === undefined && !result.error)}
            error={result.error} retry={pages.retry}
            empty={query ? '没有匹配的物品' : tag ? '这个标签下还没有物品' : place ? '这个地点还没有物品' : '库存为空，点下方加号新增物品'} />
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={item.name}
            android_ripple={{ color: c.soft }}
            onPress={() => select(item.id)}
            style={[s.card, s.row, { padding: 12 }]}
          >
            <Thumbnail api={api} item={item} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text variant="titleMedium" numberOfLines={2}>
                {item.name}
              </Text>
              <Text style={s.subtitle} numberOfLines={1}>
                {item.archived && '已归档 · '}{item.parent?.name || '#' + item.assetId}
              </Text>
            </View>
            <Text style={{ color: c.accent, fontWeight: '700' }}>× {item.quantity}</Text>
            <Icon name="chevron-right" size={17} color={c.muted} />
          </Pressable>
        )}
        ListFooterComponent={
          result.items.length > 0 && (result.loading === 'append' || result.error)
            ? <Status loading={result.loading === 'append'} error={result.error} retry={pages.retry} />
            : undefined
        }
      />
    </View>
  );
}

export function Places({ api, open }: { api: HomeBox; open: (place: Place) => void }) {
  const state = useLoad(useCallback(() => api.places(), [api]));
  return (
    <View style={s.fill}>
      <Header title="地点" />
      <PlaceTree places={state.data ?? []} onSelect={open} onRefresh={state.retry} refreshing={state.loading}
        empty={<Status {...state} empty="还没有地点，点下方加号添加" />} />
    </View>
  );
}

export function Tags({ api, openTag }: { api: HomeBox; openTag: (tag: Named) => void }) {
  const state = useLoad(useCallback(() => api.tags(), [api]));
  return (
    <View style={s.fill}>
      <Header title="标签" />
      <FlatList
        data={state.data ?? []}
        refreshing={state.loading}
        onRefresh={state.retry}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, gap: 8 }}
        ListEmptyComponent={<Status {...state} empty="还没有标签，点下方加号添加" />}
        renderItem={({ item }) => (
          <Pressable style={[s.card, s.row]} accessibilityRole="button" accessibilityLabel={item.name}
            android_ripple={{ color: c.soft }} onPress={() => openTag(item)}>
            <Icon name="tag-outline" color={/^#[a-f\d]{6}$/i.test(item.color) ? item.color : c.accent} />
            <View style={{ flex: 1 }}>
              <Text variant="titleMedium">{item.name}</Text>
              {!!item.description && <Text style={s.subtitle}>{item.description}</Text>}
            </View>
            <Icon name="chevron-right" size={17} color={c.muted} />
          </Pressable>
        )}
      />
    </View>
  );
}

function LocationPath({ api, location }: { api: HomeBox; location: Named }) {
  const id = location.id;
  const path = useLoad(useCallback(() => api.locationPath(id), [api, id]));
  return (
    <>
      <Text selectable style={{ flex: 1 }}>{path.data || location.name}</Text>
      {path.error && <IconButton icon="refresh" accessibilityLabel="重新加载地点路径" onPress={path.retry} />}
    </>
  );
}

export function Details({
  api,
  id,
  back,
  edit,
  deleted,
  openTag,
}: {
  api: HomeBox;
  id: string;
  back: () => void;
  edit: (e: Entity) => void;
  deleted: () => void;
  openTag: (tag: Named) => void;
}) {
  const state = useLoad(useCallback(() => api.get(id), [api, id]));
  const [menu, setMenu] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const item = state.data;
  function confirmDelete() {
    setMenu(false);
    if (!item) return;
    confirmItemRemoval(item.name, async () => {
      setBusy(true);
      try {
        await api.remove(id);
        deleted();
      } catch (e) { setError(errorText(e)); }
      finally { setBusy(false); }
    });
  }
  return (
    <View style={s.fill}>
      <Header
        title="物品详情"
        back={back}
        action={
          item && (
            <Menu
              visible={menu}
              onDismiss={() => setMenu(false)}
              anchor={
                <IconButton
                  icon="dots-horizontal"
                  accessibilityLabel="更多操作"
                  disabled={busy}
                  onPress={() => setMenu(true)}
                />
              }
            >
              <Menu.Item title="删除物品" leadingIcon="trash-can-outline" onPress={confirmDelete} />
            </Menu>
          )
        }
      />
      <Status {...state} />
      {item && (
        <>
          <ScrollView contentContainerStyle={[s.pad, { paddingBottom: 92 }]}>
            <View style={s.card}>
              <Text style={s.subtitle}>#{item.assetId}</Text>
              <Text variant="headlineMedium" style={{ color: c.ink }}>
                {item.name}
              </Text>
              <View style={s.row}>
                <Icon name="counter" size={19} />
                <Text>数量　{item.quantity}</Text>
              </View>
              <View style={s.row}>
                <Icon name="map-marker-outline" size={19} />
                {item.location
                  ? <LocationPath key={item.location.id} api={api} location={item.location} />
                  : <Text>未设置地点</Text>}
              </View>
            </View>
            {!!item.tags?.length && (
              <View style={[s.row, { flexWrap: 'wrap' }]}>
                {item.tags.map(tag => (
                  <Chip compact key={tag.id} icon="tag-outline" accessibilityLabel={tag.name}
                    onPress={() => openTag(tag)}>{tag.name}</Chip>
                ))}
              </View>
            )}
            {!!item.description && (
              <View style={s.card}>
                <Text variant="titleMedium">描述</Text>
                <Text selectable>{item.description}</Text>
              </View>
            )}
            <SavedPhotos api={api} itemId={item.id} attachments={item.attachments} />
            <ErrorLine message={error} />
          </ScrollView>
          <ActionFab icon="pencil-outline" label="编辑物品" disabled={busy} press={() => edit(item)} />
        </>
      )}
    </View>
  );
}
