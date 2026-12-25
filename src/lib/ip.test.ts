import { describe, expect, it } from "vitest";
import { ipBucket } from "./ip";

describe("ipBucket", () => {
  it("keeps IPv4 addresses whole", () => {
    expect(ipBucket(" 203.0.113.7 ")).toBe("203.0.113.7");
    expect(ipBucket("::ffff:203.0.113.7")).toBe("203.0.113.7");
  });

  it("groups IPv6 addresses by /64", () => {
    expect(ipBucket("2001:db8:1:2:aaaa::1")).toBe("2001:db8:1:2::/64");
    expect(ipBucket("2001:0DB8:0001:0002:bbbb:cccc:dddd:eeee")).toBe("2001:db8:1:2::/64");
    expect(ipBucket("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(ipBucket("::1")).toBe("0:0:0:0::/64");
  });

  it("has one bucket for a missing address", () => {
    expect(ipBucket(null)).toBe("unknown");
    expect(ipBucket("")).toBe("unknown");
  });
});
