import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { FaChevronDown, FaChevronUp } from "react-icons/fa";
import "./LoginSelection.css";

export default function LoginSelectionPage() {
  const navigate = useNavigate();
  const [showVendorDropdown, setShowVendorDropdown] = useState(false);

  return (
    <div className="login-selection-container">
      <div className="login-box">
        <h1 className="login-title">Select Login Type</h1>

        <button
          className="login-btn"
          onClick={() => navigate("/login")}
        >
          Login as Admin
        </button>

        <button
          className="login-btn"
          onClick={() => navigate("/manager-login")}
        >
          Login as Operational Manager
        </button>

        <button
          className="login-btn"
          onClick={() => navigate("/hr")}
        >
          Login as HR
        </button>

        <div className="vendor-dropdown-wrapper">
          <button
            type="button"
            className="login-btn vendor-dropdown-toggle"
            aria-expanded={showVendorDropdown}
            onClick={() => setShowVendorDropdown((prev) => !prev)}
          >
            <span>Login as Vendor</span>
            <span className="vendor-dropdown-icon">
              {showVendorDropdown ? <FaChevronUp /> : <FaChevronDown />}
            </span>
          </button>

          {showVendorDropdown && (
            <div className="vendor-dropdown-menu">
              <button
                type="button"
                className="vendor-dropdown-item"
                onClick={() => navigate("/vendor")}
              >
                Vendor Login
              </button>
              <button
                type="button"
                className="vendor-dropdown-item"
                onClick={() => navigate("/staff-login")}
              >
                Staff Login
              </button>
            </div>
          )}
        </div>

        <button
          className="login-btn"
          onClick={() => navigate("/bld-mng")}
        >
          Login as Building Manager
        </button>

        <button
          className="login-btn"
          onClick={() => navigate("/b2c-login")}
        >
          Login as B2C
        </button>

        <button
          className="login-btn"
          onClick={() => navigate("/management")}
        >
          Login as Management
        </button>
      </div>
    </div>
  );
}
