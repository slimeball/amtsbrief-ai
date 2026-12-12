/** Port for S3-compatible object storage. All objects are private; reads go through presigned URLs. */
export abstract class ObjectStorage {
  abstract put(key: string, body: Buffer, contentType: string): Promise<void>;
  abstract get(key: string): Promise<Buffer>;
  /** Deletes every object under a prefix (idempotent). Returns the number of deleted objects. */
  abstract deletePrefix(prefix: string): Promise<number>;
  abstract exists(key: string): Promise<boolean>;
  abstract presignGet(key: string, ttlSeconds: number): Promise<string>;
  abstract ping(): Promise<void>;
}

export const letterPrefix = (userId: string, letterId: string): string =>
  `users/${userId}/letters/${letterId}/`;
export const letterKey = (userId: string, letterId: string, ext: string): string =>
  `${letterPrefix(userId, letterId)}original.${ext}`;
