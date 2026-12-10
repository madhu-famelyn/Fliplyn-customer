import React, { useEffect, useState } from "react";
import * as XLSX from "xlsx";
import { useHrAuth } from "../../AuthContex/HrContext";
import "./OrderPage.css";

// Share of the order paid from group-funded (postpaid) wallet money
const getPostpaidFraction = (order) =>
  typeof order.postpaid_fraction === "number"
    ? order.postpaid_fraction
    : order.paid_with_wallet
    ? 1
    : 0;

const getPaymentType = (order) => {
  const fraction = getPostpaidFraction(order);
  if (fraction >= 1) return "Postpaid";
  if (fraction <= 0) return "Prepaid";
  return "Mixed";
};

// Splits an order's total paid into its postpaid (group money) and prepaid (self-loaded/gateway) parts
const getPaymentSplit = (order, totalPaid) => {
  const postpaid = Math.round(totalPaid * getPostpaidFraction(order) * 100) / 100;
  return { postpaid, prepaid: Math.round((totalPaid - postpaid) * 100) / 100 };
};

const getOrderItems = (order) =>
  order.order_details && order.order_details.length > 0
    ? order.order_details
    : [
        {
          item_id: order.id,
          name: "-",
          quantity: 0,
          price: 0,
          total: order.total_amount || 0,
          stall_name: order.stall_name,
        },
      ];

// Use backend total_gst when present; otherwise derive from (Gross Total - Net Amount)
const getOrderGst = (order) => {
  if (typeof order.total_gst === "number" && order.total_gst > 0) {
    return order.total_gst;
  }
  const derived = getOrderItems(order).reduce((sum, item) => {
    if (typeof item.gst_amount === "number") return sum + item.gst_amount;
    if (typeof item.gst === "number" && item.gst > 0) return sum + item.gst;
    return (
      sum +
      Math.max(0, (item.total || 0) - (item.quantity || 0) * (item.price || 0))
    );
  }, 0);
  return typeof order.total_gst === "number" && derived === 0
    ? order.total_gst
    : derived;
};

