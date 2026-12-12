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

function buildRing(shardNames: readonly string[]): readonly RingPoint[] {
  return shardNames
    .flatMap((shardName) =>
      Array.from({ length: POINTS_PER_SHARD }, (_, index) => ({
        position: hashToPosition(`${shardName}#${index}`),
        shardName,
      })),
    )
    .sort((a, b) => (a.position < b.position ? -1 : a.position > b.position ? 1 : a.shardName.localeCompare(b.shardName)));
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
    const first = this.ring[0] as RingPoint;
    const owner = this.ring.find((point) => point.position >= position) ?? first;
    return owner.shardName;
  }
}
