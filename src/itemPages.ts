import type { Summary } from './api';

type Page = { items: Summary[]; total: number };
type State = {
  items: Summary[];
  total?: number;
  loading: 'idle' | 'refresh' | 'append';
  error?: string;
};

// Each search and collection owns its list. A refresh supersedes a pending append.
export class ItemPages {
  private readonly fetchPage: (page: number) => Promise<Page>;
  private readonly listeners = new Set<() => void>();
  private state: State = { items: [], loading: 'idle' };
  private nextPage: number | null = 1;
  private failedPage?: number;
  private received = 0;
  private requestId = 0;

  constructor(fetchPage: (page: number) => Promise<Page>) {
    this.fetchPage = fetchPage;
  }

  snapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private publish(state: State) {
    this.state = state;
    this.listeners.forEach(listener => listener());
  }

  more = () => {
    if (this.nextPage !== null && this.state.loading === 'idle' && this.failedPage === undefined) {
      return this.load(this.nextPage);
    }
  };

  refresh = () => {
    if (this.state.loading !== 'refresh') return this.load(1);
  };

  retry = () => {
    if (this.failedPage !== undefined) return this.load(this.failedPage);
  };

  private async load(page: number) {
    const request = ++this.requestId;
    this.failedPage = undefined;
    this.publish({ ...this.state, loading: page === 1 ? 'refresh' : 'append', error: undefined });
    try {
      const result = await this.fetchPage(page);
      if (request !== this.requestId) return;
      const rows = result.items ?? [];
      const byId = new Map((page === 1 ? [] : this.state.items).map(item => [item.id, item]));
      for (const row of rows) byId.set(row.id, row);
      this.received = (page === 1 ? 0 : this.received) + rows.length;
      this.nextPage = rows.length > 0 && this.received < result.total ? page + 1 : null;
      this.publish({ items: Array.from(byId.values()), total: result.total, loading: 'idle' });
    } catch (err) {
      if (request !== this.requestId) return;
      this.failedPage = page;
      this.publish({ ...this.state, loading: 'idle', error: err instanceof Error ? err.message : '加载物品失败' });
    }
  }
}
