import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import jsPDF from "jspdf";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../AuthContex/ContextAPI";
import "./OutletsFeedbackReport.css";

const API_BASE_URL =
  process.env.REACT_APP_API_URL ||
  (typeof window !== "undefined" && window.location.hostname === "localhost"
    ? "http://localhost:8000"
    : "https://admin-aged-field-2794.fly.dev");

function buildFeedbackPdf(rows, reportLabel) {
  const doc = new jsPDF("p", "pt", "a4");
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 36;
  const contentWidth = pageWidth - margin * 2; // 523pt on A4

  const colToken = { x: margin + 6, w: 68 };
  const colUser = { x: margin + 78, w: 105 };
  const colItem = { x: margin + 188, w: 155 };
  const colFeedback = { x: margin + 348, w: 170 };

  const grouped = {};
  rows.forEach((row) => {
    const key = row.outlet_name || reportLabel || "Outlet";
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(row);
  });

  const stallNames = Object.keys(grouped).sort((a, b) => a.localeCompare(b));
  const groupsToRender =
    stallNames.length > 0 ? stallNames : [reportLabel || "Feedback Report"];

  const drawTableHeader = (yPos) => {
    doc.setFillColor(248, 77, 37);
    doc.rect(margin, yPos - 12, contentWidth, 22, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.text("Token No.", colToken.x, yPos + 3);
    doc.text("User Name", colUser.x, yPos + 3);
    doc.text("Items", colItem.x, yPos + 3);
    doc.text("Feedback", colFeedback.x, yPos + 3);
    return yPos + 22;
  };

  groupsToRender.forEach((stallName, groupIdx) => {
    if (groupIdx > 0) doc.addPage();
    const stallRows = grouped[stallName] || [];

    let y = margin + 14;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.setTextColor(248, 77, 37);
    doc.text("FLIPLYN - OUTLETS FEEDBACK REPORT", margin, y);
    y += 18;

    doc.setFillColor(255, 247, 237);
    doc.rect(margin, y - 10, contentWidth, 24, "F");
    doc.setFontSize(11);
    doc.setTextColor(154, 52, 18);
    doc.text(`STALL: ${stallName} (${stallRows.length})`, margin + 8, y + 6);
    y += 28;

    y = drawTableHeader(y);

    if (stallRows.length === 0) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text("No feedback records found for the selected filter.", margin + 6, y + 4);
      return;
    }

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);

    stallRows.forEach((row, idx) => {
      const tokenLines = doc.splitTextToSize(String(row.token_number || "N/A"), colToken.w);
      const userLines = doc.splitTextToSize(String(row.user_name || "Guest"), colUser.w);
      const feedbackLines = doc.splitTextToSize(String(row.feedback || ""), colFeedback.w);
      const itemLines = doc.splitTextToSize(String(row.item || "N/A"), colItem.w);

      const lineCount = Math.max(
        tokenLines.length,
        userLines.length,
        feedbackLines.length,
        itemLines.length,
        1
      );
      const rowHeight = lineCount * 12 + 10;

      if (y + rowHeight > pageHeight - margin) {
        doc.addPage();
        y = margin + 16;
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.setTextColor(154, 52, 18);
        doc.text(`STALL: ${stallName} (Contd.)`, margin, y);
        y += 18;
        y = drawTableHeader(y);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
      }

      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y - 10, contentWidth, rowHeight, "F");
      }

      doc.setTextColor(15, 23, 42);
      doc.text(tokenLines, colToken.x, y + 2);
      doc.text(userLines, colUser.x, y + 2);
      doc.text(itemLines, colItem.x, y + 2);
      doc.text(feedbackLines, colFeedback.x, y + 2);

      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y - 10 + rowHeight, margin + contentWidth, y - 10 + rowHeight);

      y += rowHeight;
    });
  });

  return doc;
}

