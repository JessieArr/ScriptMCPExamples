// Run with: node --experimental-strip-types --test examples/home-assistant/_read.test.ts
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import config from "./ha-config-get.ts";
import components from "./ha-components-list.ts";
import events from "./ha-events-list.ts";
import services from "./ha-services-list.ts";
import states from "./ha-states-list.ts";
import state from "./ha-state-get.ts";
import history from "./ha-history-get.ts";
import logbook from "./ha-logbook-get.ts";
import errorLog from "./ha-error-log-get.ts";
import camera from "./ha-camera-image-get.ts";
import calendars from "./ha-calendars-list.ts";
import calendarEvents from "./ha-calendar-events-list.ts";

Object.defineProperty(globalThis, "Deno", {
  configurable: true,
  value: { env: { get: (name: string) => ({ HA_URL: "http://ha.test:8123", HA_TOKEN: "test-token" })[name] } },
});

function mockFetch(t: TestContext, body: BodyInit = JSON.stringify({ example: true }), status = 200, contentType = "application/json") {
  const calls: { url: string; init: RequestInit }[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(body, { status, headers: { "Content-Type": contentType } });
  });
  return calls;
}

for (const [tool, path] of [
  [config, "config"], [components, "components"], [events, "events"],
  [services, "services"], [states, "states"], [calendars, "calendars"],
] as const) {
  test(`${tool.name} uses an authenticated read-only GET`, async t => {
    const calls = mockFetch(t);
    assert.deepEqual(await tool.run({}), { example: true });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, `http://ha.test:8123/api/${path}`);
    assert.equal(calls[0].init.method, "GET");
    assert.equal(calls[0].init.body, undefined);
    assert.equal(new Headers(calls[0].init.headers).get("Authorization"), "Bearer test-token");
    assert.equal(tool.annotations.readOnlyHint, true);
  });
}

test("state uses the entity-specific endpoint", async t => {
  const calls = mockFetch(t);
  await state.run({ entity_id: "light.kitchen" });
  assert.equal(calls[0].url, "http://ha.test:8123/api/states/light.kitchen");
});

const start = "2026-01-01T00:00:00+02:00";
const end = "2026-01-02T00:00:00+02:00";

test("history encodes period, filters, and presence-based flags", async t => {
  const calls = mockFetch(t, "[]");
  assert.deepEqual(await history.run({ timestamp: start, end_time: end, entity_ids: ["light.kitchen", "sensor.temperature"], minimal_response: true, no_attributes: true, significant_changes_only: false }), []);
  const url = new URL(calls[0].url);
  assert.equal(decodeURIComponent(url.pathname), `/api/history/period/${start}`);
  assert.equal(url.searchParams.get("filter_entity_id"), "light.kitchen,sensor.temperature");
  assert.equal(url.searchParams.get("end_time"), end);
  assert.equal(url.searchParams.get("minimal_response"), "true");
  assert.equal(url.searchParams.get("no_attributes"), "true");
  assert.equal(url.searchParams.has("significant_changes_only"), false);
  await history.run({});
  assert.equal(calls[1].url, "http://ha.test:8123/api/history/period");
});

test("logbook supports default and explicit periods and entity filter", async t => {
  const calls = mockFetch(t, "[]");
  await logbook.run({});
  await logbook.run({ timestamp: start, end_time: end, entity_id: "light.kitchen" });
  assert.equal(calls[0].url, "http://ha.test:8123/api/logbook");
  const url = new URL(calls[1].url);
  assert.equal(decodeURIComponent(url.pathname), `/api/logbook/${start}`);
  assert.equal(url.searchParams.get("entity"), "light.kitchen");
  assert.equal(url.searchParams.get("end_time"), end);
});

test("calendar events encode required date range", async t => {
  const calls = mockFetch(t, "[]");
  await calendarEvents.run({ entity_id: "calendar.personal", start, end });
  const url = new URL(calls[0].url);
  assert.equal(url.pathname, "/api/calendars/calendar.personal");
  assert.equal(url.searchParams.get("start"), start);
  assert.equal(url.searchParams.get("end"), end);
});

test("error log preserves plain text", async t => {
  const calls = mockFetch(t, "Example error\nSecond line", 200, "text/plain");
  assert.equal(await errorLog.run({}), "Example error\nSecond line");
  assert.equal(calls[0].url, "http://ha.test:8123/api/error_log");
});

test("camera returns JSON-safe base64 image data", async t => {
  const calls = mockFetch(t, new Uint8Array([0, 128, 255]), 200, "image/jpeg");
  assert.deepEqual(await camera.run({ entity_id: "camera.front_door" }), { mimeType: "image/jpeg", data: "AID/", encoding: "base64" });
  assert.equal(calls[0].url, "http://ha.test:8123/api/camera_proxy/camera.front_door");
});

test("invalid inputs fail before fetching", async t => {
  const calls = mockFetch(t);
  for (const entity_id of ["../config", "light.kitchen?x=1", "light.kitchen/extra", "", 42]) {
    await assert.rejects(state.run({ entity_id }));
  }
  await assert.rejects(state.run({}));
  await assert.rejects(config.run({ extra: true }));
  await assert.rejects(camera.run({ entity_id: "light.kitchen" }));
  await assert.rejects(camera.run({ entity_id: "cameraXfront_door" }));
  await assert.rejects(calendarEvents.run({ entity_id: "calendar.personal", start }));
  await assert.rejects(calendarEvents.run({ entity_id: "light.kitchen", start, end }));
  await assert.rejects(calendarEvents.run({ entity_id: "calendar.personal", start: end, end: start }));
  for (const timestamp of ["yesterday", "2026-01-01", "2026-01-01T00:00:00", "2026-99-99T00:00:00Z"]) {
    await assert.rejects(history.run({ timestamp }));
  }
  await assert.rejects(history.run({ entity_ids: [] }));
  await assert.rejects(history.run({ entity_ids: ["../bad"] }));
  await assert.rejects(history.run({ no_attributes: "true" }));
  assert.equal(calls.length, 0);
});

for (const status of [400, 401, 403, 404, 500]) {
  test(`HTTP ${status} produces an actionable error`, async t => {
    mockFetch(t, JSON.stringify({ message: "test failure" }), status);
    await assert.rejects(state.run({ entity_id: "light.kitchen" }), new RegExp(`${status}.*test failure`));
    await assert.rejects(camera.run({ entity_id: "camera.front_door" }), new RegExp(`${status}.*test failure`));
  });
}

test("invalid JSON and non-image camera responses are rejected", async t => {
  mockFetch(t, "not JSON", 200, "text/plain");
  await assert.rejects(config.run({}), /invalid JSON/);
  await assert.rejects(camera.run({ entity_id: "camera.front_door" }), /non-image/);
});

test("network failures propagate without exposing credentials", async t => {
  t.mock.method(globalThis, "fetch", async () => { throw new Error("connection failed"); });
  await assert.rejects(config.run({}), /Home Assistant request failed: connection failed/);
});
