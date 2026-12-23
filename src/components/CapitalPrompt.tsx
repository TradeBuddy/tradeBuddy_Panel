import { useState } from "react";
import { useLocation } from "react-router-dom";
import { useGetOnboardingStateQuery } from "../api/onboardingApi";
import { useGetPreferencesQuery, useUpdatePreferencesMutation } from "../api/opportunityApi";
import type { UserPreferences } from "../api/types";
import { useAppSelector } from "../app/hooks";
import { isLegalPath } from "../features/legal/legal";
import { CapitalField, validCapital } from "../features/settings/CapitalField";
import { useAppTheme } from "../features/theme/ThemeProvider";
import { Dialog } from "./Dialog";

const LATER_KEY = "capital.prompt.later";
const saidLater = () => { try { return sessionStorage.getItem(LATER_KEY) === "1"; } catch { return false; } };
/** Pages with their own flow (or their own capital field). */
const QUIET = ["/login", "/welcome-back", "/onboarding", "/preferences", "/pricing", "/subscription", "/choose-plan"];

/**
 * Accounts that finished setup without a trading capital are asked for it once per visit. The user enters their own
 * figure - it is never filled in for them. Onboarding asks new users the same question.
 */
export function CapitalPrompt() {
  const { dark } = useAppTheme();
  const { pathname } = useLocation();
  const { isAuthenticated, riskAcknowledged } = useAppSelector((state) => state.auth);
  const [later, setLater] = useState(saidLater);
  const [capital, setCapital] = useState<number | null>(null);
  const quiet = later || !isAuthenticated || !riskAcknowledged || isLegalPath(pathname) || QUIET.some((p) => pathname.startsWith(p));
  const { data: prefs } = useGetPreferencesQuery(undefined, { skip: quiet });
  const missing = !quiet && !!prefs && !prefs.accountCapital;
  const { data: setup } = useGetOnboardingStateQuery(undefined, { skip: !missing });
  const [update, { isLoading, isError }] = useUpdatePreferencesMutation();

  if (!missing || setup?.onboardingStatus !== "COMPLETED") return null;

  const close = () => {
    try { sessionStorage.setItem(LATER_KEY, "1"); } catch { /* private mode - asked again after a reload */ }
    setLater(true);
  };
  const save = async () => {
    if (!validCapital(capital)) return;
    try {
      // Only the capital is sent: the server leaves every other preference as it is.
      await update({ accountCapital: capital } as UserPreferences).unwrap();
      setLater(true);
    } catch { /* shown below */ }
  };

  return (
    <Dialog
      title="How much money do you trade with?"
      subtitle="Add your trading capital to see how many lots fit your account."
      onClose={close}
      busy={isLoading}
      width={460}
      footer={
        <>
          <button type="button" className="sb-btn sb-btn-ghost" onClick={close} disabled={isLoading}>Later</button>
          <button type="button" className="sb-btn sb-btn-primary" onClick={save} disabled={isLoading || !validCapital(capital)}>{isLoading ? "Saving…" : "Save"}</button>
        </>
      }
    >
      <CapitalField value={capital} onChange={setCapital} dark={dark} />
      {isError && <p role="alert" className="m-0 mt-3 text-xs font-semibold text-loss">We couldn&apos;t save it. Please try again.</p>}
    </Dialog>
  );
}
