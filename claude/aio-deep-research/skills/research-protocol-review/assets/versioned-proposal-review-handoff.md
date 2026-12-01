# Versioned proposal review handoff

Use this desk check before forwarding a revised proposal to experiment design. It extends the proposal comparison with separate review subjects, scope dispositions, a small experiment budget, and explicit prerequisites. The example is fictional; its approvals and reviewer labels are modeled records, not verified identities or authority. No experiment is performed.

1. Freeze Part 1 (question, bottleneck, scope, outcome, and non-goals) and the original claim IDs. Pin the reviewed revision before receiving the candidate. Keep the previous revision and ledger read-only; never transfer a prior disposition to edited content.
2. Assemble Part 2 with separately reviewed framework, plain-language procedure, and introduction, alongside related work and its citation queue. For each approval, record the exact subject digest. Framework, procedure, and introduction depend on the approved Part 1 digest; related-work citation checks are tracked separately and stay pending until checked. Use the selected proposal language for the confirmation card.
3. Compare scope, bottleneck, and outcome field by field. Bind a drift disposition to the specific old and proposed values and record who made the decision. A documented acceptance of one field does not accept another. Retain rejected changes and rationale (including unnecessary stages). Disposition of a proposal is not approval of a replacement Part 1.
4. Preserve original claim-to-test mappings and comparison baselines as history. Bind the candidate's comparative test and minimum evidence to the current question and, where used, the procedure. A missing comparator leaves the claim incomplete; changed dependencies require a rebind before carrying a validation decision forward. Do not use the historical comparator as a substitute for one missing in the candidate.
5. Reserve the main comparison and rank only necessary diagnostics within the pinned cap. Name the component removed, the claim it diagnoses, and the cost; defer optional work that does not fit. A cost cap is not a stop condition: state the observable event that ends testing even if the cap has not been reached.
6. Return a confirmation card with the Part 1 and Part 2 digests, review and claim states, citation queue, and handoff disposition. A stale review or test mapping, unresolved drift, missing baseline, or missing stop condition withholds the handoff. A clear desk check means only that the record can move to planning review, not that anyone may execute it.

## Fictional baseline: toy queue replay

The toy uses generated replay logs only. The approval states below represent a prior fictional independent review. The bundled tests derive subject digests from JSON-serialized fixture fields and keep the prior pin outside the candidate. If the replay target changes from wait to throughput without a decision, the wait test mapping cannot carry forward. Accepting a narrower replay window does not resolve an outcome swap. A proposed extra ranking stage can be declined while retaining the one-lane comparator in history.

```json proposal-handoff-v1
{
  "part1": {
    "question": "Does swapping the routing rule reduce the median simulated queue wait?",
    "bottleneck": "routing delay",
    "window": "all synthetic shifts",
    "outcome": "median simulated wait",
    "nonGoals": ["No live queues", "No staff evaluation"]
  },
  "part2": {
    "framework": "Compare two routing rules on a frozen replay.",
    "procedure": "Replay the same arrivals and pair each arrival with its service start.",
    "introduction": "This proposal concerns a toy queue, not operational performance.",
    "relatedWork": "Toy comparison note; passage check pending."
  },
  "claims": [
    {"id":"wait", "procedureDependent":true, "test":"paired median contrast", "baseline":"one-lane replay", "minimum":"20 paired synthetic records"},
    {"id":"count", "procedureDependent":false, "test":"arrival-count check", "baseline":"frozen arrival manifest", "minimum":"one complete manifest"}
  ],
  "budget": {"cap":3, "main":2, "diagnostics":[
    {"id":"remove-routing", "claim":"wait", "change":"disable the routing rule only", "reason":"Separate routing from the rest of the replay.", "cost":1, "necessary":true},
    {"id":"repeat-seed", "claim":"wait", "change":"repeat with another seed", "reason":"Optional robustness check.", "cost":1, "necessary":false}
  ]},
  "stop": "Stop after the paired contrast and one routing-removal diagnostic, or if the replay manifest differs from the frozen manifest.",
  "citations": [{"id":"toy-note", "state":"pending"}]
}
```

## Tarjeta de confirmación (ejemplo sintético)

- **Parte 1:** conserva el resumen SHA-256 de la pregunta aprobada sobre la espera en la cola simulada.
- **Parte 2:** conserva las decisiones sobre el marco y la introducción; vuelve a revisar el procedimiento si se añade el cálculo por turno. La cita de los trabajos relacionados sigue pendiente.
- **Entrega a diseño experimental:** retenida hasta revisar el procedimiento y su comparación dependiente. La tarjeta no autoriza la ejecución.

This bilingual example tests a fixture-level language choice; it does not verify language selection or review behavior in any host.

Run from the source checkout root: `node --test test/research-protocol-review/assets/versioned-proposal-review-handoff.test.mjs`.