const formatISTDate = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const OrdersModal = ({ groupId, onClose }) => {
  const { token } = useHrAuth();

  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState("");
  const [orders, setOrders] = useState([]);
  const [filteredOrders, setFilteredOrders] = useState([]);

  // 🔹 Date filter
  const [dateFilter, setDateFilter] = useState("day");
  const [customRange, setCustomRange] = useState({ start: "", end: "" });

  // 🔹 Payment filter
  const [paymentFilter, setPaymentFilter] = useState("all"); // all | prepaid | postpaid

  const [submitted, setSubmitted] = useState(false);

  // ✅ Fetch orders
  const fetchOrders = async () => {
    if (!groupId) return;

    if (dateFilter === "custom" && (!customRange.start || !customRange.end)) {
      alert("Please select both start and end dates.");
      return;
    }

    setLoading(true);
    setFetchError("");
    try {
      let start, end;
      const now = new Date();
      const istNow = new Date(
        now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" })
      );

      if (dateFilter === "day") {
        start = formatISTDate(istNow);
        end = start;
      } else if (dateFilter === "week") {
        const weekStart = new Date(istNow);
        weekStart.setDate(istNow.getDate() - istNow.getDay());
        start = formatISTDate(weekStart);
        end = formatISTDate(istNow);
      } else if (dateFilter === "month") {
        const monthStart = new Date(istNow.getFullYear(), istNow.getMonth(), 1);
        start = formatISTDate(monthStart);
        end = formatISTDate(istNow);
      } else if (dateFilter === "custom") {
        start = customRange.start;
        end = customRange.end;
      } else {
        // Default: 30 days
        const thirtyDaysAgo = new Date(istNow);
        thirtyDaysAgo.setDate(istNow.getDate() - 30);
        start = formatISTDate(thirtyDaysAgo);
        end = formatISTDate(istNow);
      }

      const url = `https://admin-aged-field-2794.fly.dev/wallet-group/${groupId}/orders/?start_date=${start}&end_date=${end}`;

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        throw new Error(`Failed to load orders (HTTP ${res.status})`);
      }

      const data = await res.json();
      setOrders(data || []);
      setFilteredOrders(data || []);
    } catch (err) {
      console.error("❌ Error fetching orders:", err);
      setOrders([]);
      setFilteredOrders([]);
      setFetchError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // ✅ Apply date + payment filters
  useEffect(() => {
    if (!submitted) return;

    let filtered = [...orders];

    // 🔹 Payment filter
    if (paymentFilter === "postpaid") {
      filtered = filtered.filter((o) => getPostpaidFraction(o) > 0);
    }

    if (paymentFilter === "prepaid") {
      filtered = filtered.filter((o) => getPostpaidFraction(o) < 1);
    }

    setFilteredOrders(filtered);
  }, [submitted, orders, paymentFilter]);

  const shareForFilter = (order) => {
    const fraction = getPostpaidFraction(order);
    if (paymentFilter === "postpaid") return fraction;
    if (paymentFilter === "prepaid") return 1 - fraction;
    return 1;
  };

  // ✅ Amount calculation (matches OM Outlet Sales Report: item totals + round_off, no per-order Math.round)
  const getFullOrderTotal = (order) =>
    (order.order_details?.reduce((sum, i) => sum + (i.total || 0), 0) || 0) +
    (order.round_off || 0);

  const calculateAmounts = (order) => {
    const fullTotal = getFullOrderTotal(order);
    const grandTotal = fullTotal * shareForFilter(order);
    return { grandTotal };
  };

  const totalPaid = filteredOrders.reduce(
    (sum, o) => sum + calculateAmounts(o).grandTotal,
    0
  );

  const tableTotals = filteredOrders.reduce(
    (acc, order) => {
      const share = shareForFilter(order);
      const fullTotal = getFullOrderTotal(order);
      const split = getPaymentSplit(order, fullTotal);
      getOrderItems(order).forEach((item) => {
        acc.netAmount += (item.quantity || 0) * (item.price || 0) * share;
        acc.grossTotal += (item.total || 0) * share;
      });
      acc.gst += getOrderGst(order) * share;
      acc.roundOff += (order.round_off || 0) * share;
      acc.totalPaid += fullTotal;
      acc.prepaid += split.prepaid;
      acc.postpaid += split.postpaid;
      return acc;
    },
    {
      netAmount: 0,
      grossTotal: 0,
      gst: 0,
      roundOff: 0,
      totalPaid: 0,
      prepaid: 0,
      postpaid: 0,
    }
  );

  // ✅ Export to Excel - Itemized breakdown matching table & OM Outlet Sales Report
  const exportToExcel = () => {
    const rows = filteredOrders.flatMap((o) => {
      const fullTotal = getFullOrderTotal(o);
      const split = getPaymentSplit(o, fullTotal);
      const share = shareForFilter(o);
      const paymentType = getPaymentType(o);
      const formattedDate = new Date(o.created_datetime).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
      });

      return getOrderItems(o).map((item, index) => {
        const netAmount = (item.quantity || 0) * (item.price || 0) * share;
        const grossTotal = (item.total || 0) * share;
        const gst = getOrderGst(o) * share;
        const roundOff = (o.round_off || 0) * share;

        return {
          Stall: item.stall_name || o.stall_name || "N/A",
          Token: o.token_number || "N/A",
          "User Email ID": o.user_email || "",
          "Payment Type": paymentType,
          Date: formattedDate,
          Item: item.name,
          Qty: item.quantity,
          Price: item.price,
          "Net Amount": netAmount.toFixed(2),
          "Gross Total": grossTotal.toFixed(2),
          GST: index === 0 ? gst.toFixed(2) : "",
          "Round Off": index === 0 ? roundOff.toFixed(2) : "",
          "Total Paid": index === 0 ? fullTotal.toFixed(2) : "",
          "Prepaid Amount": index === 0 ? split.prepaid.toFixed(2) : "",
          "Postpaid Amount": index === 0 ? split.postpaid.toFixed(2) : "",
        };
      });
    });

    rows.push({
      Stall: "",
      Token: "",
      "User Email ID": "",
      "Payment Type": "",
      Date: "",
      Item: "GRAND TOTAL",
      Qty: "",
      Price: "",
      "Net Amount": tableTotals.netAmount.toFixed(2),
      "Gross Total": tableTotals.grossTotal.toFixed(2),
      GST: tableTotals.gst.toFixed(2),
      "Round Off": tableTotals.roundOff.toFixed(2),
      "Total Paid": tableTotals.totalPaid.toFixed(2),
      "Prepaid Amount": tableTotals.prepaid.toFixed(2),
      "Postpaid Amount": tableTotals.postpaid.toFixed(2),
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Orders");
    XLSX.writeFile(wb, "wallet_group_orders.xlsx");
  };

  const handleSubmit = async () => {
    setSubmitted(true);
    await fetchOrders();
  };

  return (
    <div className="orders-modal-overlay">
      <div className="orders-modal">
        <button className="close-btn" onClick={onClose}>
          ✖
        </button>

        <h2>Wallet Group Order History</h2>

        {/* ✅ Filters */}
        <div className="filter-section">
          <label>
            Date Filter:
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
            >
              {/* <option value="">All</option> */}
              <option value="day">Today</option>
              <option value="week">This Week</option>
              <option value="month">This Month</option>
              <option value="custom">Custom Range</option>
            </select>
          </label>

          {dateFilter === "custom" && (
            <>
              <label>
                Start Date:
                <input
                  type="date"
                  value={customRange.start}
                  onChange={(e) =>
                    setCustomRange({ ...customRange, start: e.target.value })
                  }
                />
              </label>
              <label>
                End Date:
                <input
                  type="date"
                  value={customRange.end}
                  onChange={(e) =>
                    setCustomRange({ ...customRange, end: e.target.value })
                  }
                />
              </label>
            </>
          )}

          <label>
            Payment Type:
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
            >
              <option value="all">All</option>
              <option value="prepaid">Prepaid</option>
              <option value="postpaid">Postpaid</option>
            </select>
          </label>

          <button className="submit-btn" onClick={handleSubmit}>
            Submit
          </button>
        </div>

        {loading && <p>Loading orders...</p>}
        {!loading && submitted && fetchError && (
          <p style={{ color: "red" }}>Could not load orders: {fetchError}</p>
        )}
        {!loading && submitted && !fetchError && filteredOrders.length === 0 && (
          <p>No orders found.</p>
        )}

        {!loading && submitted && filteredOrders.length > 0 && (
          <>
            <div className="orders-table-wrapper">
              <table className="orders-table">
                <thead>
                  <tr>
                    <th>Stall</th>
                    <th>Token</th>
                    <th>User Email ID</th>
                    <th>Payment</th>
                    <th>Date</th>
                    <th>Item</th>
                    <th>Qty</th>
                    <th>Price</th>
                    <th>Net Amount</th>
                    <th>Gross Total</th>
                    <th>GST</th>
                    <th>Round Off</th>
                    <th>Total Paid</th>
                    <th>Prepaid Amount</th>
                    <th>Postpaid Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.flatMap((order) => {
                    const fullTotalPaid = getFullOrderTotal(order);
                    const split = getPaymentSplit(order, fullTotalPaid);
                    const share = shareForFilter(order);
                    const paymentType = getPaymentType(order);
                    const formattedDate = new Date(
                      order.created_datetime
                    ).toLocaleString("en-IN", {
                      timeZone: "Asia/Kolkata",
                    });

                    return getOrderItems(order).map((item, index) => (
                      <tr key={`${order.id}-${item.item_id || index}`}>
                        <td>{item.stall_name || order.stall_name || "N/A"}</td>
                        <td>{order.token_number}</td>
                        <td>{order.user_email}</td>
                        <td>
                          <span
                            className={`hr-payment-badge ${paymentType.toLowerCase()}`}
                          >
                            {paymentType}
                          </span>
                        </td>
                        <td>{formattedDate}</td>
                        <td>{item.name}</td>
                        <td className="hr-qty-cell">{item.quantity}</td>
                        <td>₹{item.price}</td>
                        <td>
                          ₹{((item.quantity || 0) * (item.price || 0) * share).toFixed(2)}
                        </td>
                        <td>₹{((item.total || 0) * share).toFixed(2)}</td>
                        <td>
                          {index === 0
                            ? `₹${(getOrderGst(order) * share).toFixed(2)}`
                            : ""}
                        </td>
                        <td>
                          {index === 0
                            ? `₹${((order.round_off || 0) * share).toFixed(2)}`
                            : ""}
                        </td>
                        <td className="hr-total-paid-cell">
                          {index === 0 ? `₹${fullTotalPaid.toFixed(2)}` : ""}
                        </td>
                        <td>
                          {index === 0 ? `₹${split.prepaid.toFixed(2)}` : ""}
                        </td>
                        <td>
                          {index === 0 ? `₹${split.postpaid.toFixed(2)}` : ""}
                        </td>
                      </tr>
                    ));
                  })}
                </tbody>
                <tfoot>
                  <tr className="orders-table-total-row">
                    <td colSpan={8}>Total</td>
                    <td>₹{tableTotals.netAmount.toFixed(2)}</td>
                    <td>₹{tableTotals.grossTotal.toFixed(2)}</td>
                    <td>₹{tableTotals.gst.toFixed(2)}</td>
                    <td>₹{tableTotals.roundOff.toFixed(2)}</td>
                    <td className="hr-total-paid-cell">
                      ₹{tableTotals.totalPaid.toFixed(2)}
                    </td>
                    <td>₹{tableTotals.prepaid.toFixed(2)}</td>
                    <td>₹{tableTotals.postpaid.toFixed(2)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="total-section">
              <h3>Total Paid: ₹{totalPaid.toFixed(2)}</h3>
              <button className="export-btn" onClick={exportToExcel}>
                Export to Excel
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default OrdersModal;





















// import React, { useState } from "react";
// import * as XLSX from "xlsx";
// import { useHrAuth } from "../../AuthContex/HrContext";
// import "./OrderPage.css";

// const API_BASE = "https://admin-aged-field-2794.fly.dev"; // ⚠️ Match your backend

// const OrdersModal = ({ groupId, onClose }) => {
//   const { token } = useHrAuth();

//   const [period, setPeriod] = useState("today");
//   const [salesData, setSalesData] = useState([]);
//   const [grandTotal, setGrandTotal] = useState(null);
//   const [loading, setLoading] = useState(false);
//   const [submitted, setSubmitted] = useState(false);

//   /* ================= DATE RANGE ================= */

//   const getDateRange = () => {
//     const today = new Date();
//     let startDate;
//     const endDate = today.toISOString().split("T")[0];

//     if (period === "today") {
//       startDate = endDate;
//     }

//     if (period === "week") {
//       const firstDay = new Date(today);
//       firstDay.setDate(today.getDate() - today.getDay());
//       startDate = firstDay.toISOString().split("T")[0];
//     }

//     if (period === "month") {
//       const firstDay = new Date(
//         today.getFullYear(),
//         today.getMonth(),
//         1
//       );
//       startDate = firstDay.toISOString().split("T")[0];
//     }

//     return { startDate, endDate };
//   };

//   /* ================= FETCH ================= */

//   const fetchSalesSummary = async () => {
//     if (!groupId) return;

//     setLoading(true);

//     try {
//       const { startDate, endDate } = getDateRange();

//       const url = `${API_BASE}/wallet-group/${groupId}/sales-summary/?start_date=${startDate}&end_date=${endDate}`;

//       const res = await fetch(url, {
//         headers: { Authorization: `Bearer ${token}` },
//       });

//       const data = await res.json();

//       if (!Array.isArray(data)) {
//         setSalesData([]);
//         setGrandTotal(null);
//         return;
//       }

//       // Separate total row from outlet rows
//       const outletRows = data.filter(
//         (row) => row.outlet !== "Total"
//       );

//       const totalRow = data.find(
//         (row) => row.outlet === "Total"
//       );

//       setSalesData(outletRows);
//       setGrandTotal(totalRow || null);

//     } catch (err) {
//       console.error("Sales summary error:", err);
//       setSalesData([]);
//       setGrandTotal(null);
//     } finally {
//       setLoading(false);
//     }
//   };

//   const handleSubmit = async () => {
//     setSubmitted(true);
//     await fetchSalesSummary();
//   };

//   /* ================= EXPORT ================= */

//   const exportToExcel = () => {
//     if (!salesData.length) return;

//     const rows = salesData.map((o) => ({
//       Outlet: o.outlet,
//       "Postpaid Net (₹)": Number(o.postpaid_net || 0).toFixed(2),
//       "Postpaid Gross (₹)": Number(o.postpaid_gross || 0).toFixed(2),
//     }));

//     if (grandTotal) {
//       rows.push({
//         Outlet: "Total",
//         "Postpaid Net (₹)": Number(grandTotal.postpaid_net).toFixed(2),
//         "Postpaid Gross (₹)": Number(grandTotal.postpaid_gross).toFixed(2),
//       });
//     }

//     const ws = XLSX.utils.json_to_sheet(rows);
//     const wb = XLSX.utils.book_new();
//     XLSX.utils.book_append_sheet(wb, ws, "Sales Summary");
//     XLSX.writeFile(wb, "wallet_group_sales_summary.xlsx");
//   };

//   /* ================= UI ================= */

//   return (
//     <div className="orders-modal-overlay">
//       <div className="orders-modal">
//         <button className="close-btn" onClick={onClose}>
//           ✖
//         </button>

//         <h2>Wallet Group Sales Summary</h2>

//         <div className="filter-section">
//           <div>
//             <label>Select Period</label>
//             <select
//               value={period}
//               onChange={(e) => setPeriod(e.target.value)}
//             >
//               <option value="today">Today</option>
//               <option value="week">This Week</option>
//               <option value="month">This Month</option>
//             </select>
//           </div>

//           <button className="submit-btn" onClick={handleSubmit}>
//             Load Report
//           </button>
//         </div>

//         {loading && <p>Loading sales summary...</p>}

//         {!loading && submitted && salesData.length > 0 && (
//           <>
//             <table className="orders-table">
//               <thead>
//                 <tr>
//                   <th>Outlet</th>
//                   <th>Postpaid Gross (₹)</th>
//                 </tr>
//               </thead>
//               <tbody>
//                 {salesData.map((row, index) => (
//                   <tr key={index}>
//                     <td>{row.outlet}</td>
//                     <td>₹{Number(row.postpaid_gross).toFixed(2)}</td>
//                   </tr>
//                 ))}

//                 {grandTotal && (
//                   <tr className="total-row">
//                     <td><strong>Total</strong></td>
//                     <td><strong>₹{Number(grandTotal.postpaid_gross).toFixed(2)}</strong></td>
//                   </tr>
//                 )}
//               </tbody>
//             </table>

//             <div className="total-section">
//               <button onClick={exportToExcel}>
//                 Export to Excel
//               </button>
//             </div>
//           </>
//         )}

//         {!loading && submitted && salesData.length === 0 && (
//           <p>No sales data found for this period.</p>
//         )}
//       </div>
//     </div>
//   );
// };

// export default OrdersModal;