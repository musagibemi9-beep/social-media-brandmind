import { describe, expect, it } from "vitest";
import { buildAdobeCreateArgs, buildAdobeInitParams, formatAdobeDiagnostic } from "./adobe-express-sdk";

describe("Adobe Express Embed SDK v4 helpers", () => {
  it("passes delayed authOption as the third v4 initialize argument rather than in configParams", () => {
    const init = buildAdobeInitParams({ clientId: "adobe-client-1234", appName: "ARSTARCOM" });
    expect(init.hostInfo).toEqual({
      clientId: "adobe-client-1234",
      appName: "ARSTARCOM",
      appVersion: { major: 1, minor: 0 },
      platformCategory: "web",
    });
    expect(init.configParams).toEqual({ locale: "en_US" });
    expect("loginMode" in init.configParams).toBe(false);
    expect(init.authOption).toEqual({ mode: "delayed" });
  });

  it("configures single-page modal editor args with base64 export and safe z-index", () => {
    const args = buildAdobeCreateArgs({ onPublish: () => {} });
    expect(args.docConfig).toEqual({ canvasSize: { width: 1080, height: 1080, unit: "px" } });
    expect(args.appConfig.multiPage).toBe(false);
    expect(args.appConfig.allowedFileTypes).toEqual(["image/png", "image/jpeg"]);
    expect(args.exportConfig[1]).toMatchObject({
      id: "return-image",
      action: { target: "publish", outputType: "base64" },
    });
    expect(args.containerConfig).toMatchObject({
      mode: "modal",
      loadTimeout: 60000,
      zIndex: 9999,
    });
  });

  it("extracts nested SDK error codes and surfaces domain diagnostics", () => {
    const timedOut = formatAdobeDiagnostic({ error: { code: "TARGET_LOAD_TIMED_OUT" } }, "editor", "arstarcom.vercel.app");
    expect(timedOut).toContain("TARGET_LOAD_TIMED_OUT");
    expect(timedOut).toContain("arstarcom.vercel.app");

    const browser = formatAdobeDiagnostic({ message: "Failed: BROWSER_NOT_SUPPORTED" }, "SDK initialization");
    expect(browser).toContain("Chrome 100+");
  });
});
