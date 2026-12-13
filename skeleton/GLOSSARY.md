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
One partition of a domain's data, selected by a shard key.
_Avoid_: Partition, bucket

**Replica**:
A read-only copy of a shard's database.
_Avoid_: Follower, slave

**Port**:
An interface for something outside the application's logic (clock, cache, SQL client, telemetry), with at least two adapters: the real one and a test one.
_Avoid_: Gateway, abstraction

**Fan-out**:
A request that must touch every shard because it is not keyed by the shard key, run through the database manager's `queryAll` or `executeAll`.
_Avoid_: Scatter-gather, broadcast

**Telemetry**:
The metrics and traces the service emits about itself, behind one port and off unless enabled.
_Avoid_: Monitoring, observability (those name the stack that consumes it)

**Instrumented decorator**:
A class that wraps one port's adapter to record a span and metrics around each call, without changing behaviour.
_Avoid_: Interceptor, middleware
