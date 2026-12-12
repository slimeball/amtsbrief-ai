import { ObjectStorage } from "../src/storage/object-storage.js";

export class InMemoryStorage extends ObjectStorage {
  readonly objects = new Map<string, { body: Buffer; contentType: string }>();

  put(key: string, body: Buffer, contentType: string): Promise<void> {
    this.objects.set(key, { body, contentType });
    return Promise.resolve();
  }
  get(key: string): Promise<Buffer> {
    const o = this.objects.get(key);
    return o ? Promise.resolve(o.body) : Promise.reject(new Error("NoSuchKey"));
  }
  deletePrefix(prefix: string): Promise<number> {
    let n = 0;
    for (const k of [...this.objects.keys()])
      if (k.startsWith(prefix) && this.objects.delete(k)) n++;
    return Promise.resolve(n);
  }
  exists(key: string): Promise<boolean> {
    return Promise.resolve(this.objects.has(key));
  }
  presignGet(key: string, ttl: number): Promise<string> {
    return Promise.resolve(`https://storage.test/${key}?X-Amz-Expires=${ttl}`);
  }
  ping(): Promise<void> {
    return Promise.resolve();
  }
}