export default function OutletsFeedbackReport() {
  const navigate = useNavigate();
  const { token } = useAuth();

  const [outlets, setOutlets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [downloadingKey, setDownloadingKey] = useState(null);
  const [statusMsg, setStatusMsg] = useState("");

  const fetchOutlets = useCallback(async () => {
    if (!token) return;
    if (startDate && endDate && startDate > endDate) {
      setError("Start date cannot be after end date.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const params = {};
      if (startDate) params.start_date = startDate;
      if (endDate) params.end_date = endDate;

      const res = await axios.get(`${API_BASE_URL}/feedback/om/outlets`, {
        params,
        headers: { Authorization: `Bearer ${token}` },
      });
      setOutlets(res.data?.outlets || []);
    } catch (err) {
      console.error("Failed to load outlets feedback list:", err);
      setError(
        err.response?.data?.detail || "Failed to load outlets. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [token, startDate, endDate]);

  useEffect(() => {
    fetchOutlets();
  }, [fetchOutlets]);

  const filteredOutlets = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return outlets;
    return outlets.filter((o) =>
      (o.outlet_name || "").toLowerCase().includes(q)
    );
  }, [outlets, search]);

  const totalFeedbacks = useMemo(
    () => outlets.reduce((sum, o) => sum + (o.feedback_count || 0), 0),
    [outlets]
  );

  const buildFilterParams = (stallId, outletName) => {
    const params = {};
    if (stallId) {
      params.stall_id = stallId;
    } else if (outletName) {
      params.outlet_name = outletName;
    }
    if (startDate) params.start_date = startDate;
    if (endDate) params.end_date = endDate;
    return params;
  };

  const getSafeLabel = (outletName) =>
    (outletName || "all_stalls")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "") || "outlets";

  const handleDownloadExcel = async ({ stallId = null, outletName = null, key }) => {
    if (!token) return;
    if (startDate && endDate && startDate > endDate) {
      setError("Start date cannot be after end date.");
      return;
    }

    setDownloadingKey(key);
    setError("");
    setStatusMsg("");
    try {
      const params = buildFilterParams(stallId, outletName);
      const res = await axios.get(`${API_BASE_URL}/feedback/om/report/download`, {
        params,
        headers: { Authorization: `Bearer ${token}` },
        responseType: "blob",
      });

      const disposition = res.headers?.["content-disposition"] || "";
      const match = disposition.match(/filename="?([^"]+)"?/i);
      const filename =
        (match && match[1]) ||
        `outlets_feedback_report_${getSafeLabel(outletName)}.xlsx`;

      const blobUrl = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = blobUrl;
      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);

      setStatusMsg(`Downloaded ${filename}`);
    } catch (err) {
      console.error("Failed to download Excel feedback report:", err);
      setError("Failed to download Excel report. Please try again.");
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleDownloadPdf = async ({ stallId = null, outletName = null, key }) => {
    if (!token) return;
    if (startDate && endDate && startDate > endDate) {
      setError("Start date cannot be after end date.");
      return;
    }

    setDownloadingKey(key);
    setError("");
    setStatusMsg("");
    try {
      const params = buildFilterParams(stallId, outletName);
      const res = await axios.get(`${API_BASE_URL}/feedback/om/report`, {
        params,
        headers: { Authorization: `Bearer ${token}` },
      });

      const rows = res.data?.rows || [];
      const reportTitle = res.data?.outlet_name || outletName || "All Stalls";
      const doc = buildFeedbackPdf(rows, reportTitle);
      const filename = `outlets_feedback_report_${getSafeLabel(outletName)}.pdf`;
      doc.save(filename);

      setStatusMsg(`Downloaded ${filename}`);
    } catch (err) {
      console.error("Failed to download PDF feedback report:", err);
      setError("Failed to download PDF report. Please try again.");
    } finally {
      setDownloadingKey(null);
    }
  };

  return (
    <div className="om-ofr-wrapper">
      <header className="om-ofr-hero">
        <div className="om-ofr-hero-inner">
          <div>
            <button
              type="button"
              className="om-ofr-back-btn"
              onClick={() => navigate("/manager-stalls")}
            >
              ← Back to Dashboard
            </button>
            <h1 className="om-ofr-heading">Outlets Feedback Report</h1>
          </div>
          <div className="om-ofr-hero-actions">
            <button
              type="button"
              className="om-ofr-refresh-btn"
              onClick={fetchOutlets}
              disabled={loading}
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </div>
      </header>

      <main className="om-ofr-body">
        <section className="om-ofr-summary-row">
          <div className="om-ofr-stat-card">
            <span className="om-ofr-stat-label">Total Outlets</span>
            <span className="om-ofr-stat-value">{outlets.length}</span>
          </div>
          <div className="om-ofr-stat-card highlight">
            <span className="om-ofr-stat-label">Stored Feedbacks</span>
            <span className="om-ofr-stat-value">{totalFeedbacks}</span>
          </div>
          <div className="om-ofr-download-all-card">
            <div className="om-ofr-download-all-text">
              <strong>Download All Stalls</strong>
              <span>Exports stall-wise report with Token No., User Name, Items &amp; Feedback</span>
            </div>
            <div className="om-ofr-btn-group">
              <button
                type="button"
                className="om-ofr-btn primary"
                disabled={downloadingKey !== null || outlets.length === 0}
                onClick={() =>
                  handleDownloadPdf({
                    stallId: "all",
                    outletName: "all_stalls",
                    key: "all-pdf",
                  })
                }
              >
                {downloadingKey === "all-pdf" ? "Generating..." : "Download PDF"}
              </button>
              <button
                type="button"
                className="om-ofr-btn secondary"
                disabled={downloadingKey !== null || outlets.length === 0}
                onClick={() =>
                  handleDownloadExcel({
                    stallId: "all",
                    outletName: "all_stalls",
                    key: "all-xlsx",
                  })
                }
              >
                {downloadingKey === "all-xlsx" ? "Downloading..." : "Download Excel"}
              </button>
            </div>
          </div>
        </section>

        <section className="om-ofr-filters">
          <input
            type="text"
            className="om-ofr-search"
            placeholder="Search outlet / stall name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="om-ofr-date-filters">
            <label className="om-ofr-date-field">
              <span>From</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </label>
            <label className="om-ofr-date-field">
              <span>To</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </label>
            {(startDate || endDate) && (
              <button
                type="button"
                className="om-ofr-clear-btn"
                onClick={() => {
                  setStartDate("");
                  setEndDate("");
                }}
              >
                Clear Dates
              </button>
            )}
          </div>
        </section>

        {error && <div className="om-ofr-alert error">{error}</div>}
        {statusMsg && <div className="om-ofr-alert success">{statusMsg}</div>}

        {loading ? (
          <div className="om-ofr-empty">Loading outlets...</div>
        ) : filteredOutlets.length === 0 ? (
          <div className="om-ofr-empty">
            No outlets found matching your filter.
          </div>
        ) : (
          <div className="om-ofr-grid">
            {filteredOutlets.map((outlet) => {
              const idKey = outlet.stall_id || outlet.outlet_name;
              const pdfKey = `${idKey}-pdf`;
              const xlsxKey = `${idKey}-xlsx`;
              return (
                <div className="om-ofr-card" key={idKey}>
                  <div className="om-ofr-card-head">
                    <div>
                      <h3 className="om-ofr-stall-name">{outlet.outlet_name}</h3>
                      {outlet.floor && (
                        <span className="om-ofr-floor-tag">Floor {outlet.floor}</span>
                      )}
                    </div>
                    <span
                      className={`om-ofr-count-badge ${
                        outlet.feedback_count > 0 ? "has-data" : ""
                      }`}
                    >
                      {outlet.feedback_count}{" "}
                      {outlet.feedback_count === 1 ? "Feedback" : "Feedbacks"}
                    </span>
                  </div>

                  <div className="om-ofr-card-actions">
                    <button
                      type="button"
                      className="om-ofr-btn primary"
                      disabled={downloadingKey !== null}
                      onClick={() =>
                        handleDownloadPdf({
                          stallId: outlet.stall_id,
                          outletName: outlet.outlet_name,
                          key: pdfKey,
                        })
                      }
                    >
                      {downloadingKey === pdfKey ? "Generating..." : "Download PDF"}
                    </button>
                    <button
                      type="button"
                      className="om-ofr-btn secondary"
                      disabled={downloadingKey !== null}
                      onClick={() =>
                        handleDownloadExcel({
                          stallId: outlet.stall_id,
                          outletName: outlet.outlet_name,
                          key: xlsxKey,
                        })
                      }
                    >
                      {downloadingKey === xlsxKey ? "..." : "Excel"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
