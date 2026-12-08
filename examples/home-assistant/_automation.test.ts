// Run with: node --experimental-strip-types --test examples/home-assistant/_automation.test.ts
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import list from "./ha-automation-list.ts";
import get from "./ha-automation-get.ts";
import create from "./ha-automation-create.ts";
import update from "./ha-automation-update.ts";
import remove from "./ha-automation-delete.ts";
import { automationWriteInputSchema, validateAutomationInput } from "./_automation.ts";

const config = {
  alias: "Evening light",
  triggers: [{ trigger: "sun", event: "sunset" }],
  actions: [{ action: "light.turn_on", target: { entity_id: "light.kitchen" } }],
  mode: "single",
};

// Fake credentials only; every network call is intercepted.
Object.defineProperty(globalThis, "Deno", {
  configurable: true,
  value: { env: { get: (name: string) => {
    const env: Record<string, string> = {
      HA_URL: "http://ha.test:8123",
      HA_TOKEN: "test-token",
    };
    return env[name];
  } } },
});

function mockFetch(t: TestContext, body: unknown, status = 200) {
  const calls: { url: string; init: RequestInit }[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status });
  });
  return calls;
}

test("list filters automation entities and exposes configuration IDs", async (t) => {
  const calls = mockFetch(t, [
    { entity_id: "light.kitchen", state: "on" },
    { entity_id: "automation.evening", state: "on", attributes: { id: "evening", friendly_name: "Evening" } },
    { entity_id: "automation.no_id", state: "off", attributes: {} },
  ]);
  assert.deepEqual(await list.run({}), [
    { entity_id: "automation.evening", id: "evening", alias: "Evening", state: "on" },
    { entity_id: "automation.no_id", id: null, alias: null, state: "off" },
  ]);
  assert.equal(calls[0].url, "http://ha.test:8123/api/states");
});

test("get uses configuration endpoint and bearer authentication", async (t) => {
  const calls = mockFetch(t, config);
  assert.deepEqual(await get.run({ id: "evening" }), { id: "evening", config });
  assert.equal(calls[0].url, "http://ha.test:8123/api/config/automation/config/evening");
  assert.equal(calls[0].init.method, "GET");
  assert.equal(new Headers(calls[0].init.headers).get("Authorization"), "Bearer test-token");
});

for (const tool of [create, update]) {
  test(`${tool.name} posts the complete configuration without extra requests`, async (t) => {
    const calls = mockFetch(t, { result: "ok" });
    assert.deepEqual(await tool.run({ id: "evening", config }), {
      id: "evening", status: 200, result: { result: "ok" },
    });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].init.method, "POST");
    assert.equal(calls[0].url, "http://ha.test:8123/api/config/automation/config/evening");
    assert.deepEqual(JSON.parse(calls[0].init.body as string), config);
  });
}

test("delete sends DELETE without a body", async (t) => {
  const calls = mockFetch(t, { result: "ok" });
  await remove.run({ id: "evening" });
  assert.equal(calls[0].init.method, "DELETE");
  assert.equal(calls[0].init.body, undefined);
});

test("schema accepts modern, legacy, and blueprint configurations", () => {
  for (const value of [
    config,
    { trigger: [], condition: "{{ true }}", action: [{ service: "light.turn_on" }] },
    { use_blueprint: { path: "homeassistant/motion_light.yaml", input: {} } },
    { ...config, id: "evening", max: 2, initial_state: true },
  ]) validateAutomationInput({ id: "evening", config: value }, automationWriteInputSchema);
});

test("invalid schema inputs are rejected before network access", async (t) => {
  const calls = mockFetch(t, {});
  for (const value of [
    null, [], {}, { actions: [] }, { triggers: [] },
    { ...config, mode: "invalid" }, { ...config, max: 0 },
    { ...config, max: 1.5 }, { ...config, actions: ["not an action"] },
    { ...config, alias: 123 }, { ...config, unknown: true },
    { use_blueprint: {} }, { use_blueprint: { path: "" } },
    { ...config, id: "different" },
  ]) {
    await assert.rejects(create.run({ id: "evening", config: value as Record<string, unknown> }));
  }
  for (const id of ["", "../bad", "automation.evening", "with/slash", "bad?query"]) {
    await assert.rejects(get.run({ id }));
    await assert.rejects(remove.run({ id }));
  }
  await assert.rejects(list.run({ extra: true }));
  assert.equal(calls.length, 0);
});

for (const status of [400, 401, 403, 404, 500]) {
  test(`HTTP ${status} is reported with HA's validation details`, async (t) => {
    mockFetch(t, { message: "test failure" }, status);
    await assert.rejects(update.run({ id: "evening", config }), new RegExp(`${status}.*test failure`));
  });
}

test("malformed list response is rejected", async (t) => {
  mockFetch(t, {});
  await assert.rejects(list.run({}), /invalid states response/);
});
