import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, BackHandler, Easing, StatusBar, StyleSheet, useAnimatedValue, useWindowDimensions, View } from 'react-native';
import { PaperProvider } from 'react-native-paper';
import * as SecureStore from 'expo-secure-store';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { HomeBox, resolveCollection, type Connection, type Entity, type Named, type Place } from './api';
import { Details, Items, Places, Tags } from './Browse';
import { ConnectionForm } from './Connection';
import { Editor } from './Editor';
import { Navigation, tabOrder, type Kind, type Tab } from './Navigation';
import { c, errorText, s, Status, theme } from './ui';

const STORAGE = 'homebox.connection.v1';
type Page =
  | { screen: 'home' }
  | { screen: 'place'; place: Place }
  | { screen: 'tag'; tag: Named; key: number }
  | { screen: 'details'; id: string }
  | { screen: 'editor'; kind: Kind; original?: Entity };
function useItemFilters() {
  const [query, setQuery] = useState('');
  const [number, setNumber] = useState(1);
  const search = useCallback((value: string) => {
    setQuery(value);
    setNumber(1);
  }, []);
  return { query, search, page: number, move: setNumber };
}

function TagItems({ api, tag, select, back, revision }: {
  api: HomeBox; tag: Named; select: (id: string) => void; back: () => void; revision: number;
}) {
  const filters = useItemFilters();
  return <Items key={revision} api={api} tag={tag} select={select} back={back} {...filters} />;
}

function Workspace({
  connection,
  collection,
  connect,
  forget,
}: {
  connection: Connection;
  collection: Named;
  connect: (value: Connection, selected?: Named) => Promise<void>;
  forget: () => Promise<void>;
}) {
  const [tab, setTab] = useState<Tab>('items');
  const [outgoing, setOutgoing] = useState<Tab | null>(null);
  const { width } = useWindowDimensions();
  const tabProgress = useAnimatedValue(1);
  const reduceMotion = useRef(true);
  useEffect(() => {
    let mounted = true;
    function update(enabled: boolean) {
      reduceMotion.current = enabled;
      if (enabled) {
        tabProgress.setValue(1);
        setOutgoing(null);
      }
    }
    void AccessibilityInfo.isReduceMotionEnabled().then(enabled => { if (mounted) update(enabled); });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', update);
    return () => {
      mounted = false;
      subscription.remove();
      tabProgress.stopAnimation();
    };
  }, [tabProgress]);
  const changeTab = useCallback((next: Tab) => {
    if (next === tab) return;
    setOutgoing(reduceMotion.current ? null : tab);
    setTab(next);
  }, [tab]);
  useLayoutEffect(() => {
    if (!outgoing) {
      tabProgress.setValue(1);
      return;
    }
    tabProgress.setValue(0);
    const slide = Animated.timing(tabProgress, {
      toValue: 1, duration: 230, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    });
    slide.start(({ finished }) => {
      if (finished) setOutgoing(null);
    });
    return () => slide.stop();
  }, [tab, outgoing, tabProgress]);
  const [stack, setStack] = useState<Page[]>([{ screen: 'home' }]);
  const page = stack[stack.length - 1];
  const nextTagKey = useRef(0);
  function push(next: Page) {
    setStack((previous) => [...previous, next]);
  }
  const back = useCallback(() => {
    setStack((previous) => (previous.length > 1 ? previous.slice(0, -1) : previous));
  }, []);
  const [open, setOpen] = useState(false);
  const [expired, setExpired] = useState(false);
  const [itemRevision, setItemRevision] = useState(0);
  const inventory = useItemFilters();
  const location = useItemFilters();
  const api = useMemo(
    () =>
      new HomeBox(connection, () => {
        setExpired(true);
        setOpen(false);
        setOutgoing(null);
        setTab('settings');
        setStack([{ screen: 'home' }]);
      }),
    [connection],
  );
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (open) {
        setOpen(false);
        return true;
      }
      if (page.screen === 'editor') return false; // Editor also guards saves and photo uploads.
      if (page.screen !== 'home') {
        back();
        return true;
      }
      if (tab !== 'items' && !expired) {
        changeTab('items');
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [page, tab, open, expired, back, changeTab]);
  function openTag(tag: Named) {
    push({ screen: 'tag', tag, key: nextTagKey.current++ });
  }
  function itemDeleted(id: string) {
    setItemRevision(n => n + 1);
    setStack(previous => previous.filter(entry =>
      !(entry.screen === 'details' && entry.id === id) &&
      !(entry.screen === 'editor' && entry.original?.id === id)
    ));
  }
  function done(kind: Kind, id: string) {
    if (kind === 'item') setItemRevision(n => n + 1);
    if (page.screen === 'editor' && page.original) {
      back();
    } else if (kind === 'item') {
      setTab('items');
      setStack([{ screen: 'home' }, { screen: 'details', id }]);
    } else {
      setTab(kind === 'place' ? 'places' : 'tags');
      setStack([{ screen: 'home' }]);
    }
  }
  const distance = outgoing && tabOrder.indexOf(tab) < tabOrder.indexOf(outgoing) ? -width : width;
  const home = page.screen === 'home';
  return (
    <SafeAreaView
      style={s.fill}
      edges={home && !expired ? ['top', 'left', 'right'] : ['top', 'bottom', 'left', 'right']}
    >
      <View style={[s.fill, { overflow: 'hidden' }]} importantForAccessibility={open ? 'no-hide-descendants' : 'auto'}>
        {page.screen === 'details' && (
          <Details
            api={api}
            id={page.id}
            back={back}
            edit={(original) => push({ screen: 'editor', kind: 'item', original })}
            openTag={openTag}
            deleted={() => itemDeleted(page.id)}
          />
        )}
        {page.screen === 'editor' && (
          <Editor
            api={api}
            kind={page.kind}
            original={page.original}
            deleted={() => { if (page.original) itemDeleted(page.original.id); }}
            back={back}
            done={(id) => done(page.kind, id)}
          />
        )}
        {tabOrder.map(screen => {
          const current = screen === tab;
          const visible = home && (current || screen === outgoing);
          const keepTree = current && screen === 'places' && stack.some(entry => entry.screen === 'place');
          const keepTags = current && screen === 'tags' && stack.some(entry => entry.screen === 'tag');
          if (!visible && !keepTree && !keepTags) return null;
          const translateX = home && outgoing ? tabProgress.interpolate({
            inputRange: [0, 1], outputRange: current ? [distance, 0] : [0, -distance],
          }) : 0;
          return (
            <Animated.View key={screen} pointerEvents={current ? 'auto' : 'none'}
              importantForAccessibility={current && visible ? 'auto' : 'no-hide-descendants'}
              style={[StyleSheet.absoluteFill, s.fill, { display: visible ? 'flex' : 'none', transform: [{ translateX }] }]}>
              {screen === 'items' && (
                <Items api={api} {...inventory} select={id => push({ screen: 'details', id })} />
              )}
              {screen === 'places' && (
                <Places api={api} open={place => {
                  location.search('');
                  push({ screen: 'place', place });
                }} />
              )}
              {screen === 'tags' && <Tags api={api} openTag={openTag} />}
              {screen === 'settings' && (
                <ConnectionForm previous={connection} collection={collection} expired={expired} connect={connect} forget={forget} />
              )}
            </Animated.View>
          );
        })}
        {page.screen === 'place' && (
          <Items api={api} place={page.place} back={back} {...location}
            select={(id) => push({ screen: 'details', id })} />
        )}
        {stack.map(entry => entry.screen === 'tag' && (
          <View key={entry.key} style={entry === page ? s.fill : { display: 'none' }}>
            <TagItems api={api} tag={entry.tag} revision={itemRevision} back={back}
              select={(id) => push({ screen: 'details', id })} />
          </View>
        ))}
      </View>
      {home && !expired && (
        <Navigation
          tab={tab}
          change={changeTab}
          tabProgress={tabProgress}
          open={open}
          setOpen={setOpen}
          create={(kind) => push({ screen: 'editor', kind })}
        />
      )}
    </SafeAreaView>
  );
}

