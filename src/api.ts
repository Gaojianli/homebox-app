export type Connection = { base: string; key: string; collectionId?: string };
export type Named = { id: string; name: string };
export type EntityType = Named & { isLocation: boolean };
export type Summary = Named & {
  archived: boolean;
  quantity: number;
  description: string;
  assetId: string;
  thumbnailId?: string;
  imageId?: string;
  parent?: (Named & { entityType?: EntityType }) | null;
};
export type Attachment = { id: string; title: string; type: string; primary: boolean };
export type Entity = Summary & {
  entityType?: EntityType;
  location?: Named | null;
  locationId?: string | null;
  tags: Named[];
  fields: unknown[];
  attachments: Attachment[];
  insured: boolean;
  syncChildEntityLocations: boolean;
  serialNumber: string;
  modelNumber: string;
  manufacturer: string;
  notes: string;
  purchaseDate: string;
  purchaseFrom: string;
  purchasePrice: number;
  soldDate: string;
  soldTo: string;
  soldPrice: number;
  soldNotes: string;
  warrantyDetails: string;
  warrantyExpires: string;
  lifetimeWarranty: boolean;
};
export type Draft = { name: string; description: string; quantity: number; place: string; tagIds?: string[] };
export type Tag = Named & { color: string; description: string };
export type Place = Named & { path: string; depth: number; parentId: string | null; hasChildren: boolean };
type Branch = Named & { children: Branch[] | null };
export type Photo = { uri: string; name: string; type: string };
type Page = { items: Summary[]; total: number };

export function normalizeBase(input: string) {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new Error('请输入完整地址，包括 http:// 或 https://');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash)
    throw new Error('请输入 HTTP 或 HTTPS 服务地址，不含账号、查询参数或片段');
  const path = url.pathname.replace(/\/+$/, '').replace(/\/api\/v1$/, '');
  return url.origin + path + '/api/v1';
}

export function updateBody(latest: Entity, original: Entity, draft: Draft) {
  const { parent, entityType, tags, location, attachments, imageId, thumbnailId, ...fields } = latest;
  // The detail response also contains read-only edges. Copy only the update contract.
  const body = {
    id: fields.id,
    assetId: fields.assetId,
    archived: fields.archived,
    insured: fields.insured,
    fields: fields.fields,
    serialNumber: fields.serialNumber,
    modelNumber: fields.modelNumber,
    manufacturer: fields.manufacturer,
    notes: fields.notes,
    purchaseDate: fields.purchaseDate,
    purchaseFrom: fields.purchaseFrom,
    purchasePrice: fields.purchasePrice,
    soldDate: fields.soldDate,
    soldTo: fields.soldTo,
    soldPrice: fields.soldPrice,
    soldNotes: fields.soldNotes,
    warrantyDetails: fields.warrantyDetails,
    warrantyExpires: fields.warrantyExpires,
    lifetimeWarranty: fields.lifetimeWarranty,
    syncChildEntityLocations: fields.syncChildEntityLocations,
    name: draft.name === original.name ? latest.name : draft.name,
    description: draft.description === original.description ? latest.description : draft.description,
    quantity: draft.quantity === original.quantity ? latest.quantity : draft.quantity,
    tagIds: (tags ?? []).map((tag) => tag.id),
    entityTypeId: entityType?.id,
    parentId: parent?.id ?? null,
    locationId: latest.locationId ?? null,
  };
  if (draft.tagIds) {
    // Apply only the user's additions/removals to the latest server version.
    const originalIds = new Set((original.tags ?? []).map(tag => tag.id));
    const selected = new Set(draft.tagIds);
    const merged = new Set(body.tagIds);
    for (const id of originalIds) if (!selected.has(id)) merged.delete(id);
    for (const id of selected) if (!originalIds.has(id)) merged.add(id);
    body.tagIds = [...merged];
  }
  if (draft.place !== (original.location?.id ?? '')) {
    if (parent && !parent.entityType?.isLocation) {
      body.locationId = draft.place || null;
    } else {
      body.parentId = draft.place || null;
      body.locationId = null;
    }
  }
  return body;
}

export class HomeBox {
  readonly connection: Connection;
  private unauthorized?: () => void;
  constructor(connection: Connection, unauthorized?: () => void) {
    this.connection = connection;
    this.unauthorized = unauthorized;
  }

  private authHeaders(): Record<string, string> {
    const headers: Record<string, string> = { Authorization: 'Bearer ' + this.connection.key };
    if (this.connection.collectionId) headers['X-Tenant'] = this.connection.collectionId;
    return headers;
  }

