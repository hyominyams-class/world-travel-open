import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => { vi.resetModules(); vi.stubGlobal('indexedDB', new IDBFactory()); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('life photo pixels', () => {
  it('stores a real image Blob by stable ID and removes only requested photos', async () => {
    const { savePhoto, loadPhoto, deletePhotos } = await import('../src/life/photoStore');
    await savePhoto('park', new Blob(['park pixels'], { type: 'image/png' }));
    await savePhoto('tower', new Blob(['tower pixels'], { type: 'image/png' }));
    const photo = await loadPhoto('park');
    expect(photo).toBeInstanceOf(Blob);
    expect(photo?.type).toBe('image/png');
    expect(await photo?.text()).toBe('park pixels');
    await deletePhotos(['park']);
    expect(await loadPhoto('park')).toBeUndefined();
    expect(await (await loadPhoto('tower'))?.text()).toBe('tower pixels');
  });

  it('rejects empty images, nonimages and missing IDs before adding a record', async () => {
    const { savePhoto, loadPhoto } = await import('../src/life/photoStore');
    await expect(savePhoto('', new Blob(['pixels'], { type: 'image/png' }))).rejects.toThrow('Invalid photo');
    await expect(savePhoto('empty', new Blob([], { type: 'image/png' }))).rejects.toThrow('Invalid photo');
    await expect(savePhoto('text', new Blob(['text'], { type: 'text/plain' }))).rejects.toThrow('Invalid photo');
    expect(await loadPhoto('empty')).toBeUndefined();
    expect(await loadPhoto('text')).toBeUndefined();
  });

  it('reports an unavailable database and can retry when storage becomes available', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const { savePhoto, loadPhoto } = await import('../src/life/photoStore');
    const blob = new Blob(['pixels'], { type: 'image/png' });
    await expect(savePhoto('retry', blob)).rejects.toThrow('Photo storage unavailable');
    vi.stubGlobal('indexedDB', new IDBFactory());
    await expect(savePhoto('retry', blob)).resolves.toBeUndefined();
    expect(await (await loadPhoto('retry'))?.text()).toBe('pixels');
  });

  it('does not report success or retain pixels when a write transaction aborts', async () => {
    const { savePhoto, loadPhoto } = await import('../src/life/photoStore');
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
      const request = put.call(this, value, key);
      this.transaction.abort();
      return request;
    });
    await expect(savePhoto('aborted', new Blob(['pixels'], { type: 'image/png' }))).rejects.toBeDefined();
    expect(await loadPhoto('aborted')).toBeUndefined();
  });
});
