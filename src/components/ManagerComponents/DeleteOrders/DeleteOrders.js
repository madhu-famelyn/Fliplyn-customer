import React, { useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../AuthContex/ContextAPI";
import "./DeleteOrders.css";

const API_BASE_URL = process.env.REACT_APP_API_URL || "https://admin-aged-field-2794.fly.dev";

export default function DeleteOrders() {
  const navigate = useNavigate();
  const { token } = useAuth();

  const [email, setEmail] = useState("");
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const handleSearch = async (e) => {
    if (e) e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }

    setLoading(true);
    setError("");
    setSuccessMsg("");
    try {
      const res = await axios.get(`${API_BASE_URL}/orders/om/by-email`, {
        params: { email: trimmed },
        headers: { Authorization: `Bearer ${token}` },
      });
      setPreview(res.data);
    } catch (err) {
      console.error("Failed to fetch orders by email:", err);
      setPreview(null);
      setError(err.response?.data?.detail || "Failed to fetch orders for this email.");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAll = async () => {
    const targetEmail = (preview?.email || email).trim();
    if (!targetEmail || !targetEmail.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }

    const countText = preview
      ? `${preview.total_count} order(s) totaling ₹${Number(preview.total_amount || 0).toFixed(2)}`
      : `all orders`;

    const confirmed = window.confirm(
      `⚠️ Permanently delete ${countText} for "${targetEmail}"?\n\nThis action cannot be undone.`
    );
    if (!confirmed) return;

    setDeleting(true);
    setError("");
    setSuccessMsg("");
    try {
      const res = await axios.delete(`${API_BASE_URL}/orders/om/by-email`, {
        params: { email: targetEmail },
        headers: { Authorization: `Bearer ${token}` },
      });
      setSuccessMsg(res.data?.message || `Deleted all orders for ${targetEmail}.`);
      setPreview(null);
      setEmail("");
    } catch (err) {
      console.error("Failed to delete orders:", err);
      setError(err.response?.data?.detail || "Failed to delete orders for this email.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="om-del-wrapper">
      <div className="om-del-hero">
        <div className="om-del-hero-inner">
          <button className="om-del-back-btn" onClick={() => navigate("/manager-stalls")}>
            ← Back to Outlets
          </button>
          <h1 className="om-del-heading">🗑 Delete Orders by Email</h1>
          <p className="om-del-subheading">
            Enter a customer email ID to preview and permanently delete their orders in your building.
          </p>
        </div>
      </div>

      <div className="om-del-body">
        <form className="om-del-search-card" onSubmit={handleSearch}>
          <label htmlFor="om-del-email" className="om-del-label">
            Customer Email ID
          </label>
          <div className="om-del-input-row">
            <input
              id="om-del-email"
              type="email"
              className="om-del-input"
              placeholder="e.g. user@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading || deleting}
            />
            <button
              type="submit"
              className="om-del-btn-find"
              disabled={loading || deleting}
            >
              {loading ? "Searching…" : "Find Orders"}
            </button>
            <button
              type="button"
              className="om-del-btn-delete"
              onClick={handleDeleteAll}
              disabled={loading || deleting || !email.trim() || (preview && preview.total_count === 0)}
            >
              {deleting ? "Deleting…" : "🗑 Delete All Orders"}
            </button>
          </div>
        </form>

        {error && <div className="om-del-alert om-del-alert-error">⚠️ {error}</div>}
        {successMsg && <div className="om-del-alert om-del-alert-success">✅ {successMsg}</div>}

        {preview && (
          <div className="om-del-results">
            <div className="om-del-summary-bar">
              <div>
                <strong>{preview.total_count}</strong> order(s) found for{" "}
                <strong>{preview.email}</strong>
              </div>
              <div>
                Total Value: <strong>₹{Number(preview.total_amount || 0).toFixed(2)}</strong>
              </div>
            </div>

            {preview.total_count === 0 ? (
              <p className="om-del-empty">No orders found for this email in your building.</p>
            ) : (
              <div className="om-del-table-wrapper">
                <table className="om-del-table">
                  <thead>
                    <tr>
                      <th>Token</th>
                      <th>Source</th>
                      <th>Date &amp; Time (IST)</th>
                      <th>Items</th>
                      <th>Status</th>
                      <th>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.orders.map((o) => (
                      <tr key={o.id}>
                        <td className="mono">{o.token_number || "—"}</td>
                        <td>{o.source}</td>
                        <td>
                          {o.created_datetime
                            ? new Date(o.created_datetime).toLocaleString("en-IN", {
                                timeZone: "Asia/Kolkata",
                              })
                            : "—"}
                        </td>
                        <td>
                          {(o.order_details || [])
                            .map((i) => `${i.name} ×${i.quantity}`)
                            .join(", ") || "—"}
                        </td>
                        <td>{o.payment_status || o.order_status || "—"}</td>
                        <td className="strong">₹{Number(o.total_amount || 0).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
