/**
 * Every label TradeBuddy shows, in plain words: what it means and what to do about it.
 * One source for the "?" tips next to the labels and for the Guide page - so the two never disagree.
 */

export interface GuideEntry {
  /** The label as the user sees it. */
  term: string;
  /** What it means, in one or two plain sentences. */
  meaning: string;
  /** What to do when you see it - left out where there is nothing to do. */
  action?: string;
  tone: "good" | "bad" | "warn" | "muted" | "info";
}

export interface GuideSection {
  id: string;
  title: string;
  intro: string;
  entries: Record<string, GuideEntry>;
}

/** The monitor's advice on a position you bought (keys are the server's recommendation actions). */
const HOLDING: GuideSection = {
  id: "holding",
  title: "Advice on a position you bought",
  intro: "Shown on your holdings. TradeBuddy never places orders - this tells you what the plan says; you act in your broker and record it here.",
  entries: {
    HOLD: { term: "Hold / monitor", tone: "info", meaning: "Nothing in the plan has triggered. The reason you bought it still holds and no exit level has been hit.", action: "Do nothing. Keep it open - you'll get a popup if anything changes." },
    BOOK_PARTIAL: { term: "Book partial profit", tone: "good", meaning: "The position reached its first target. Taking some lots off locks in part of the gain while the rest can still run.", action: "Close the suggested number of lots on every leg alike, then record the exit. The rest rides on a trailing floor." },
    BOOK_FULL: { term: "Book full profit", tone: "good", meaning: "The position reached its full target, or little reward is left for the risk still on.", action: "Close the whole position in your broker and record the exit with your fill prices." },
    PROTECT_PROFIT: { term: "Protect profit", tone: "warn", meaning: "The position was in good profit and has started to give it back - it crossed its breakeven stop, trailing floor or give-back limit.", action: "Close it now to keep what is left of the gain. Waiting usually means giving back more." },
    EXIT: { term: "Exit - the plan says close", tone: "bad", meaning: "A hard rule of the plan was hit: the risk limit, your own loss limit, the time stop, or the last day before expiry.", action: "Close the position. Holding past a risk limit turns a planned loss into an unplanned bet." },
    INVALIDATED: { term: "Thesis invalidated", tone: "bad", meaning: "The reason for the trade is gone - the price broke the level it depended on, or the prediction turned firmly against it.", action: "Close it, or only keep it if you have a fresh reason (and then treat it as a new trade)." },
    RISK_WARNING: { term: "Risk warning", tone: "bad", meaning: "Losses are getting close to a limit, or something risky changed (a leg isn't fully filled, the contract changed, your daily loss limit is near).", action: "Check the position in your broker now. Nothing has forced an exit yet." },
    REVIEW_EXIT: { term: "Review exit", tone: "warn", meaning: "The setup is weakening - the model is less sure, the edge or reward has shrunk, or the price is moving the wrong way. Not an exit signal on its own.", action: "Look at the details and decide whether to keep it. No rush unless it turns into an exit." },
    COMPARE_ALTERNATIVES: { term: "Compare alternatives", tone: "info", meaning: "Your position is in trouble and the radar now rates a different setup as valid.", action: "Compare both side by side before switching - switching has its own costs." },
    EXPIRY_WARNING: { term: "Expiry warning", tone: "warn", meaning: "The contracts expire soon. Spreads widen and prices jump more in the last hours.", action: "Decide early in the session whether to close or roll - don't leave it to the final minutes." },
    NO_DATA: { term: "No fresh data", tone: "muted", meaning: "Live prices are missing or old, so no advice can be given right now.", action: "Check the price in your broker app. Advice returns when fresh prices arrive." },
  },
};

