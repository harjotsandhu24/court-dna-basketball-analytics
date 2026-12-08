import { describe, expect, it } from "vitest";
import { baseUrl, DEFAULT_BASE_URL } from "@/lib/live/sources/llimllib";

describe("live data source address", () => {
  const fixture = "http://localhost:9000/nba";
  it("local QA builds may point at the synthetic fixture source", () => {
    expect(baseUrl({ LIVE_DATA_BASE_URL: fixture })).toBe(fixture);
  });
  it("production never follows the override, whatever it says", () => {
    expect(baseUrl({ VERCEL: "1", VERCEL_ENV: "production", LIVE_DATA_BASE_URL: fixture })).toBe(DEFAULT_BASE_URL);
    expect(baseUrl({ VERCEL: "1", VERCEL_ENV: "production", LIVE_DATA_BASE_URL: "https://mirror.example.com/nba" })).toBe(DEFAULT_BASE_URL);
  });
  it("previews ignore local or non-https addresses", () => {
    expect(baseUrl({ VERCEL: "1", VERCEL_ENV: "preview", LIVE_DATA_BASE_URL: fixture })).toBe(DEFAULT_BASE_URL);
    expect(baseUrl({ VERCEL: "1", VERCEL_ENV: "preview", LIVE_DATA_BASE_URL: "https://127.0.0.1/nba" })).toBe(DEFAULT_BASE_URL);
    expect(baseUrl({ VERCEL: "1", VERCEL_ENV: "preview", LIVE_DATA_BASE_URL: "https://mirror.example.com/nba/" })).toBe("https://mirror.example.com/nba");
  });
  it("without an override the real source is used", () => {
    expect(baseUrl({})).toBe(DEFAULT_BASE_URL);
    expect(baseUrl({ VERCEL: "1", VERCEL_ENV: "production" })).toBe(DEFAULT_BASE_URL);
  });
});
