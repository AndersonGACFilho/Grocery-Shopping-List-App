---
type: "implementation"
date: "2026-08-29T23:00:12.468525+00:00"
question: "não permite mais decimais quero que permita tanto com . quanto com ,"
contributor: "graphify"
outcome: "useful"
source_nodes: ["InvalidQuantityError", "AppQuantityStepper", "AppNumericKeypad", "normalizeQuantityInput", "PurchaseQuickAddProductModal"]
---

# Q: não permite mais decimais quero que permita tanto com . quanto com ,

## Answer

Expanded from original query via graph vocab: [quantity, input, parse, format]. normalizeQuantityInput aceita ponto ou vírgula, de 0,001 a 999 e até três casas decimais. AppQuantityStepper usa decimal-pad, preserva um único separador e aceita ambos; AppNumericKeypad oferece teclas dedicadas para ponto e vírgula e voltou a validar decimais. O fluxo rápido permite valores abaixo de 1. Validado no Android físico com 1.5 e 1,25, além dos testes e typecheck.

## Outcome

- Signal: useful

## Source Nodes

- InvalidQuantityError
- AppQuantityStepper
- AppNumericKeypad
- normalizeQuantityInput
- PurchaseQuickAddProductModal