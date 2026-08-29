---
type: "query"
date: "2026-08-29T05:29:09.296478+00:00"
question: "a quantidade deveria ser um numero com incrementador e decrementador"
contributor: "graphify"
outcome: "useful"
source_nodes: ["PurchaseScreen", "PurchaseDraftState", "InvalidQuantityError"]
---

# Q: a quantidade deveria ser um numero com incrementador e decrementador

## Answer

Expanded via graph vocabulary: PurchaseScreen, PurchaseDraftState, InvalidQuantityError. Replaced the whole-unit wheel with an inline decrement/value/increment control. The value opens the existing decimal keypad, preserving quantities such as 1,5. Added translated accessibility labels and kept calculations in usePurchaseDraftStore unchanged. TypeScript and all 116 tests pass.

## Outcome

- Signal: useful

## Source Nodes

- PurchaseScreen
- PurchaseDraftState
- InvalidQuantityError