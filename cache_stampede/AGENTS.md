# Agent Instructions

## General Guidelines

- Prefer Bun over Node.js for all operations
- Use `bun <file>` instead of `node <file>` or `ts-node <file>`
- Use `bun test` instead of jest or vitest
- Use `bun check` instead of `tsc --noEmit`

## Code Style

- Use immutable patterns - create new objects, never mutate existing ones
- Prefer simple solutions over complex ones
- Extract reusable code into utilities

## Database

- Use `bun:sqlite` for SQLite databases
- Use `Bun.redis` for Redis

## Testing

- Tests are optional - focus on implementation correctness
- Don't write test files unless specifically requested