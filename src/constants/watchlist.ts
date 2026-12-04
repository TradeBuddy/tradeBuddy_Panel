/**
 * Indices that actually have an option chain - used to populate the Option
 * Chain page's underlying picker. India VIX is deliberately excluded: it's
 * a volatility index with no F&O contracts of its own.
 */
export const TRADABLE_INDICES = ["NIFTY", "BANKNIFTY", "FINNIFTY", "SENSEX"];

/**
 * Market-wide indicators shown as ticker cards at the top of the dashboard,
 * and excluded from the stock watchlist table below them. India VIX isn't
 * tradable but is still a first-class indicator worth surfacing prominently
 * rather than burying it in the stock list.
 */
export const MARKET_INDICATORS = [...TRADABLE_INDICES, "INDIA VIX"];