/** The same advice on a watchlist setup you haven't bought - only whether to enter. */
const WATCHING: GuideSection = {
  id: "watching",
  title: "Advice on a watchlist setup",
  intro: "Shown on setups you're watching but haven't bought. There is nothing to exit - it only says whether entering still makes sense.",
  entries: {
    HOLD: { term: "Still valid", tone: "good", meaning: "The setup is still what it was when you added it.", action: "You can buy it if it fits your plan." },
    EXIT: { term: "No longer valid - don't enter", tone: "bad", meaning: "It hit a level that would have closed it as a trade.", action: "Don't enter. Remove it, or wait for the radar to offer a fresh setup." },
    BOOK_FULL: { term: "Move already happened - don't chase", tone: "muted", meaning: "The price already made the move this setup was waiting for.", action: "Don't enter now - most of the reward is gone." },
    BOOK_PARTIAL: { term: "Move already happened - don't chase", tone: "muted", meaning: "A good part of the expected move already happened.", action: "Don't chase it. Wait for a new setup." },
    PROTECT_PROFIT: { term: "Move faded - re-check", tone: "warn", meaning: "The move started, then faded back.", action: "Re-check the setup before doing anything." },
    REVIEW_EXIT: { term: "Weakening - wait", tone: "warn", meaning: "The evidence for it is getting weaker.", action: "Wait - don't enter until it firms up again." },
    RISK_WARNING: { term: "Turned against you - don't enter", tone: "bad", meaning: "The market moved against the idea.", action: "Don't enter." },
    INVALIDATED: { term: "Invalidated - don't enter", tone: "bad", meaning: "The reason for the setup no longer holds.", action: "Don't enter. Remove it from the watchlist." },
    COMPARE_ALTERNATIVES: { term: "A different setup qualifies", tone: "info", meaning: "The radar now prefers another setup on this or another stock.", action: "Look at the alternative before deciding." },
    EXPIRY_WARNING: { term: "Close to expiry", tone: "warn", meaning: "Its contracts expire soon - little time is left for the move.", action: "Usually better to skip it." },
    NO_DATA: { term: "No fresh data", tone: "muted", meaning: "Live prices are missing or old.", action: "Wait for fresh prices." },
  },
};

/** The card badge and the monitor's finer status. */
const STATUS: GuideSection = {
  id: "status",
  title: "Status badges",
  intro: "The coloured badge on each card, and the finer status underneath it.",
  entries: {
    ACTIVE: { term: "Active", tone: "info", meaning: "Being monitored live. Nothing needs you right now." },
    TARGET_REACHED: { term: "Target reached", tone: "good", meaning: "It reached its profit target.", action: "Look at the advice - usually book or protect the profit." },
    REVIEW_REQUIRED: { term: "Review now", tone: "bad", meaning: "Something important happened that needs your decision.", action: "Open it and read the advice." },
    CLOSED: { term: "Closed", tone: "muted", meaning: "Closed, expired or removed - kept in your history." },
    MONITORING: { term: "Monitoring", tone: "info", meaning: "Checked every few seconds; no change worth telling you about." },
    IMPROVING: { term: "Opportunity improving", tone: "good", meaning: "It is moving in your favour - at least a quarter of the way to its target." },
    WEAKENING: { term: "Strategy weakening", tone: "warn", meaning: "One or more signs turned against it. Not an exit by itself." },
    EXPIRY_APPROACHING: { term: "Expiry approaching", tone: "warn", meaning: "Less than a day to expiry." },
    DATA_STALE: { term: "Data stale", tone: "warn", meaning: "Prices stopped updating, so P&L and advice are paused until they return." },
    PAUSED: { term: "Monitoring paused", tone: "muted", meaning: "You paused it - no alerts until you resume." },
  },
};

