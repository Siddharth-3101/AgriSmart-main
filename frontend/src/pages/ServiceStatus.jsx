import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  FaArrowLeft,
  FaCheckCircle,
  FaLock,
  FaPlay,
  FaPowerOff,
  FaServer,
  FaSpinner,
  FaSyncAlt,
  FaTimesCircle,
  FaExclamationTriangle,
} from "react-icons/fa";
import { toast } from "react-toastify";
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
  { key: "ml", name: "ML Crop Service", url: `${API.ML}/docs`, baseUrl: API.ML },
];

const TRANSITION_STATES = new Set(["starting", "deallocating", "stopping"]);

const ServiceStatus = () => {
  const [vmInfo, setVmInfo] = useState({
    loading: true,
    configured: true,
    state: "unknown",
    displayStatus: "Checking VM status...",
    vmName: "agrismart-vm",
    resourceGroup: "agrismart-vm_group",
    message: "",
  });
  const [pin, setPin] = useState("");
  const [actionLoading, setActionLoading] = useState(null); // "start" | "stop" | null

  const [statuses, setStatuses] = useState(() =>
    Object.fromEntries(
      SERVICES.map((s) => [s.key, { state: "idle", latency: null, message: "Not checked yet" }])
    )
  );
  const [checkingServices, setCheckingServices] = useState(false);

  const fetchVmStatus = useCallback(async (silent = false) => {
    if (!silent) {
      setVmInfo((prev) => ({ ...prev, loading: true }));
    }
    try {
      const res = await fetch("/api/vm-control", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));

      if (res.status === 503 && data.configured === false) {
        setVmInfo({
          loading: false,
          configured: false,
          state: "unconfigured",
          displayStatus: "Not Configured",
          vmName: "agrismart-vm",
          resourceGroup: "agrismart-vm_group",
          message: data.message || "Azure VM control environment variables are not set on Vercel yet.",
        });
        return;
      }

      if (!res.ok) {
        setVmInfo((prev) => ({
          ...prev,
          loading: false,
          state: "error",
          displayStatus: "Status Error",
          message: data.error || `Failed to read VM status (HTTP ${res.status}).`,
        }));
        return;
      }

      setVmInfo({
        loading: false,
        configured: true,
        state: data.state || "unknown",
        displayStatus: data.displayStatus || "Unknown",
        vmName: data.vmName || "agrismart-vm",
        resourceGroup: data.resourceGroup || "agrismart-vm_group",
        message: "",
      });
    } catch {
      setVmInfo((prev) => ({
        ...prev,
        loading: false,
        state: "error",
        displayStatus: "Control API Unreachable",
        message: "Unable to reach /api/vm-control. This endpoint runs on Vercel after deployment.",
      }));
    }
  }, []);

  useEffect(() => {
    fetchVmStatus(false);
  }, [fetchVmStatus]);

  // Auto-poll every 10s while VM is starting or deallocating
  useEffect(() => {
    if (!TRANSITION_STATES.has(vmInfo.state)) return undefined;
    const timer = setInterval(() => fetchVmStatus(true), 10000);
    return () => clearInterval(timer);
  }, [vmInfo.state, fetchVmStatus]);

  const handleVmAction = async (action) => {
    if (!pin.trim()) {
      toast.error("Please enter your VM Control PIN first.");
      return;
    }

    setActionLoading(action);
    try {
      const res = await fetch("/api/vm-control", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, pin: pin.trim() }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        toast.error(data.error || `Failed to ${action} VM.`);
        return;
      }

      toast.success(
        data.message ||
          (action === "start" ? "Azure VM activation started!" : "Azure VM stop (deallocate) started!")
      );
      setVmInfo((prev) => ({
        ...prev,
        state: data.state || (action === "start" ? "starting" : "deallocating"),
        displayStatus: data.displayStatus || (action === "start" ? "VM starting" : "VM deallocating"),
        message: data.message || "",
      }));
    } catch {
      toast.error("Network error while calling /api/vm-control.");
    } finally {
      setActionLoading(null);
    }
  };

  const checkService = async (service) => {
    setStatuses((prev) => ({
      ...prev,
      [service.key]: { state: "checking", latency: null, message: "Checking..." },
    }));

    const start = Date.now();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const res = await fetch(service.url, {
        method: "GET",
        cache: "no-store",
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      const elapsed = `${((Date.now() - start) / 1000).toFixed(2)}s`;

      if (res.ok || res.status < 500) {
        setStatuses((prev) => ({
          ...prev,
          [service.key]: {
            state: "online",
            latency: elapsed,
            message: `Online (HTTP ${res.status})`,
          },
        }));
      } else {
        setStatuses((prev) => ({
          ...prev,
          [service.key]: {
            state: "offline",
            latency: elapsed,
            message: `Error (HTTP ${res.status})`,
          },
        }));
      }
    } catch (err) {
      clearTimeout(timeoutId);
      const elapsed = `${((Date.now() - start) / 1000).toFixed(2)}s`;
      setStatuses((prev) => ({
        ...prev,
        [service.key]: {
          state: "offline",
          latency: elapsed,
          message: err.name === "AbortError" ? "Timed out (15s)" : "Unreachable",
        },
      }));
    }
  };

  const checkAllServices = async () => {
    setCheckingServices(true);
    await Promise.allSettled(SERVICES.map((s) => checkService(s)));
    setCheckingServices(false);
  };

  const getVmBadge = () => {
    switch (vmInfo.state) {
      case "running":
        return { bg: "#dcfce7", color: "#166534", border: "#86efac", label: "Running" };
      case "deallocated":
      case "stopped":
        return { bg: "#fee2e2", color: "#991b1b", border: "#fca5a5", label: "Stopped (Deallocated)" };
      case "starting":
        return { bg: "#fef9c3", color: "#854d0e", border: "#fde047", label: "Starting..." };
      case "deallocating":
      case "stopping":
        return { bg: "#ffedd5", color: "#9a3412", border: "#fdba74", label: "Stopping..." };
      case "unconfigured":
        return { bg: "#fef3c7", color: "#92400e", border: "#fcd34d", label: "Setup Required" };
      case "error":
        return { bg: "#fee2e2", color: "#991b1b", border: "#fca5a5", label: "Error" };
      default:
        return { bg: "#f3f4f6", color: "#4b5563", border: "#d1d5db", label: vmInfo.displayStatus || "Unknown" };
    }
  };

  const vmBadge = getVmBadge();
  const isTransitioning = TRANSITION_STATES.has(vmInfo.state);
  const isRunning = vmInfo.state === "running";
  const isStopped = vmInfo.state === "deallocated" || vmInfo.state === "stopped";
  const onlineCount = Object.values(statuses).filter((s) => s.state === "online").length;

  const getBadgeStyle = (state) => {
    switch (state) {
      case "online":
        return { background: "#dcfce7", color: "#166534", border: "1px solid #86efac" };
      case "checking":
        return { background: "#fef9c3", color: "#854d0e", border: "1px solid #fde047" };
      case "offline":
        return { background: "#fee2e2", color: "#991b1b", border: "1px solid #fca5a5" };
      default:
        return { background: "#f3f4f6", color: "#4b5563", border: "1px solid #d1d5db" };
    }
  };

  const renderServiceIcon = (state) => {
    switch (state) {
      case "online":
        return <FaCheckCircle style={{ color: "#16a34a" }} />;
      case "checking":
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

        {/* Azure VM Power Control Card */}
        <div
          style={{
            background: "#ffffff",
            borderRadius: "20px",
            padding: "32px",
            boxShadow: "0 10px 30px rgba(0,0,0,0.06)",
            border: "1px solid #e5e7eb",
            marginBottom: "24px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: "16px",
              marginBottom: "20px",
            }}
          >
            <div>
              <h1 style={{ margin: 0, color: "#14532d", fontSize: "28px" }}>
                Azure VM Control Panel
              </h1>
              <p style={{ margin: "6px 0 0", color: "#4b5563", fontSize: "14.5px" }}>
                Activate your Azure VM when using AgriSmart, and stop (deallocate) it afterward to pause compute billing and save your student credit.
              </p>
            </div>

            <button
              onClick={() => fetchVmStatus(false)}
              disabled={vmInfo.loading}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "10px 16px",
                borderRadius: "10px",
                border: "1px solid #d1d5db",
                background: "#ffffff",
                color: "#374151",
                cursor: vmInfo.loading ? "not-allowed" : "pointer",
                fontWeight: 600,
                fontSize: "14px",
              }}
            >
              <FaSyncAlt style={vmInfo.loading ? { animation: "spin 1s linear infinite" } : undefined} />
              Refresh Status
            </button>
          </div>

          {/* Live VM Status Banner */}
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "12px",
              background: "#f9fafb",
              border: "1px solid #e5e7eb",
              borderRadius: "14px",
              padding: "18px 20px",
              marginBottom: "20px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <FaServer style={{ fontSize: "22px", color: "#166534" }} />
              <div>
                <div style={{ fontWeight: 700, color: "#1f2937", fontSize: "16px" }}>
                  {vmInfo.vmName}
                </div>
                <div style={{ fontSize: "12.5px", color: "#6b7280" }}>
                  Resource Group: {vmInfo.resourceGroup}
                </div>
              </div>
            </div>

            <span
              style={{
                background: vmBadge.bg,
                color: vmBadge.color,
                border: `1px solid ${vmBadge.border}`,
                padding: "6px 14px",
                borderRadius: "999px",
                fontSize: "13.5px",
                fontWeight: 700,
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              {isTransitioning || vmInfo.loading ? (
                <FaSpinner style={{ animation: "spin 1s linear infinite" }} />
              ) : null}
              {vmBadge.label}
            </span>
          </div>

          {vmInfo.message && (
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: "10px",
                background: vmInfo.state === "unconfigured" ? "#fffbeb" : "#fef2f2",
                border: `1px solid ${vmInfo.state === "unconfigured" ? "#fde68a" : "#fecaca"}`,
                color: vmInfo.state === "unconfigured" ? "#92400e" : "#991b1b",
                borderRadius: "12px",
                padding: "12px 16px",
                fontSize: "13.5px",
                marginBottom: "20px",
              }}
            >
              <FaExclamationTriangle style={{ flexShrink: 0, marginTop: "2px" }} />
              <span>{vmInfo.message}</span>
            </div>
          )}

          {/* PIN + Start / Stop Controls */}
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: "12px",
            }}
          >
            <div
              style={{
                position: "relative",
                flex: "1 1 220px",
                maxWidth: "300px",
              }}
            >
              <FaLock
                style={{
                  position: "absolute",
                  left: "14px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "#6b7280",
                  fontSize: "14px",
                }}
              />
              <input
                type="password"
                placeholder="Enter VM Control PIN"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                disabled={!vmInfo.configured || Boolean(actionLoading)}
                style={{
                  width: "100%",
                  padding: "12px 14px 12px 38px",
                  borderRadius: "12px",
                  border: "1px solid #d1d5db",
                  fontSize: "14.5px",
                  outline: "none",
                  boxSizing: "border-box",
                }}
              />
            </div>

            <button
              onClick={() => handleVmAction("start")}
              disabled={!vmInfo.configured || Boolean(actionLoading) || isRunning || isTransitioning}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "12px 22px",
                borderRadius: "12px",
                border: "none",
                cursor:
                  !vmInfo.configured || Boolean(actionLoading) || isRunning || isTransitioning
                    ? "not-allowed"
                    : "pointer",
                background:
                  !vmInfo.configured || isRunning || isTransitioning
                    ? "#9ca3af"
                    : "linear-gradient(135deg, #2e7d32, #1b5e20)",
                color: "#ffffff",
                fontWeight: 600,
                fontSize: "15px",
              }}
            >
              {actionLoading === "start" ? (
                <FaSpinner style={{ animation: "spin 1s linear infinite" }} />
              ) : (
                <FaPlay />
              )}
              Activate VM
            </button>

            <button
              onClick={() => handleVmAction("stop")}
              disabled={!vmInfo.configured || Boolean(actionLoading) || isStopped || isTransitioning}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "12px 22px",
                borderRadius: "12px",
                border: "none",
                cursor:
                  !vmInfo.configured || Boolean(actionLoading) || isStopped || isTransitioning
                    ? "not-allowed"
                    : "pointer",
                background:
                  !vmInfo.configured || isStopped || isTransitioning
                    ? "#9ca3af"
                    : "linear-gradient(135deg, #dc2626, #991b1b)",
                color: "#ffffff",
                fontWeight: 600,
                fontSize: "15px",
              }}
            >
              {actionLoading === "stop" ? (
                <FaSpinner style={{ animation: "spin 1s linear infinite" }} />
              ) : (
                <FaPowerOff />
              )}
              Stop VM
            </button>
          </div>

          <p style={{ margin: "14px 0 0", fontSize: "12.5px", color: "#6b7280" }}>
            Stop uses Azure <strong>Deallocate</strong> so compute charges stop immediately. After activating, wait ~60 seconds for Docker services to come back up.
          </p>
        </div>

        {/* Microservices Health Check Card */}
        <div
          style={{
            background: "#ffffff",
            borderRadius: "20px",
            padding: "28px 32px",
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
              gap: "12px",
              marginBottom: "18px",
            }}
          >
            <div>
              <h2 style={{ margin: 0, color: "#14532d", fontSize: "20px" }}>
                Backend Health Check
              </h2>
              <p style={{ margin: "4px 0 0", color: "#6b7280", fontSize: "13.5px" }}>
                {onlineCount} / {SERVICES.length} services online
              </p>
            </div>

            <button
              onClick={checkAllServices}
              disabled={checkingServices}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "10px 18px",
                borderRadius: "10px",
                border: "none",
                cursor: checkingServices ? "not-allowed" : "pointer",
                background: checkingServices ? "#9ca3af" : "#166534",
                color: "#ffffff",
                fontWeight: 600,
                fontSize: "14px",
              }}
            >
              <FaSyncAlt style={checkingServices ? { animation: "spin 1s linear infinite" } : undefined} />
              {checkingServices ? "Checking..." : "Check All Services"}
            </button>
          </div>

          <div style={{ display: "grid", gap: "10px" }}>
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
                    padding: "12px 16px",
                    borderRadius: "12px",
                    border: "1px solid #e5e7eb",
                    background: "#fafafa",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: "200px" }}>
                    <span style={{ fontSize: "16px", display: "flex" }}>{renderServiceIcon(info.state)}</span>
                    <div>
                      <div style={{ fontWeight: 600, color: "#1f2937", fontSize: "14.5px" }}>{service.name}</div>
                      <div style={{ fontSize: "11.5px", color: "#6b7280", wordBreak: "break-all" }}>
                        {service.baseUrl}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <span
                      style={{
                        ...getBadgeStyle(info.state),
                        padding: "4px 10px",
                        borderRadius: "999px",
                        fontSize: "12px",
                        fontWeight: 600,
                      }}
                    >
                      {info.message}
                    </span>
                    {info.latency && (
                      <span style={{ fontSize: "12px", color: "#6b7280", minWidth: "46px", textAlign: "right" }}>
                        {info.latency}
                      </span>
                    )}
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
