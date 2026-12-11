import dns from "node:dns";
import { spawnSync } from "node:child_process";
import mongoose from "mongoose";
import { afterEach, beforeEach, expect, jest, test } from "@jest/globals";
import { configureDns, parseDnsServers } from "../src/config/dns.js";
import { connectDatabase } from "../src/config/database.js";

const callbackServers = dns.getServers();
const promiseServers = dns.promises.getServers();
const originalEnv = process.env.DNS_SERVERS;
beforeEach(() => {
  delete process.env.DNS_SERVERS;
});
afterEach(() => {
  jest.restoreAllMocks();
  dns.setServers(callbackServers);
  dns.promises.setServers(promiseServers);
  if (originalEnv === undefined) delete process.env.DNS_SERVERS;
  else process.env.DNS_SERVERS = originalEnv;
});

test.each([undefined, "", "  "])(
  "unset or blank DNS preserves BOTH existing resolvers (%p)",
  (value) => {
    const callback = jest.spyOn(dns, "setServers");
    const promises = jest.spyOn(dns.promises, "setServers");
    expect(configureDns(value)).toEqual({ mode: "system", servers: null });
    expect(callback).not.toHaveBeenCalled();
    expect(promises).not.toHaveBeenCalled();
    expect(dns.getServers()).toEqual(callbackServers);
    expect(dns.promises.getServers()).toEqual(promiseServers);
  },
);
test("trims, deduplicates and accepts IPv4/IPv6 without changing order", () => {
  expect(
    parseDnsServers(" 8.8.8.8, 2001:4860:4860::8888,8.8.8.8, 8.8.4.4 "),
  ).toEqual(["8.8.8.8", "2001:4860:4860::8888", "8.8.4.4"]);
});
test.each([
  "8.8.8.8,",
  ",8.8.8.8",
  "8.8.8.8,,8.8.4.4",
  "dns.google",
  "999.1.1.1",
  "8.8.8.8:53",
  "[::1]:53",
  "8.8.8.8 8.8.4.4",
  "https://8.8.8.8",
  123,
  null,
])("rejects malformed entries atomically (%p)", (value) => {
  const callback = jest.spyOn(dns, "setServers");
  const promises = jest.spyOn(dns.promises, "setServers");
  expect(() => configureDns(value)).toThrow("DNS_SERVERS must be");
  expect(callback).not.toHaveBeenCalled();
  expect(promises).not.toHaveBeenCalled();
});
test("applies environment configuration to callback AND promise resolvers, once", () => {
  process.env.DNS_SERVERS = "192.0.2.53,2001:db8::53";
  const callback = jest.spyOn(dns, "setServers");
  const promises = jest.spyOn(dns.promises, "setServers");
  configureDns();
  configureDns();
  expect(dns.getServers()).toEqual(["192.0.2.53", "2001:db8::53"]);
  expect(dns.promises.getServers()).toEqual(["192.0.2.53", "2001:db8::53"]);
  expect(callback).toHaveBeenCalledTimes(1);
  expect(promises).toHaveBeenCalledTimes(1);
});
test("restores both resolver configurations if application fails", () => {
  jest.spyOn(dns.promises, "setServers").mockImplementationOnce(() => {
    throw new Error("resolver error");
  });
  expect(() => configureDns("192.0.2.53")).toThrow("DNS_SERVERS must be");
  expect(dns.getServers()).toEqual(callbackServers);
  expect(dns.promises.getServers()).toEqual(promiseServers);
});
test("logs only validated DNS addresses and mode", () => {
  configureDns("");
  const log = jest.spyOn(console, "info").mockImplementation(() => {});
  configureDns("192.0.2.53");
  expect(JSON.parse(log.mock.calls[0][0])).toMatchObject({
    event: "dns.configured",
    dnsMode: "custom",
    dnsServers: ["192.0.2.53"],
  });
});
test("rejects invalid DNS before attempting a shared database connection", async () => {
  process.env.DNS_SERVERS = "mongodb://user:private-password@invalid";
  const connect = jest.spyOn(mongoose, "connect");
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  await expect(
    connectDatabase("mongodb://127.0.0.1:1/not-used"),
  ).rejects.toThrow("DNS_SERVERS must be");
  expect(connect).not.toHaveBeenCalled();
  expect(JSON.stringify(log.mock.calls)).not.toContain("private-password");
});
test.each([
  ["src/server.js"],
  ["scripts/diagnose-database.js", "--tls"],
  ["scripts/migrate-color-products.js"],
  ["scripts/migrate-product-identifiers.js"],
  ["scripts/bundle-indexes.js", "--apply"],
])(
  "entry point %p fails safely before network activity on invalid DNS",
  (...args) => {
    const result = spawnSync(process.execPath, args, {
      env: {
        ...process.env,
        DNS_SERVERS: "https://user:private-dns-password@invalid",
        MONGO_URI: "mongodb+srv://user:private-db-password@invalid.test/test",
      },
      encoding: "utf8",
      timeout: 15000,
    });
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    const output = result.stdout + result.stderr;
    expect(output).toContain("dns.configuration_invalid");
    expect(output).not.toContain("private-dns-password");
    expect(output).not.toContain("private-db-password");
  },
);

test("shared connector configures both resolvers BEFORE mongoose.connect", async () => {
  process.env.DNS_SERVERS = "192.0.2.53";
  jest.spyOn(mongoose, "disconnect").mockResolvedValue();
  const connect = jest
    .spyOn(mongoose, "connect")
    .mockImplementation(async () => {
      expect(dns.getServers()).toEqual(["192.0.2.53"]);
      expect(dns.promises.getServers()).toEqual(["192.0.2.53"]);
      throw new Error("isolated test: no database connection");
    });
  await expect(
    connectDatabase("mongodb://127.0.0.1:1/not-used"),
  ).rejects.toThrow("isolated test");
  expect(connect).toHaveBeenCalledTimes(1);
});
