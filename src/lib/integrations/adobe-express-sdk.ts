export type AdobeExpressConfig = {
  clientId: string;
  appName: string;
};

export function buildAdobeInitParams(config: AdobeExpressConfig) {
  return {
    hostInfo: {
      clientId: config.clientId,
      appName: config.appName,
      appVersion: { major: 1, minor: 0 },
      platformCategory: "web" as const,
    },
    configParams: {
      locale: "en_US",
    },
    authOption: {
      mode: "delayed" as const,
    },
  };
}

export function buildAdobeCreateArgs(callbacks: Record<string, unknown>) {
  return {
    docConfig: {
      canvasSize: { width: 1080, height: 1080, unit: "px" },
    },
    appConfig: {
      callbacks,
      allowedFileTypes: ["image/png", "image/jpeg"] as const,
      multiPage: false,
    },
    exportConfig: [
      {
        id: "download",
        label: "Download",
        action: { target: "download" as const },
        style: { uiType: "button" as const },
      },
      {
        id: "return-image",
        label: "Return to ARSTARCOM",
        action: { target: "publish" as const, outputType: "base64" as const },
        style: { uiType: "button" as const },
      },
    ],
    containerConfig: {
      mode: "modal" as const,
      loadTimeout: 60000,
      showLoader: true,
      zIndex: 9999,
      iframeTitle: "Adobe Express design editor",
    },
  };
}

const KNOWN_ADOBE_CODE = /\b(?:INVALID_PARAMETERS|INVALID_PUBLISH_FILE_TYPE|INVALID_DOWNLOAD_ALL_EXPORT_OPTION|TARGET_LOAD_TIMED_OUT|TARGET_LOAD_ERROR|TARGET_LOAD_FAILED|ACTION_LAUNCH_ERROR|WORKFLOW_ALREADY_IN_PROGRESS|SDK_NOT_INITIALIZED|SDK_INITIALIZATION_IN_PROGRESS|INVALID_SIZE_VALUE|INVALID_ASPECT_RATIO_VALUE|BROWSER_NOT_SUPPORTED|AUTHENTICATION_FAILED|AUTH_PROVIDER_ERROR|IMS_JUMP_FAILED|NO_INTERNET|TARGET_LOAD_CANCELLED|MISSING_PARAMS|APP_NOT_AUTHORIZED|SDK_SCRIPT_TIMEOUT|SDK_SCRIPT_LOAD_FAILED|SDK_GLOBAL_MISSING|SDK_INITIALIZATION_TIMEOUT|RELOAD_REQUIRED)\b/;

export function formatAdobeDiagnostic(error: unknown, stage: string, hostname?: string): string {
  const top = error && typeof error === "object" ? (error as Record<string, unknown>) : {};
  const nested = top.error && typeof top.error === "object" ? (top.error as Record<string, unknown>) : {};
  const messages = [top.message, nested.message, typeof error === "string" ? error : null]
    .filter((value): value is string => typeof value === "string" && value.trim().length > 0);
  const code =
    [top.code, top.errorCode, nested.code, nested.errorCode, top.name, nested.name, typeof error === "string" ? error : null]
      .find((value): value is string => typeof value === "string" && /^[A-Z][A-Z0-9_]{2,79}$/.test(value))
    ?? messages.map((msg) => msg.match(KNOWN_ADOBE_CODE)?.[0]).find(Boolean);
  const numeric = [top.status, top.statusCode, top.code, nested.status, nested.statusCode]
    .find((value): value is number => typeof value === "number" && Number.isInteger(value) && value >= 100 && value <= 599);

  const hostHint = hostname
    ? `Verify that "${hostname}" is listed under Allowed Domains for this Adobe Client ID.`
    : "Verify the current domain is listed under Allowed Domains for this Adobe Client ID.";

  if (code === "BROWSER_NOT_SUPPORTED") {
    return "Adobe Express requires a current desktop browser (Chrome 100+, Edge 107+, Safari 17+, or Firefox 117+) with hardware acceleration enabled. Use Upload from device or Canva instead.";
  }
  if (code === "TARGET_LOAD_TIMED_OUT" || code === "SDK_INITIALIZATION_TIMEOUT") {
    return `Adobe Express ${stage} timed out (${code}). ${hostHint} Also allow third-party cookies and hardware acceleration for Adobe Express, or use Upload from device / Canva.`;
  }
  if (code === "WORKFLOW_ALREADY_IN_PROGRESS") {
    return "Another Adobe Express session is already open in this window. Close it before starting a new design.";
  }

  return (
    `Adobe Express ${stage} failed. `
    + (code ? `SDK code: ${code}. ` : numeric ? `HTTP ${numeric}. ` : "No SDK error code returned. ")
    + `${hostHint} Check Adobe project approval, public app name, or use Upload from device / Canva.`
  );
}
