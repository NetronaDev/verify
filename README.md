# Netrona verify

Read-only checks of the Netrona deployment on Robinhood Chain (chain id 4663). Anyone can run them; nothing is signed
or sent. Each check prints one `ok` or `FAIL` line and the run ends with `N passed, M failed`.

## Run

Requires Node 20 or newer.

```sh
npm install
npm run verify
```

Set `RPC_URL` to use another Robinhood Chain endpoint. The addresses come from
[`src/deployment-4663.json`](src/deployment-4663.json), the same file as in the
[contracts](https://github.com/NetronaDev/contracts) repository.

## What is checked

- Every Netrona contract has code at its published address.
- Every Netrona contract's source is an exact match on Sourcify.
- The router fee is 10 bps, its compile-time ceiling is 50 bps, and a plan has at most 8 steps.
- The four adapters are allowlisted on the router, and each one answers only to that router.
- The automation contract runs plans through the same router.
- Each adapter is wired to the official protocol contract: Uniswap V3 SwapRouter02 and factory, the Uniswap V4
  PoolManager, Morpho Blue, and the official WETH.
- The router and the adapters hold no ETH, WETH or USDG between transactions.
- The lock, payment and burn contracts are wired to the NTR token, the lock keeps a 7 day notice, and it holds at least
  the NTR it owes.

## Reports

Dated results are kept in [`reports/`](reports/), one file per run date (UTC).

## License

MIT. See [LICENSE](LICENSE).
