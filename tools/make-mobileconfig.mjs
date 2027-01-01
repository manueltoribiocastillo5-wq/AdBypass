#!/usr/bin/env node
/**
 * MuroCero DNS profile builder.
 *
 * Generates the AdGuard DNS `.mobileconfig` profile (DNS-over-HTTPS with
 * bootstrap IPv4 servers) used by the app and published as a release asset.
 *
 * Usage:
 *   node tools/make-mobileconfig.mjs [output-path] [version]
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const DNS_IPV4 = ["94.140.14.14", "94.140.15.15"];
export const DNS_DOH = "https://dns.adguard-dns.com/dns-query";
export const DNS_DOT = "tls://dns.adguard-dns.com";
export const DNS_HOST = "dns.adguard-dns.com";
export const DNS_PROFILE_IDENTIFIER = "com.murocero.app.dns.adguard";
export const DNS_PAYLOAD_IDENTIFIER = "com.murocero.app.dns.adguard.settings";
export const DNS_PROFILE_VERSION = "2.0.5";
// Fixed UUIDs keep the generated profile identical between builds.
const PROFILE_UUID = "B1E4D7A2-6C3F-4A58-9D21-0C7F5A2B8E11";
const PAYLOAD_UUID = "5F9C2A74-1D8B-4E63-B0A4-7E2C6D9F1A33";

export function buildMobileConfig(version = DNS_PROFILE_VERSION) {
  const description = `MuroCero DNS: AdGuard DNS (DoH ${DNS_DOH}, DoT ${DNS_DOT}, IPv4 ${DNS_IPV4.join(" / ")})`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
\t<key>PayloadContent</key>
\t<array>
\t\t<dict>
\t\t\t<key>DNSSettings</key>
\t\t\t<dict>
\t\t\t\t<key>DNSProtocol</key>
\t\t\t\t<string>HTTPS</string>
\t\t\t\t<key>ServerURL</key>
\t\t\t\t<string>${DNS_DOH}</string>
\t\t\t\t<key>ServerAddresses</key>
\t\t\t\t<array>
\t\t\t\t\t<string>${DNS_IPV4[0]}</string>
\t\t\t\t\t<string>${DNS_IPV4[1]}</string>
\t\t\t\t</array>
\t\t\t</dict>
\t\t\t<key>PayloadDescription</key>
\t\t\t<string>AdGuard DNS over HTTPS for the whole device.</string>
\t\t\t<key>PayloadDisplayName</key>
\t\t\t<string>AdGuard DNS (${DNS_HOST})</string>
\t\t\t<key>PayloadIdentifier</key>
\t\t\t<string>${DNS_PAYLOAD_IDENTIFIER}</string>
\t\t\t<key>PayloadType</key>
\t\t\t<string>com.apple.dnsSettings.managed</string>
\t\t\t<key>PayloadUUID</key>
\t\t\t<string>${PAYLOAD_UUID}</string>
\t\t\t<key>PayloadVersion</key>
\t\t\t<integer>1</integer>
\t\t\t<key>ProhibitDisablement</key>
\t\t\t<false/>
\t\t</dict>
\t</array>
\t<key>PayloadDescription</key>
\t<string>${description}</string>
\t<key>PayloadDisplayName</key>
\t<string>MuroCero DNS (AdGuard DNS)</string>
\t<key>PayloadIdentifier</key>
\t<string>${DNS_PROFILE_IDENTIFIER}</string>
\t<key>PayloadOrganization</key>
\t<string>MuroCero ${version}</string>
\t<key>PayloadRemovalDisallowed</key>
\t<false/>
\t<key>PayloadType</key>
\t<string>Configuration</string>
\t<key>PayloadUUID</key>
\t<string>${PROFILE_UUID}</string>
\t<key>PayloadVersion</key>
\t<integer>1</integer>
</dict>
</plist>
`;
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (invokedDirectly) {
  const version = process.argv[3] || DNS_PROFILE_VERSION;
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const output = resolve(process.argv[2] || join(root, "out", `MuroCero-${version}-dns.mobileconfig`));
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, buildMobileConfig(version), "utf8");
  console.log(`Wrote ${output}`);
}
