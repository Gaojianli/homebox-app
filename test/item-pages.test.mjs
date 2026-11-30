import assert from 'node:assert/strict';
import test from 'node:test';
import { HomeBox } from '../src/api.ts';
import { ItemPages } from '../src/itemPages.ts';

function page(total, ...ids) {
  return { total, items: ids.map(id => ({ id })) };
}

test('连续触底仅发一个请求，追加时保留顺序、去重，到末页停止', async () => {
  const requests = [];
  const pending = [];
  const pages = new ItemPages(number => {
    requests.push(number);
    return new Promise(resolve => pending.push(resolve));
  });
  const first = pages.more();
  pages.more();
  pending.shift()(page(4, 'a', 'b'));
  await first;

  const second = pages.more();
  pages.more();
  assert.deepEqual(pages.snapshot().items.map(i => i.id), ['a', 'b']);
  pending.shift()(page(4, 'b', 'c'));
  await second;
  await pages.more();
  assert.deepEqual(requests, [1, 2]);
  assert.deepEqual(pages.snapshot().items.map(i => i.id), ['a', 'b', 'c']);
});

test('追加出错时保留已有物品，重试同一页，空页终止', async () => {
  const requests = [];
  const pages = new ItemPages(async number => {
    requests.push(number);
    if (number === 1) return page(20, 'a');
    if (requests.length === 2) throw new Error('离线');
    return page(20);
  });
  await pages.more();
  await pages.more();
  assert.equal(pages.snapshot().error, '离线');
  assert.deepEqual(pages.snapshot().items, [{ id: 'a' }]);
  await pages.more();
  await pages.retry();
  await pages.more();
  assert.deepEqual(requests, [1, 2, 2]);
  assert.equal(pages.snapshot().error, undefined);
});

test('下拉刷新取代正在加载的下一页，忽略迟到的响应', async () => {
  const pending = [];
  const pages = new ItemPages(number => new Promise(resolve => pending.push({ number, resolve })));
  const first = pages.more();
  pending.shift().resolve(page(2, 'old'));
  await first;
  const append = pages.more();
  const refresh = pages.refresh();
  assert.deepEqual(pending.map(p => p.number), [2, 1]);
  pending[1].resolve(page(1, 'fresh'));
  await refresh;
  pending[0].resolve(page(2, 'stale'));
  await append;
  assert.deepEqual(pages.snapshot().items, [{ id: 'fresh' }]);
  assert.equal(pages.snapshot().total, 1);
});

test('73 件物品通过带有当前搜索和筛选的请求分三批追加', async t => {
  const items = Array.from({ length: 73 }, (_, i) => ({ id: String(i + 1) }));
  const api = new HomeBox({ base: 'https://box.test/api/v1', key: 'test' });
  const fetch = t.mock.method(globalThis, 'fetch', async url => {
    const params = new URL(url).searchParams;
    assert.equal(params.get('q'), '工具');
    assert.equal(params.get('tags'), 'tool-tag');
    const size = Number(params.get('pageSize'));
    const start = (Number(params.get('page')) - 1) * size;
    return Response.json({ total: items.length, items: items.slice(start, start + size) });
  });
  const pages = new ItemPages(n => api.items('工具', n, undefined, 'tool-tag'));
  for (const count of [30, 60, 73, 73]) {
    await pages.more();
    assert.deepEqual(pages.snapshot().items, items.slice(0, count));
  }
  assert.equal(fetch.mock.callCount(), 3);
});
