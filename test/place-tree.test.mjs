import test from 'node:test';
import assert from 'node:assert/strict';
import { HomeBox } from '../src/api.ts';
import { visiblePlaces } from '../src/placeRows.ts';

test('地点默认折叠，逐层展开，搜索后恢复原有展开状态', async t => {
  const tree = [
    { id: 'a', name: '家', children: [{ id: 'b', name: '书房', children: [{ id: 'c', name: '抽屉' }] }] },
    { id: 'd', name: '办公室', children: [{ id: 'e', name: '书房' }] },
  ];
  t.mock.method(globalThis, 'fetch', async () => Response.json(tree));
  const places = await new HomeBox({ base: 'https://box.test/api/v1', key: 'test' }).places();
  assert.deepEqual(places.map(p => p.depth), [0, 1, 2, 0, 1]);
  const expanded = new Set();
  const ids = query => visiblePlaces(places, expanded, query).map(p => p.id);
  assert.deepEqual(ids(''), ['a', 'd']);
  assert.deepEqual(ids('抽屉'), ['a', 'b', 'c']);
  assert.deepEqual(ids(''), ['a', 'd']);
  expanded.add('a');
  assert.deepEqual(ids(''), ['a', 'b', 'd']);
  expanded.add('b');
  assert.deepEqual(ids(''), ['a', 'b', 'c', 'd']);
  expanded.delete('b');
  expanded.add('d');
  assert.deepEqual(ids('抽屉'), ['a', 'b', 'c']);
  assert.deepEqual(ids('书房'), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(ids(''), ['a', 'b', 'd', 'e']);
  assert.deepEqual(ids('不存在'), []);
});

test('地点详情的搜索和后续分页始终限定当前地点，普通库存查询独立', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({ items: [], total: 0 }));
  const api = new HomeBox({ base: 'https://box.test/api/v1', key: 'test' });
  await api.items('书 & 笔', 2, 'shelf');
  await api.items('', 1);
  const [place, inventory] = request.mock.calls.map(call => new URL(call.arguments[0]).searchParams);
  assert.equal(place.get('parentIds'), 'shelf');
  assert.equal(place.get('isLocation'), 'false');
  assert.equal(place.get('includeArchived'), 'true');
  assert.equal(place.get('page'), '2');
  assert.equal(place.get('q'), '书 & 笔');
  assert.equal(inventory.has('parentIds'), false);
  assert.equal(inventory.has('includeArchived'), false);
});

test('物品详情按地点 ID 读取完整路径，保留层级顺序和同名节点', async t => {
  const nodes = [{ id: 'root', name: '家' }, { id: 'room', name: '柜' }, { id: 'bin', name: '柜' }];
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json(nodes));
  const api = new HomeBox({ base: 'https://box.test/api/v1', key: 'test' });
  assert.equal(await api.locationPath('bin'), '家 / 柜 / 柜');
  assert.equal(new URL(request.mock.calls[0].arguments[0]).pathname, '/api/v1/entities/bin/path');
});
