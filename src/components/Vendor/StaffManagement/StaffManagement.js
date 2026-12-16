import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { FaEye, FaEyeSlash } from "react-icons/fa";
import { useVendorAuth } from "../../AuthContex/VendorContext";
import TokenHeader from "../../LayOutComponents/PrintToken/Header";
import "./StaffManagement.css";

const API_BASE_URL =
  process.env.REACT_APP_API_URL || "https://admin-aged-field-2794.fly.dev";

const emptyForm = (defaultStalls = []) => ({
  name: "",
  phone_number: "",
  password: "",
  stall_ids: defaultStalls,
  is_active: true,
});

export default function StaffManagement() {
  const navigate = useNavigate();
  const { token, stallIds } = useVendorAuth();

  const [stalls, setStalls] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState(() => emptyForm(stallIds?.length === 1 ? stallIds : []));

  const authHeaders = useMemo(
    () => ({ Authorization: `Bearer ${token}` }),
    [token]
  );

  const stallNameMap = useMemo(() => {
    const map = {};
    stalls.forEach((s) => {
      map[String(s.id)] = s.name || "Outlet";
    });
    return map;
  }, [stalls]);

  const fetchData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const stallRequests = (stallIds || []).map((id) =>
        axios.get(`${API_BASE_URL}/stalls/${id}`, { headers: authHeaders })
      );
      const [staffRes, ...stallResponses] = await Promise.all([
        axios.get(`${API_BASE_URL}/vendors/staff`, { headers: authHeaders }),
        ...stallRequests,
      ]);
      setStaffList(Array.isArray(staffRes.data) ? staffRes.data : []);
      setStalls(stallResponses.map((r) => r.data).filter(Boolean));
    } catch (err) {
      console.error("Failed to fetch staff data:", err);
      setError(
        err.response?.data?.detail || "Failed to load staff list. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [token, stallIds, authHeaders]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const openAddForm = () => {
    setEditingStaff(null);
    setShowPassword(false);
    setError("");
    setSuccessMsg("");
    setForm(emptyForm(stallIds?.length === 1 ? [...stallIds] : []));
    setShowForm(true);
  };

  const openEditForm = (staff) => {
    setEditingStaff(staff);
    setShowPassword(false);
    setError("");
    setSuccessMsg("");
    setForm({
      name: staff.name || "",
      phone_number: staff.phone_number || "",
      password: "",
      stall_ids: Array.isArray(staff.stall_ids) ? [...staff.stall_ids] : [],
      is_active: staff.is_active !== false,
    });
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingStaff(null);
    setShowPassword(false);
  };

  const toggleOutletSelection = (stallId) => {
    setForm((prev) => {
      const exists = prev.stall_ids.includes(stallId);
      return {
        ...prev,
        stall_ids: exists
          ? prev.stall_ids.filter((id) => id !== stallId)
          : [...prev.stall_ids, stallId],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    const trimmedPhone = form.phone_number.trim();
    const trimmedPassword = form.password.trim();

    if (!trimmedPhone) {
      setError("Mobile number is required.");
      return;
    }
    if (!editingStaff && trimmedPassword.length < 4) {
      setError("Password must be at least 4 characters.");
      return;
    }
    if (editingStaff && trimmedPassword && trimmedPassword.length < 4) {
      setError("New password must be at least 4 characters.");
      return;
    }
    if (!form.stall_ids.length) {
      setError("Please select at least one outlet for this staff member.");
      return;
    }

    setSaving(true);
    try {
      if (editingStaff) {
        const payload = {
          name: form.name.trim() || null,
          phone_number: trimmedPhone,
          stall_ids: form.stall_ids,
          is_active: form.is_active,
        };
        if (trimmedPassword) {
          payload.password = trimmedPassword;
        }
        await axios.put(
          `${API_BASE_URL}/vendors/staff/${editingStaff.id}`,
          payload,
          { headers: authHeaders }
        );
        setSuccessMsg("Staff member updated successfully.");
      } else {
        await axios.post(
          `${API_BASE_URL}/vendors/staff`,
          {
            name: form.name.trim() || null,
            phone_number: trimmedPhone,
            password: trimmedPassword,
            stall_ids: form.stall_ids,
          },
          { headers: authHeaders }
        );
        setSuccessMsg("Staff member created successfully.");
      }
      closeForm();
      fetchData();
    } catch (err) {
      console.error("Failed to save staff:", err);
      const detail = err.response?.data?.detail;
      if (Array.isArray(detail)) {
        setError(detail.map((d) => d.msg).join(", "));
      } else {
        setError(detail || "Failed to save staff member. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (staff) => {
    const label = staff.name ? `${staff.name} (${staff.phone_number})` : staff.phone_number;
    if (!window.confirm(`Delete staff account "${label}"?\n\nThey will no longer be able to log in.`)) {
      return;
    }

    setError("");
    setSuccessMsg("");
    try {
      await axios.delete(`${API_BASE_URL}/vendors/staff/${staff.id}`, {
        headers: authHeaders,
      });
      setSuccessMsg("Staff member deleted successfully.");
      fetchData();
    } catch (err) {
      console.error("Failed to delete staff:", err);
      setError(err.response?.data?.detail || "Failed to delete staff member.");
    }
  };

  return (
    <div className="vstaff-page">
      <TokenHeader />

      <div className="vstaff-header">
        <div>
          <button
            type="button"
            className="vstaff-back-btn"
            onClick={() => navigate("/vendor-stall")}
          >
            ← Back to Outlets
          </button>
          <h1>Manage Staff Logins</h1>
          <p>Create, edit, or delete outlet-wise staff login credentials.</p>
        </div>

        <button
          type="button"
          className="vstaff-add-btn"
          onClick={openAddForm}
          disabled={!stallIds || stallIds.length === 0}
        >
          + Add Staff
        </button>
      </div>

      <div className="vstaff-content">
        {error && <div className="vstaff-alert vstaff-alert-error">{error}</div>}
        {successMsg && (
          <div className="vstaff-alert vstaff-alert-success">{successMsg}</div>
        )}

        {showForm && (
          <form className="vstaff-form-card" onSubmit={handleSubmit}>
            <div className="vstaff-form-top">
              <h2>{editingStaff ? "Edit Staff Account" : "Add New Staff Account"}</h2>
              <button
                type="button"
                className="vstaff-close-btn"
                onClick={closeForm}
              >
                ✕
              </button>
            </div>

            <div className="vstaff-form-grid">
              <div className="vstaff-field">
                <label htmlFor="staff-form-name">Staff Name (optional)</label>
                <input
                  id="staff-form-name"
                  type="text"
                  placeholder="e.g. Counter 1 Staff"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  disabled={saving}
                />
              </div>

              <div className="vstaff-field">
                <label htmlFor="staff-form-phone">Mobile Number *</label>
                <input
                  id="staff-form-phone"
                  type="tel"
                  placeholder="10-digit mobile number"
                  value={form.phone_number}
                  onChange={(e) =>
                    setForm({ ...form, phone_number: e.target.value })
                  }
                  disabled={saving}
                  required
                />
              </div>

              <div className="vstaff-field">
                <label htmlFor="staff-form-pass">
                  {editingStaff ? "New Password (optional)" : "Password *"}
                </label>
                <div className="vstaff-password-wrap">
                  <input
                    id="staff-form-pass"
                    type={showPassword ? "text" : "password"}
                    placeholder={
                      editingStaff
                        ? "Leave blank to keep current password"
                        : "Enter password (min 4 chars)"
                    }
                    value={form.password}
                    onChange={(e) =>
                      setForm({ ...form, password: e.target.value })
                    }
                    disabled={saving}
                    required={!editingStaff}
                  />
                  <span onClick={() => setShowPassword((prev) => !prev)}>
                    {showPassword ? <FaEyeSlash /> : <FaEye />}
                  </span>
                </div>
              </div>
            </div>

            <div className="vstaff-outlets-section">
              <label className="vstaff-outlets-label">
                Assign Outlets (Staff will only see selected outlets) *
              </label>
              <div className="vstaff-outlets-list">
                {stalls.map((stall) => {
                  const checked = form.stall_ids.includes(String(stall.id));
                  return (
                    <label
                      key={stall.id}
                      className={`vstaff-outlet-chip ${checked ? "selected" : ""}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleOutletSelection(String(stall.id))}
                        disabled={saving}
                      />
                      <span>{stall.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {editingStaff && (
              <div className="vstaff-active-row">
                <label>
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) =>
                      setForm({ ...form, is_active: e.target.checked })
                    }
                    disabled={saving}
                  />
                  <span>Active (allow this staff member to log in)</span>
                </label>
              </div>
            )}

            <div className="vstaff-form-actions">
              <button
                type="button"
                className="vstaff-cancel-btn"
                onClick={closeForm}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="vstaff-save-btn"
                disabled={saving}
              >
                {saving
                  ? "Saving..."
                  : editingStaff
                  ? "Update Staff"
                  : "Save Staff"}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <p className="vstaff-empty">Loading staff accounts...</p>
        ) : staffList.length === 0 ? (
          <div className="vstaff-empty-card">
            <p>No staff accounts created yet.</p>
            <button
              type="button"
              className="vstaff-add-btn"
              onClick={openAddForm}
            >
              + Create First Staff Login
            </button>
          </div>
        ) : (
          <div className="vstaff-list">
            {staffList.map((staff) => (
              <div key={staff.id} className="vstaff-card">
                <div className="vstaff-card-main">
                  <div className="vstaff-card-title-row">
                    <h3>{staff.name || "Staff Member"}</h3>
                    <span
                      className={`vstaff-status ${
                        staff.is_active ? "active" : "inactive"
                      }`}
                    >
                      {staff.is_active ? "Active" : "Inactive"}
                    </span>
                  </div>
                  <p className="vstaff-phone">📱 {staff.phone_number}</p>
                  <div className="vstaff-assigned-outlets">
                    {(staff.stall_ids || []).map((sid) => (
                      <span key={sid} className="vstaff-outlet-badge">
                        {stallNameMap[String(sid)] || sid}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="vstaff-card-actions">
                  <button
                    type="button"
                    className="vstaff-edit-btn"
                    onClick={() => openEditForm(staff)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="vstaff-delete-btn"
                    onClick={() => handleDelete(staff)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
