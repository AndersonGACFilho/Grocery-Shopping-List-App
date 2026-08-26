# ADR 006: Purchase Identification via RFC4122 UUID v4

## Status
Accepted

## Date
2026-08-26

## Context
The application supports manual data synchronization across independent physical devices via JSON export/import without a central server or auto-increment coordinator.

## Problem
Preventing ID collisions and enabling idempotent duplicate detection when merging backups from different devices.

## Considered Options
1. **Auto-incrementing Integer IDs (`1, 2, 3...`)**: Collides immediately when two separate devices create purchases independently.
2. **Timestamp-Based IDs**: Can collide if purchases are created at the exact same millisecond or clocks are skewed.
3. **Globally Unique Identifiers (RFC4122 UUID v4)**: 128-bit pseudorandom identifiers with virtually zero collision probability.

## Decision
Use **RFC4122 UUID v4** as the authoritative primary key for all purchases (`550e8400-e29b-41d4-a716-446655440000`).

## Rationale
- Enables decentralized, collision-free ID generation on any device.
- Makes inter-device backup import 100% idempotent: incoming purchases with existing UUIDs are immediately recognized as duplicates and ignored.

## Consequences
- Requires pure TypeScript UUID generation and validation.
