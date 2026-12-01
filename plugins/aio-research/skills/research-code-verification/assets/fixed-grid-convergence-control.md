# Fixed-grid timestep and conservation controls

A completed run can fail conservation, and a stable timestep can still produce too much error. Check each condition separately on the exact output. These first-party fixtures contain only terminal velocities from a synthetic periodic shear flow; they do not exercise or validate an external solver.

## Independent reference

Take a parallel velocity field `(u(y,t), 0)` with `y` periodic on `[0,1)`, constant kinematic viscosity `ν`, and no forcing. The velocity depends only on `y`, so its advective derivative is zero and `u_t = ν u_yy`. For initial velocity `m + A sin(2πy)`, substitution gives

`u_ref(y,t) = m + A exp(-4π²νt) sin(2πy)`.

For a run with `N` cells, compare all `N` reported velocities to this same continuous solution at `y = j/N`, `j = 0,…,N−1`, and the shared terminal time `T`. Use maximum absolute nodal error; do not use the fine grid as the reference for the coarse grid. For conservation, periodicity gives `d/dt ∫u dy = 0`; the initial samples have mean `m` on both grids. Use `abs(sum(u)/N − m)` for the absolute change in mean streamwise momentum per unit density and period. Do not substitute this change for the reference error.

The profiles were produced by a first-party forward Euler replay of the periodic centered diffusion stencil `u[j] ← u[j] + ν Δt N² (u[j−1] − 2u[j] + u[j+1])` using the old array for every update. The final samples are rounded to 15 decimal places. The reference calculation uses the formula above, not the stencil or any reported sample.

## Original check: spatial comparison, then change only the timestep

First compare the coarse and fine profiles at the same timestep, verifying the grid, step counts, completion, and terminal time. Then increase the timestep on the **same fine grid** with the same initial condition, viscosity, and terminal time. The absolute error bound is `0.005` for all three profiles. The altered timestep still has `ν Δt N² = 0.5`; the expected rejection is for exceeding the reference-error tolerance, not for failing to finish.

```original-fixture
{"endTime":1,"viscosity":0.015625,"mean":1,"amplitude":1,"referenceTolerance":0.005,"coarse":{"cells":12,"timeStep":0.03125,"steps":32,"observedEndTime":1,"completed":true,"u":[1,1.272045905842767,1.471197330910771,1.544091811685534,1.471197330910771,1.272045905842767,1,0.727954094157234,0.528802669089229,0.455908188314467,0.528802669089229,0.727954094157233]},"fine":{"cells":16,"timeStep":0.03125,"steps":32,"observedEndTime":1,"completed":true,"u":[1,1.206928941803071,1.382354828032152,1.499570657748487,1.540731383441903,1.499570657748487,1.382354828032152,1.206928941803071,1,0.793071058196929,0.617645171967847,0.500429342251514,0.459268616558097,0.500429342251513,0.617645171967847,0.793071058196929]},"changedTimestep":{"cells":16,"timeStep":0.125,"steps":8,"observedEndTime":1,"completed":true,"u":[1,1.203124555499389,1.375325238752677,1.490386056737631,1.530790042944956,1.490386056737631,1.375325238752677,1.203124555499389,1,0.796875444500611,0.624674761247323,0.509613943262369,0.469209957055045,0.509613943262369,0.624674761247323,0.796875444500611]}}
```

| Run | Max reference error | Decision |
|---|---:|---|
| Coarse, 12 cells | `0.00445032586924` | Within tolerance |
| Fine, 16 cells | `0.00108989762561` | Within tolerance; smaller error |
| Fine, larger timestep | `0.00885144287134` | Reject: exceeds tolerance |

## Consolidated check: completed coarse run fails conservation

This separate pair has different initial and terminal conditions. The coarse terminal profile includes a deliberately seeded `+0.002` offset at every cell, without changing the completed status or end time. Apply the predeclared `1e-12` conservation tolerance to absolute mean change. Report the finer-run reference error separately; it cannot clear the coarse conservation failure.

```consolidated-fixture
{"endTime":0.5,"viscosity":0.015625,"mean":0.8,"amplitude":0.5,"conservationTolerance":1e-12,"coarse":{"cells":8,"timeStep":0.03125,"steps":16,"observedEndTime":0.5,"completed":true,"u":[0.802,1.065071876838772,1.174039816104335,1.065071876838772,0.802,0.538928123161228,0.429960183895665,0.538928123161228]},"fine":{"cells":16,"timeStep":0.03125,"steps":16,"observedEndTime":0.5,"completed":true,"u":[0.8,0.940702059068866,1.059983505111839,1.139684819257877,1.167672198922458,1.139684819257877,1.059983505111839,0.940702059068866,0.8,0.659297940931134,0.540016494888161,0.460315180742123,0.432327801077542,0.460315180742122,0.540016494888161,0.659297940931134]}}
```

- Completed coarse run: absolute mean change `0.002`; flag a conservation violation.
- Completed finer run: mean change within `1e-12`; max reference error `0.000370726758141`. That error is a separate measured value, not a pass against an unstated tolerance.

These checks cover only this periodic shear model, these grids and timesteps, and the stated norms and bounds. Two grid sizes do not establish an order of spatial convergence or general solver accuracy.
