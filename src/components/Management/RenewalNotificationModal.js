import React, { useEffect, useState } from "react";
import { getRenewalNotifications, dismissRenewalNotification } from "./Service";
import "./RenewalNotificationModal.css";

export default function RenewalNotificationModal({ token, isOpen, onClose }) {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;

    const loadNotifications = async () => {
      setLoading(true);
      setError("");
      try {
        const data = await getRenewalNotifications(token);
        setNotifications(data || []);
      } catch (err) {
        setError("Failed to load notifications");
        console.error("Failed to fetch renewal notifications:", err);
      } finally {
        setLoading(false);
      }
    };

    loadNotifications();
  }, [isOpen, token]);

  const handleDismiss = async (notificationId) => {
    try {
      await dismissRenewalNotification(token, notificationId);
      setNotifications(notifications.filter((n) => n.id !== notificationId));
    } catch (err) {
      console.error("Failed to dismiss notification:", err);
      setError("Failed to dismiss notification");
    }
  };

  const handleDismissAll = async () => {
    try {
      await Promise.all(notifications.map((n) => dismissRenewalNotification(token, n.id)));
      setNotifications([]);
      onClose();
    } catch (err) {
      console.error("Failed to dismiss all notifications:", err);
      setError("Failed to dismiss notifications");
    }
  };

  if (!isOpen) return null;

  const priorityNotifications = notifications
    .filter((n) => n.days_until_renewal <= 7)
    .sort((a, b) => a.days_until_renewal - b.days_until_renewal);

  return (
    <div className="renewal-modal-overlay" onClick={onClose}>
      <div className="renewal-modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="renewal-modal-header">
          <h2>Agreement Renewal Reminders</h2>
          <button className="renewal-modal-close" onClick={onClose}>×</button>
        </div>

        <div className="renewal-modal-body">
          {loading && <div className="renewal-loading">Loading notifications...</div>}
          {error && <div className="renewal-error">{error}</div>}

          {!loading && priorityNotifications.length === 0 && (
            <div className="renewal-empty">
              <p>✓ All agreements are up to date.</p>
            </div>
          )}

          {!loading && priorityNotifications.length > 0 && (
            <>
              <div className="renewal-alert">
                <strong>⚠ {priorityNotifications.length}</strong> vendor agreement{priorityNotifications.length !== 1 ? "s" : ""} expiring within 7 days
              </div>

              <div className="renewal-list">
                {priorityNotifications.map((notification) => (
                  <div key={notification.id} className="renewal-item">
                    <div className="renewal-item-left">
                      <div className="renewal-vendor-info">
                        <strong className="renewal-vendor-name">{notification.vendor_name}</strong>
                        <span className="renewal-outlet-name">{notification.outlet_name}</span>
                      </div>
                      <div className="renewal-date-info">
                        <span className="renewal-date">
                          Renews: {new Date(notification.renewal_date).toLocaleDateString("en-IN", {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                        <span className={`renewal-days ${notification.days_until_renewal <= 3 ? "critical" : "warning"}`}>
                          {notification.days_until_renewal === 0
                            ? "Today"
                            : notification.days_until_renewal === 1
                            ? "Tomorrow"
                            : `${notification.days_until_renewal} days left`}
                        </span>
                      </div>
                    </div>
                    <button
                      className="renewal-dismiss-btn"
                      onClick={() => handleDismiss(notification.id)}
                    >
                      Dismiss
                    </button>
                  </div>
                ))}
              </div>

              <div className="renewal-modal-footer">
                <button className="renewal-dismiss-all-btn" onClick={handleDismissAll}>
                  Dismiss All
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
