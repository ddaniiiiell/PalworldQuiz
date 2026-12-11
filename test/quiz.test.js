import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pals } from "../pals.js";
import { TIMED_LIMIT_MS, elapsedMs, remainingMs, formatTime, findPal, isNearMiss, normalizeName } from "../quiz.js";

test("the Palpedia has 203 base Pals and 84 variants without duplicate names", () => {
  assert.equal(pals.length, 287);
  assert.equal(pals.filter((pal) => pal.number.endsWith("B")).length, 84);
  assert.equal(new Set(pals.map((pal) => pal.number)).size, pals.length);
  assert.equal(new Set(pals.map((pal) => normalizeName(pal.name))).size, pals.length);
  assert.equal(pals[0].name, "Lamball");
  assert.equal(pals.at(-1).name, "Panthalus");
});

test("every Pal has a bundled PNG portrait", async () => {
  for (const pal of pals) {
    const slug = pal.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const image = await readFile(new URL(`../images/pals/${slug}.png`, import.meta.url));
    assert.equal(image.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", pal.name);
    assert.notEqual(image.readUInt32BE(16), 131, `${pal.name} still has a framed icon`);
  }
});

test("guesses accept harmless punctuation and case but require variant names", () => {
  assert.equal(findPal("  FUACK-IGNIS! ", pals)?.number, "5B");
  assert.equal(findPal("Fuack", pals)?.number, "5");
  assert.equal(findPal("Fuack I", pals), undefined);
  assert.equal(isNearMiss("Lambal", pals), true);
  assert.equal(isNearMiss("unrelated", pals), false);
});

test("clock keeps the timed limit and freezes while paused", () => {
  const playing = { phase: "playing", startedAt: 1000, elapsedMs: 2000 };
  assert.equal(elapsedMs(playing, 4000), 5000);
  assert.equal(remainingMs(playing, 4000), TIMED_LIMIT_MS - 5000);
  assert.equal(elapsedMs({ ...playing, phase: "paused" }, 4000), 2000);
  assert.equal(formatTime(TIMED_LIMIT_MS), "20:00");
  assert.equal(formatTime(3661000), "01:01:01");
});
