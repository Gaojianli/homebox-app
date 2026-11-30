import test from 'node:test';
import assert from 'node:assert/strict';
import { HomeBox, normalizeBase, resolveCollection, updateBody } from '../src/api.ts';

test('服务器地址保留反向代理子路径，防止密钥混入地址', () => {
  for (const address of ['https://box.test/home/', 'https://box.test/home/api/v1/'])
    assert.equal(normalizeBase(address), 'https://box.test/home/api/v1');
  assert.equal(normalizeBase('http://192.168.0.2:7745'), 'http://192.168.0.2:7745/api/v1');
  for (const value of [
    'box.test',
    'https://key@box.test',
    'ftp://box.test',
    'https://box.test/?token=x',
    'https://box.test/#frag',
  ])
    assert.throws(() => normalizeBase(value));
});

const original = {
  id: 'item',
  name: '旧名',
  quantity: 3,
  description: '',
  assetId: '000-123',
  tags: [{ id: 'tag' }],
  fields: [{ name: '颜色', textValue: '绿' }],
  notes: 'preserve',
  parent: { id: 'parent-item', entityType: { isLocation: false } },
  location: { id: 'old' },
  locationId: null,
  purchasePrice: 12.5,
};
const draft = { name: '新名', quantity: 3, description: '', place: 'old' };
test('改名保留继承地点、隐藏字段以及其他客户端更改', () => {
  const body = updateBody({ ...original, quantity: 4, description: 'updated' }, original, draft);
  assert.equal(body.name, draft.name);
  assert.equal(body.quantity, 4);
  assert.equal(body.description, 'updated');
  assert.deepEqual(body.tagIds, ['tag']);
  assert.deepEqual(body.fields, original.fields);
  assert.equal(body.purchasePrice, 12.5);
  assert.equal(body.parentId, 'parent-item');
  assert.equal(body.locationId, null);
});
test('移动地点保留父物品，直属地点则更新 parentId', () => {
  const move = { ...draft, place: 'new' };
  assert.equal(updateBody(original, original, move).locationId, 'new');
  const standalone = { ...original, parent: { id: 'old', entityType: { isLocation: true } } };
  const body = updateBody(standalone, standalone, move);
  assert.equal(body.parentId, 'new');
  assert.equal(body.locationId, null);
});
test('鉴权只走请求头，204 删除可成功返回', async (t) => {
  const client = new HomeBox({ base: 'https://box.test/api/v1', key: 'example' });
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 204 }));
  await client.remove('fixture');
  const [url, init] = fetch.mock.calls[0].arguments;
  assert.equal(url, 'https://box.test/api/v1/entities/fixture');
  assert.equal(init.headers.Authorization, 'Bearer example');
  assert.equal(init.method, 'DELETE');
});
test('网络错误保留凭据，401 唤起重新配置', async (t) => {
  let count = 0;
  const client = new HomeBox({ base: 'https://box.test/api/v1', key: 'example' }, () => count++);
  const mock = t.mock.method(globalThis, 'fetch', async () => {
    throw new TypeError('offline');
  });
  await assert.rejects(client.verify(), /无法连接/);
  assert.equal(count, 0);
  mock.mock.mockImplementation(async () => new Response(null, { status: 401 }));
  await assert.rejects(client.verify(), /API Key/);
  assert.equal(count, 1);
});

test('照片通过文件内容上传，保留原文件名与主图标记', async (t) => {
  const api = new HomeBox({ base: 'https://box.test/api/v1', key: 'example' });
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({ id: 'item' }));
  await api.upload('item', new Blob(['sample'], { type: 'image/jpeg' }), 'sample.jpg', true);
  const form = mock.mock.calls[0].arguments[1].body;
  assert.equal(await form.get('file').text(), 'sample');
  assert.equal(form.get('name'), 'sample.jpg');
  assert.equal(form.get('primary'), 'true');
});