/** The radar's own labels. */
const RADAR: GuideSection = {
  id: "radar",
  title: "Opportunity Radar",
  intro: "How the radar rates a setup. Best / Good / Weak is the quality; Ready / Watch is whether it has passed every entry check right now.",
  entries: {
    BEST: { term: "Best", tone: "good", meaning: "Strong on what matters: expected profit after costs, reward for the risk, direction, model confidence and liquidity.", action: "Worth a close look. Check it's also Ready before buying." },
    GOOD: { term: "Good", tone: "warn", meaning: "Solid, with one or two weaker points (often a smaller reward for the risk)." },
    WEAK: { term: "Weak", tone: "bad", meaning: "Passed the checks, but the numbers are poor - usually little reward for the risk. Skipping is a valid choice.", action: "Usually skip it. The Buy popup asks you to confirm if you go ahead." },
    READY: { term: "Ready", tone: "good", meaning: "Passed every entry check and has held there for a while - not just one lucky tick.", action: "Can be bought now if it suits you." },
    WATCH: { term: "Watch", tone: "warn", meaning: "Close, but not every check is passed yet (score, data quality or a held-back reason).", action: "Star it to watch; buy only once it turns Ready." },
    WAIT_CONFIRMATION: { term: "Wait Confirmation", tone: "warn", meaning: "Just turned up, or a direction change isn't confirmed yet. It has to hold for a few scans first.", action: "Wait a minute - it often becomes Ready or disappears." },
    WEAKENING: { term: "Weakening", tone: "warn", meaning: "Was Ready, but its score has slipped below the bar.", action: "Don't enter new; it may recover or drop off." },
    EMERGING: { term: "Emerging", tone: "info", meaning: "An early setup forming - too early to act on." },
    NO_TRADE: { term: "No Trade", tone: "muted", meaning: "Nothing qualifies on this stock right now. \"No trade\" is a valid answer - the reason is shown next to it." },
    STALE: { term: "Stale", tone: "muted", meaning: "The live feed paused; the numbers are from before the pause." },
    TIMEFRAME_SIGNAL: { term: "Your timeframes", tone: "info", meaning: "Your trader type reads three timeframes, each on closed candles only: the trend for your horizon (e.g. 4h for a Swing Trader), the timeframe above it to confirm (1D), and a faster one to time the entry (1h, with its buy/sell trigger). BUY: the trend fits the setup, nothing above it disagrees and the trigger has turned on a closed bar. WATCH: the view holds but something isn't confirmed yet - the line says what would confirm it. AVOID: your horizon's trend points the other way, the setup broke, or the data can't support a call - not a forecast. Anything but BUY holds a setup at Watch for you; a faster timeframe pulling back can delay an entry but never flips the trend. Setups your timeframes call BUY are listed first; the track record shows how BUY, WATCH and AVOID setups have done.", action: "Change your trader type in Settings to read the market on different timeframes." },
    MODEL_FIT: { term: "Model fit", tone: "info", meaning: "How well the strategy suits the current market, out of 100. A ranking between setups - not a chance of profit." },
    CONFIDENCE: { term: "Model fit score", tone: "info", meaning: "How well the strategy suits current market conditions out of 100. Use it to rank setups, not as a win probability." },
    EXPECTED_EDGE: { term: "Expected edge", tone: "info", meaning: "Modeled average profit or loss per lot after costs across possible market moves. It is a statistical estimate, not a guarantee." },
    MAX_PROFIT: { term: "Open-ended / theoretical max", tone: "info", meaning: "Strategies with uncapped upside can keep gaining if price keeps moving favourably, so there is no fixed ceiling." },
    BREAKEVEN: { term: "Breakeven price", tone: "info", meaning: "The stock or index level at expiry where the strategy neither makes nor loses money before charges." },
    MARGIN_REQUIRED: { term: "Margin required", tone: "info", meaning: "Approximate capital your broker holds while a position with sold legs is open." },
    PCR: { term: "PCR (Put / Call Ratio)", tone: "info", meaning: "Total Put open interest divided by Call open interest. Above 1.0 often reflects more put selling (support); below 0.8 reflects heavier call selling (resistance)." },
    OI_RESISTANCE: { term: "OI resistance", tone: "warn", meaning: "Strike with the highest Call open interest — often acts as an upside ceiling where call writers are active." },
    OI_SUPPORT: { term: "OI support", tone: "good", meaning: "Strike with the highest Put open interest — often acts as a downside floor where put writers are active." },
    MAX_PAIN: { term: "Max pain", tone: "info", meaning: "Strike where option buyers receive the smallest combined payout at expiry." },
    LOW_GRADE: { term: "Low grade", tone: "bad", meaning: "Shown next to Ready when the setup passed its checks but the numbers are poor." },
    CAUTION_MODE: { term: "Caution mode", tone: "warn", meaning: "Switched on automatically when fear jumps (India VIX up 5%+ on the day, or at 22+) or live data turns patchy. A setup then needs 10 more points to turn Ready, and unlimited-risk trades are paused. It steps back by itself about 10 minutes after things calm down.", action: "Nothing to do - it is why a Best setup can stay at Watch for a while." },
    SAFE_MODE: { term: "Safe mode", tone: "bad", meaning: "Switched on when most of the market data is stale or the feed keeps dropping. Setups can be watched, but none turns Ready until it clears." },
  },
};

