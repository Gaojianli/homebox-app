import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, Image, Keyboard, Modal, Pressable, ScrollView, View } from 'react-native';
import { Button, Chip, IconButton, Searchbar, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Picker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { HomeBox, type Attachment, type Entity, type Named, type Photo, type Place } from './api';
import { TagPicker } from './TagPicker';
import { SavedPhotos } from './SavedPhotos';
import { PlaceTree } from './PlaceTree';
import type { Kind } from './Navigation';
import { ActionFab, confirmItemRemoval, c, ErrorLine, errorText, Field, Header, Icon, s, Status, useLoad } from './ui';

const names: Record<Kind, string> = { item: '物品', place: '地点', tag: '标签' };
const colors = ['', '#30674F', '#AD6A1E', '#3D69A3', '#9D4357', '#755398'];
function PlaceSelect({
  value,
  options,
  optional,
  label,
  change,
}: {
  value: string;
  options: Place[];
  optional: boolean;
  label: string;
  change: (id: string) => void;
}) {
  const [show, setShow] = useState(false);
  const [query, setQuery] = useState('');
  const selected = options.find((p) => p.id === value);
  function choose(id: string) {
    change(id);
    setShow(false);
  }
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        style={s.card}
        onPress={() => {
          Keyboard.dismiss();
          setQuery('');
          setShow(true);
        }}
      >
        <Text style={s.subtitle}>{label}</Text>
        <View style={s.row}>
          <Icon name="map-marker-outline" size={19} />
          <Text style={{ flex: 1 }}>{selected?.path || (optional ? '顶层地点' : '选择地点')}</Text>
          <Icon name="chevron-down" size={20} />
        </View>
      </Pressable>
      <Modal visible={show} onRequestClose={() => setShow(false)} animationType="slide">
        <SafeAreaView style={s.fill}>
          <Header title={label} back={() => setShow(false)} />
          <Searchbar placeholder="搜索地点" value={query} onChangeText={setQuery} style={{ margin: 16 }} />
          <PlaceTree
            places={options}
            query={query}
            selected={value}
            onSelect={(place) => choose(place.id)}
            header={optional ? <Button onPress={() => choose('')}>顶层地点</Button> : undefined}
            empty={<Status empty={options.length ? '没有匹配的地点' : '请先通过加号菜单新增地点'} />}
          />
        </SafeAreaView>
      </Modal>
    </>
  );
}