test('新增时提交多选标签，未选时可以正常保存', async t => {
  const client = new HomeBox({ base: 'https://box.test/api/v1', key: 'test' });
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({ id: 'item' }));
  await client.create({ ...draft, tagIds: ['a', 'b'] });
  await client.create(draft);
  assert.deepEqual(mock.mock.calls.map(call => JSON.parse(call.arguments[1].body).tagIds), [['a', 'b'], []]);
});

test('编辑标签支持增减和清空，并保留其他客户端的独立改动', () => {
  const latest = { ...original, tags: [{ id: 'tag' }, { id: 'other' }] };
  assert.deepEqual(updateBody(latest, original, { ...draft, tagIds: ['new'] }).tagIds, ['other', 'new']);
  assert.deepEqual(updateBody(original, original, { ...draft, tagIds: [] }).tagIds, []);
  assert.deepEqual(updateBody({ ...original, tags: [] }, original, { ...draft, tagIds: ['tag'] }).tagIds, []);
});

test('删除照片只请求指定附件，成功返回 204，失败交给表单处理', async t => {
  const api = new HomeBox({ base: 'https://box.test/api/v1', key: 'example' });
  const mock = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 204 }));
  await api.removePhoto('item', 'second-photo');
  const [url, request] = mock.mock.calls[0].arguments;
  assert.equal(url, 'https://box.test/api/v1/entities/item/attachments/second-photo');
  assert.equal(request.method, 'DELETE');
  mock.mock.mockImplementation(async () => new Response(null, { status: 500 }));
  await assert.rejects(api.removePhoto('item', 'second-photo'), /500/);
});

test('标签详情将标签筛选用于每一页和搜索，包含归档物品', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({ items: [], total: 0 }));
  const api = new HomeBox({ base: 'https://box.test/api/v1', key: 'test' });
  await api.items('', 1, undefined, 'summer');
  await api.items('衣服', 2, undefined, 'summer');
  await api.items('', 1);
  const [first, second, inventory] = request.mock.calls.map(call => new URL(call.arguments[0]).searchParams);
  for (const page of [first, second]) {
    assert.equal(page.get('tags'), 'summer');
    assert.equal(page.get('isLocation'), 'false');
    assert.equal(page.get('includeArchived'), 'true');
    assert.equal(page.has('parentIds'), false);
  }
  assert.equal(second.get('page'), '2');
  assert.equal(second.get('q'), '衣服');
  assert.equal(inventory.has('tags'), false);
});

test('首次和旧版连接选首个集合，恢复有效选择，失去权限后回到首个可用集合', async t => {
  const config = { base: 'https://box.test/api/v1', key: 'test' };
  const groups = [{ id: 'b', name: '仓库' }, { id: 'a', name: '家庭' }];
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json(groups));
  assert.equal((await resolveCollection(config)).id, 'b');
  assert.equal((await resolveCollection({ ...config, collectionId: 'a' })).id, 'a');
  assert.equal((await resolveCollection({ ...config, collectionId: 'revoked' })).id, 'b');
  for (const { arguments: [url, init] } of fetch.mock.calls) {
    assert.equal(url, config.base + '/groups/all');
    assert.equal(init.headers['X-Tenant'], undefined);
    assert.equal(init.headers.Authorization, 'Bearer test');
  }
  fetch.mock.mockImplementation(async () => Response.json([]));
  await assert.rejects(resolveCollection(config), /暂无可用集合/);
});

test('切换集合后物品、地点、标签及附件的读写均使用对应集合', async t => {
  const config = { base: 'https://box.test/api/v1', key: 'test' };
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json([]));
  for (const collectionId of ['b', 'a']) {
    const api = new HomeBox({ ...config, collectionId });
    const start = fetch.mock.callCount();
    await api.items('', 1);
    await api.places();
    await api.tags();
    await api.create(draft);
    await api.upload('item', new Blob(['photo']), 'photo.jpg', false);
    await api.removePhoto('item', 'photo');
    for (const call of fetch.mock.calls.slice(start)) {
      assert.equal(call.arguments[1].headers['X-Tenant'], collectionId);
    }
    assert.equal(api.image('item', 'photo').headers['X-Tenant'], collectionId);
  }
});
