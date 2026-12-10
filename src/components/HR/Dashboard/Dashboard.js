// src/pages/hr/Dashboard.js
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Layout from "../SideBar/Layout";
import { useHrAuth } from "../../AuthContex/HrContext";
import { getWalletGroupsByHrId, getHrGroupBalances } from "./Service";
import CreateWalletGroupModal from "../AddWalletGroup/AddWalletGroup";
import "./Dashboard.css";

const formatMoney = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const Dashboard = () => {
  const { hr, token } = useHrAuth();
  const [walletGroups, setWalletGroups] = useState([]);
  const [balances, setBalances] = useState({});
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(true); // ✅ Loader state
  const navigate = useNavigate();

  // ✅ Fetch wallet groups
  useEffect(() => {
    const fetchGroups = async () => {
      if (hr?.id && token) {
        try {
          setLoading(true);
          const [groups, balanceList] = await Promise.all([
            getWalletGroupsByHrId(hr.id, token),
            getHrGroupBalances(token),
          ]);
          setWalletGroups(groups);
          setBalances(
            balanceList.reduce((acc, b) => ({ ...acc, [b.group_id]: b }), {})
          );
        } catch (err) {
          console.error("❌ Failed to load wallet groups:", err);
        } finally {
          setLoading(false);
        }
      } else {
        setLoading(false);
      }
    };
    fetchGroups();
  }, [hr, token]);

  const handleCardClick = (groupId) => {
    navigate(`/wallet-group/${groupId}`);
  };
                         
  return (
    <Layout>
      <div className="dashboard-container">
        {/* Header */}
        <div className="dashboard-header">
          <h2 className="dashboard-title">HR Dashboard</h2>
          <div className="company-info">
            <p className="name">{hr?.name || "HR Name"}</p>
            <p className="company-role">HR</p>
          </div>
        </div>

        {/* Action Button */}
        <div className="dashboard-actions">
          <button className="add-group-btn" onClick={() => setShowModal(true)}>
            + Add Group
          </button>
        </div>

        {/* ✅ Loader */}
        {loading ? (
          <div className="loader-container">
            <div className="loader"></div>
            <p>Loading wallet groups...</p>
          </div>
        ) : walletGroups.length > 0 ? (
          <div className="wallet-cards">
            {walletGroups.map((group) => (
              <div
                className="wallet-card"
                key={group.id}
                onClick={() => handleCardClick(group.id)}
                style={{ cursor: "pointer" }}
              >
                <p className="group-name">
                  {group.group_name}
                  {(group.is_paused || balances[group.id]?.is_paused) && (
                    <span
                      style={{
                        marginLeft: 8,
                        fontSize: "0.72rem",
                        fontWeight: 700,
                        padding: "2px 8px",
                        borderRadius: "999px",
                        backgroundColor: "#fef3c7",
                        color: "#92400e",
                      }}
                    >
                      Paused
                    </span>
                  )}
                </p>
                <span className="users-count">
                  {group.users?.length || 0} Users
                </span>
                {balances[group.id] && (
                  <div className="group-balance">
                    <p className="group-balance-remaining">
                      <span className="group-balance-label">Remaining</span>
                      {formatMoney(balances[group.id].remaining)}
                    </p>
                    <p className="group-balance-meta">
                      Loaded {formatMoney(balances[group.id].loaded)} · Spent{" "}
                      {formatMoney(balances[group.id].spent)}
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="no-wallets">No wallet groups found</p>
        )}

        {/* Create Group Modal */}
        {showModal && (
          <CreateWalletGroupModal
            onClose={() => setShowModal(false)}
            hr={hr}
            token={token}
            onGroupCreated={(newGroup) =>
              setWalletGroups((prev) => [...prev, newGroup])
            }
          />
        )}
      </div>
    </Layout>
  );
};

export default Dashboard;
