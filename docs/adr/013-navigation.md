# ADR 013: Strongly-Typed React Navigation

## Status
Accepted

## Date
2026-08-26

## Context
Navigation across the 5 primary application sections (Wallet, Products, Purchase, History, Settings) must be fluid, accessible, mobile-optimized, and strongly typed.

## Problem
Preventing loose route string literals and navigation runtime errors.

## Considered Options
1. **Custom State-Based Navigation**: High maintenance and lacks native transition/gesture support.
2. **React Navigation Bottom Tabs (`@react-navigation/bottom-tabs`) with Strict Type ParamList**: Standard React Native navigation library with complete TypeScript ParamList typing.

## Decision
Use **React Navigation Bottom Tabs** with `RootTabParamList`:
- `Wallet`: Dashboard home
- `Products`: Catalog management
- `Purchase`: Shopping trip checklist
- `History`: Historical cycle timeline and Excel exporter
- `Settings`: Configurations, language, and JSON backup

## Rationale
- Familiar mobile navigation pattern with one-tap access to core areas.
- No business logic inside navigation components.

## Consequences
- Navigators must use typed navigation hooks.
