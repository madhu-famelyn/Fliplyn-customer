import React, { useEffect, useState } from "react";
import axios from "axios";
import { useVendorAuth } from "../../AuthContex/VendorContext";
import TokenHeader from "../../LayOutComponents/PrintToken/Header";
import { useNavigate } from "react-router-dom";
import "./Stalls.css";

const VendorStalls = () => {
  const { stallIds, token, role } = useVendorAuth(); // ❌ removed setStallId
  const [stalls, setStalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!stallIds || stallIds.length === 0) {
      setLoading(false);
      return;
    }

    const fetchStalls = async () => {
      try {
        const requests = stallIds.map((id) =>
          axios.get(`https://admin-aged-field-2794.fly.dev/stalls/${id}`, {
            headers: { Authorization: `Bearer ${token}` },
          })
        );

        const responses = await Promise.all(requests);
        setStalls(responses.map((res) => res.data));
      } catch (err) {
        console.error("❌ Failed to fetch stalls", err);
      } finally {
        setLoading(false);
      }
    };

    fetchStalls();
  }, [stallIds, token]);

  const handleManageItems = (id) => {
    navigate(`/items-vendor/${id}`); // ✅ ID passed via route
  };

  const toggleStallAvailability = async (stall) => {
    const nextValue = !stall.is_available;
    setTogglingId(stall.id);

    // Optimistic update
    setStalls((prev) =>
      prev.map((s) => (s.id === stall.id ? { ...s, is_available: nextValue } : s))
    );

    try {
      await axios.put(
        `https://admin-aged-field-2794.fly.dev/stalls/${stall.id}/availability`,
        { is_available: nextValue },
        { headers: { Authorization: `Bearer ${token}` } }
      );
    } catch (err) {
      console.error("❌ Failed to update outlet status", err);
      // Revert on failure
      setStalls((prev) =>
        prev.map((s) => (s.id === stall.id ? { ...s, is_available: !nextValue } : s))
      );
    } finally {
      setTogglingId(null);
    }
  };

  if (loading) return <p className="loading-text">Loading outlets...</p>;
  if (!stalls.length) return <p className="loading-text">No outlets found.</p>;

  return (
    <div className="vendor-page">
      <TokenHeader />

      <div className="page-header vendor-page-header-row">
        <div>
          <h1>My Outlets</h1>
          <p>Select an outlet to manage items and update availability.</p>
        </div>
        {role !== "staff" && (
          <button
            type="button"
            className="vendor-staff-manage-btn"
            onClick={() => navigate("/vendor-staff")}
          >
            👥 Manage Staff
          </button>
        )}
      </div>

      <div className="outlets-grid">
        {stalls.map((stall) => (
          <div key={stall.id} className="outlet-card">
            <img
              src={stall.image_url || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='200' viewBox='0 0 300 200'%3E%3Crect width='300' height='200' fill='%23e0e0e0'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' font-size='16' fill='%23999'%3ENo Image%3C/text%3E%3C/svg%3E"}
              alt={stall.name}
              className="outlet-image"
            />

            <div className="outlet-content">
              <div className="outlet-title-row">
                <h3>{stall.name}</h3>
                <div className="outlet-toggle-block">
                  <span className="outlet-toggle-caption">Outlet Status</span>
                  <label
                    className="outlet-toggle"
                    title={
                      stall.is_available
                        ? "Outlet is ON — tap to turn OFF"
                        : "Outlet is OFF — tap to turn ON"
                    }
                  >
                    <input
                      type="checkbox"
                      checked={!!stall.is_available}
                      disabled={togglingId === stall.id}
                      onChange={() => toggleStallAvailability(stall)}
                    />
                    <span className="outlet-toggle-slider" />
                    <span
                      className={`outlet-toggle-label ${
                        stall.is_available ? "is-on" : "is-off"
                      }`}
                    >
                      {stall.is_available ? "🟢 ON" : "🔴 OFF"}
                    </span>
                  </label>
                </div>
              </div>
              <p className="outlet-desc">{stall.description}</p>
              {stall.is_paused && (
                <div
                  style={{
                    margin: "8px 0",
                    padding: "6px 10px",
                    borderRadius: "6px",
                    background: "#fef3c7",
                    color: "#92400e",
                    fontSize: "0.8rem",
                    fontWeight: 600,
                    border: "1px solid #fcd34d",
                  }}
                >
                  ⏸ Outlet Deactivated (Paused) by OM — stays paused even if On/Off is ON.
                </div>
              )}

              <div className="bottom-row">
                <div className="time-column">
                  <span className="open-time">
                    ⏰ Opens at {stall.opening_time}
                  </span>
                  <span className="close-time">
                    🔴 Closes at {stall.closing_time}
                  </span>
                </div>

                <button
                  className="manage-btn"
                  onClick={() => handleManageItems(stall.id)}
                >
                  Open
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default VendorStalls;
