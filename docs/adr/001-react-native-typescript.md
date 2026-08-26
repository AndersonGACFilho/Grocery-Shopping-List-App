# ADR 001: React Native with Strict TypeScript

## Status
Accepted

## Date
2026-08-26

## Context
The application is a mobile personal finance tool designed for grocery budget tracking, billing cycle calculations, offline persistence, and cross-device sync. The target platform is Android, while retaining cross-platform architecture.

## Problem
Selecting a development stack that enables fast UI iteration, robust typing, platform parity, and strong maintainability without backend dependency.

## Considered Options
1. **Native Android (Kotlin/Jetpack Compose)**: Strong native integration, but limits cross-platform capabilities.
2. **Flutter (Dart)**: High performance, but diverges from React ecosystem.
3. **React Native + TypeScript (Strict Mode)**: Cross-platform native compilation, reactive component model, rich ecosystem, and end-to-end type safety.

## Decision
Adopt **React Native with strict TypeScript** (`strict: true`, `noImplicitAny: true`, `strictNullChecks: true`, `noUncheckedIndexedAccess: true`).

## Rationale
- Familiar component-based reactive paradigm.
- Strict compiler options catch potential null pointer exceptions and type discrepancies at compile time.
- Decoupled pure TypeScript domain layer runs identically in Jest tests, Android, and iOS.

## Consequences
- Requires strict typing across all modules without using `any`.
- Native dependencies must be verified for offline and React Native compatibility.

## Rejected Alternatives
- Pure JavaScript: Rejected due to risk of runtime type errors in financial calculations.
