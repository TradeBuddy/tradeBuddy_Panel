const mode = location.hash.slice(1);
const ok = (data: unknown) => new Response(JSON.stringify({ success: true, message: "ok", data }), { headers: { "Content-Type": "application/json" } });
window.fetch = async (input: RequestInfo | URL) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url.includes("/connection/status")) {
    if (mode === "none") return new Response(JSON.stringify({ success: false, message: "Not connected" }), { status: 404, headers: { "Content-Type": "application/json" } });
    return ok({ id: "7f3c2a91-1111", broker: "UPSTOX", status: "CONNECTED", connectedAt: new Date(Date.now() - 5 * 3600_000).toISOString(), tokenExpiresAt: new Date(Date.now() + (mode === "expired" ? -2 : 9) * 3600_000).toISOString() });
  }
  return ok(null);
};
const { createRoot } = await import("react-dom/client");
const { Provider } = await import("react-redux");
const { MemoryRouter } = await import("react-router-dom");
await import("./src/styles.css");
const { store } = await import("./src/app/store");
const { ConnectionPage } = await import("./src/pages/ConnectionPage");
createRoot(document.getElementById("root")!).render(<Provider store={store}><MemoryRouter><div className="app-shell"><div className="app-main"><ConnectionPage /></div></div></MemoryRouter></Provider>);
