# Synthetic compute cost crossover

Hosted costs less at 500 jobs/month. Local costs less at 2,000 jobs/month, but its 94% accuracy fails the fixed 95% floor, so hosted is the only eligible option at the higher workload. These invented records illustrate a comparison method; they are not quotes, benchmarks, or purchasing advice.

## Priced comparison

Both options process the same synthetic job definition over a one-month accounting period. Accuracy is the percent of jobs with a correct result on the same labeled workload for both options. The 95% floor is inclusive and fixed before either workload is compared. A failed or unknown accuracy cannot pass the gate.

The modeled monthly cost is the fixed charge (USD cents/month) plus the workload (jobs/month) times the variable rate (USD cents/job). Local uses 12,000 cents/month plus 2 cents/job; hosted uses 2,000 cents/month plus 12 cents/job. The modeled costs tie at `(12,000 − 2,000) / (12 − 2) = 1,000 jobs/month`. This is a cost intersection, not a quality or adoption threshold.

| Jobs/month | Local USD/month | Hosted USD/month | Raw cheaper option | Local / hosted accuracy | Cheapest among quality passes |
| ---: | ---: | ---: | --- | --- | --- |
| 500 | 130.00 | 80.00 | Hosted | 95% / 96% | Hosted |
| 2,000 | 160.00 | 260.00 | Local | 94% / 95% | Hosted (local vetoed) |

```json
{"kind":"toy-compute-cost-v1","qualityFloorPct":95,"pricing":{"local":{"fixedUsdCentsPerMonth":12000,"variableUsdCentsPerJob":2},"hosted":{"fixedUsdCentsPerMonth":2000,"variableUsdCentsPerJob":12}},"workloads":[{"jobsPerMonth":500,"accuracyPct":{"local":95,"hosted":96}},{"jobsPerMonth":2000,"accuracyPct":{"local":94,"hosted":95}}]}
```

## Unknown charge

If the local monthly fixed charge is unknown, its modeled cost and the cost intersection are unknown, not zero. This withholds the raw comparison at both workloads. At 500 jobs/month both options pass, but there is no established cheapest eligible option. At 2,000 jobs/month hosted is the sole quality pass; that does not establish it is cheaper than local. Unmodeled real costs such as operator time and transfer fees are not assumed zero and these records do not establish real total cost of ownership.

```json
{"kind":"toy-compute-cost-v1","qualityFloorPct":95,"pricing":{"local":{"fixedUsdCentsPerMonth":null,"variableUsdCentsPerJob":2},"hosted":{"fixedUsdCentsPerMonth":2000,"variableUsdCentsPerJob":12}},"workloads":[{"jobsPerMonth":500,"accuracyPct":{"local":95,"hosted":96}},{"jobsPerMonth":2000,"accuracyPct":{"local":94,"hosted":95}}]}
```

To recompute, parse either JSON record and pass it to `checkComputeCostCrossoverFixture` in the [offline checker](../scripts/check-compute-cost-crossover-fixture.mjs). It returns the cost estimates in USD cents/month, the raw cheaper option if determinable, each quality gate status, and the cheapest among passes if determinable. It uses no provider data or network access.
