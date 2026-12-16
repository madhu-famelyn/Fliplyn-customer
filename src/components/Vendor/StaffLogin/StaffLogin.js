import React, { useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { FaEye, FaEyeSlash } from "react-icons/fa";
import { useVendorAuth } from "../../AuthContex/VendorContext";
import "../Login/Login.css";

import logo from "../../../Assets/VendorAssets/Logo.png";
import vendorImage from "../../../Assets/VendorAssets/Vendor Login Image.png";

const API_BASE_URL =
  process.env.REACT_APP_API_URL || "https://admin-aged-field-2794.fly.dev";

export default function StaffLogin() {
  const [mobileNumber, setMobileNumber] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();
  const { loginUser } = useVendorAuth();

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");

    const trimmedMobile = mobileNumber.trim();
    const trimmedPassword = password.trim();

    if (!trimmedMobile || !trimmedPassword) {
      setError("Please enter both mobile number and password.");
      return;
    }

    setLoading(true);
    try {
      const res = await axios.post(`${API_BASE_URL}/vendors/staff/login`, {
        phone_number: trimmedMobile,
        password: trimmedPassword,
      });

      const data = res.data;
      loginUser(
        data.access_token,
        data.vendor_id,
        "staff",
        data.staff_phone,
        data.stall_ids || [],
        data.staff_name || "Staff"
      );

      navigate("/vendor-stall");
    } catch (err) {
      let message = "Login failed. Please try again.";
      const detail = err.response?.data?.detail;
      if (detail) {
        if (Array.isArray(detail)) {
          message = detail.map((d) => d.msg).join(", ");
        } else if (typeof detail === "string") {
          message = detail;
        }
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="vendor-login-wrapper">
      {/* LEFT */}
      <div className="vendor-login-left">
        <img src={logo} alt="Fliplyn Logo" className="vendor-logo" />

        <img
          src={vendorImage}
          alt="Staff Login"
          className="vendor-illustration"
        />

        <h1>Smart. Fast. Empowered.</h1>
        <p>Manage your assigned Fliplyn outlets and menu items.</p>

        <footer>©2025 Fliplyn Staff Portal · Secure Access</footer>
      </div>

      {/* RIGHT */}
      <div className="vendor-login-right">
        <form className="vendor-login-card" onSubmit={handleLogin}>
          <h2>Staff Sign In</h2>
          <p className="desc">Sign in with your mobile number and password.</p>

          {error && <div className="vendor-error">{error}</div>}

          <div className="field">
            <label htmlFor="staff-mobile">Mobile Number</label>
            <input
              id="staff-mobile"
              type="tel"
              placeholder="+91 9392977592"
              value={mobileNumber}
              onChange={(e) => setMobileNumber(e.target.value)}
              disabled={loading}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="staff-password">Password</label>
            <div className="password-box">
              <input
                id="staff-password"
                type={showPassword ? "text" : "password"}
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                required
              />
              <span onClick={() => setShowPassword((prev) => !prev)}>
                {showPassword ? <FaEyeSlash /> : <FaEye />}
              </span>
            </div>
          </div>

          <button type="submit" disabled={loading}>
            {loading ? <div className="loader"></div> : "Sign in"}
          </button>

          <p className="contact">
            Vendor account?{" "}
            <span onClick={() => navigate("/vendor")}>Login as Vendor</span>
          </p>
        </form>
      </div>
    </div>
  );
}
