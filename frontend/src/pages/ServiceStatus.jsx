import React, { useState } from "react";
import { Link } from "react-router-dom";
import { FaServer, FaCheckCircle, FaTimesCircle, FaSpinner, FaBolt, FaArrowLeft, FaSyncAlt } from "react-icons/fa";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { API } from "../services/api";

const SERVICES = [
  { key: "user", name: "User Service", url: `${API.USER}/v3/api-docs`, baseUrl: API.USER },
  { key: "farm", name: "Farm Service", url: `${API.FARM}/v3/api-docs`, baseUrl: API.FARM },
  { key: "crop", name: "Crop Service", url: `${API.CROP}/v3/api-docs`, baseUrl: API.CROP },
  { key: "weather", name: "Weather Service", url: `${API.WEATHER}/v3/api-docs`, baseUrl: API.WEATHER },
  { key: "analytics", name: "Analytics Service", url: `${API.ANALYTICS}/v3/api-docs`, baseUrl: API.ANALYTICS },
  { key: "ai", name: "AI Advisory Service", url: `${API.AI}/api/ai/health`, baseUrl: API.AI },
  { key: "ml", name: "ML Crop Service", url: `${API.ML}/health`, baseUrl: API.ML },
];

const ServiceStatus = () => {
  const [statuses, setStatuses] = useState(() =>
    Object.fromEntries(
      SERVICES.map((s) => [s.key, { state: "idle", latency: null, message: "Not checked yet" }])
    )
  );
  const [isWakingAll, setIsWakingAll] = useState(false);

  const pingService = async (service) => {
    setStatuses((prev) => ({
      ...prev,
      [service.key]: { state: "waking", latency: null, message: "Waking up service..." },
    }));

    const start = Date.now();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 90000);

    try {
      const res = await fetch(service.url, {
        method: "GET",
        cache: "no-store",
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      const elapsed = ((Date.now() - start) / 1000).toFixed(2);

      if (res.ok || res.status < 500) {
        setStatuses((prev) => ({
          ...prev,
          [service.key]: {
            state: "online",
            latency: `${elapsed}s`,
            message: res.ok ? `Online (HTTP ${res.status})` : `Responded (HTTP ${res.status})`,
          },
        }));
      } else {
        setStatuses((prev) => ({
          ...prev,
          [service.key]: {
            state: "offline",
            latency: `${elapsed}s`,
            message: `Error (HTTP ${res.status})`,
          },
        }));
      }
    } catch (err) {
      clearTimeout(timeoutId);
      const elapsed = ((Date.now() - start) / 1000).toFixed(2);
      setStatuses((prev) => ({
        ...prev,
        [service.key]: {
          state: "offline",
          latency: `${elapsed}s`,
          message: err.name === "AbortError" ? "Timed out (90s) — retry" : "Unreachable or still starting",
        },
      }));
    }
  };

  const activateAll = async () => {
    setIsWakingAll(true);
    await Promise.allSettled(SERVICES.map((s) => pingService(s)));
    setIsWakingAll(false);
  };

  const onlineCount = Object.values(statuses).filter((s) => s.state === "online").length;

  const getBadgeStyle = (state) => {
    switch (state) {
      case "online":
        return { background: "#dcfce7", color: "#166534", border: "1px solid #86efac" };
      case "waking":
        return { background: "#fef9c3", color: "#854d0e", border: "1px solid #fde047" };
      case "offline":
        return { background: "#fee2e2", color: "#991b1b", border: "1px solid #fca5a5" };
      default:
        return { background: "#f3f4f6", color: "#4b5563", border: "1px solid #d1d5db" };
    }
  };

  const renderIcon = (state) => {
    switch (state) {
      case "online":
        return <FaCheckCircle style={{ color: "#16a34a" }} />;
      case "waking":
        return <FaSpinner style={{ color: "#ca8a04", animation: "spin 1s linear infinite" }} />;
      case "offline":
        return <FaTimesCircle style={{ color: "#dc2626" }} />;
      default:
        return <FaServer style={{ color: "#6b7280" }} />;
    }
  };

  return (
    <div style={{ minHeight: "100vh", background: "#f5f7f5", display: "flex", flexDirection: "column" }}>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      <Navbar />

      <main style={{ flex: 1, maxWidth: "960px", width: "92%", margin: "120px auto 60px" }}>
        <Link
          to="/"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            color: "#166534",
            textDecoration: "none",
            fontWeight: 600,
            marginBottom: "20px",
          }}
        >
          <FaArrowLeft /> Back to Home
        </Link>

        <div
          style={{
            background: "#ffffff",
            borderRadius: "20px",
            padding: "32px",
            boxShadow: "0 10px 30px rgba(0,0,0,0.06)",
            border: "1px solid #e5e7eb",
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "16px",
              marginBottom: "24px",
            }}
          >
            <div>
              <h1 style={{ margin: 0, color: "#14532d", fontSize: "28px" }}>
                Backend Services Control
              </h1>
              <p style={{ margin: "6px 0 0", color: "#4b5563", fontSize: "14.5px" }}>
                Render free-tier services sleep after 15 minutes of inactivity. Activate all 7 services here before logging in.
              </p>
            </div>

            <button
              onClick={activateAll}
              disabled={isWakingAll}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "10px",
                padding: "12px 22px",
                borderRadius: "12px",
                border: "none",
                cursor: isWakingAll ? "not-allowed" : "pointer",
                background: isWakingAll
                  ? "#9ca3af"
                  : "linear-gradient(135deg, #2e7d32, #1b5e20)",
                color: "#ffffff",
                fontWeight: 600,
                fontSize: "15px",
                boxShadow: "0 6px 16px rgba(27, 94, 32, 0.25)",
              }}
            >
              {isWakingAll ? (
                <>
                  <FaSpinner style={{ animation: "spin 1s linear infinite" }} /> Activating All...
                </>
              ) : (
                <>
                  <FaBolt /> Activate All Services
                </>
              )}
            </button>
          </div>

          {/* Progress summary */}
          <div
            style={{
              background: "#f0fdf4",
              border: "1px solid #bbf7d0",
              borderRadius: "12px",
              padding: "14px 18px",
              marginBottom: "22px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "8px",
            }}
          >
            <span style={{ color: "#166534", fontWeight: 600 }}>
              {onlineCount} / {SERVICES.length} services online
            </span>
            <span style={{ color: "#4b5563", fontSize: "13px" }}>
              Cold starts on Render Free typically take 45–90 seconds.
            </span>
          </div>

          {/* Service list */}
          <div style={{ display: "grid", gap: "12px" }}>
            {SERVICES.map((service) => {
              const info = statuses[service.key];
              return (
                <div
                  key={service.key}
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "12px",
                    padding: "14px 18px",
                    borderRadius: "14px",
                    border: "1px solid #e5e7eb",
                    background: "#fafafa",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: "220px" }}>
                    <span style={{ fontSize: "18px", display: "flex" }}>{renderIcon(info.state)}</span>
                    <div>
                      <div style={{ fontWeight: 600, color: "#1f2937" }}>{service.name}</div>
                      <div style={{ fontSize: "12px", color: "#6b7280", wordBreak: "break-all" }}>
                        {service.baseUrl}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                    <span
                      style={{
                        ...getBadgeStyle(info.state),
                        padding: "4px 10px",
                        borderRadius: "999px",
                        fontSize: "12.5px",
                        fontWeight: 600,
                      }}
                    >
                      {info.message}
                    </span>

                    {info.latency && (
                      <span style={{ fontSize: "12.5px", color: "#6b7280", minWidth: "46px", textAlign: "right" }}>
                        {info.latency}
                      </span>
                    )}

                    <button
                      onClick={() => pingService(service)}
                      disabled={info.state === "waking"}
                      title={`Wake ${service.name}`}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "6px 12px",
                        borderRadius: "8px",
                        border: "1px solid #d1d5db",
                        background: "#ffffff",
                        color: "#374151",
                        cursor: info.state === "waking" ? "not-allowed" : "pointer",
                        fontSize: "13px",
                        fontWeight: 500,
                      }}
                    >
                      <FaSyncAlt /> Wake
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default ServiceStatus;