  async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), init.body instanceof FormData ? 90000 : 20000);
    try {
      const res = await fetch(this.connection.base + path, {
        ...init,
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          ...this.authHeaders(),
          ...init.headers,
        },
      });
      if (!res.ok) {
        if (res.status === 401) {
          this.unauthorized?.();
          throw new Error('API Key 无效或已过期，请在连接设置中更新。');
        }
        const detail = await res.json().catch(() => null);
        const message = detail?.error ?? detail?.message;
        throw new Error(
          '请求失败（' + res.status + '）' + (typeof message === 'string' ? ' ' + message : ''),
        );
      }
      if (res.status === 204) return undefined as T;
      try {
        return (await res.json()) as T;
      } catch {
        throw new Error('服务器没有返回有效的 Home Box 数据，请检查地址。');
      }
    } catch (err) {
      if (controller.signal.aborted) throw new Error('请求超时，请检查连接后重试。');
      if (err instanceof TypeError) throw new Error('无法连接服务器，请检查网络、地址和证书。');
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async verify() {
    const data = await this.request<{ item?: Named }>('/users/self');
    if (!data?.item?.id) throw new Error('该地址没有返回 Home Box 用户信息。');
  }
  items(query: string, page: number, placeId?: string, tagId?: string) {
    const params = new URLSearchParams({
      isLocation: 'false', pageSize: '30', orderBy: 'name', page: String(page), q: query,
    });
    if (placeId) params.set('parentIds', placeId);
    if (tagId) params.set('tags', tagId);
    if (placeId || tagId) params.set('includeArchived', 'true');
    return this.request<Page>('/entities?' + params.toString());
  }
  get(id: string) {
    return this.request<Entity>('/entities/' + encodeURIComponent(id));
  }
  tags() {
    return this.request<Tag[]>('/tags');
  }
  async locationPath(locationId: string) {
    const path = await this.request<Named[] | null>('/entities/' + encodeURIComponent(locationId) + '/path');
    return (path ?? []).map(place => place.name).join(' / ');
  }
  async places() {
    const tree = await this.request<Branch[]>('/entities/tree?withItems=false');
    const entries: Place[] = [];
    function walk(children: Branch[], parent: Place | null) {
      for (const node of children) {
        const place = {
          id: node.id,
          name: node.name,
          path: parent ? parent.path + ' / ' + node.name : node.name,
          depth: parent ? parent.depth + 1 : 0,
          parentId: parent?.id ?? null,
          hasChildren: !!node.children?.length,
        };
        entries.push(place);
        walk(node.children ?? [], place);
      }
    }
    walk(tree ?? [], null);
    return entries;
  }
  locationTypes() {
    return this.request<EntityType[]>('/entity-types').then((types) => types.filter((t) => t.isLocation));
  }
  private write<T>(path: string, method: string, data: unknown) {
    return this.request<T>(path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  }
  create(d: Draft) {
    return this.write<Entity>('/entities', 'POST', {
      name: d.name,
      quantity: d.quantity,
      description: d.description,
      parentId: d.place || null,
      tagIds: d.tagIds ?? [],
    });
  }
  async update(original: Entity, draft: Draft) {
    const latest = await this.get(original.id);
    return this.write<Entity>('/entities/' + original.id, 'PUT', updateBody(latest, original, draft));
  }
  createPlace(name: string, parentId: string, entityTypeId: string) {
    return this.write<Entity>('/entities', 'POST', {
      name,
      parentId: parentId || null,
      entityTypeId,
      quantity: 1,
      tagIds: [],
    });
  }
  createTag(name: string, color: string) {
    return this.write<Tag>('/tags', 'POST', { name, color });
  }
  remove(id: string) {
    return this.request<void>('/entities/' + id, { method: 'DELETE' });
  }
  removePhoto(itemId: string, photoId: string) {
    const path = '/entities/' + encodeURIComponent(itemId) + '/attachments/' + encodeURIComponent(photoId);
    return this.request<void>(path, { method: 'DELETE' });
  }
  image(id: string, file: string) {
    return {
      uri: this.connection.base + '/entities/' + id + '/attachments/' + file,
      headers: this.authHeaders(),
    };
  }
  upload(id: string, file: Blob, name: string, primary: boolean) {
    const form = new FormData();
    form.append('file', file, name);
    form.append('name', name);
    form.append('type', 'photo');
    form.append('primary', String(primary));
    return this.request<Entity>('/entities/' + id + '/attachments', { method: 'POST', body: form });
  }
}

export async function listCollections({ base, key }: Connection): Promise<Named[]> {
  // Discovery must still work when access to a previously selected collection was revoked.
  const groups = await new HomeBox({ base, key }).request<Named[] | null>('/groups/all');
  if (!groups?.length) throw new Error('此账号暂无可用集合。请在 Home Box 中加入或创建集合后重试。');
  return groups;
}

export async function resolveCollection(connection: Connection) {
  const groups = await listCollections(connection);
  return groups.find(group => group.id === connection.collectionId) ?? groups[0];
}