/** Money and planning words. */
const MONEY: GuideSection = {
  id: "money",
  title: "P&L and plan words",
  intro: "TradeBuddy keeps pretend money and real money apart, and names every number.",
  entries: {
    SIMULATED: { term: "Simulated P&L", tone: "info", meaning: "What a watchlist setup would have made if you had bought it. Not your money - it starts near ₹0 when you add it." },
    ESTIMATED: { term: "Estimated P&L", tone: "info", meaning: "Your bought position valued at today's bid/ask against the prices you recorded. Not broker-confirmed." },
    VERIFIED_UNREALIZED: { term: "Unrealized P&L (broker-verified)", tone: "good", meaning: "As above, and the position matches what your broker shows." },
    REALIZED: { term: "Realized P&L", tone: "good", meaning: "Money actually made or lost on what you closed, after estimated charges." },
    AT_CLOSE: { term: "At last close", tone: "info", meaning: "The market is closed, so this is the value from the end of the last session - not a live price. It is re-valued when the market opens." },
    AFTER_COSTS: { term: "After spread & charges", tone: "info", meaning: "What closing everything right now at bid/ask, after charges, would give. The exit rules use this number." },
    TARGET: { term: "Target", tone: "good", meaning: "The profit at which the plan says book (part of) the gain." },
    RISK_LIMIT: { term: "Risk limit", tone: "bad", meaning: "The loss at which the plan says close - decided before you bought it." },
    TRAILING_FLOOR: { term: "Trailing floor", tone: "warn", meaning: "After the first target, a profit level that rises with the best value seen. Falling back to it means protect profit." },
    BREAKEVEN_STOP: { term: "Breakeven stop", tone: "warn", meaning: "Once in good profit, the plan won't let the trade turn into a loss - falling back near ₹0 triggers protect profit." },
    KEPT_OF_BEST: { term: "Kept of best", tone: "info", meaning: "The final result as a share of the best value seen while it was open. 100% = you closed at the top." },
    PROFIT_FACTOR: { term: "Profit factor", tone: "info", meaning: "Total won divided by total lost. Above 1 means winners outweigh losers." },
  },
};

/** Popups, notifications and the timeline. */
const ALERTS: GuideSection = {
  id: "alerts",
  title: "Alerts and the signal timeline",
  intro: "How TradeBuddy gets your attention - and when it deliberately doesn't.",
  entries: {
    POPUP: { term: "Popup", tone: "bad", meaning: "Only for positions you bought, only while the market is open, and only when the plan asks for an action (book, protect, exit, a real risk). Paused or stale prices never pop up - the card just shows \"No fresh data\"." },
    NOTIFICATION: { term: "Notification (red badge)", tone: "warn", meaning: "Important news on a watchlist setup - it hit its target, broke, reversed or reached expiry day. Shown in Alerts, never as a popup." },
    ROUTINE: { term: "Routine read", tone: "muted", meaning: "Small changes (score dips, odds, premium lag) kept quietly on the setup's timeline. Shown in Alerts on request." },
    TIMELINE: { term: "Signal timeline", tone: "info", meaning: "Every setup that turned Best or Ready today, kept on the Radar even after it drops off - with when it appeared, for how long, and why it went.", action: "Check it when you come back to the screen, so a short-lived setup isn't missed." },
    STEADY: { term: "Why advice doesn't flip", tone: "info", meaning: "Stronger advice (exit, book, protect) shows at once. Calmer advice has to hold for 3 minutes first, and a stock's radar row only switches to the opposite trade after it keeps winning for 3 minutes." },
  },
};

export const GUIDE: GuideSection[] = [HOLDING, WATCHING, STATUS, RADAR, MONEY, ALERTS];

const bySection = Object.fromEntries(GUIDE.map((section) => [section.id, section.entries])) as Record<string, Record<string, GuideEntry>>;

/** The plain explanation for one label, e.g. guide("holding", "PROTECT_PROFIT"). */
export function guide(section: "holding" | "watching" | "status" | "radar" | "money" | "alerts", key: string | null | undefined): GuideEntry | null {
  return (key && bySection[section]?.[key]) || null;
}

/** Advice wording for a trade: the watchlist version for a setup you haven't bought. */
export function adviceGuide(action: string | null | undefined, tradeState: string | null | undefined): GuideEntry | null {
  return guide(tradeState === "IDEA" ? "watching" : "holding", action);
}

/** The radar pill's state, with QUALIFIED read as Ready (as the pill shows it). */
export function radarStateGuide(state: string | null | undefined): GuideEntry | null {
  return guide("radar", state === "QUALIFIED" || state === "ACTIVE" || state === "STRENGTHENING" ? "READY" : state);
}
