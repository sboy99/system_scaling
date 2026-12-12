import { createHash } from "node:crypto";
import type { ShardStrategy } from "@/core/contracts/shard-strategy";

const POINTS_PER_SHARD = 128;
const HASH_BYTES = 8;

interface RingPoint {
  readonly position: bigint;
  readonly shardName: string;
}

/** SHA-256 truncated to its first 8 bytes as an unsigned 64-bit integer. Pinned: never use Bun.hash. */
function hashToPosition(value: string): bigint {
  return createHash("sha256").update(value).digest().subarray(0, HASH_BYTES).readBigUInt64BE(0);
}

/** Code-point string order (locale-independent). */
const compareCodePoints = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function compareRingPoints(a: RingPoint, b: RingPoint): number {
  if (a.position !== b.position) return a.position < b.position ? -1 : 1;
  return compareCodePoints(a.shardName, b.shardName);
}

/** Index of the first point at or after `position`, or 0 when it wraps past the end. */
function firstPointAtOrAfter(ring: readonly RingPoint[], position: bigint): number {
  let low = 0;
  let high = ring.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((ring[middle] as RingPoint).position < position) low = middle + 1;
    else high = middle;
  }
  return low === ring.length ? 0 : low;
}

function buildRing(shardNames: readonly string[]): readonly RingPoint[] {
  return shardNames
    .flatMap((shardName) =>
      Array.from({ length: POINTS_PER_SHARD }, (_, index) => ({
        position: hashToPosition(`${shardName}#${index}`),
        shardName,
      })),
    )
    .sort(compareRingPoints);
}

/** Consistent hashing: a key goes to the first ring point at or after its hash, wrapping around. */
export class HashRingShardStrategy implements ShardStrategy {
  private readonly ring: readonly RingPoint[];

  constructor(shardNames: readonly string[]) {
    if (shardNames.length === 0) {
      throw new Error("HashRingShardStrategy needs at least one shard name");
    }
    this.ring = buildRing(shardNames);
  }

  shardFor(key: string): string {
    const position = hashToPosition(key);
    return (this.ring[firstPointAtOrAfter(this.ring, position)] as RingPoint).shardName;
  }
}
