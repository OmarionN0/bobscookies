import { useCallback, useEffect, useState } from "react";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

export default function AdminInventory({ token }) {
  const [items, setItems] = useState([]);
  const [state, setState] = useState("loading");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setState("loading");
    setMessage("");
    try {
      const response = await fetch(`${API}/admin/bi/inventory`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (response.status === 404) {
        setState("unavailable");
        setMessage("Inventory is not enabled on this server yet.");
        return;
      }
      if (response.status === 401 || response.status === 403) {
        setState("unauthorized");
        setMessage("An active administrator session is required.");
        return;
      }
      if (!response.ok) throw new Error("Inventory request failed");
      const data = await response.json();
      if (!Array.isArray(data.ingredients)) throw new Error("Unexpected inventory response");
      setItems(data.ingredients);
      setState("ready");
    } catch {
      setState("error");
      setMessage("Inventory could not be loaded. Please try again.");
    }
  }, [token]);

  useEffect(() => {
    document.title = "Bob's Cookies | Admin - Inventory";
    if (!token) {
      setState("unauthorized");
      setMessage("Sign in as an administrator to view inventory.");
      return;
    }
    load();
  }, [token, load]);

  const lowStock = items.filter((item) => item.needs_reorder);

  return (
    <section className="admin-inventory" aria-label="Ingredient inventory">
      <header>
        <h1>Ingredient Inventory</h1>
        <p>Read-only stock balances calculated from recorded inventory movements.</p>
        <button type="button" onClick={load} disabled={!token || state === "loading"}>
          Refresh inventory
        </button>
      </header>
      {state === "loading" && <p role="status">Loading inventory…</p>}
      {message && <p role={state === "error" ? "alert" : "status"}>{message}</p>}
      {state === "ready" && (
        <>
          <p role="status">
            {items.length} ingredients tracked · {lowStock.length} at or below reorder threshold
          </p>
          {items.length === 0 ? (
            <p>No ingredients have been recorded yet.</p>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Ingredient</th>
                    <th scope="col">On hand</th>
                    <th scope="col">Reorder at</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <th scope="row">{item.name}</th>
                      <td>{item.balance} {item.unit}</td>
                      <td>{item.reorder_threshold} {item.unit}</td>
                      <td>{item.needs_reorder ? "Reorder needed" : "In stock"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
