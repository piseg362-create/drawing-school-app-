import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const rootDir = process.cwd();
const entitlementsPath = path.join(rootDir, "resources", "entitlements.mac.plist");

console.log("=== Code Signing Pre-Flight Check ===\n");

// 1. Entitlements file
if (fs.existsSync(entitlementsPath)) {
  console.log(`✅ macOS entitlements found: ${entitlementsPath}`);
} else {
  console.log(`❌ Missing macOS entitlements: ${entitlementsPath}`);
}

// 2. macOS Keychain / CSC_LINK
if (process.platform === "darwin") {
  try {
    const identities = execSync("security find-identity -v -p codesigning", {
      encoding: "utf8",
    });
    const hasDevId = identities.includes("Developer ID Application");
    if (hasDevId) {
      console.log("✅ macOS Keychain has a Developer ID Application certificate:");
      console.log(identities.trim());
    } else if (process.env.CSC_LINK) {
      console.log("✅ CSC_LINK is set for macOS signing.");
    } else {
      console.log("⚠️  No 'Developer ID Application' certificate found in macOS Keychain (and CSC_LINK is unset).");
      console.log("   Install your Apple Developer ID Application .p12 into Keychain Access or set CSC_LINK + CSC_KEY_PASSWORD.");
    }
  } catch (err) {
    console.log("⚠️  Could not inspect macOS Keychain:", err.message);
  }

  const hasAppleNotary =
    (process.env.APPLE_ID && process.env.APPLE_APP_SPECIFIC_PASSWORD && process.env.APPLE_TEAM_ID) ||
    (process.env.APPLE_API_KEY && process.env.APPLE_API_KEY_ID && process.env.APPLE_API_ISSUER) ||
    process.env.APPLE_KEYCHAIN_PROFILE;

  if (hasAppleNotary) {
    console.log("✅ macOS notarization credentials detected.");
  } else {
    console.log("⚠️  macOS notarization credentials not set (APPLE_KEYCHAIN_PROFILE or APPLE_ID + APPLE_APP_SPECIFIC_PASSWORD + APPLE_TEAM_ID).");
  }
}

// 3. Windows signing env check
const hasWinCert = Boolean(
  process.env.WIN_CSC_LINK || process.env.CSC_LINK || process.env.CSC_NAME
);
if (hasWinCert) {
  console.log("✅ Windows signing certificate configuration detected (WIN_CSC_LINK / CSC_LINK / CSC_NAME).");
} else {
  console.log("⚠️  No Windows signing certificate configured (set WIN_CSC_LINK + WIN_CSC_KEY_PASSWORD, or CSC_NAME on Windows).");
}
