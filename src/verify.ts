// Read-only checks of the Netrona deployment on Robinhood Chain (chain id 4663).
// Every check reads public chain state or Sourcify; nothing is signed or sent.
// Usage: npm run verify            (RPC_URL overrides the default endpoint)
import { createPublicClient, getAddress, http, parseAbi, type Address } from "viem";
import deployment from "./deployment-4663.json" with { type: "json" };

const RPC_URL = process.env.RPC_URL ?? "https://rpc.mainnet.chain.robinhood.com";
const CHAIN_ID = 4663;

// Third-party contracts the adapters are wired to (Robinhood Chain mainnet).
const WETH = getAddress("0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73");
const USDG = getAddress("0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168");
const UNI_V3_FACTORY = getAddress("0x1f7d7550b1b028f7571e69a784071f0205fd2efa");
const UNI_V3_SWAP_ROUTER02 = getAddress("0xcaf681a66d020601342297493863e78c959e5cb2");
const UNI_V4_POOL_MANAGER = getAddress("0x8366a39CC670B4001A1121B8F6A443A643e40951");
const MORPHO_BLUE = getAddress("0x9D53d5E3bd5E8d4Cbfa6DB1ca238AEA02E651010");
const NTR = getAddress("0x50A35D87Ab0f24482eE0A09A9eC95896AAD9FD58");

// Published parameters.
const FEE_BPS = 10;
const MAX_FEE_BPS = 50;
const MAX_STEPS = 8;
const UNLOCK_NOTICE_S = 7 * 86_400;

const d = {
  router: getAddress(deployment.router),
  uniswapV3Adapter: getAddress(deployment.uniswapV3Adapter),
  uniswapV4Adapter: getAddress(deployment.uniswapV4Adapter),
  erc4626Adapter: getAddress(deployment.erc4626Adapter),
  morphoBlueAdapter: getAddress(deployment.morphoBlueAdapter),
  registry: getAddress(deployment.registry),
  automation: getAddress(deployment.automation),
  ntrLock: getAddress(deployment.ntrLock),
  workflowPay: getAddress(deployment.workflowPay),
  feeBurner: getAddress(deployment.feeBurner),
};
const adapters = [d.uniswapV3Adapter, d.uniswapV4Adapter, d.erc4626Adapter, d.morphoBlueAdapter];

const abi = parseAbi([
  "function feeBps() view returns (uint16)",
  "function MAX_FEE_BPS() view returns (uint16)",
  "function MAX_STEPS() view returns (uint256)",
  "function weth() view returns (address)",
  "function isAdapter(address) view returns (bool)",
  "function router() view returns (address)",
  "function swapRouter() view returns (address)",
  "function factory() view returns (address)",
  "function poolManager() view returns (address)",
  "function morpho() view returns (address)",
  "function balanceOf(address) view returns (uint256)",
  "function ntr() view returns (address)",
  "function registry() view returns (address)",
  "function NOTICE() view returns (uint256)",
  "function totalOwed() view returns (uint256)",
]);

const client = createPublicClient({ transport: http(RPC_URL, { retryCount: 3 }) });
const read = <T>(address: Address, functionName: string, args: unknown[] = []) =>
  client.readContract({ address, abi, functionName: functionName as never, args: args as never }) as Promise<T>;

let passed = 0;
let failed = 0;
async function check(name: string, fn: () => Promise<boolean | string>) {
  try {
    const r = await fn();
    if (r === true) {
      passed++;
      console.log(`ok    ${name}`);
    } else {
      failed++;
      console.log(`FAIL  ${name}${typeof r === "string" ? `: ${r}` : ""}`);
    }
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name}: ${(e as Error).message.split("\n")[0]}`);
  }
}
const eq = (a: string, b: string) => (a.toLowerCase() === b.toLowerCase() ? true : `got ${a}, expected ${b}`);

const block = await client.getBlockNumber();
console.log(`Netrona deployment check · chain ${CHAIN_ID} · block ${block} · ${new Date().toISOString()}`);

await check("chain id is 4663", async () => (await client.getChainId()) === CHAIN_ID);

for (const [name, address] of Object.entries(d)) {
  await check(`${name} has code at ${address}`, async () => ((await client.getCode({ address })) ?? "0x").length > 2);
}

for (const [name, address] of Object.entries(d)) {
  await check(`${name} source is an exact match on Sourcify`, async () => {
    const r = await fetch(`https://sourcify.dev/server/v2/contract/${CHAIN_ID}/${address}`);
    if (!r.ok) return `HTTP ${r.status}`;
    const j = (await r.json()) as { match?: string };
    return j.match === "exact_match" ? true : `match ${j.match}`;
  });
}

