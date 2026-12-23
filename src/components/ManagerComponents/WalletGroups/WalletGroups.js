import React, { useEffect, useMemo, useState, useCallback } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../AuthContex/ContextAPI";
import "./WalletGroups.css";

const API_BASE_URL = process.env.REACT_APP_API_URL || "https://admin-aged-field-2794.fly.dev";

const formatMoney = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export default function WalletGroups() {
  const navigate = useNavigate();
  const { token } = useAuth();

  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState("");
  const [editingGroup, setEditingGroup] = useState(null);
  const [pauseChoiceGroup, setPauseChoiceGroup] = useState(null);
  const [pauseDuration, setPauseDuration] = useState("1");
  const [editForm, setEditForm] = useState({
    is_always_on: true,
    start_date: "",
    end_date: "",
  });

  const fetchBalances = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const res = await axios.get(`${API_BASE_URL}/wallet-group-balance/om`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setGroups(res.data?.groups || []);
    } catch (err) {
      console.error("Failed to load wallet group balances:", err);
      setError("Failed to load wallet group balances. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  const handleLoadSingleGroup = async (e, group) => {
    e.stopPropagation();
    const activeCount = group.active_member_count ?? group.member_count ?? 0;
    const confirmed = window.confirm(
      `Load wallets for "${group.group_name}"?\n\n` +
      `• Amount per user: ${formatMoney(group.per_user_amount)}\n` +
      `• Active members: ${activeCount}\n\n` +
      `This will immediately load the wallet quota for all active members in this group.`
    );
    if (!confirmed) return;

    setActionLoading(true);
    setActionMsg("");
    setError("");
    try {
      const res = await axios.post(
        `${API_BASE_URL}/wallet-group-balance/om/${group.group_id}/load`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setActionMsg(`✅ ${res.data?.message || "Group wallets loaded successfully!"}`);
      fetchBalances();
    } catch (err) {
      console.error("Failed to load group wallets:", err);
      setError(err.response?.data?.detail || "Failed to load group wallets. Please try again.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleClearGroupBalance = async (e, group) => {
    e.stopPropagation();
    const confirmed = window.confirm(
      `🗑 Clear group balance for "${group.group_name}"?\n\n` +
      `• Remaining group funds: ${formatMoney(group.remaining)}\n` +
      `• Total members: ${group.member_count}\n\n` +
      `⚠️ NOTE: This clears ONLY the group-funded balance. Members' self-loaded (own top-up) balance will NOT be deleted.`
    );
    if (!confirmed) return;

    setActionLoading(true);
    setActionMsg("");
    setError("");
    try {
      const res = await axios.post(
        `${API_BASE_URL}/wallet-group-balance/om/${group.group_id}/clear`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setActionMsg(`✅ ${res.data?.message || "Group balance cleared successfully!"}`);
      fetchBalances();
    } catch (err) {
      console.error("Failed to clear group balance:", err);
      setError(err.response?.data?.detail || "Failed to clear group balance. Please try again.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleLoadAllGroups = async () => {
    if (!groups.length) return;
    const confirmed = window.confirm(
      `⚠️ Load wallets for ALL ${groups.length} groups in your building?\n\n` +
      `This will credit all active members across every group with their daily quota. Use this if the automatic midnight run was missed.`
    );
    if (!confirmed) return;

    setActionLoading(true);
    setActionMsg("");
    setError("");
    try {
      const res = await axios.post(
        `${API_BASE_URL}/wallet-group-balance/om/load-all`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setActionMsg(`✅ ${res.data?.message || "All group wallets loaded successfully!"}`);
      fetchBalances();
    } catch (err) {
      console.error("Failed to load all groups:", err);
      setError(err.response?.data?.detail || "Failed to load all groups. Please try again.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleTogglePause = async (e, group) => {
    e.stopPropagation();
    if (!group.is_paused) {
      setPauseDuration("1");
      setPauseChoiceGroup(group);
      return;
    }
    const confirmed = window.confirm(
      `▶ Resume wallet loading for "${group.group_name}"?\n\nDaily wallet amounts will load again starting from the next scheduled run.`
    );
    if (!confirmed) return;
    await applyPause(group, false, null);
  };

  const applyPause = async (group, nextPaused, pauseDays) => {
    setActionLoading(true);
    setActionMsg("");
    setError("");
    try {
      const res = await axios.post(
        `${API_BASE_URL}/wallet-group-balance/om/${group.group_id}/pause`,
        {},
        {
          params: {
            is_paused: nextPaused,
            ...(nextPaused && pauseDays ? { pause_days: pauseDays } : {}),
          },
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      setActionMsg(`✅ ${res.data?.message || (nextPaused ? "Group paused." : "Group resumed.")}`);
      fetchBalances();
    } catch (err) {
      console.error("Failed to toggle pause:", err);
      setError(err.response?.data?.detail || "Failed to update group pause state. Please try again.");
    } finally {
      setActionLoading(false);
    }
  };

  const handlePauseOption = async () => {
    const group = pauseChoiceGroup;
    setPauseChoiceGroup(null);
    if (!group) return;
    await applyPause(group, true, pauseDuration === "always" ? null : Number(pauseDuration));
  };

  const pauseResumeLabel =
    pauseDuration === "always"
      ? "Stays paused until you resume it manually."
      : `Skips the next ${pauseDuration} wallet load${pauseDuration === "1" ? "" : "s"}. Resumes automatically at midnight on ${new Date(
          Date.now() + (Number(pauseDuration) + 1) * 86400000
        ).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}.`;

  const handleEditDateRange = (e, group) => {
    e.stopPropagation();
    setEditingGroup(group);
    setEditForm({
      is_always_on: group.is_always_on ?? true,
      start_date: group.start_date ? group.start_date.split("T")[0] : "",
      end_date: group.end_date ? group.end_date.split("T")[0] : "",
    });
  };

  const handleSaveDateRange = async () => {
    if (!editingGroup) return;
    if (!editForm.is_always_on && !editForm.start_date && !editForm.end_date) {
      setError("Please select at least a start or end date when 'Always On' is disabled.");
      return;
    }
    
    // Validate date range
    if (!editForm.is_always_on && editForm.start_date && editForm.end_date) {
      if (editForm.start_date > editForm.end_date) {
        setError("Start date cannot be after end date. Please select a valid date range.");
        return;
      }
    }
    
    setActionLoading(true);
    setError("");
    setActionMsg("");
    try {
      const payload = {
        is_always_on: editForm.is_always_on,
        // Convert to IST datetime strings instead of UTC
        start_date: editForm.start_date ? `${editForm.start_date}T00:00:00+05:30` : null,
        end_date: editForm.end_date ? `${editForm.end_date}T23:59:59+05:30` : null,
      };
      await axios.put(
        `${API_BASE_URL}/wallet-groups/${editingGroup.group_id}`,
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setActionMsg("✅ Date range updated successfully!");
      setEditingGroup(null);
      fetchBalances();
    } catch (err) {
      console.error("Failed to save date range:", err);
      let errorMsg = "Failed to save date range. Please try again.";
      if (err.response?.data?.detail) {
        // Handle both string and array of validation errors
        const detail = err.response.data.detail;
        if (typeof detail === "string") {
          errorMsg = detail;
        } else if (Array.isArray(detail)) {
          errorMsg = detail.map((e) => e.msg || JSON.stringify(e)).join("; ");
        }
      }
      setError(errorMsg);
    } finally {
      setActionLoading(false);
    }
  };

  useEffect(() => {
    fetchBalances();
  }, [fetchBalances]);

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    // Remove duplicates by group_id
    const seen = new Set();
    const unique = groups.filter((g) => {
      if (seen.has(g.group_id)) return false;
      seen.add(g.group_id);
      return true;
    });
    if (!q) return unique;
    return unique.filter((g) => g.group_name?.toLowerCase().includes(q));
  }, [groups, search]);

  return (
    <div className="om-wg-wrapper">
      <div className="om-wg-hero">
        <div className="om-wg-hero-inner">
          <div>
            <button className="om-wg-back-btn" onClick={() => navigate("/manager-stalls")}>
              ← Back to Outlets
            </button>
            <h1 className="om-wg-heading">💼 Wallet Groups</h1>
          </div>
          <div className="om-wg-hero-actions">
            <button
              className="om-wg-load-all-btn"
              onClick={handleLoadAllGroups}
              disabled={loading || actionLoading || groups.length === 0}
              title="Manually trigger load for all groups in this building"
            >
              {actionLoading ? "Processing…" : "⚡ Load All Groups"}
            </button>
            <button className="om-wg-refresh-btn" onClick={fetchBalances} disabled={loading || actionLoading}>
              {loading ? "Refreshing…" : "↻ Refresh"}
            </button>
          </div>
        </div>
      </div>

      <div className="om-wg-body">
        {actionMsg && (
          <div className="om-wg-success-banner">
            <span>{actionMsg}</span>
            <button
              type="button"
              style={{ background: "none", border: "none", cursor: "pointer", fontWeight: "bold", color: "#065f46" }}
              onClick={() => setActionMsg("")}
            >
              ✕
            </button>
          </div>
        )}
        <input
          type="text"
          className="om-wg-search"
          placeholder="Search groups…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        {error && <p className="om-wg-error">{error}</p>}

        {loading ? (
          <p className="om-wg-empty">Loading wallet groups…</p>
        ) : filteredGroups.length === 0 ? (
          <p className="om-wg-empty">
            {search ? "No groups match your search." : "No wallet groups in this building."}
          </p>
        ) : (
          <div className="om-wg-grid">
            {filteredGroups.map((g) => {
              const usedPct = g.loaded > 0 ? Math.min(100, Math.round((g.spent / g.loaded) * 100)) : 0;
              return (
                <div
                  className="om-wg-card clickable"
                  key={g.group_id}
                  onClick={() => navigate(`/om-wallet-groups/${g.group_id}`)}
                >
                  <div className="om-wg-card-header">
                    <h3 className="om-wg-card-title" title={g.group_name}>{g.group_name}</h3>
                    {g.payment_method && <span className="om-wg-badge">{g.payment_method}</span>}
                  </div>

                  {/* Date range & pause indicator */}
                  <div className="om-wg-date-indicator">
                    {g.is_paused && (
                      <span className="om-wg-paused-badge">
                        ⏸ {g.pause_until
                          ? `Resumes ${new Date(new Date(g.pause_until).getTime() + 1000).toLocaleDateString("en-IN", { day: "2-digit", month: "short", timeZone: "Asia/Kolkata" })} 12:00 AM`
                          : "Paused until resumed manually"}
                      </span>
                    )}
                    {g.is_always_on ? (
                      <span className="om-wg-always-on">🔄 Always On</span>
                    ) : (
                      <span className="om-wg-date-range">
                        📅 {g.start_date ? g.start_date.split("T")[0] : "Start"}
                        {" - "}
                        {g.end_date ? g.end_date.split("T")[0] : "End"}
                      </span>
                    )}
                  </div>

                  <div className="om-wg-remaining">
                    <span className="om-wg-remaining-label">Remaining</span>
                    <span className="om-wg-remaining-value">{formatMoney(g.remaining)}</span>
                  </div>

                  <div className="om-wg-bar" aria-label={`${usedPct}% spent`}>
                    <div className="om-wg-bar-fill" style={{ width: `${usedPct}%` }} />
                  </div>

                  <div className="om-wg-meta">
                    <span>Loaded {formatMoney(g.loaded)}</span>
                    <span>Spent {formatMoney(g.spent)}</span>
                  </div>
                  <div className="om-wg-meta muted">
                    <span>{g.active_member_count} active / {g.member_count} members</span>
                    <span>{formatMoney(g.per_user_amount)} per user</span>
                  </div>
                  <div className="om-wg-card-actions">
                    <div className="om-wg-card-btns">
                      <button
                        type="button"
                        className="om-wg-btn-load"
                        onClick={(e) => handleLoadSingleGroup(e, g)}
                        disabled={actionLoading || g.is_paused}
                        title={
                          g.is_paused
                            ? "Group is paused — resume to load wallets"
                            : "Load quota for active users in this group"
                        }
                      >
                        ⚡ Load Wallets
                      </button>
                      <button
                        type="button"
                        className="om-wg-btn-clear"
                        onClick={(e) => handleClearGroupBalance(e, g)}
                        disabled={actionLoading || g.remaining <= 0}
                        title="Clear group balance only (self-loaded money is untouched)"
                      >
                        🗑 Clear Group
                      </button>
                      <button
                        type="button"
                        className={g.is_paused ? "om-wg-btn-resume" : "om-wg-btn-pause"}
                        onClick={(e) => handleTogglePause(e, g)}
                        disabled={actionLoading}
                        title={
                          g.is_paused
                            ? "Resume daily wallet loading for this group"
                            : "Pause daily wallet loading for 1 day, 2 days, or until resumed"
                        }
                      >
                        {g.is_paused ? "▶ Resume" : "⏸ Pause"}
                      </button>
                      <button
                        type="button"
                        className="om-wg-btn-date"
                        onClick={(e) => handleEditDateRange(e, g)}
                        disabled={actionLoading}
                        title="Set trial dates for wallet loading"
                      >
                        📅 Trial Dates
                      </button>
                    </div>
                    <button
                      type="button"
                      className="om-wg-btn-view"
                      onClick={() => navigate(`/om-wallet-groups/${g.group_id}`)}
                    >
                      View Member Wallets →
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {pauseChoiceGroup && (
        <div className="om-wg-modal-overlay" onClick={() => setPauseChoiceGroup(null)}>
          <div className="om-wg-modal" onClick={(e) => e.stopPropagation()}>
            <h2 className="om-wg-modal-title">Pause: {pauseChoiceGroup.group_name}</h2>
            <label className="om-wg-modal-label" htmlFor="om-wg-pause-duration">Pause for</label>
            <select
              id="om-wg-pause-duration"
              className="om-wg-modal-input"
              value={pauseDuration}
              onChange={(e) => setPauseDuration(e.target.value)}
            >
              {Array.from({ length: 30 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={String(d)}>
                  {d} {d === 1 ? "day" : "days"}
                </option>
              ))}
              <option value="always">Always (until I resume it)</option>
            </select>
            <p className="om-wg-pause-hint">
              {pauseResumeLabel} Today's remaining balances stay active.
            </p>
            <div className="om-wg-modal-actions">
              <button type="button" className="om-wg-modal-btn-cancel" onClick={() => setPauseChoiceGroup(null)} disabled={actionLoading}>
                Cancel
              </button>
              <button type="button" className="om-wg-modal-btn-save" onClick={handlePauseOption} disabled={actionLoading}>
                Pause
              </button>
            </div>
          </div>
        </div>
      )}

      {editingGroup && (
        <div className="om-wg-modal-overlay" onClick={() => setEditingGroup(null)}>
          <div className="om-wg-modal" onClick={(e) => e.stopPropagation()}>
            <h2 className="om-wg-modal-title">Set Trial Dates: {editingGroup.group_name}</h2>
            {error && <div className="om-wg-modal-error">{error}</div>}

            <div className="om-wg-modal-section">
              <label className="om-wg-modal-label">
                <input
                  type="checkbox"
                  checked={editForm.is_always_on}
                  onChange={(e) => setEditForm({ ...editForm, is_always_on: e.target.checked })}
                />
                <span>Always On (no end date)</span>
              </label>
            </div>

            {!editForm.is_always_on && (
              <div className="om-wg-modal-section">
                <label className="om-wg-modal-label">Trial Start Date</label>
                <input
                  type="date"
                  className="om-wg-modal-input"
                  value={editForm.start_date}
                  onChange={(e) => {
                    const selectedDate = e.target.value;
                    console.log("Start date selected:", selectedDate);
                    setEditForm({ ...editForm, start_date: selectedDate });
                  }}
                  onBlur={(e) => {
                    // Ensure the value is properly set after blur
                    if (e.target.value && e.target.value !== editForm.start_date) {
                      setEditForm({ ...editForm, start_date: e.target.value });
                    }
                  }}
                />

                <label className="om-wg-modal-label">Trial End Date</label>
                <input
                  type="date"
                  className="om-wg-modal-input"
                  value={editForm.end_date}
                  onChange={(e) => {
                    const selectedDate = e.target.value;
                    console.log("End date selected:", selectedDate);
                    setEditForm({ ...editForm, end_date: selectedDate });
                  }}
                  onBlur={(e) => {
                    // Ensure the value is properly set after blur
                    if (e.target.value && e.target.value !== editForm.end_date) {
                      setEditForm({ ...editForm, end_date: e.target.value });
                    }
                  }}
                />
              </div>
            )}

            <div className="om-wg-modal-actions">
              <button
                type="button"
                className="om-wg-modal-btn-cancel"
                onClick={() => setEditingGroup(null)}
                disabled={actionLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="om-wg-modal-btn-save"
                onClick={handleSaveDateRange}
                disabled={actionLoading}
              >
                {actionLoading ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
