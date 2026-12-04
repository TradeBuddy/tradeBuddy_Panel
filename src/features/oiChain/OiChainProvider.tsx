import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { OiChainDrawer } from "../../components/OiChainDrawer";

interface OiChainContextValue {
  /** Opens the OI chain drawer on `symbol`, starting a fresh peer trail. */
  open: (symbol: string) => void;
  close: () => void;
}

const OiChainContext = createContext<OiChainContextValue | null>(null);

/** Null outside the provider - callers (OiChainButton) render nothing rather than crash. */
export function useOiChain(): OiChainContextValue | null {
  return useContext(OiChainContext);
}

/**
 * One OI chain drawer for the whole app: any page or row can open it on a
 * symbol, and peer chips inside it walk a trail (with Back) without leaving
 * the page underneath.
 */
export function OiChainProvider({ children }: { children: ReactNode }) {
  const [trail, setTrail] = useState<string[]>([]);

  const open = useCallback((symbol: string) => setTrail([symbol.toUpperCase()]), []);
  const close = useCallback(() => setTrail([]), []);
  const value = useMemo(() => ({ open, close }), [open, close]);

  const current = trail[trail.length - 1];

  return (
    <OiChainContext.Provider value={value}>
      {children}
      {current && (
        <OiChainDrawer
          symbol={current}
          previous={trail.length > 1 ? trail[trail.length - 2] : null}
          onPeer={(peer) => setTrail((items) => [...items, peer.toUpperCase()])}
          onBack={() => setTrail((items) => items.slice(0, -1))}
          onClose={close}
        />
      )}
    </OiChainContext.Provider>
  );
}
