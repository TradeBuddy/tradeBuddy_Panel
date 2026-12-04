
import { chromium } from "playwright";

const outDir = process.argv[2];
const browser = await chromium.launch();
const envelope = (data) => ({ success: true, message: "ok", data });

const instruments = [
  { symbol: "NIFTY", key: "NIFTY-IDX", ltp: 22419.65, dayOpen: 22280, dayHigh: 22460, dayLow: 22250, dayClose: 22270 },
  { symbol: "BANKNIFTY", key: "BANKNIFTY-IDX", ltp: 47850.3, dayOpen: 47600, dayHigh: 47990, dayLow: 47510, dayClose: 47990 },
  { symbol: "FINNIFTY", key: "FINNIFTY-IDX", ltp: 21980.1, dayOpen: 21850, dayHigh: 22040, dayLow: 21790, dayClose: 21990 },
  { symbol: "INDIA VIX", key: "INDIAVIX-IDX", ltp: 13.42, dayOpen: 13.8, dayHigh: 14.1, dayLow: 13.3, dayClose: 13.61 },
  { symbol: "RELIANCE", key: "RELIANCE-EQ", ltp: 2945.6, dayOpen: 2910, dayHigh: 2960, dayLow: 2895, dayClose: 2901, bid: 2945.4, ask: 2945.8, volume: 3456789 },
  { symbol: "TCS", key: "TCS-EQ", ltp: 4120.15, dayOpen: 4150, dayHigh: 4155, dayLow: 4098, dayClose: 4160, bid: 4119.9, ask: 4120.4, volume: 1245000 },
  { symbol: "HDFCBANK", key: "HDFCBANK-EQ", ltp: 1685.2, dayOpen: 1670, dayHigh: 1690, dayLow: 1665, dayClose: 1668, bid: 1685, ask: 1685.4, volume: 2890000 },
  { symbol: "ICICIBANK", key: "ICICIBANK-EQ", ltp: 1240.55, dayOpen: 1252, dayHigh: 1255, dayLow: 1235, dayClose: 1253, bid: 1240.3, ask: 1240.7, volume: 4120000 },
  { symbol: "INFY", key: "INFY-EQ", ltp: 1880.9, dayOpen: 1860, dayHigh: 1889, dayLow: 1855, dayClose: 1858, bid: 1880.6, ask: 1881.1, volume: 2760000 },
];

const marketData = instruments.map((i) => ({
  instrumentKey: i.key, symbol: i.symbol, ltp: i.ltp,
  bid: i.bid ?? null, ask: i.ask ?? null, bidQty: i.bid ? 500 : null, askQty: i.ask ? 500 : null,
  volume: i.volume ?? null, oi: null, changeInOi: null, iv: null, delta: null, gamma: null, theta: null, vega: null, rho: null,
  underlyingPrice: null, dayOpen: i.dayOpen, dayHigh: i.dayHigh, dayLow: i.dayLow, dayClose: i.dayClose,
  timestamp: new Date().toISOString(),
}));

const mkOpportunity = () => ({
  underlyingSymbol: "NIFTY",
  regime: { sentiment: "BULLISH", condition: "TRENDING", computedAt: new Date().toISOString(), indicators: { ltp: 22419.65, dayOpen: 22280, dayHigh: 22460, dayLow: 22250, priceChangePercent: 0.67, dayRangePercent: 0.94, putCallRatio: 1.21, averageIv: 13.42, indiaVix: 13.42, totalOptionVolume: 1234567, totalOptionOi: 2345000, nearestExpiry: "2026-09-18T00:00:00.000Z" } },
  opportunities: [
    { strategy: "BULL_CALL_SPREAD", legs: [{ action: "BUY", optionType: "CE", strike: 22400, expiry: "2026-09-18", instrumentKey: "A", symbol: "A", ltp: 145.5, bid: 144, ask: 146, volume: 1, oi: 1, lotSize: 50 }, { action: "SELL", optionType: "CE", strike: 22600, expiry: "2026-09-18", instrumentKey: "B", symbol: "B", ltp: 68.25, bid: 67, ask: 69, volume: 1, oi: 1, lotSize: 50 }], reason: "Exploits currently suppressed India VIX for low cost call premiums, while neutralizing rapid weekly theta erosion.", payoff: { netPremium: -3862.5, maxLoss: 3862.5, maxProfit: 6137.5, breakevens: [22477.25], riskRewardRatio: 1.59 }, score: 87, scoreBreakdown: { regimeClarity: 18, liquidity: 15, ivPositioning: 12, vixAdjustment: 10, expirySweetSpot: 14, riskRewardScore: 16, eventRiskPenalty: -5, riskLevelAdjustment: 3 }, eventRisk: null, status: "READY" },
    { strategy: "IRON_CONDOR", legs: [{ action: "SELL", optionType: "CE", strike: 22600, expiry: "2026-09-18", instrumentKey: "C", symbol: "C", ltp: 68.25, bid: 67, ask: 69, volume: 1, oi: 1, lotSize: 50 }], reason: "Suppressed VIX compresses wings. Risk of sudden IV expansion with unfavorable reward-to-risk.", payoff: { netPremium: 2865, maxLoss: 2135, maxProfit: 2865, breakevens: [22257.3, 22642.7], riskRewardRatio: 1.34 }, score: 71, scoreBreakdown: { regimeClarity: 8, liquidity: 13, ivPositioning: 10, vixAdjustment: 6, expirySweetSpot: 11, riskRewardScore: 9, eventRiskPenalty: -8, riskLevelAdjustment: 2 }, eventRisk: null, status: "WATCH" },
    { strategy: "LONG_STRADDLE", legs: [{ action: "BUY", optionType: "CE", strike: 22400, expiry: "2026-09-18", instrumentKey: "D", symbol: "D", ltp: 145.5, bid: 144, ask: 146, volume: 1, oi: 1, lotSize: 50 }], reason: "Inexpensive call premium entry but sensitive to erosion if spot consolidation continues past midday.", payoff: { netPremium: -14185, maxLoss: 14185, maxProfit: null, breakevens: [22116.6, 22683.4], riskRewardRatio: null }, score: 42, scoreBreakdown: { regimeClarity: 4, liquidity: 10, ivPositioning: 6, vixAdjustment: -4, expirySweetSpot: 8, riskRewardScore: 5, eventRiskPenalty: -6, riskLevelAdjustment: 1 }, eventRisk: null, status: "EMERGING" },
  ],
  noOpportunityReason: null,
});

