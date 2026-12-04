import { useState } from "react";
import { Link } from "react-router-dom";
import {
  useGetFundsQuery,
  useGetHoldingsQuery,
  useGetOrdersQuery,
  useGetPositionsQuery,
} from "../api/portfolioApi";
import type { ApiErrorShape } from "../api/baseApi";

type Tab = "positions" | "holdings" | "orders" | "funds";

function pnlClass(value: number | null | undefined) {
  if (value === null || value === undefined) return "";
  return value >= 0 ? "value-positive" : "value-negative";
}

function NoBrokerConnection() {
  return (
    <div className="connection-empty">
      <p>No broker connection found.</p>
      <Link to="/connection" className="btn-primary" style={{ textDecoration: "none" }}>
        Connect your broker
      </Link>
    </div>
  );
}

export function PortfolioPage() {
  const [tab, setTab] = useState<Tab>("positions");

  const positions = useGetPositionsQuery(undefined, { skip: tab !== "positions" });
  const holdings = useGetHoldingsQuery(undefined, { skip: tab !== "holdings" });
  const orders = useGetOrdersQuery(undefined, { skip: tab !== "orders" });
  const funds = useGetFundsQuery(undefined, { skip: tab !== "funds" });

  const current = { positions, holdings, orders, funds }[tab];
  const error = current.error as ApiErrorShape | undefined;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Portfolio</h1>
          <p className="page-subtitle">Positions, holdings, orders and funds.</p>
        </div>
      </div>

      <div className="tabs">
        {(["positions", "holdings", "orders", "funds"] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            className={tab === t ? "active" : ""}
            onClick={() => setTab(t)}
          >
            {t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      {current.isFetching && <p className="empty-state">Loading…</p>}

      {error && error.status === 404 && <NoBrokerConnection />}
      {error && error.status !== 404 && <p className="form-error">{error.message}</p>}

      {tab === "positions" && positions.data && (
        <div className="table-card">
          <table className="data-table">
            <thead>
              <tr>
                <th>Symbol</th>
                <th>Side</th>
                <th>Qty</th>
                <th>Avg Price</th>
                <th>LTP</th>
                <th>PnL</th>
              </tr>
            </thead>
            <tbody>
              {positions.data.map((p) => (
                <tr key={p.instrumentKey}>
                  <td>{p.symbol}</td>
                  <td>
                    <span className={`side-badge ${p.side.toLowerCase()}`}>{p.side}</span>
                  </td>
                  <td>{p.quantity}</td>
                  <td>{p.avgPrice}</td>
                  <td>{p.ltp ?? "-"}</td>
                  <td className={pnlClass(p.pnl)}>{p.pnl ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {positions.data.length === 0 && <p className="empty-state">No open positions.</p>}
        </div>
      )}

      {tab === "holdings" && holdings.data && (
        <div className="table-card">
          <table className="data-table">
            <thead>
              <tr>
                <th>Symbol</th>
                <th>Qty</th>
                <th>Avg Price</th>
                <th>LTP</th>
                <th>PnL</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              {holdings.data.map((h) => (
                <tr key={h.instrumentKey}>
                  <td>{h.symbol}</td>
                  <td>{h.quantity}</td>
                  <td>{h.avgPrice}</td>
                  <td>{h.ltp}</td>
                  <td className={pnlClass(h.pnl)}>{h.pnl}</td>
                  <td>{h.currentValue}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {holdings.data.length === 0 && <p className="empty-state">No holdings.</p>}
        </div>
      )}

      {tab === "orders" && orders.data && (
        <div className="table-card">
          <table className="data-table">
            <thead>
              <tr>
                <th>Symbol</th>
                <th>Side</th>
                <th>Type</th>
                <th>Qty</th>
                <th>Price</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {orders.data.map((o) => (
                <tr key={o.orderId}>
                  <td>{o.symbol}</td>
                  <td>
                    <span className={`side-badge ${o.side.toLowerCase()}`}>{o.side}</span>
                  </td>
                  <td>{o.orderType}</td>
                  <td>{o.quantity}</td>
                  <td>{o.price}</td>
                  <td>
                    <span className="status-badge">{o.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {orders.data.length === 0 && <p className="empty-state">No orders yet.</p>}
        </div>
      )}

      {tab === "funds" && funds.data && (
        <div className="funds-summary">
          <div>
            <span>Available Margin</span>
            <strong>{funds.data.availableMargin}</strong>
          </div>
          <div>
            <span>Used Margin</span>
            <strong>{funds.data.usedMargin}</strong>
          </div>
          <div>
            <span>Total Margin</span>
            <strong>{funds.data.totalMargin}</strong>
          </div>
        </div>
      )}
    </div>
  );
}
