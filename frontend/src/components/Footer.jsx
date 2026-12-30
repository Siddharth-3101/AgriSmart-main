import React from "react";
import { Link } from "react-router-dom";
import "./components.css";

const Footer = () => {
    return (
        <footer className="footer">
            <h3>AgriSmart</h3>

            <p>
                Empowering Farmers Through Smart Technology 🌱
            </p>

            <p>
                <Link to="/status" style={{ color: "#bbf7d0", textDecoration: "underline", fontSize: "14px" }}>
                    Azure VM Control &amp; Service Status
                </Link>
            </p>

            <hr />

            <p>
                © 2026 AgriSmart. All Rights Reserved.
            </p>
        </footer>
    );
};

export default Footer;