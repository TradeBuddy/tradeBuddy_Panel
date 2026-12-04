/** NSE cash/F&O session in IST: Mon-Fri 09:15-15:30 (holidays aren't known client-side). */
export function isNseSessionOpen(now = Date.now()): boolean {
  const ist = new Date(now + 330 * 60_000);
  const day = ist.getUTCDay();
  const minute = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  return day >= 1 && day <= 5 && minute >= 9 * 60 + 15 && minute < 15 * 60 + 30;
}
