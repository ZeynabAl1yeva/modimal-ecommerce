import dns from "node:dns";
import { isIP } from "node:net";
import { logEvent } from "../utils/logger.js";

const message =
  "DNS_SERVERS must be a comma-separated list of IPv4 or IPv6 addresses (no hostnames or ports).";
export function parseDnsServers(value) {
  if (value === undefined || (typeof value === "string" && !value.trim()))
    return null;
  if (typeof value !== "string") throw new Error(message);
  const servers = value.split(",").map((server) => server.trim().toLowerCase());
  if (servers.some((server) => !isIP(server))) throw new Error(message);
  return [...new Set(servers)];
}

let lastLogged;
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Call after dotenv has loaded, before starting DNS queries or database connections.
// Node maintains separate default callback and promise resolvers: configure BOTH.
export function configureDns(value = process.env.DNS_SERVERS) {
  let servers;
  try {
    servers = parseDnsServers(value);
    if (servers) {
      const previous = dns.getServers();
      const previousPromises = dns.promises.getServers();
      const changeCallback = !equal(previous, servers);
      const changePromises = !equal(previousPromises, servers);
      try {
        if (changeCallback) dns.setServers(servers);
        if (changePromises) dns.promises.setServers(servers);
      } catch (error) {
        if (changeCallback) dns.setServers(previous);
        if (changePromises) dns.promises.setServers(previousPromises);
        throw error;
      }
    }
  } catch {
    logEvent("error", "dns.configuration_invalid", {
      code: "DNS_CONFIGURATION_INVALID",
    });
    // Never echo raw environment input; it could contain credentials by mistake.
    throw new Error(message);
  }
  const mode = servers ? "custom" : "system";
  const signature = JSON.stringify({ mode, servers });
  if (signature !== lastLogged) {
    logEvent("info", "dns.configured", {
      dnsMode: mode,
      ...(servers ? { dnsServers: servers } : {}),
    });
    lastLogged = signature;
  }
  return { mode, servers };
}
