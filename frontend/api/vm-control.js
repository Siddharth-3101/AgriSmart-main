import crypto from "crypto";

const REQUIRED_ENV = [
  "AZURE_TENANT_ID",
  "AZURE_CLIENT_ID",
  "AZURE_CLIENT_SECRET",
  "AZURE_SUBSCRIPTION_ID",
  "AZURE_RESOURCE_GROUP",
  "AZURE_VM_NAME",
  "VM_CONTROL_PIN",
];

function getMissingEnv() {
  return REQUIRED_ENV.filter((key) => !process.env[key] || !process.env[key].trim());
}

function safePinEquals(provided, expected) {
  if (typeof provided !== "string" || typeof expected !== "string") {
    return false;
  }
  const a = Buffer.from(provided.trim());
  const b = Buffer.from(expected.trim());
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

async function getAzureAccessToken() {
  const tenantId = process.env.AZURE_TENANT_ID.trim();
  const body = new URLSearchParams({
    client_id: process.env.AZURE_CLIENT_ID.trim(),
    client_secret: process.env.AZURE_CLIENT_SECRET.trim(),
    grant_type: "client_credentials",
    scope: "https://management.azure.com/.default",
  });

  const tokenRes = await fetch(
    `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    }
  );

  const tokenData = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(tokenData.error_description || tokenData.error || "Failed to authenticate with Azure AD");
  }
  return tokenData.access_token;
}

function getVmBaseUrl() {
  const sub = process.env.AZURE_SUBSCRIPTION_ID.trim();
  const rg = process.env.AZURE_RESOURCE_GROUP.trim();
  const vm = process.env.AZURE_VM_NAME.trim();
  return `https://management.azure.com/subscriptions/${encodeURIComponent(sub)}/resourceGroups/${encodeURIComponent(rg)}/providers/Microsoft.Compute/virtualMachines/${encodeURIComponent(vm)}`;
}

async function fetchVmPowerState(token) {
  const url = `${getVmBaseUrl()}/instanceView?api-version=2024-07-01`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `Azure API returned HTTP ${res.status}`);
  }

  const statuses = Array.isArray(data.statuses) ? data.statuses : [];
  const powerStatus = statuses.find((s) => typeof s.code === "string" && s.code.startsWith("PowerState/"));
  const code = powerStatus?.code || "PowerState/unknown";
  const displayStatus = powerStatus?.displayStatus || "Unknown";

  return {
    vmName: process.env.AZURE_VM_NAME.trim(),
    resourceGroup: process.env.AZURE_RESOURCE_GROUP.trim(),
    code,
    state: code.replace("PowerState/", ""),
    displayStatus,
  };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  const missing = getMissingEnv();
  if (missing.length > 0) {
    return res.status(503).json({
      configured: false,
      state: "unconfigured",
      displayStatus: "Azure VM Control Not Configured",
      message: `Missing Vercel environment variables: ${missing.join(", ")}`,
    });
  }

  try {
    if (req.method === "GET") {
      const token = await getAzureAccessToken();
      const status = await fetchVmPowerState(token);
      return res.status(200).json({ configured: true, ...status });
    }

    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
      const action = body.action;
      const pin = body.pin;

      if (!safePinEquals(pin, process.env.VM_CONTROL_PIN)) {
        return res.status(401).json({ error: "Invalid control PIN." });
      }

      if (action !== "start" && action !== "stop") {
        return res.status(400).json({ error: "Action must be 'start' or 'stop'." });
      }

      const token = await getAzureAccessToken();
      // Use 'deallocate' on stop so Azure stops billing for compute!
      const azureAction = action === "start" ? "start" : "deallocate";
      const url = `${getVmBaseUrl()}/${azureAction}?api-version=2024-07-01`;

      const azureRes = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!azureRes.ok) {
        const errData = await azureRes.json().catch(() => ({}));
        return res.status(azureRes.status).json({
          error: errData?.error?.message || `Azure rejected ${azureAction} (HTTP ${azureRes.status})`,
        });
      }

      return res.status(202).json({
        ok: true,
        action,
        state: action === "start" ? "starting" : "deallocating",
        displayStatus: action === "start" ? "VM starting" : "VM deallocating",
        message:
          action === "start"
            ? "Activation request sent to Azure. The VM usually boots in ~45–90 seconds."
            : "Stop (deallocate) request sent to Azure. Compute billing pauses once stopped.",
      });
    }

    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    return res.status(500).json({
      error: err?.message || "Unexpected error communicating with Azure.",
    });
  }
}
