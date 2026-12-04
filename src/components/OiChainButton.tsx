import type { MouseEvent } from "react";
import { ListTree } from "lucide-react";
import { useOiChain } from "../features/oiChain/OiChainProvider";

/** Symbols tracked as data only - no contracts, so no chain to open. */
const NO_CHAIN = new Set(["INDIA VIX"]);

/**
 * Opens the OI chain drawer for `symbol`. `icon` fits a table row's action
 * cell (and never triggers the row's own click); `button` is a labelled
 * header action. Renders nothing outside the OiChainProvider.
 */
export function OiChainButton({ symbol, variant = "button" }: { symbol: string; variant?: "button" | "icon" }) {
  const oiChain = useOiChain();
  if (!oiChain || NO_CHAIN.has(symbol.toUpperCase())) return null;

  const onClick = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    oiChain.open(symbol);
  };

  if (variant === "icon") {
    return (
      <button type="button" className="row-action oi-chain-icon" onClick={onClick} aria-label={`Open ${symbol} OI chain`} title="OI chain">
        <ListTree size={15} />
      </button>
    );
  }
  return (
    <button type="button" className="btn-secondary oi-chain-btn" onClick={onClick}>
      <ListTree size={15} /> OI Chain
    </button>
  );
}