await check(`router fee is ${FEE_BPS} bps`, async () => Number(await read<number>(d.router, "feeBps")) === FEE_BPS);
await check(`router fee ceiling is ${MAX_FEE_BPS} bps`, async () => Number(await read<number>(d.router, "MAX_FEE_BPS")) === MAX_FEE_BPS);
await check(`router allows at most ${MAX_STEPS} steps`, async () => (await read<bigint>(d.router, "MAX_STEPS")) === BigInt(MAX_STEPS));
await check("router wraps through the official WETH", async () => eq(await read<string>(d.router, "weth"), WETH));

for (const a of adapters) {
  const name = Object.entries(d).find(([, v]) => v === a)![0];
  await check(`${name} is allowlisted on the router`, async () => await read<boolean>(d.router, "isAdapter", [a]));
  await check(`${name} answers only to the router`, async () => eq(await read<string>(a, "router"), d.router));
}
await check("automation runs plans through the router", async () => eq(await read<string>(d.automation, "router"), d.router));

await check("Uniswap V3 adapter uses the official SwapRouter02", async () => eq(await read<string>(d.uniswapV3Adapter, "swapRouter"), UNI_V3_SWAP_ROUTER02));
await check("Uniswap V3 adapter uses the official factory", async () => eq(await read<string>(d.uniswapV3Adapter, "factory"), UNI_V3_FACTORY));
await check("Uniswap V4 adapter uses the official PoolManager", async () => eq(await read<string>(d.uniswapV4Adapter, "poolManager"), UNI_V4_POOL_MANAGER));
await check("Uniswap V4 adapter uses the official WETH", async () => eq(await read<string>(d.uniswapV4Adapter, "weth"), WETH));
await check("Morpho Blue adapter uses the official Morpho Blue", async () => eq(await read<string>(d.morphoBlueAdapter, "morpho"), MORPHO_BLUE));

for (const name of ["ntrLock", "workflowPay", "feeBurner"] as const) {
  await check(`${name} is wired to the NTR token`, async () => eq(await read<string>(d[name], "ntr"), NTR));
}
await check("workflowPay reads authors from the registry", async () => eq(await read<string>(d.workflowPay, "registry"), d.registry));
await check("feeBurner buys through the router", async () => eq(await read<string>(d.feeBurner, "router"), d.router));
await check("ntrLock keeps a 7 day unlock notice", async () => (await read<bigint>(d.ntrLock, "NOTICE")) === BigInt(UNLOCK_NOTICE_S));
await check("ntrLock holds at least the NTR it owes", async () => {
  const [held, owed] = await Promise.all([read<bigint>(NTR, "balanceOf", [d.ntrLock]), read<bigint>(d.ntrLock, "totalOwed")]);
  return held >= owed ? true : `holds ${held}, owes ${owed}`;
});

// The router keeps nothing between transactions.
await check("router holds no ETH", async () => (await client.getBalance({ address: d.router })) === 0n);
for (const [sym, token] of [["WETH", WETH], ["USDG", USDG]] as const) {
  await check(`router holds no ${sym}`, async () => (await read<bigint>(token, "balanceOf", [d.router])) === 0n);
  for (const a of adapters) {
    const name = Object.entries(d).find(([, v]) => v === a)![0];
    await check(`${name} holds no ${sym}`, async () => (await read<bigint>(token, "balanceOf", [a])) === 0n);
  }
}

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