type Pending = Photo & { ref: number; error?: string };
export function Editor({
  api,
  kind,
  original,
  deleted,
  back,
  done,
}: {
  api: HomeBox;
  kind: Kind;
  original?: Entity;
  deleted: () => void;
  back: () => void;
  done: (id: string) => void;
}) {
  const [name, setName] = useState(original?.name ?? '');
  const [quantity, setQuantity] = useState(String(original?.quantity ?? 1));
  const [description, setDescription] = useState(original?.description ?? '');
  const [place, setPlace] = useState(original?.location?.id ?? '');
  const [tags, setTags] = useState<Named[]>(original?.tags ?? []);
  const [type, setType] = useState('');
  const [color, setColor] = useState('');
  const [attachments, setAttachments] = useState(original?.attachments ?? []);
  const [photoError, setPhotoError] = useState('');
  const [photos, setPhotos] = useState<Pending[]>([]);
  const [saved, setSaved] = useState<Entity | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const counter = useRef(0);
  const [error, setError] = useState('');
  const choices = useLoad(
    useCallback(async () => {
      const [places, types] = await Promise.all([
        kind === 'tag' ? Promise.resolve([]) : api.places(),
        kind === 'place' ? api.locationTypes() : Promise.resolve([]),
      ]);
      return { places, types };
    }, [api, kind]),
  );
  useEffect(() => {
    const handler = BackHandler.addEventListener('hardwareBackPress', () => {
      if (lock.current) return true;
      if (saved) {
        done(saved.id);
        return true;
      }
      back();
      return true;
    });
    return () => handler.remove();
  }, [back, done, saved]);
  async function pick(camera: boolean) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      if (camera && !(await Picker.requestCameraPermissionsAsync()).granted)
        throw new Error('请允许使用相机，或从相册选择照片。');
      const options: Picker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.83 };
      const result = camera
        ? await Picker.launchCameraAsync(options)
        : await Picker.launchImageLibraryAsync({ ...options, allowsMultipleSelection: true });
      if (!result.canceled) {
        const files = result.assets.map((a) => {
          const mime = a.mimeType || 'image/jpeg';
          const filename = a.fileName || 'photo-' + Date.now() + '.' + (mime.split('/')[1] || 'jpg');
          return { ref: ++counter.current, uri: a.uri, name: filename, type: mime };
        });
        setPhotos((previous) => [...previous, ...files]);
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function sendPhotos(item: Entity, files: Pending[]) {
    let current = item;
    const failed: Pending[] = [];
    for (const file of files) {
      try {
        current = await api.upload(
          item.id,
          new File(file.uri),
          file.name,
          !(current.attachments ?? []).some((a) => a.type === 'photo' && a.primary),
        );
        setPhotos((rows) => rows.filter((row) => row.ref !== file.ref));
      } catch (err) {
        failed.push(file);
        setPhotos((rows) =>
          rows.map((row) => (row.ref === file.ref ? { ...row, error: errorText(err) } : row)),
        );
      }
    }
    setSaved(current);
    return failed.length === 0;
  }
  async function retry(file: Pending) {
    if (!saved || lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      if ((await sendPhotos(saved, [file])) && photos.length === 1) done(saved.id);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function save() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    Keyboard.dismiss();
    try {
      const title = name.trim();
      if (!title) throw new Error('请填写名称。');
      if (kind === 'tag') {
        done((await api.createTag(title, color)).id);
        return;
      }
      if (kind === 'place') {
        const typeId = type || choices.data?.types[0]?.id;
        if (!typeId) throw new Error('当前库存缺少地点类型，请先在 Home Box 中配置。');
        done((await api.createPlace(title, place, typeId)).id);
        return;
      }
      const amount = Number(quantity);
      if (!quantity.trim() || !Number.isFinite(amount) || amount < 0)
        throw new Error('数量必须为零或正数，可填写小数。');
      if (!place && (!original || original.location)) throw new Error('请选择存放地点。');
      const draft = { name: title, description, quantity: amount, place, tagIds: tags.map(tag => tag.id) };
      const item = original ? await api.update(original, draft) : await api.create(draft);
      setSaved(item);
      if (await sendPhotos(item, photos)) done(item.id);
    } catch (err) {
      setError(errorText(err));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function confirmPhotoRemoval(photo: Attachment) {
    if (!original || lock.current) return;
    Alert.alert('删除照片', '从“' + original.name + '”中立即删除“' + (photo.title || '这张照片') + '”？', [
      { text: '取消', style: 'cancel' },
      { text: '删除照片', style: 'destructive', onPress: async () => {
        if (lock.current) return;
        lock.current = true;
        setBusy(true);
        setPhotoError('');
        try {
          await api.removePhoto(original.id, photo.id);
          setAttachments(current => current.filter(file => file.id !== photo.id));
        } catch (err) {
          setPhotoError(errorText(err));
        } finally {
          lock.current = false;
          setBusy(false);
        }
      } },
    ]);
  }
  function remove() {
    if (!original || lock.current) return;
    confirmItemRemoval(original.name, async () => {
      if (lock.current) return;
      lock.current = true;
      setBusy(true);
      try {
        await api.remove(original.id);
        deleted();
      } catch (err) { setError(errorText(err)); }
      finally { lock.current = false; setBusy(false); }
    });
  }
  const isItem = kind === 'item';
  const floatingSave = isItem && !saved;
  return (
    <View style={s.fill}>
      <Header
        title={saved ? '物品已保存' : (original ? '编辑' : '新增') + names[kind]}
        disabled={busy}
        back={saved ? () => done(saved.id) : back}
      />
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={[s.pad, floatingSave && { paddingBottom: 92 }]} keyboardShouldPersistTaps="handled">
          {!saved && (
            <>
              <Field
                label="名称"
                accessibilityLabel="名称"
                value={name}
                onChangeText={setName}
                maxLength={255}
                editable={!busy}
              />
              {isItem && (
                <Field
                  label="数量"
                  accessibilityLabel="数量"
                  keyboardType="decimal-pad"
                  value={quantity}
                  onChangeText={setQuantity}
                  editable={!busy}
                />
              )}
              {kind !== 'tag' && (
                <>
                  <Status {...choices} />
                  <PlaceSelect
                    label={kind === 'place' ? '上级地点' : '存放地点'}
                    value={place}
                    options={choices.data?.places ?? []}
                    optional={kind === 'place'}
                    change={setPlace}
                  />
                </>
              )}
              {kind === 'place' && (choices.data?.types.length ?? 0) > 1 && (
                <View style={s.card}>
                  <Text>地点类型</Text>
                  <View style={[s.row, { flexWrap: 'wrap' }]}>
                    {choices.data?.types.map((t) => (
                      <Chip
                        key={t.id}
                        selected={t.id === (type || choices.data?.types[0]?.id)}
                        onPress={() => setType(t.id)}
                      >
                        {t.name}
                      </Chip>
                    ))}
                  </View>
                </View>
              )}
              {isItem && <TagPicker api={api} selected={tags} change={setTags} disabled={busy} />}
              {isItem && (
                <Field
                  label="描述"
                  accessibilityLabel="描述"
                  value={description}
                  onChangeText={setDescription}
                  multiline
                  numberOfLines={3}
                  maxLength={1000}
                  editable={!busy}
                />
              )}
              {kind === 'tag' && (
                <View style={s.card}>
                  <Text variant="titleMedium">颜色</Text>
                  <View style={[s.row, { flexWrap: 'wrap', gap: 4 }]}>
                    {colors.map((v, index) => (
                      <Pressable
                        key={v}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: color === v }}
                        accessibilityLabel={['默认', '绿色', '橙色', '蓝色', '红色', '紫色'][index]}
                        onPress={() => setColor(v)}
                        style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
                      >
                        <View
                          style={{
                            height: 34,
                            width: 34,
                            borderRadius: 17,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: v || '#DBE2DB',
                          }}
                        >
                          {color === v && <Icon name="check" color={v ? 'white' : c.ink} size={20} />}
                        </View>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
              {isItem && (
                <View style={s.card}>
                  <Text variant="titleMedium">照片</Text>
                  {original && (
                    <SavedPhotos api={api} itemId={original.id} attachments={attachments} height={156}
                      onRemove={confirmPhotoRemoval} disabled={busy} />
                  )}
                  <ErrorLine message={photoError} />
                  <View style={s.row}>
                    <Button disabled={busy} mode="outlined" icon="camera-outline" onPress={() => pick(true)}>
                      拍照
                    </Button>
                    <Button disabled={busy} mode="outlined" icon="image-outline" onPress={() => pick(false)}>
                      相册
                    </Button>
                  </View>
                </View>
              )}
            </>
          )}
          {photos.map((file) => (
            <View key={file.ref} style={[s.card, s.row]}>
              <Image source={{ uri: file.uri }} style={{ width: 52, height: 52, borderRadius: 6 }} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1}>{file.name}</Text>
                {file.error && <ErrorLine message={file.error} />}
              </View>
              {saved ? (
                file.error && (
                  <Button disabled={busy} onPress={() => retry(file)}>
                    重试
                  </Button>
                )
              ) : (
                <IconButton
                  icon="close"
                  accessibilityLabel="移除待上传照片"
                  disabled={busy}
                  onPress={() => setPhotos((rows) => rows.filter((p) => p.ref !== file.ref))}
                />
              )}
            </View>
          ))}
          <ErrorLine message={error} />
        </ScrollView>
        {floatingSave && <ActionFab icon="content-save-outline" label="保存" loading={busy}
          disabled={busy || !choices.data} press={save} />}
      </View>
      {floatingSave && original && (
        <View style={s.bottom}>
          <Button mode="outlined" textColor={c.danger} style={{ borderColor: c.danger }}
            icon="trash-can-outline" disabled={busy} onPress={remove}>删除物品</Button>
        </View>
      )}
      {!floatingSave && <View style={s.bottom}>
        <Button
          mode="contained"
          loading={busy}
          disabled={busy || (!saved && kind !== 'tag' && !choices.data)}
          onPress={saved ? () => done(saved.id) : save}
        >
          {saved ? '查看物品' : '保存'}
        </Button>
      </View>}
    </View>
  );
}