const preferences = { riskLevel: "MODERATE", preferredStrategies: ["LONG_CALL", "BULL_CALL_SPREAD", "LONG_STRADDLE", "IRON_CONDOR"] };
const connectionStatus = { id: "c1", broker: "UPSTOX", status: "CONNECTED", connectedAt: new Date().toISOString(), tokenExpiresAt: new Date(Date.now() + 86400000).toISOString() };

async function shoot(width, height, name) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  await page.route("**/api/v1/market", (route) => route.fulfill({ json: envelope(marketData) }));
  await page.route("**/api/v1/opportunities/**", (route) => route.fulfill({ json: envelope(mkOpportunity()) }));
  await page.route("**/api/v1/auth/preferences", (route) => route.fulfill({ json: envelope(preferences) }));
  await page.route("**/api/v1/connection/status", (route) => route.fulfill({ json: envelope(connectionStatus) }));
  await page.route("**/api/v1/instruments/search**", (route) => route.fulfill({ json: envelope([]) }));

  await page.routeWebSocket("ws://localhost:5000/ws/market-data", (ws) => {
    let tick = 0;
    const timer = setInterval(() => {
      tick++;
      if (tick > 8) { clearInterval(timer); return; }
      const ticks = instruments.map((i) => {
        const drift = (Math.sin(tick + i.ltp) * (i.ltp * 0.0025));
        const ltp = Math.max(0.01, i.ltp + drift);
        return {
          instrumentKey: i.key, ltp,
          bid: i.bid ? ltp - 0.2 : null, ask: i.ask ? ltp + 0.2 : null, bidQty: null, askQty: null,
          volume: i.volume ?? null, oi: null, changeInOi: null, iv: null, delta: null, gamma: null, theta: null, vega: null, rho: null,
          underlyingPrice: null, capturedAt: new Date().toISOString(),
        };
      });
      ws.send(JSON.stringify({ type: "market-ticks", ticks }));
    }, 150);
    ws.onClose(() => clearInterval(timer));
  });

  page.on("pageerror", (err) => console.log("[pageerror]", err.message));
  await page.goto("http://localhost:5173/market");
  await page.evaluate(() => localStorage.setItem("tradebuddy_token", "dev-fake-token"));
  await page.goto("http://localhost:5173/market");
  await page.waitForSelector(".index-strip", { timeout: 15000 }).catch(() => console.log("index-strip not found for", name));
  await page.waitForTimeout(2200);
  await page.screenshot({ path: `${outDir}/${name}.png`, fullPage: true });
  await context.close();
}

await shoot(1500, 1000, "market-desktop");
await shoot(390, 844, "market-mobile");

// Also grab a "Top movers" tab shot.
{
  const context = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
  const page = await context.newPage();
  await page.route("**/api/v1/market", (route) => route.fulfill({ json: envelope(marketData) }));
  await page.route("**/api/v1/opportunities/**", (route) => route.fulfill({ json: envelope(mkOpportunity()) }));
  await page.route("**/api/v1/auth/preferences", (route) => route.fulfill({ json: envelope(preferences) }));
  await page.route("**/api/v1/connection/status", (route) => route.fulfill({ json: envelope(connectionStatus) }));
  await page.route("**/api/v1/instruments/search**", (route) => route.fulfill({ json: envelope([]) }));
  await page.goto("http://localhost:5173/market");
  await page.evaluate(() => localStorage.setItem("tradebuddy_token", "dev-fake-token"));
  await page.goto("http://localhost:5173/market");
  await page.waitForSelector(".index-strip", { timeout: 15000 });
  await page.click("text=Top movers");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${outDir}/market-movers.png`, fullPage: true });
  await context.close();
}

await browser.close();
console.log("done");
