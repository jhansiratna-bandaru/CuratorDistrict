import { describe, expect, it } from "vitest";
import { dashboardLinks } from "@/lib/dashboardLinks";

describe("dashboard destinations", () => {
  it("sends platform admins to the admin panel", () => {
    expect(dashboardLinks(true, false, false).map(link => link.to)).toEqual(["/admin"]);
  });
  it("sends active shop admins to their shop dashboard", () => {
    expect(dashboardLinks(false, true, true).map(link => link.to)).toEqual(["/subadmin"]);
  });
  it("does not show a dashboard to ordinary users", () => {
    expect(dashboardLinks(false, false, false)).toEqual([]);
  });
  it("does not treat shop profile data as a role grant", () => {
    expect(dashboardLinks(false, false, true)).toEqual([]);
  });
  it("does not link disabled shops", () => {
    expect(dashboardLinks(false, true, false)).toEqual([]);
  });
  it("provides both destinations for users with both roles", () => {
    expect(dashboardLinks(true, true, true).map(link => link.to)).toEqual(["/admin", "/subadmin"]);
  });
});