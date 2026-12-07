import { describe, expect, it } from "vitest";
import { googleClickIds, parseEntry } from "@/lib/attribution";
import { conversionsCsv, warsawTime } from "@/lib/google-conversions";

describe("Google Ads click ids and conversion upload", () => {
  it("keeps well-formed click ids from the entry page", () => {
    const gclid = "Cj0KCQiA_abc-123XYZ";
    expect(parseEntry({ search: `?gad_source=1&gclid=${gclid}` }).gclid).toBe(gclid);
    expect(googleClickIds("?gbraid=0AAAAA_bc-1234&wbraid=xx")).toEqual({ gclid: undefined, gbraid: "0AAAAA_bc-1234", wbraid: undefined });
    expect(googleClickIds("?gclid=bad%20id%3Cscript%3E").gclid).toBeUndefined();
  });

  it("writes the Data Manager file in Polish time with the offset", () => {
    expect(warsawTime("2026-12-07T00:39:42.121Z")).toBe("2026-12-07 01:39:42+01:00");
    expect(warsawTime("2026-07-01T10:00:00Z")).toBe("2026-07-01 12:00:00+02:00");
    const csv = conversionsCsv([{ orderId: "9d34b246-x", gclid: "Cj0KCQ_abc123", time: "2026-12-07 01:39:42+01:00", value: 99, from: "order" }]);
    expect(csv.split("\n")).toEqual([
      "Google Click ID,Conversion Time,Conversion Value,Conversion Currency,Order ID,Event Source",
      "Cj0KCQ_abc123,2026-12-07 01:39:42+01:00,99.00,PLN,9d34b246-x,WEB",
      "",
    ]);
  });
});