export default function App() {
  const [connection, setConnection] = useState<Connection | null>(null);
  const [collection, setCollection] = useState<Named | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const connect = useCallback(async (value: Connection, selected?: Named) => {
    const active = selected ?? await resolveCollection(value);
    const scoped = { ...value, collectionId: active.id };
    await SecureStore.setItemAsync(STORAGE, JSON.stringify(scoped));
    setConnection(scoped);
    setCollection(active);
    setError('');
    setRevision(n => n + 1);
  }, []);
  const restore = useCallback(async () => {
    setError('');
    try {
      const stored = await SecureStore.getItemAsync(STORAGE);
      if (stored) {
        const parsed = JSON.parse(stored) as Connection;
        if (typeof parsed.base === 'string' && typeof parsed.key === 'string') {
          setConnection(parsed);
          try {
            await connect(parsed);
          } catch (err) {
            setError(errorText(err));
          }
        }
      }
      setReady(true);
    } catch (err) {
      setError(errorText(err));
    }
  }, [connect]);
  useEffect(() => {
    void restore();
  }, [restore]);
  async function forget() {
    await SecureStore.deleteItemAsync(STORAGE);
    setConnection(null);
    setCollection(null);
    setError('');
  }
  return (
    <SafeAreaProvider>
      <PaperProvider theme={theme}>
        <StatusBar barStyle="dark-content" />
        {!ready ? (
          <SafeAreaView style={s.fill}>
            <Status loading={!error} error={error} retry={restore} />
          </SafeAreaView>
        ) : connection && collection ? (
          <Workspace key={revision} connection={connection} collection={collection} connect={connect} forget={forget} />
        ) : (
          <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
            <ConnectionForm previous={connection} connectionError={error} expired={false} connect={connect} forget={connection ? forget : undefined} />
          </SafeAreaView>
        )}
      </PaperProvider>
    </SafeAreaProvider>
  );
}
