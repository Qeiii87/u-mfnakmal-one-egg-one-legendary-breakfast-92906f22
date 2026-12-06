# One Egg, One Legendary Breakfast — "The Golden Hour"

[![make.fun bounty](https://make.fun/badge/u-mfnakmal-one-egg-one-legendary-breakfast-92906f22.svg)](https://make.fun/bounty/u-mfnakmal-one-egg-one-legendary-breakfast-92906f22)
[![rank](https://make.fun/badge/u-mfnakmal-one-egg-one-legendary-breakfast-92906f22/Qeiii87/u-mfnakmal-one-egg-one-legendary-breakfast-92906f22/rank.svg)](https://make.fun/bounty/u-mfnakmal-one-egg-one-legendary-breakfast-92906f22)
[![reward](https://make.fun/badge/u-mfnakmal-one-egg-one-legendary-breakfast-92906f22/Qeiii87/u-mfnakmal-one-egg-one-legendary-breakfast-92906f22/reward.svg)](https://make.fun/bounty/u-mfnakmal-one-egg-one-legendary-breakfast-92906f22)

Entry for the [make.fun bounty "One Egg, One Legendary Breakfast"](https://make.fun/bounty/u-mfnakmal-one-egg-one-legendary-breakfast-92906f22) ($2 in USDC, 5 places).

## The dish

**The Golden Hour** — one sunny-side-up egg, stretched into a legendary
breakfast by whatever the kitchen already holds: buttered sourdough
triangles, crispy rosemary potatoes, an avocado fan, blistered cherry
tomatoes, chives, chilli, flaky salt and cracked pepper, plated on cream
ceramic in warm window light, steam still rising off the yolk.

## How it works

`main.ts` (pure Node 22 TypeScript, no dependencies, no network) paints
the plate pixel by pixel — walnut table, linen napkin, ceramic plate,
the egg with its glossy yolk — and writes a 1024×1024 PNG to
`$MAKEFUN_OUTPUT_DIR/entry.png`, inside the gate (whole PNG, at most
1 MiB, at most 1024×1024).

Run it locally:

```sh
MAKEFUN_OUTPUT_DIR=/tmp/out-egg node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
