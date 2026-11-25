import { describe, expect, it } from "vitest";
import { isDiscoveryWebUrl, isPublicDiscoveryAddress } from "./public-discovery-http";

describe("public website discovery boundary", () => {
  it("denies local, private, shared, special-use and IPv6 addresses", () => {
    for (const address of ["0.0.0.0","10.1.2.3","127.0.0.1","169.254.169.254","172.16.0.1","192.168.0.1","100.64.0.1","192.0.2.1","198.18.0.1","198.51.100.1","203.0.113.1","224.0.0.1","::1","::ffff:127.0.0.1"]) expect(isPublicDiscoveryAddress(address)).toBe(false);
    expect(isPublicDiscoveryAddress("8.8.8.8")).toBe(true);
  });
  it("accepts only ordinary HTTP(S) domain URLs on default ports", () => {
    expect(isDiscoveryWebUrl(new URL("https://example.org/about"))).toBe(true);
    for (const url of ["http://localhost/","http://127.0.0.1/","http://example.org:8080/","https://user:secret@example.org/","file:///etc/passwd","http://[::1]/"]) expect(isDiscoveryWebUrl(new URL(url))).toBe(false);
  });
});
