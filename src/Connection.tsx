import React, { useCallback, useRef, useState } from 'react';
import { Alert, Keyboard, PermissionsAndroid, Platform, Pressable, ScrollView, View } from 'react-native';
import { Button, RadioButton, Text } from 'react-native-paper';
import { HomeBox, listCollections, normalizeBase, type Connection, type Named } from './api';
import { c, errorText, ErrorLine, Field, Header, Icon, s, Status, useLoad } from './ui';

function CollectionOptions({ connection, busy, choose }: {
  connection: Connection;
  busy: boolean;
  choose: (group: Named) => void;
}) {
  const groups = useLoad(useCallback(() => listCollections(connection), [connection]));
  return (
    <>
      <Status {...groups} />
      {groups.data?.map(group => (
        <RadioButton.Item key={group.id} label={group.name} value={group.id}
          status={connection.collectionId === group.id ? 'checked' : 'unchecked'}
          disabled={busy} onPress={() => choose(group)} />
      ))}
    </>
  );
}

export function ConnectionForm({
  previous,
  collection,
  connectionError = '',
  expired,
  connect,
  forget,
}: {
  previous: Connection | null;
  collection?: Named;
  connectionError?: string;
  expired: boolean;
  connect: (config: Connection, selected?: Named) => Promise<void>;
  forget?: () => Promise<void>;
}) {
  const [address, setAddress] = useState(previous?.base.replace(/\/api\/v1$/, '') ?? '');
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [showGroups, setShowGroups] = useState(false);
  async function choose(group: Named) {
    if (!previous || lock.current) return;
    if (group.id === collection?.id) {
      setShowGroups(false);
      return;
    }
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await connect(previous, group);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  async function submit() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    Keyboard.dismiss();
    try {
      const base = normalizeBase(address);
      const token = key.trim() || (base === previous?.base ? previous.key : '');
      if (!token) throw new Error('请输入该服务器的 API Key。');
      if (base.startsWith('http:') && previous?.base !== base) {
        const accepted = await new Promise<boolean>((resolve) =>
          Alert.alert(
            '使用 HTTP 连接？',
            'API Key 将以明文发送到 ' + new URL(base).host + '。请确认这是可信的局域网。',
            [
              { text: '取消', onPress: () => resolve(false) },
              { text: '继续连接', onPress: () => resolve(true) },
            ],
            { cancelable: true, onDismiss: () => resolve(false) },
          ),
        );
        if (!accepted) return;
      }
      if (Platform.OS === 'android' && Platform.Version >= 37) {
        const perm = PermissionsAndroid.PERMISSIONS.ACCESS_LOCAL_NETWORK;
        if (!(await PermissionsAndroid.check(perm))) {
          const granted = await PermissionsAndroid.request(perm);
          const host = new URL(base).hostname;
          if (
            granted !== 'granted' &&
            (base.startsWith('http:') || host.endsWith('.local') || !host.includes('.'))
          )
            throw new Error('请在系统设置中允许本地网络访问，再连接局域网服务器。');
        }
      }
      const config = { base, key: token };
      await new HomeBox(config).verify();
      const sameAccount = previous?.base === base && previous.key === token;
      await connect(sameAccount ? previous : config);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={s.fill}
      contentContainerStyle={{ paddingBottom: 30 }}
    >
      <Header title={previous ? '设置' : '连接 Home Box'} />
      <View style={s.pad}>
        <View style={[s.card, { backgroundColor: c.soft, borderWidth: 0 }]}>
          <View style={s.row}>
            <Icon name="server-network" />
            <Text variant="titleMedium">库存服务器</Text>
          </View>
          <Text style={s.subtitle}>
            {previous ? new URL(previous.base).host : '填入服务地址和个人资料页生成的 API Key。'}
          </Text>
        </View>
        {previous && collection && !expired && (
          <View style={s.card}>
            <Pressable accessibilityRole="button" accessibilityLabel={'切换集合，当前：' + collection.name}
              accessibilityState={{ expanded: showGroups }} disabled={busy}
              style={[s.row, { minHeight: 48 }]} onPress={() => setShowGroups(open => !open)}>
              <Icon name="home-group" />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={s.subtitle}>当前集合</Text>
                <Text variant="titleMedium">{collection.name}</Text>
              </View>
              <Icon name={showGroups ? 'chevron-up' : 'chevron-down'} />
            </Pressable>
            {showGroups && <CollectionOptions connection={previous} busy={busy} choose={choose} />}
          </View>
        )}
        <Field
          label="后端地址"
          accessibilityLabel="后端地址"
          placeholder="https://homebox.example.com"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          value={address}
          onChangeText={setAddress}
        />
        <Field
          label="API Key"
          accessibilityLabel="API Key"
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={previous ? '留空使用当前服务器已保存的密钥' : '输入密钥'}
          value={key}
          onChangeText={setKey}
        />
        <ErrorLine message={error || connectionError || (expired ? 'API Key 无效或已过期，请更换后保存。' : '')} />
        <Button mode="contained" loading={busy} disabled={busy} onPress={submit}>
          {previous ? '验证并保存' : '连接服务器'}
        </Button>
        {forget && (
          <Button
            disabled={busy}
            onPress={() =>
              Alert.alert('断开连接？', '将清除本机保存的服务器地址和密钥。', [
                { text: '取消' },
                { text: '断开连接', onPress: () => forget().catch((e) => setError(errorText(e))) },
              ])
            }
          >
            断开连接
          </Button>
        )}
      </View>
    </ScrollView>
  );
}
