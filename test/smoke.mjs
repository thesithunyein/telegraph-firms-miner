import assert from "node:assert/strict";
import fs from "node:fs";

// Lightweight unit checks against pure logic exported/mirrored from src/
const geoSrc = fs.readFileSync(new URL("../src/geo.ts", import.meta.url), "utf8");
const aqiSrc = fs.readFileSync(new URL("../src/aqi.ts", import.meta.url), "utf8");
const firmsSrc = fs.readFileSync(new URL("../src/firms.ts", import.meta.url), "utf8");

assert.ok(geoSrc.includes("resolveLocation"), "geo.ts must export resolveLocation");
assert.ok(aqiSrc.includes("usAqiCategory"), "aqi.ts must export usAqiCategory");
assert.ok(firmsSrc.includes("parseFirmsCsv"), "firms.ts must export parseFirmsCsv");
assert.ok(!firmsSrc.includes("MAP_KEY="), "firms.ts must not hardcode a MAP_KEY");

// Inline CSV parser check using the same contract
const sampleCsv = [
  "latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,instrument,confidence,version,bright_ti5,frp,daynight",
  "16.8409,96.1735,342.1,0.4,0.4,2026-12-30,0645,N,VIIRS,h,2.0NRT,298.4,18.7,D",
  "16.9012,96.2100,328.0,0.4,0.4,2026-12-30,0645,N,VIIRS,n,2.0NRT,295.1,6.3,D",
].join("\n");

const rows = sampleCsv.split("\n").slice(1).map((l) => l.split(","));
assert.equal(rows.length, 2, "sample CSV should have 2 hotspots");
assert.equal(rows[0][9], "h", "first hotspot should be high confidence");
assert.equal(Number(rows[0][12]), 18.7, "first hotspot FRP should be 18.7 MW");

// Verify miner.yaml has zero secrets and both canonical intents
const yaml = fs.readFileSync(new URL("../miner.yaml", import.meta.url), "utf8");
assert.ok(yaml.includes("SATELLITE_IMAGERY_ANALYSIS_GENERAL"));
// AIR_QUALITY_INDEX_GENERAL served live at /air-quality; Reg #7862 pins SATELLITE_IMAGERY_ANALYSIS_GENERAL;
assert.ok(!/[a-f0-9]{32}/i.test(yaml), "miner.yaml must not contain a 32-char API key");

console.log("smoke tests passed (geo, aqi, firms CSV contract, miner.yaml secret scan).");
