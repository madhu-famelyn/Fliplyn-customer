import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../AuthContex/ContextAPI";
import "./VendorOnboarding.css";

const API_BASE_URL =
  process.env.REACT_APP_API_URL || "https://admin-aged-field-2794.fly.dev";

const ACCEPTED_FILE_TYPES =
  ".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt";

const createEmptyDocRow = () => ({
  rowId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  documentName: "",
  file: null,
  fileKey: 0,
});

const INITIAL_FORM = {
  vendor_name: "",
  outlet_name: "",
  contact_number: "",
  email_id: "",
  agreement_start_date: "",
  operational_start_date: "",
  renewal_date: "",
};

const formatDate = (dateStr) => {
  if (!dateStr) return "—";
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const formatFileSize = (bytes) => {
  if (!bytes && bytes !== 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const getRenewalBadge = (renewalDateStr) => {
  if (!renewalDateStr) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const renewal = new Date(`${renewalDateStr}T00:00:00`);
  if (Number.isNaN(renewal.getTime())) return null;
  const diffDays = Math.ceil((renewal - today) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return { label: "Renewal Overdue", className: "om-vo-badge-danger" };
  }
  if (diffDays <= 30) {
    return {
      label: diffDays === 0 ? "Renews Today" : `Renews in ${diffDays}d`,
      className: "om-vo-badge-warn",
    };
  }
  return { label: "Active", className: "om-vo-badge-ok" };
};

export default function VendorOnboarding() {
  const navigate = useNavigate();
  const { token } = useAuth();

  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);

  // Create form state
  const [form, setForm] = useState(INITIAL_FORM);
  const [docRows, setDocRows] = useState([createEmptyDocRow()]);
  const [outletLookup, setOutletLookup] = useState({
    checking: false,
    checked: false,
    matched: false,
    linkedOutletName: "",
    outlets: [],
  });
  const [autoFilledOutlet, setAutoFilledOutlet] = useState("");
  const [editOutletLookup, setEditOutletLookup] = useState({
    checking: false,
    checked: false,
    matched: false,
    linkedOutletName: "",
    outlets: [],
  });

  // Add additional documents to an existing record
  const [addingDocsForId, setAddingDocsForId] = useState(null);
  const [extraDocRows, setExtraDocRows] = useState([createEmptyDocRow()]);
  const [uploadingExtra, setUploadingExtra] = useState(false);

  // Edit metadata modal state
  const [editingRecord, setEditingRecord] = useState(null);
  const [editForm, setEditForm] = useState(INITIAL_FORM);
  const [savingEdit, setSavingEdit] = useState(false);

  const [busyDocId, setBusyDocId] = useState(null);
  const [downloadingDocId, setDownloadingDocId] = useState(null);
  const [viewingDocId, setViewingDocId] = useState(null);
  const [deletingRecordId, setDeletingRecordId] = useState(null);
  const [togglingOutletId, setTogglingOutletId] = useState(null);

  const showToast = (message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchOnboardings = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await axios.get(`${API_BASE_URL}/om/vendor-onboarding/`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setRecords(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error("Failed to fetch vendor onboardings:", err);
      setError(
        err.response?.data?.detail || "Failed to load vendor onboarding records."
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchOnboardings();
  }, [fetchOnboardings]);

  // Automatic outlet lookup by registered mobile number (Create form)
  useEffect(() => {
    const digits = (form.contact_number || "").replace(/\D/g, "");
    if (!token || digits.length < 7) {
      setOutletLookup({
        checking: false,
        checked: false,
        matched: false,
        linkedOutletName: "",
        outlets: [],
      });
      return undefined;
    }

    let cancelled = false;
    setOutletLookup((prev) => ({ ...prev, checking: true }));
    const timer = setTimeout(async () => {
      try {
        const res = await axios.get(
          `${API_BASE_URL}/om/vendor-onboarding/lookup-outlet`,
          {
            params: {
              contact_number: form.contact_number.trim(),
              outlet_name: form.outlet_name.trim() || undefined,
            },
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (cancelled) return;
        const data = res.data || {};
        const matched = Boolean(data.matched && data.linked_outlet_name);
        setOutletLookup({
          checking: false,
          checked: true,
          matched,
          linkedOutletName: data.linked_outlet_name || "",
          outlets: Array.isArray(data.outlets) ? data.outlets : [],
        });

        if (matched && data.linked_outlet_name) {
          setForm((prev) => {
            const currentOutlet = (prev.outlet_name || "").trim();
            if (!currentOutlet || currentOutlet === autoFilledOutlet) {
              setAutoFilledOutlet(data.linked_outlet_name);
              return { ...prev, outlet_name: data.linked_outlet_name };
            }
            return prev;
          });
        }
      } catch (err) {
        if (cancelled) return;
        console.error("Outlet lookup failed:", err);
        setOutletLookup({
          checking: false,
          checked: false,
          matched: false,
          linkedOutletName: "",
          outlets: [],
        });
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [form.contact_number, form.outlet_name, token, autoFilledOutlet]);

  // Automatic outlet lookup in Edit modal
  useEffect(() => {
    if (!editingRecord || !token) return undefined;
    const digits = (editForm.contact_number || "").replace(/\D/g, "");
    if (digits.length < 7) {
      setEditOutletLookup({
        checking: false,
        checked: false,
        matched: false,
        linkedOutletName: "",
        outlets: [],
      });
      return undefined;
    }

    let cancelled = false;
    setEditOutletLookup((prev) => ({ ...prev, checking: true }));
    const timer = setTimeout(async () => {
      try {
        const res = await axios.get(
          `${API_BASE_URL}/om/vendor-onboarding/lookup-outlet`,
          {
            params: {
              contact_number: editForm.contact_number.trim(),
              outlet_name: editForm.outlet_name.trim() || undefined,
            },
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (cancelled) return;
        const data = res.data || {};
        setEditOutletLookup({
          checking: false,
          checked: true,
          matched: Boolean(data.matched && data.linked_outlet_name),
          linkedOutletName: data.linked_outlet_name || "",
          outlets: Array.isArray(data.outlets) ? data.outlets : [],
        });
      } catch (err) {
        if (cancelled) return;
        setEditOutletLookup({
          checking: false,
          checked: false,
          matched: false,
          linkedOutletName: "",
          outlets: [],
        });
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [editingRecord, editForm.contact_number, editForm.outlet_name, token]);

  const handleFieldChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleDocNameChange = (rowId, value) => {
    setDocRows((prev) =>
      prev.map((row) =>
        row.rowId === rowId ? { ...row, documentName: value } : row
      )
    );
  };

  const handleDocFileChange = (rowId, file) => {
    setDocRows((prev) =>
      prev.map((row) =>
        row.rowId === rowId
          ? { ...row, file, fileKey: file === null ? row.fileKey + 1 : row.fileKey }
          : row
      )
    );
  };

  const handleAddDocRow = () => {
    setDocRows((prev) => [...prev, createEmptyDocRow()]);
  };

  const handleRemoveDocRow = (rowId) => {
    setDocRows((prev) => prev.filter((row) => row.rowId !== rowId));
  };

  const validateDocRows = (rows) => {
    const completed = [];
    for (let i = 0; i < rows.length; i += 1) {
      const name = (rows[i].documentName || "").trim();
      const file = rows[i].file;
      if (!name && !file) {
        continue;
      }
      if (!name && file) {
        return {
          error: `Please enter a document name for "${file.name}" (or remove the row).`,
        };
      }
      if (name && !file) {
        return {
          error: `Please upload a file for document "${name}" (or remove the row).`,
        };
      }
      completed.push({ documentName: name, file });
    }
    return { completed };
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const { error: docError, completed } = validateDocRows(docRows);
    if (docError) {
      setError(docError);
      return;
    }

    const payload = new FormData();
    payload.append("vendor_name", form.vendor_name.trim());
    payload.append("outlet_name", form.outlet_name.trim());
    payload.append("contact_number", form.contact_number.trim());
    payload.append("email_id", form.email_id.trim());
    payload.append("agreement_start_date", form.agreement_start_date);
    payload.append("operational_start_date", form.operational_start_date);
    payload.append("renewal_date", form.renewal_date);

    completed.forEach(({ documentName, file }) => {
      payload.append("document_names", documentName);
      payload.append("documents", file);
    });

    setSubmitting(true);
    try {
      const res = await axios.post(`${API_BASE_URL}/om/vendor-onboarding/`, payload, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "multipart/form-data",
        },
      });
      setRecords((prev) => [res.data, ...prev]);
      setForm(INITIAL_FORM);
      setDocRows([createEmptyDocRow()]);
      setAutoFilledOutlet("");
      setOutletLookup({
        checking: false,
        checked: false,
        matched: false,
        linkedOutletName: "",
        outlets: [],
      });
      showToast(
        res.data?.is_outlet_linked
          ? `Vendor "${res.data.vendor_name}" onboarded & linked to "${res.data.linked_outlet_name}".`
          : `Vendor "${res.data.vendor_name}" onboarded successfully.`
      );
    } catch (err) {
      console.error("Failed to create vendor onboarding:", err);
      setError(
        err.response?.data?.detail || "Failed to submit vendor onboarding."
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Extra documents for existing onboarding record
  const openAddDocuments = (recordId) => {
    if (addingDocsForId === recordId) {
      setAddingDocsForId(null);
      setExtraDocRows([createEmptyDocRow()]);
      return;
    }
    setAddingDocsForId(recordId);
    setExtraDocRows([createEmptyDocRow()]);
  };

  const handleExtraDocNameChange = (rowId, value) => {
    setExtraDocRows((prev) =>
      prev.map((row) =>
        row.rowId === rowId ? { ...row, documentName: value } : row
      )
    );
  };

  const handleExtraDocFileChange = (rowId, file) => {
    setExtraDocRows((prev) =>
      prev.map((row) =>
        row.rowId === rowId
          ? { ...row, file, fileKey: file === null ? row.fileKey + 1 : row.fileKey }
          : row
      )
    );
  };

  const handleUploadExtraDocs = async (onboardingId) => {
    setError("");
    const { error: docError, completed } = validateDocRows(extraDocRows);
    if (docError) {
      setError(docError);
      return;
    }
    if (completed.length === 0) {
      setError("Please enter a document name and choose at least one file to upload.");
      return;
    }

    const payload = new FormData();
    completed.forEach(({ documentName, file }) => {
      payload.append("document_names", documentName);
      payload.append("documents", file);
    });

    setUploadingExtra(true);
    try {
      const res = await axios.post(
        `${API_BASE_URL}/om/vendor-onboarding/${onboardingId}/documents`,
        payload,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "multipart/form-data",
          },
        }
      );
      setRecords((prev) =>
        prev.map((r) => (r.id === onboardingId ? res.data : r))
      );
      setAddingDocsForId(null);
      setExtraDocRows([createEmptyDocRow()]);
      showToast("Additional document(s) uploaded successfully.");
    } catch (err) {
      console.error("Failed to upload additional documents:", err);
      setError(
        err.response?.data?.detail || "Failed to upload additional documents."
      );
    } finally {
      setUploadingExtra(false);
    }
  };

  const handleDownloadSavedDocument = async (onboardingId, doc, inline = false) => {
    setError("");
    if (inline) {
      setViewingDocId(doc.id);
    } else {
      setDownloadingDocId(doc.id);
    }
    try {
      const res = await axios.get(
        `${API_BASE_URL}/om/vendor-onboarding/${onboardingId}/documents/${doc.id}/download`,
        {
          params: inline ? { inline: true } : undefined,
          headers: { Authorization: `Bearer ${token}` },
          responseType: "blob",
        }
      );
      const mimeType =
        res.headers?.["content-type"] ||
        doc.content_type ||
        "application/octet-stream";
      const blob = new Blob([res.data], { type: mimeType });
      const blobUrl = window.URL.createObjectURL(blob);

      if (inline) {
        window.open(blobUrl, "_blank", "noopener,noreferrer");
        setTimeout(() => window.URL.revokeObjectURL(blobUrl), 60000);
      } else {
        const link = document.createElement("a");
        link.href = blobUrl;
        link.download = doc.original_filename || doc.document_name || "document";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1000);
      }
    } catch (err) {
      console.error("Failed to download document:", err);
      setError(
        err.response?.data?.detail ||
          `Failed to ${inline ? "view" : "download"} document "${doc.document_name}".`
      );
    } finally {
      if (inline) {
        setViewingDocId(null);
      } else {
        setDownloadingDocId(null);
      }
    }
  };

  const handleRemoveSavedDocument = async (onboardingId, doc) => {
    const confirmed = window.confirm(
      `Remove uploaded document "${doc.document_name}" (${doc.original_filename})?`
    );
    if (!confirmed) return;

    setBusyDocId(doc.id);
    setError("");
    try {
      const res = await axios.delete(
        `${API_BASE_URL}/om/vendor-onboarding/${onboardingId}/documents/${doc.id}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setRecords((prev) =>
        prev.map((r) => (r.id === onboardingId ? res.data : r))
      );
      showToast(`Removed document "${doc.document_name}".`);
    } catch (err) {
      console.error("Failed to remove document:", err);
      setError(err.response?.data?.detail || "Failed to remove document.");
    } finally {
      setBusyDocId(null);
    }
  };

  const openEditModal = (record) => {
    setEditingRecord(record);
    setEditForm({
      vendor_name: record.vendor_name || "",
      outlet_name: record.outlet_name || "",
      contact_number: record.contact_number || "",
      email_id: record.email_id || "",
      agreement_start_date: record.agreement_start_date || "",
      operational_start_date: record.operational_start_date || "",
      renewal_date: record.renewal_date || "",
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingRecord) return;
    setSavingEdit(true);
    setError("");
    try {
      const res = await axios.put(
        `${API_BASE_URL}/om/vendor-onboarding/${editingRecord.id}`,
        editForm,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setRecords((prev) =>
        prev.map((r) => (r.id === editingRecord.id ? res.data : r))
      );
      setEditingRecord(null);
      showToast("Vendor onboarding details updated.");
    } catch (err) {
      console.error("Failed to update onboarding:", err);
      setError(
        err.response?.data?.detail || "Failed to update vendor onboarding."
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteRecord = async (record) => {
    const confirmed = window.confirm(
      `Delete vendor onboarding for "${record.vendor_name}" (${record.outlet_name}) and all its documents?`
    );
    if (!confirmed) return;

    setDeletingRecordId(record.id);
    setError("");
    try {
      await axios.delete(`${API_BASE_URL}/om/vendor-onboarding/${record.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setRecords((prev) => prev.filter((r) => r.id !== record.id));
      showToast(`Deleted onboarding for "${record.outlet_name}".`);
    } catch (err) {
      console.error("Failed to delete onboarding:", err);
      setError(
        err.response?.data?.detail || "Failed to delete vendor onboarding."
      );
    } finally {
      setDeletingRecordId(null);
    }
  };

  const handleToggleOutletActivation = async (record, action) => {
    if (!record.is_outlet_linked || !record.linked_stall_id) return;
    const outletLabel = record.linked_outlet_name || record.outlet_name;
    const confirmMsg =
      action === "deactivate"
        ? `Deactivate (temporarily pause) "${outletLabel}"?\n\nThe outlet will stay paused even if its daily On/Off toggle is ON.`
        : `Activate "${outletLabel}"?\n\nThis restores overall outlet availability without changing its existing daily On/Off status.`;

    if (!window.confirm(confirmMsg)) return;

    setTogglingOutletId(record.id);
    setError("");
    try {
      const res = await axios.patch(
        `${API_BASE_URL}/om/vendor-onboarding/${record.id}/${action}`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setRecords((prev) =>
        prev.map((r) => (r.id === record.id ? res.data : r))
      );
      showToast(
        action === "deactivate"
          ? `Outlet "${outletLabel}" deactivated (paused).`
          : `Outlet "${outletLabel}" activated.`
      );
    } catch (err) {
      console.error(`Failed to ${action} outlet:`, err);
      setError(
        err.response?.data?.detail || `Failed to ${action} linked outlet.`
      );
    } finally {
      setTogglingOutletId(null);
    }
  };

  const filteredRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return records;
    return records.filter((r) => {
      const inFields = [
        r.vendor_name,
        r.outlet_name,
        r.contact_number,
        r.email_id,
      ].some((val) => (val || "").toLowerCase().includes(q));
      const inDocs = (r.documents || []).some((d) =>
        (d.document_name || "").toLowerCase().includes(q)
      );
      return inFields || inDocs;
    });
  }, [records, searchTerm]);

  return (
    <div className="om-vo-wrapper">
      {toast && (
        <div
          className={`om-vo-toast ${
            toast.type === "error" ? "om-vo-toast-error" : "om-vo-toast-success"
          }`}
        >
          {toast.message}
        </div>
      )}

      {/* Hero Header */}
      <div className="om-vo-hero">
        <div className="om-vo-hero-inner">
          <div>
            <button
              type="button"
              className="om-vo-back-btn"
              onClick={() => navigate("/manager-stalls")}
            >
              ← Back to Outlets
            </button>
            <h1 className="om-vo-heading">📝 Vendor Onboarding</h1>
            <p className="om-vo-subheading">
              Onboard new vendors with agreement dates and upload, manage, or
              remove onboarding documents.
            </p>
          </div>
          <button
            type="button"
            className="om-vo-refresh-btn"
            onClick={fetchOnboardings}
            disabled={loading}
          >
            {loading ? "Refreshing..." : "↻ Refresh List"}
          </button>
        </div>
      </div>

      <div className="om-vo-body">
        {error && (
          <div className="om-vo-alert-error" role="alert">
            <span>⚠️ {error}</span>
            <button
              type="button"
              className="om-vo-alert-close"
              onClick={() => setError("")}
              aria-label="Dismiss error"
            >
              ✕
            </button>
          </div>
        )}

        {/* Vendor Onboarding Form Card */}
        <form className="om-vo-card" onSubmit={handleCreateSubmit}>
          <div className="om-vo-card-header">
            <div>
              <h2 className="om-vo-card-title">New Vendor Onboarding</h2>
              <p className="om-vo-card-subtitle">
                Fill in vendor details, contract dates, and attach all required
                documents.
              </p>
            </div>
          </div>

          <div className="om-vo-grid">
            <div className="om-vo-field">
              <label htmlFor="vo-vendor-name">
                Vendor Name <span className="om-vo-req">*</span>
              </label>
              <input
                id="vo-vendor-name"
                name="vendor_name"
                type="text"
                placeholder="Enter vendor full name"
                value={form.vendor_name}
                onChange={handleFieldChange}
                required
              />
            </div>

            <div className="om-vo-field">
              <label htmlFor="vo-outlet-name">
                Outlet Name <span className="om-vo-req">*</span>
                {outletLookup.matched && (
                  <span
                    className="om-vo-green-tick-inline"
                    title={`Matched existing outlet: ${outletLookup.linkedOutletName}`}
                  >
                    <span className="om-vo-green-tick-icon">✓</span> Outlet Matched
                  </span>
                )}
              </label>
              <div className="om-vo-input-with-tick">
                <input
                  id="vo-outlet-name"
                  name="outlet_name"
                  type="text"
                  className={outletLookup.matched ? "om-vo-input-matched" : ""}
                  placeholder="Enter outlet / stall name (auto-filled if mobile matches)"
                  value={form.outlet_name}
                  onChange={(e) => {
                    setAutoFilledOutlet("");
                    handleFieldChange(e);
                  }}
                  required
                />
                {outletLookup.matched && (
                  <span
                    className="om-vo-field-tick-badge"
                    aria-label="Outlet matched"
                    title={`Linked to ${outletLookup.linkedOutletName}`}
                  >
                    ✓
                  </span>
                )}
              </div>
              {outletLookup.matched && outletLookup.outlets.length > 1 && (
                <div className="om-vo-outlet-chips">
                  <span className="om-vo-outlet-chips-label">Registered outlets:</span>
                  {outletLookup.outlets.map((o) => (
                    <button
                      key={o.stall_id}
                      type="button"
                      className={`om-vo-outlet-chip ${
                        form.outlet_name.trim().toLowerCase() ===
                        o.outlet_name.trim().toLowerCase()
                          ? "active"
                          : ""
                      }`}
                      onClick={() => {
                        setAutoFilledOutlet(o.outlet_name);
                        setForm((prev) => ({ ...prev, outlet_name: o.outlet_name }));
                      }}
                    >
                      {o.outlet_name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="om-vo-field">
              <label htmlFor="vo-contact-number">
                Contact Number <span className="om-vo-req">*</span>
              </label>
              <div className="om-vo-input-with-tick">
                <input
                  id="vo-contact-number"
                  name="contact_number"
                  type="tel"
                  className={outletLookup.matched ? "om-vo-input-matched" : ""}
                  placeholder="e.g. 9876543210"
                  value={form.contact_number}
                  onChange={handleFieldChange}
                  required
                />
                {outletLookup.matched && (
                  <span
                    className="om-vo-field-tick-badge"
                    aria-label="Mobile matched to outlet"
                    title={`Matched to ${outletLookup.linkedOutletName}`}
                  >
                    ✓
                  </span>
                )}
              </div>
              {outletLookup.checking && (
                <span className="om-vo-lookup-hint">Checking registered outlets...</span>
              )}
              {!outletLookup.checking && outletLookup.matched && (
                <span className="om-vo-lookup-matched">
                  <span className="om-vo-green-tick-icon">✓</span>
                  Linked to existing outlet:{" "}
                  <strong>{outletLookup.linkedOutletName}</strong>
                </span>
              )}
              {!outletLookup.checking &&
                outletLookup.checked &&
                !outletLookup.matched &&
                form.contact_number.replace(/\D/g, "").length >= 10 && (
                  <span className="om-vo-lookup-unmatched">
                    No existing outlet registered with this mobile number yet.
                  </span>
                )}
            </div>

            <div className="om-vo-field">
              <label htmlFor="vo-email-id">
                Email ID <span className="om-vo-req">*</span>
              </label>
              <input
                id="vo-email-id"
                name="email_id"
                type="email"
                placeholder="vendor@example.com"
                value={form.email_id}
                onChange={handleFieldChange}
                required
              />
            </div>

            <div className="om-vo-field">
              <label htmlFor="vo-agreement-start">
                Agreement Start Date <span className="om-vo-req">*</span>
              </label>
              <input
                id="vo-agreement-start"
                name="agreement_start_date"
                type="date"
                value={form.agreement_start_date}
                onChange={handleFieldChange}
                required
              />
            </div>

            <div className="om-vo-field">
              <label htmlFor="vo-operational-start">
                Operational Start Date <span className="om-vo-req">*</span>
              </label>
              <input
                id="vo-operational-start"
                name="operational_start_date"
                type="date"
                value={form.operational_start_date}
                onChange={handleFieldChange}
                required
              />
            </div>

            <div className="om-vo-field">
              <label htmlFor="vo-renewal-date">
                Renewal Date <span className="om-vo-req">*</span>
              </label>
              <input
                id="vo-renewal-date"
                name="renewal_date"
                type="date"
                value={form.renewal_date}
                onChange={handleFieldChange}
                required
              />
            </div>
          </div>

          {/* Document Upload Section */}
          <div className="om-vo-docs-section">
            <div className="om-vo-docs-header">
              <div>
                <h3 className="om-vo-docs-title">Document Upload</h3>
                <p className="om-vo-docs-hint">
                  Enter a document name and upload its file. Add multiple rows
                  or remove any wrong upload before submitting. (PDF, Images,
                  Word, Excel, CSV, TXT — max 15 MB each)
                </p>
              </div>
              <button
                type="button"
                className="om-vo-add-doc-btn"
                onClick={handleAddDocRow}
              >
                + Add Additional Document
              </button>
            </div>

            {docRows.length === 0 ? (
              <div className="om-vo-docs-empty">
                No documents queued. Click{" "}
                <strong>+ Add Additional Document</strong> to attach documents.
              </div>
            ) : (
              <div className="om-vo-doc-rows">
                {docRows.map((row, index) => (
                  <div key={row.rowId} className="om-vo-doc-row">
                    <div className="om-vo-doc-index">#{index + 1}</div>
                    <div className="om-vo-doc-name-col">
                      <label htmlFor={`doc-name-${row.rowId}`}>
                        Document Name
                      </label>
                      <input
                        id={`doc-name-${row.rowId}`}
                        type="text"
                        placeholder="e.g. Signed Agreement, FSSAI License, PAN Card"
                        value={row.documentName}
                        onChange={(e) =>
                          handleDocNameChange(row.rowId, e.target.value)
                        }
                      />
                    </div>

                    <div className="om-vo-doc-file-col">
                      <label htmlFor={`doc-file-${row.rowId}`}>
                        Upload Document
                      </label>
                      <div className="om-vo-file-picker-row">
                        <input
                          key={`${row.rowId}-${row.fileKey}`}
                          id={`doc-file-${row.rowId}`}
                          type="file"
                          accept={ACCEPTED_FILE_TYPES}
                          onChange={(e) =>
                            handleDocFileChange(
                              row.rowId,
                              e.target.files?.[0] || null
                            )
                          }
                        />
                        {row.file && (
                          <div className="om-vo-file-chip">
                            <span className="om-vo-file-chip-name">
                              {row.file.name} ({formatFileSize(row.file.size)})
                            </span>
                            <button
                              type="button"
                              className="om-vo-clear-file-btn"
                              onClick={() =>
                                handleDocFileChange(row.rowId, null)
                              }
                              title="Clear selected file"
                            >
                              Clear File
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="om-vo-doc-remove-col">
                      <button
                        type="button"
                        className="om-vo-remove-row-btn"
                        onClick={() => handleRemoveDocRow(row.rowId)}
                        title="Remove this document row"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="om-vo-form-actions">
            <button
              type="button"
              className="om-vo-btn-secondary"
              onClick={() => {
                setForm(INITIAL_FORM);
                setDocRows([createEmptyDocRow()]);
                setAutoFilledOutlet("");
                setOutletLookup({
                  checking: false,
                  checked: false,
                  matched: false,
                  linkedOutletName: "",
                  outlets: [],
                });
                setError("");
              }}
              disabled={submitting}
            >
              Reset Form
            </button>
            <button
              type="submit"
              className="om-vo-btn-primary"
              disabled={submitting}
            >
              {submitting ? "Submitting Onboarding..." : "Save Vendor Onboarding"}
            </button>
          </div>
        </form>

        {/* Onboarded Vendors Directory */}
        <div className="om-vo-list-section">
          <div className="om-vo-list-header">
            <div>
              <h2 className="om-vo-list-title">
                Onboarded Vendors ({filteredRecords.length})
              </h2>
              <p className="om-vo-list-sub">
                View vendor contract dates, add additional documents, or remove
                incorrect uploads.
              </p>
            </div>
            <input
              type="text"
              className="om-vo-search-input"
              placeholder="Search vendor, outlet, email, contact, or document..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          {loading ? (
            <div className="om-vo-empty-box">Loading vendor onboarding records...</div>
          ) : filteredRecords.length === 0 ? (
            <div className="om-vo-empty-box">
              {records.length === 0
                ? "No vendors onboarded yet. Use the form above to onboard your first vendor."
                : "No vendor onboarding records match your search."}
            </div>
          ) : (
            <div className="om-vo-records-list">
              {filteredRecords.map((record) => {
                const badge = getRenewalBadge(record.renewal_date);
                const isAddingHere = addingDocsForId === record.id;
                return (
                  <div key={record.id} className="om-vo-record-card">
                    <div className="om-vo-record-top">
                      <div>
                        <div className="om-vo-record-title-row">
                          <h3 className="om-vo-record-outlet">
                            {record.outlet_name}
                          </h3>
                          {record.is_outlet_linked ? (
                            <span
                              className="om-vo-badge om-vo-badge-linked"
                              title={`Automatically linked via mobile to ${record.linked_outlet_name}`}
                            >
                              <span className="om-vo-green-tick-icon">✓</span> Outlet Linked
                              {record.linked_outlet_name &&
                              record.linked_outlet_name.trim().toLowerCase() !==
                                (record.outlet_name || "").trim().toLowerCase()
                                ? `: ${record.linked_outlet_name}`
                                : ""}
                            </span>
                          ) : (
                            <span className="om-vo-badge om-vo-badge-unlinked">
                              Not Linked to Outlet
                            </span>
                          )}
                          {record.is_outlet_linked && (
                            <span
                              className={`om-vo-badge ${
                                record.linked_outlet_is_paused
                                  ? "om-vo-badge-paused"
                                  : "om-vo-badge-active-outlet"
                              }`}
                            >
                              {record.linked_outlet_is_paused
                                ? "⏸ Outlet Deactivated (Paused)"
                                : "● Outlet Active"}
                            </span>
                          )}
                          {badge && (
                            <span className={`om-vo-badge ${badge.className}`}>
                              {badge.label}
                            </span>
                          )}
                        </div>
                        <div className="om-vo-record-vendor">
                          Vendor: <strong>{record.vendor_name}</strong>
                          {record.is_outlet_linked &&
                            record.linked_outlet_is_available !== null &&
                            record.linked_outlet_is_available !== undefined && (
                              <span className="om-vo-daily-status-note">
                                {" "}· Daily On/Off:{" "}
                                <strong>
                                  {record.linked_outlet_is_available
                                    ? "ON (Open)"
                                    : "OFF (Closed)"}
                                </strong>
                              </span>
                            )}
                        </div>
                      </div>

                      <div className="om-vo-record-actions">
                        <button
                          type="button"
                          className="om-vo-btn-activate"
                          disabled={
                            !record.is_outlet_linked ||
                            !record.linked_outlet_is_paused ||
                            togglingOutletId === record.id
                          }
                          title={
                            !record.is_outlet_linked
                              ? "Link this vendor to an existing outlet first"
                              : !record.linked_outlet_is_paused
                              ? "Outlet is already active"
                              : "Activate (unpause) linked outlet without changing its On/Off status"
                          }
                          onClick={() =>
                            handleToggleOutletActivation(record, "activate")
                          }
                        >
                          {togglingOutletId === record.id &&
                          record.linked_outlet_is_paused
                            ? "Activating..."
                            : "Activate"}
                        </button>
                        <button
                          type="button"
                          className="om-vo-btn-deactivate"
                          disabled={
                            !record.is_outlet_linked ||
                            Boolean(record.linked_outlet_is_paused) ||
                            togglingOutletId === record.id
                          }
                          title={
                            !record.is_outlet_linked
                              ? "Link this vendor to an existing outlet first"
                              : record.linked_outlet_is_paused
                              ? "Outlet is already deactivated (paused)"
                              : "Deactivate (temporarily pause) linked outlet"
                          }
                          onClick={() =>
                            handleToggleOutletActivation(record, "deactivate")
                          }
                        >
                          {togglingOutletId === record.id &&
                          !record.linked_outlet_is_paused
                            ? "Deactivating..."
                            : "Deactivate"}
                        </button>
                        <button
                          type="button"
                          className="om-vo-btn-outline"
                          onClick={() => openAddDocuments(record.id)}
                        >
                          {isAddingHere
                            ? "Close Document Upload"
                            : "+ Add Additional Documents"}
                        </button>
                        <button
                          type="button"
                          className="om-vo-btn-outline"
                          onClick={() => openEditModal(record)}
                        >
                          Edit Details
                        </button>
                        <button
                          type="button"
                          className="om-vo-btn-danger-outline"
                          disabled={deletingRecordId === record.id}
                          onClick={() => handleDeleteRecord(record)}
                        >
                          {deletingRecordId === record.id
                            ? "Deleting..."
                            : "Delete"}
                        </button>
                      </div>
                    </div>

                    <div className="om-vo-meta-grid">
                      <div className="om-vo-meta-item">
                        <span className="om-vo-meta-label">Contact Number</span>
                        <span className="om-vo-meta-val">
                          {record.contact_number}
                        </span>
                      </div>
                      <div className="om-vo-meta-item">
                        <span className="om-vo-meta-label">Email ID</span>
                        <span className="om-vo-meta-val">{record.email_id}</span>
                      </div>
                      <div className="om-vo-meta-item">
                        <span className="om-vo-meta-label">
                          Agreement Start Date
                        </span>
                        <span className="om-vo-meta-val">
                          {formatDate(record.agreement_start_date)}
                        </span>
                      </div>
                      <div className="om-vo-meta-item">
                        <span className="om-vo-meta-label">
                          Operational Start Date
                        </span>
                        <span className="om-vo-meta-val">
                          {formatDate(record.operational_start_date)}
                        </span>
                      </div>
                      <div className="om-vo-meta-item">
                        <span className="om-vo-meta-label">Renewal Date</span>
                        <span className="om-vo-meta-val">
                          {formatDate(record.renewal_date)}
                        </span>
                      </div>
                      <div className="om-vo-meta-item">
                        <span className="om-vo-meta-label">Outlet Link Status</span>
                        <span className="om-vo-meta-val">
                          {record.is_outlet_linked ? (
                            <span className="om-vo-lookup-matched">
                              <span className="om-vo-green-tick-icon">✓</span>{" "}
                              {record.linked_outlet_name}
                            </span>
                          ) : (
                            "Unlinked"
                          )}
                        </span>
                      </div>
                    </div>

                    {/* Saved Documents List */}
                    <div className="om-vo-saved-docs">
                      <div className="om-vo-saved-docs-title">
                        Uploaded Documents ({(record.documents || []).length})
                      </div>
                      {!record.documents || record.documents.length === 0 ? (
                        <div className="om-vo-no-docs">
                          No documents uploaded yet.
                        </div>
                      ) : (
                        <div className="om-vo-saved-docs-list">
                          {record.documents.map((doc) => (
                            <div key={doc.id} className="om-vo-saved-doc-item">
                              <div className="om-vo-saved-doc-info">
                                <span className="om-vo-saved-doc-name">
                                  📄 {doc.document_name}
                                </span>
                                <span className="om-vo-saved-doc-file">
                                  {doc.original_filename}
                                  {doc.file_size
                                    ? ` · ${formatFileSize(doc.file_size)}`
                                    : ""}
                                </span>
                              </div>
                              <div className="om-vo-saved-doc-btns">
                                <button
                                  type="button"
                                  className="om-vo-doc-view-link"
                                  disabled={viewingDocId === doc.id}
                                  onClick={() =>
                                    handleDownloadSavedDocument(record.id, doc, true)
                                  }
                                >
                                  {viewingDocId === doc.id ? "Opening..." : "View"}
                                </button>
                                <button
                                  type="button"
                                  className="om-vo-doc-download-btn"
                                  disabled={downloadingDocId === doc.id}
                                  onClick={() =>
                                    handleDownloadSavedDocument(record.id, doc, false)
                                  }
                                >
                                  {downloadingDocId === doc.id
                                    ? "Downloading..."
                                    : "⬇ Download"}
                                </button>
                                <button
                                  type="button"
                                  className="om-vo-remove-row-btn"
                                  disabled={busyDocId === doc.id}
                                  onClick={() =>
                                    handleRemoveSavedDocument(record.id, doc)
                                  }
                                >
                                  {busyDocId === doc.id
                                    ? "Removing..."
                                    : "Remove"}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Inline Additional Documents Uploader */}
                    {isAddingHere && (
                      <div className="om-vo-extra-docs-box">
                        <div className="om-vo-docs-header">
                          <h4 className="om-vo-extra-docs-title">
                            Add Additional Documents for {record.outlet_name}
                          </h4>
                          <button
                            type="button"
                            className="om-vo-add-doc-btn"
                            onClick={() =>
                              setExtraDocRows((prev) => [
                                ...prev,
                                createEmptyDocRow(),
                              ])
                            }
                          >
                            + Add Another Document
                          </button>
                        </div>

                        <div className="om-vo-doc-rows">
                          {extraDocRows.map((row, idx) => (
                            <div key={row.rowId} className="om-vo-doc-row">
                              <div className="om-vo-doc-index">#{idx + 1}</div>
                              <div className="om-vo-doc-name-col">
                                <label htmlFor={`extra-name-${row.rowId}`}>
                                  Document Name
                                </label>
                                <input
                                  id={`extra-name-${row.rowId}`}
                                  type="text"
                                  placeholder="Enter document name"
                                  value={row.documentName}
                                  onChange={(e) =>
                                    handleExtraDocNameChange(
                                      row.rowId,
                                      e.target.value
                                    )
                                  }
                                />
                              </div>

                              <div className="om-vo-doc-file-col">
                                <label htmlFor={`extra-file-${row.rowId}`}>
                                  Upload Document
                                </label>
                                <div className="om-vo-file-picker-row">
                                  <input
                                    key={`${row.rowId}-${row.fileKey}`}
                                    id={`extra-file-${row.rowId}`}
                                    type="file"
                                    accept={ACCEPTED_FILE_TYPES}
                                    onChange={(e) =>
                                      handleExtraDocFileChange(
                                        row.rowId,
                                        e.target.files?.[0] || null
                                      )
                                    }
                                  />
                                  {row.file && (
                                    <div className="om-vo-file-chip">
                                      <span className="om-vo-file-chip-name">
                                        {row.file.name} (
                                        {formatFileSize(row.file.size)})
                                      </span>
                                      <button
                                        type="button"
                                        className="om-vo-clear-file-btn"
                                        onClick={() =>
                                          handleExtraDocFileChange(
                                            row.rowId,
                                            null
                                          )
                                        }
                                      >
                                        Clear File
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className="om-vo-doc-remove-col">
                                <button
                                  type="button"
                                  className="om-vo-remove-row-btn"
                                  onClick={() =>
                                    setExtraDocRows((prev) =>
                                      prev.filter((r) => r.rowId !== row.rowId)
                                    )
                                  }
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="om-vo-extra-docs-actions">
                          <button
                            type="button"
                            className="om-vo-btn-secondary"
                            onClick={() => setAddingDocsForId(null)}
                            disabled={uploadingExtra}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="om-vo-btn-primary"
                            disabled={uploadingExtra}
                            onClick={() => handleUploadExtraDocs(record.id)}
                          >
                            {uploadingExtra
                              ? "Uploading..."
                              : "Upload Documents"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Edit Vendor Onboarding Modal */}
      {editingRecord && (
        <div
          className="om-vo-modal-overlay"
          onClick={() => setEditingRecord(null)}
        >
          <div
            className="om-vo-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="om-vo-modal-header">
              <h3>Edit Vendor Onboarding</h3>
              <button
                type="button"
                className="om-vo-modal-close"
                onClick={() => setEditingRecord(null)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveEdit}>
              <div className="om-vo-grid">
                <div className="om-vo-field">
                  <label>Vendor Name *</label>
                  <input
                    type="text"
                    value={editForm.vendor_name}
                    onChange={(e) =>
                      setEditForm((p) => ({ ...p, vendor_name: e.target.value }))
                    }
                    required
                  />
                </div>
                <div className="om-vo-field">
                  <label>
                    Outlet Name *
                    {editOutletLookup.matched && (
                      <span className="om-vo-green-tick-inline">
                        <span className="om-vo-green-tick-icon">✓</span> Outlet Matched
                      </span>
                    )}
                  </label>
                  <div className="om-vo-input-with-tick">
                    <input
                      type="text"
                      className={editOutletLookup.matched ? "om-vo-input-matched" : ""}
                      value={editForm.outlet_name}
                      onChange={(e) =>
                        setEditForm((p) => ({ ...p, outlet_name: e.target.value }))
                      }
                      required
                    />
                    {editOutletLookup.matched && (
                      <span className="om-vo-field-tick-badge">✓</span>
                    )}
                  </div>
                </div>
                <div className="om-vo-field">
                  <label>Contact Number *</label>
                  <div className="om-vo-input-with-tick">
                    <input
                      type="tel"
                      className={editOutletLookup.matched ? "om-vo-input-matched" : ""}
                      value={editForm.contact_number}
                      onChange={(e) =>
                        setEditForm((p) => ({
                          ...p,
                          contact_number: e.target.value,
                        }))
                      }
                      required
                    />
                    {editOutletLookup.matched && (
                      <span className="om-vo-field-tick-badge">✓</span>
                    )}
                  </div>
                  {editOutletLookup.matched && (
                    <span className="om-vo-lookup-matched">
                      <span className="om-vo-green-tick-icon">✓</span>
                      Linked to: <strong>{editOutletLookup.linkedOutletName}</strong>
                    </span>
                  )}
                </div>
                <div className="om-vo-field">
                  <label>Email ID *</label>
                  <input
                    type="email"
                    value={editForm.email_id}
                    onChange={(e) =>
                      setEditForm((p) => ({ ...p, email_id: e.target.value }))
                    }
                    required
                  />
                </div>
                <div className="om-vo-field">
                  <label>Agreement Start Date *</label>
                  <input
                    type="date"
                    value={editForm.agreement_start_date}
                    onChange={(e) =>
                      setEditForm((p) => ({
                        ...p,
                        agreement_start_date: e.target.value,
                      }))
                    }
                    required
                  />
                </div>
                <div className="om-vo-field">
                  <label>Operational Start Date *</label>
                  <input
                    type="date"
                    value={editForm.operational_start_date}
                    onChange={(e) =>
                      setEditForm((p) => ({
                        ...p,
                        operational_start_date: e.target.value,
                      }))
                    }
                    required
                  />
                </div>
                <div className="om-vo-field">
                  <label>Renewal Date *</label>
                  <input
                    type="date"
                    value={editForm.renewal_date}
                    onChange={(e) =>
                      setEditForm((p) => ({
                        ...p,
                        renewal_date: e.target.value,
                      }))
                    }
                    required
                  />
                </div>
              </div>

              <div className="om-vo-form-actions">
                <button
                  type="button"
                  className="om-vo-btn-secondary"
                  onClick={() => setEditingRecord(null)}
                  disabled={savingEdit}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="om-vo-btn-primary"
                  disabled={savingEdit}
                >
                  {savingEdit ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
