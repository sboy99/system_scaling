# Skeleton

A reusable starter for scaling-oriented backend services. Each business area lives in its own domain; everything common sits in core and shared; scaling concerns sit in managers.

## Language

**Domain**:
A self-contained business area (for example User) that owns all of its own layers in one folder.
_Avoid_: Feature, module, slice

**Handler**:
The domain layer that receives HTTP requests and turns them into service calls.
_Avoid_: Controller, route

**Service**:
The domain layer that holds the business logic and knows nothing about HTTP or storage.
_Avoid_: Use case, manager

**Repository**:
The domain layer that reads and writes the domain's persistent data.
_Avoid_: DAO, store

**Cache**:
The domain layer that keeps copies of the domain's hot data for fast reads.
_Avoid_: Memoizer

**Core**:
The folder holding every interface the application offers (the contracts domains and adapters agree on), with no implementations.
_Avoid_: Kernel, base

**Shared**:
The folder holding implementations used across domains: adapters and helpers.
_Avoid_: Common, utils

**Adapter**:
A shared implementation of a core interface for one concrete technology (for example Postgres or Redis).
_Avoid_: Driver, provider

**Helper**:
A shared stateless utility used by many domains.
_Avoid_: Util

**Manager**:
A layer above repositories that decides which database a request goes to, handling sharding and replication.
_Avoid_: Router, coordinator

**Shard**:
One partition of a domain's data, owned by exactly one place on the hash ring and made up of one or more Nodes.
_Avoid_: Partition, bucket

**Node**:
One database server belonging to a shard. It has a name chosen in config, which carries no meaning. Its role (Primary or Replica) is what counts, and the role can change.
_Avoid_: Instance, server, member

**Primary**:
The role of the one Node in a shard that accepts writes.
_Avoid_: Master, leader

**Replica**:
The role of a Node that holds a read-only copy of its shard's data and can later be promoted to Primary.
_Avoid_: Follower, slave

**Consistency**:
How fresh a read must be: strong reads the Primary, eventual may read a Replica that is slightly behind.

**Consistent hashing**:
The way a key is matched to its shard: shards sit on a ring, so adding or removing a shard moves only a small share of keys, and the order shards are listed in does not matter.
_Avoid_: Modulo sharding, hash mod N

**UUID v7**:
A time-ordered Universally Unique Identifier that embeds a Unix timestamp in its prefix, making generated IDs sortable by creation time and suitable for use as database primary keys.
_Avoid_: UUID v1, UUID v4, random ID, snowflake
