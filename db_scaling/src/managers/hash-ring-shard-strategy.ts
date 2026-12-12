import { createHash } from "node:crypto";
import type { ShardStrategy } from "@/core/contracts/shard-strategy";

const POINTS_PER_SHARD = 128;
const HASH_BYTES = 8;

interface RingPoint {
  readonly position: bigint;
  readonly shardName: string;
}

/** Consistent hashing: a key goes to the first ring point at or after its hash, wrapping around. */
export class HashRingShardStrategy implements ShardStrategy {
  private readonly ring: readonly RingPoint[];

  constructor(shardNames: readonly string[]) {
    if (shardNames.length === 0) {
      throw new Error("HashRingShardStrategy needs at least one shard name");
    }
    this.ring = this.buildRing(shardNames);
  }

  shardFor(key: string): string {
    const index = this.firstPointAtOrAfter(this.hashToPosition(key));
    return (this.ring[index] as RingPoint).shardName;
  }

  /** SHA-256 truncated to its first 8 bytes as an unsigned 64-bit integer. Pinned: never use Bun.hash. */
  private hashToPosition(value: string): bigint {
    return createHash("sha256").update(value).digest().subarray(0, HASH_BYTES).readBigUInt64BE(0);
  }

  private buildRing(shardNames: readonly string[]): readonly RingPoint[] {
    return shardNames
      .flatMap((shardName) =>
        Array.from({ length: POINTS_PER_SHARD }, (_, index) => ({
          position: this.hashToPosition(`${shardName}#${index}`),
          shardName,
        })),
      )
      .sort((a, b) => this.compareRingPoints(a, b));
  }

  private compareRingPoints(a: RingPoint, b: RingPoint): number {
    if (a.position !== b.position) return a.position < b.position ? -1 : 1;
    return this.compareCodePoints(a.shardName, b.shardName);
  }

  /** Code-point string order (locale-independent). */
  private compareCodePoints(a: string, b: string): number {
    return a < b ? -1 : a > b ? 1 : 0;
  }

  /** Index of the first point at or after `position`, or 0 when it wraps past the end. */
  private firstPointAtOrAfter(position: bigint): number {
    let low = 0;
    let high = this.ring.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if ((this.ring[middle] as RingPoint).position < position) low = middle + 1;
      else high = middle;
    }
    return low === this.ring.length ? 0 : low;
  }
}
