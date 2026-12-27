# Solvent Window

**How much solvent can you use before you lose too much product?** Compare countercurrent and equal-split crosscurrent liquid–liquid extraction across 1–12 ideal stages. See where the solvent needed to remove an impurity exceeds the amount allowed by product recovery.

[Try the interactive model](https://4onv.github.io/solvent-window/) · [Download one offline HTML file](https://github.com/4onv/solvent-window/releases/latest/download/index.html) · [Example inputs](demo.json)

![Synthetic case showing a narrow flow window at three stages and a wider one at four](preview.png)

## Try this comparison

1. In the **synthetic demo**, the carrier flow is 1,000 kg/h. The targets are 90% impurity removal and 95% product retention. Select **3** stages at the test flow of 375 kg/h.
2. Change **Full K ranges** to **Midpoint K**. Impurity removal jumps from 87.69% to 92.30%. The midpoint hides a miss. Under the full ranges, three stages only work from about 415.20 to 416.72 kg/h.
3. Return to **Full K ranges**. At **4** stages the interval widens to about 338.10–416.67 kg/h. Switch to **Crosscurrent**. With the same total solvent budget, none of the 12 stage counts offers an overlap.
4. Try [a stricter synthetic case](tight.json) with 98% retention. Even adding stages up to 12 cannot meet both limits across these ranges.

**Limited solvent supply?** Enter 320 kg/h under **Available solvent** in the synthetic demo. Four countercurrent stages now fall short by about 18.10 kg/h. Five allow about 300.70–320 kg/h. Change the test flow to 310 kg/h to see five stages pass. Clear the availability field to remove the cap.

The chart uses a log axis. A thin bar can represent a single flow. A striped gap means the required minimum exceeds the permitted maximum, including any supply cap. Read the numbers in the selected row and use the exported flags for borderline cases. Display values are rounded.

## Reproduce or automate

All calculations run locally. The release HTML works alone. In a checkout, keep `index.html` and `window.js` together. No server or packages required. With Node.js 22 or 24 run the following from the checkout.

```sh
node window.js demo.json > results.json
node window.js tight.json --csv > windows.csv
node --test
```

**Save case** downloads just the inputs for **Open case** or CLI replay. **Full JSON** contains the inputs and 48 rows. CSV contains those rows only. Both layouts and both K settings are always included. Filter by `mode`, `basis` and `stages`. A row can be `feasible` even if the supplied test flow fails (`passes` is false). If infeasible, `minKgH` and `maxKgH` remain the two conflicting constraints. Exit 0 denotes a computed report, including infeasible cases. Exit 2 denotes an input or usage error.

### JSON input

An optional `availableKgH` (0.001–10¹² kg/h) caps the **total** fresh solvent across all stages. Omit it for the original uncapped calculation. The solver reports the smaller of `retentionMaxKgH` and the cap as `maxKgH`. The `supplyLimited` flag means supply lowers that maximum. `shortfallKgH` measures how much supply is missing for impurity removal alone. Increasing supply cannot resolve conflicting removal and retention requirements. Unspecified supply and shortfall are null in JSON and blank in CSV. Test performance is calculated at the requested rate even when it exceeds supply, and that row fails.

Use a UTF-8 object up to 64 KiB with the exact numeric keys in [demo.json](demo.json). Use each key once. Standard JSON parsing keeps the last value of a duplicate key.

| Keys | Basis and accepted interval |
| --- | --- |
| `carrierKgH` | Solute-free feed carrier, 0.001–10⁷ kg/h |
| `solventKgH` | Total clean solvent for the test, 0–10¹² kg/h |
| `impurityLow`, `impurityHigh` | Distribution ratio for impurity, 10⁻⁵–10⁴ |
| `productLow`, `productHigh` | Distribution ratio for product, 10⁻⁵–10⁴ |
| `removePct`, `retainPct` | Minimum fractions of the respective feed solutes expressed as percentages, 0.01–99.99 |

Set low equal to high for a known K. These input limits are numerical guardrails. Calculated solvent bounds can fall outside the test input range.

## Model

For each solute, define X as kg solute per kg feed carrier and Y as kg solute per kg solvent at equilibrium. Use **K = Y/X** on this mass-ratio basis. A concentration ratio in mol/L needs a basis conversion before use.

With carrier F, total solvent S, N ideal contacts and extraction factor E = KS/F, the fraction R of entering solute remaining in the final raffinate is

```text
Countercurrent      R = 1 / (1 + E + E² + … + Eᴺ)
Crosscurrent        R = (1 + E/N)⁻ᴺ
```

Both arrangements give R = 1/(1+E) in one stage. At E = 1 the countercurrent expression is 1/(N+1). See the [CMU derivation and basis discussion](https://kitchingroup.cheme.cmu.edu/differentiable-flowsheets/docs/unit-operations-chemical.html).

Removal is 1 − R for the impurity. Product retention is R for the product. Increasing E decreases R, so the lowest impurity K controls minimum solvent and the highest product K controls maximum solvent. This yields a common interval over the specified independent K ranges. The midpoint is a comparison, with no probability interpretation.

The solver inverts the log of each reciprocal fraction using a closed form for crosscurrent and bracketed bisection for countercurrent. It sums in reverse powers for E > 1. Intervals and test flows use a relative tolerance of 10⁻¹². Tests independently reconstruct the feed from stage outlet balances.

### Limits

This ideal, steady-state screening calculation assumes immiscible carriers, solute-free incoming solvent, dilute noninteracting solutes, constant K and equilibrium stages. No phase-equilibrium prediction, solvent selection, nonideal loading, entrainment, stage efficiencies, hydraulic constraints or economics. Examples are synthetic. The model has no plant validation and is unsuitable for equipment sizing or operating decisions.

[Research and comparison](docs/research-2026-12-26.md) · [MIT license](LICENSE)
