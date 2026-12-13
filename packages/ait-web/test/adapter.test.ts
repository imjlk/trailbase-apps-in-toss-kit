import { expect, test } from "bun:test";
import { createAppsInTossWebAdapter, type AppsInTossWebSdk } from "../src/index";

const available = <T extends (...args: any[]) => any>(fn: T, supported = true) => Object.assign(fn, { isSupported: () => supported });
function fixture() {
  const values = new Map<string, string>();
  const api = {
    Storage: { getItem: async (key: string) => values.get(key) ?? null,
      setItem: async (key: string, value: string) => { values.set(key, value); }, removeItem: async (key: string) => { values.delete(key); } },
    TossAuth: { login: async () => ({ authorizationCode: "one-time-code", referrer: "SANDBOX" }) },
    User: { getAnonymousKey: available(async () => ({ type: "HASH", hash: "synthetic" })) },
    Notification: { requestAgreement: available((options: any) => { options.onEvent({ type: "newAgreement" }); return () => {}; }) },
    IAP: { getPendingOrders: available(async () => ({ orders: [{ orderId: "pending", status: "UNKNOWN" }] })),
      completeProductGrant: available(async () => false), getProductItemList: available(async () => ({ products: [] })),
      getSubscriptionInfo: available(async () => ({ subscription: { status: "FUTURE_STATUS" } })) },
    Share: { createLink: async ({ path }: { path: string }) => path, sendMessage: async () => {} },
  };
  const make = (timeout = 1000) => createAppsInTossWebAdapter({ appKey: "sample", eventTimeoutMs: timeout, loadSdk: async () => api as unknown as AppsInTossWebSdk });
  return { api, values, make };
}

test("construction is lazy and SDK Storage preserves existing namespaced values", async () => {
  let loads = 0; const f = fixture(); f.values.set("sample.session", "existing-sdk-value");
  const adapter = createAppsInTossWebAdapter({ appKey: "sample", loadSdk: async () => { loads++; return f.api as unknown as AppsInTossWebSdk; } });
  expect(loads).toBe(0);
  expect(await adapter.storage.getItem("session")).toBe("existing-sdk-value");
  await adapter.storage.setItem("session", "next"); expect(f.values.get("sample.session")).toBe("next");
  await adapter.storage.removeItem("session"); expect(await adapter.storage.getItem("session")).toBeNull();
  expect(loads).toBe(1);
});

test("anonymous authentication codes are fresh and never fall back to identity lookup", async () => {
  const f = fixture();
  let issued = 0;
  Object.assign(f.api.User, { createAnonymousKeyAuthCode: available(async function(this: typeof f.api.User) {
    expect(this).toBe(f.api.User);
    return { code: `one-time-${++issued}`, expiresIn: 300 };
  }) });
  const adapter = f.make();
  expect(await adapter.createAnonymousKeyAuthCode()).toEqual({ code: "one-time-1", expiresIn: 300 });
  expect(await adapter.createAnonymousKeyAuthCode()).toEqual({ code: "one-time-2", expiresIn: 300 });
  (f.api.User as any).createAnonymousKeyAuthCode = undefined;
  f.api.User.getAnonymousKey = available(async () => { throw new Error("hash fallback must not run"); });
  await expect(adapter.createAnonymousKeyAuthCode()).rejects.toMatchObject({ code: "UNSUPPORTED" });
  (f.api.User as any).createAnonymousKeyAuthCode = available(async () => ({ code: "private-code", expiresIn: 0 }));
  try { await adapter.createAnonymousKeyAuthCode(); throw new Error("unexpected success"); }
  catch (error) { expect(error).toMatchObject({ code: "INVALID_RESULT" }); expect(String(error)).not.toContain("private-code"); }
  (f.api.User as any).createAnonymousKeyAuthCode = available(async () => { throw new Error("must not run"); }, false);
  await expect(adapter.createAnonymousKeyAuthCode()).rejects.toMatchObject({ code: "UNSUPPORTED" });
});

test("real sandbox login is preserved and SDK failures never fabricate identities", async () => {
  const f = fixture(); const adapter = f.make();
  expect(await adapter.login()).toEqual({ authorizationCode: "one-time-code", referrer: "SANDBOX" });
  expect(await adapter.anonymousHash()).toBe("ait:synthetic");
  f.api.User.getAnonymousKey = available(async () => ({ type: "HASH", hash: "ait:already" }));
  expect(await adapter.anonymousHash()).toBe("ait:already");
  f.api.TossAuth.login = async () => { throw new Error("PRIVATE-CANARY"); };
  try { await adapter.login(); throw new Error("expected error"); } catch (error) {
    expect((error as Error).message).toBe("Apps in Toss Web login: SDK_ERROR");
  }
  f.api.User.getAnonymousKey = available(async () => ({ type: "HASH", hash: "ait:" }));
  await expect(adapter.anonymousHash()).rejects.toMatchObject({ code: "INVALID_RESULT" });
  f.api.User.getAnonymousKey = available(async () => ({ type: "HASH", hash: "ait: padded" }));
  await expect(adapter.anonymousHash()).rejects.toMatchObject({ code: "INVALID_RESULT" });
});

test("login keeps the SDK's own failure code and reports a closed consent screen as a cancellation", async () => {
  const f = fixture(); const adapter = f.make();
  const failWith = (fields: Record<string, unknown>) => {
    f.api.TossAuth.login = async () => { throw Object.assign(new Error("PRIVATE-CANARY message"), fields); };
  };
  // Toss 5.288.0+ names a closed consent screen LOGIN_NOT_COMPLETED; older apps use LOGIN_CODE_NOT_EXIST.
  for (const [fields, provider] of [[{ errorCode: "LOGIN_NOT_COMPLETED" }, "LOGIN_NOT_COMPLETED"], [{ code: "LOGIN_CODE_NOT_EXIST" }, "LOGIN_CODE_NOT_EXIST"]] as const) {
    failWith(fields);
    await expect(adapter.login()).rejects.toMatchObject({ name: "WebAdapterError", code: "USER_CANCELED", operation: "login", providerCode: provider });
  }
  failWith({ errorCode: "LOGIN_NETWORK_ERROR", code: "BRIDGE" });
  await expect(adapter.login()).rejects.toMatchObject({ code: "SDK_ERROR", providerCode: "LOGIN_NETWORK_ERROR" });
  failWith({ code: "APP_BRIDGE_THROTTLED" });
  await expect(adapter.login()).rejects.toMatchObject({ code: "SDK_ERROR", providerCode: "APP_BRIDGE_THROTTLED" });
  // Anything that is not an uppercase identifier is dropped, never echoed.
  for (const fields of [{ code: "user@example.com" }, { errorCode: "lowercase_code" }, { code: 42 }, {}]) {
    failWith(fields);
    try { await adapter.login(); throw new Error("expected error"); } catch (error) {
      expect(error).toMatchObject({ code: "SDK_ERROR" });
      expect((error as { providerCode?: string }).providerCode).toBeUndefined();
      expect(String(error)).not.toContain("PRIVATE-CANARY");
      expect(String(error)).not.toContain("example.com");
    }
  }
});

test("notification agreement failures keep the SDK's own code", async () => {
  const f = fixture();
  f.api.Notification.requestAgreement = available((options: any) => { options.onError(Object.assign(new Error("PRIVATE-CANARY"), { code: "AGREEMENT_FAILED" })); return () => {}; });
  await expect(f.make().requestNotificationAgreement("template")).rejects.toMatchObject({ code: "SDK_ERROR", providerCode: "AGREEMENT_FAILED" });
});

test("per-method availability rejects before invoking a native feature", async () => {
  const f = fixture(); let calls = 0;
  f.api.User.getAnonymousKey = available(async () => { calls++; return { type: "HASH", hash: "unexpected" }; }, false);
  await expect(f.make().anonymousHash()).rejects.toMatchObject({ code: "UNSUPPORTED" });
  expect(calls).toBe(0);
  const missing = createAppsInTossWebAdapter({ appKey: "sample", loadSdk: async () => ({}) as AppsInTossWebSdk });
  await expect(missing.login()).rejects.toMatchObject({ code: "UNSUPPORTED" });
  const unavailable = createAppsInTossWebAdapter({ appKey: "sample", loadSdk: async () => { throw new Error("SDK absent"); } });
  await expect(unavailable.anonymousHash()).rejects.toMatchObject({ code: "UNSUPPORTED" });
});

test("notification rejection is not opt-in and synchronous duplicate events clean up once", async () => {
  const f = fixture(); let cleanups = 0;
  f.api.Notification.requestAgreement = available((options: any) => {
    expect(options.options.templateCode).toBe("reminder");
    options.onEvent({ type: "agreementRejected" }); options.onEvent({ type: "newAgreement" });
    return () => { cleanups++; };
  });
  expect(await f.make().requestNotificationAgreement("reminder")).toEqual({ result: "agreementRejected", status: "OPTED_OUT", source: "apps_in_toss_sdk", template_code: "reminder", templateCode: "reminder" });
  expect(cleanups).toBe(1);
});

test("stalled events time out and clean up; unknown notification results fail closed", async () => {
  const f = fixture(); let cleanups = 0;
  f.api.Notification.requestAgreement = available(() => () => { cleanups++; });
  await expect(f.make(5).requestNotificationAgreement("reminder")).rejects.toMatchObject({ code: "TIMEOUT" });
  expect(cleanups).toBe(1);
  f.api.Notification.requestAgreement = available((options: any) => { options.onEvent({ type: "future" }); return () => { cleanups++; }; });
  await expect(f.make().requestNotificationAgreement("reminder")).rejects.toMatchObject({ code: "INVALID_RESULT" });
  expect(cleanups).toBe(2);
});

test("purchase uses sku and the caller's server grant callback; subscriptions keep IDs", async () => {
  const f = fixture(); let cleanups = 0; const grants: unknown[] = [];
  const iap = f.api.IAP as any;
  iap.createOneTimePurchaseOrder = available((options: any) => {
    expect(options.options.sku).toBe("coins"); expect(options.options.productId).toBeUndefined();
    void Promise.resolve(options.options.processProductGrant({ orderId: "one" })).then((granted: boolean) => {
      expect(granted).toBe(true); options.onEvent({ type: "success", data: { orderId: "one" } });
    });
    return () => { cleanups++; };
  });
  iap.createSubscriptionPurchaseOrder = available((options: any) => {
    expect(options.options.sku).toBe("monthly"); expect(options.options.offerId).toBe("intro");
    void Promise.resolve(options.options.processProductGrant({ orderId: "sub", subscriptionId: "subscription" })).then(() => options.onEvent({ type: "success", data: { orderId: "sub" } }));
    return () => { cleanups++; };
  });
  const adapter = f.make(); const processProductGrant = async (input: unknown) => { grants.push(input); return true; };
  expect((await adapter.purchase({ sku: "coins", processProductGrant })).orderId).toBe("one");
  expect((await adapter.subscribe({ sku: "monthly", offerId: "intro", processProductGrant })).orderId).toBe("sub");
  expect(grants).toEqual([{ orderId: "one" }, { orderId: "sub", subscriptionId: "subscription" }]);
  expect(cleanups).toBe(2);
});

test("pending/future states and false completion acknowledgements are preserved", async () => {
  const adapter = fixture().make();
  expect(await adapter.getPendingOrders()).toEqual({ orders: [{ orderId: "pending", status: "UNKNOWN" }] });
  expect(await adapter.getSubscriptionInfo("sub")).toEqual({ subscription: { status: "FUTURE_STATUS" } });
  expect(await adapter.completeProductGrant("pending")).toBe(false);
  expect(await adapter.createShareLink("intoss://sample/invite")).toBe("intoss://sample/invite");
  await expect(adapter.createShareLink("https://example.test")).rejects.toMatchObject({ code: "INVALID_INPUT" });
});

test("failed backend grant is not replaced with a successful client fallback", async () => {
  const f = fixture(); let grants = 0; let cleanups = 0;
  (f.api.IAP as any).createOneTimePurchaseOrder = available((options: any) => {
    void Promise.resolve(options.options.processProductGrant({ orderId: "unverified" })).then((result: boolean) => {
      expect(result).toBe(false); options.onError(new Error("backend did not grant"));
    });
    return () => { cleanups++; };
  });
  await expect(f.make().purchase({ sku: "coins", processProductGrant: async () => { grants++; return false; } })).rejects.toMatchObject({ code: "SDK_ERROR" });
  expect(grants).toBe(1); expect(cleanups).toBe(1);
  await expect(f.make().purchase({ sku: "coins", processProductGrant: async () => { throw new Error("PRIVATE-CANARY"); } })).rejects.toMatchObject({ code: "SDK_ERROR" });
  expect(cleanups).toBe(2);
});

test("a void disposer does not discard later agreement events", async () => {
  const f = fixture();
  (f.api.Notification as any).requestAgreement = available((options: any) => {
    setTimeout(() => options.onEvent({ type: "alreadyAgreed" }), 1);
  });
  expect((await f.make().requestNotificationAgreement("reminder")).status).toBe("OPTED_IN");
});

test("purchase success requires a usable original order ID and preserves native metadata", async () => {
  const f = fixture();
  const setResult = (data: unknown) => {
    (f.api.IAP as any).createOneTimePurchaseOrder = available((options: any) => {
      setTimeout(() => {
        options.onEvent({ type: "success", data });
        const id = (data as any)?.orderId ?? (data as any)?.order_id;
        if (typeof id === "string") void options.options.processProductGrant({ orderId: id });
      }, 1);
      // An absent SDK disposer is tolerated for the purchase bridge too.
    });
  };
  for (const value of [undefined, {}, { orderId: "" }, { orderId: 4 }, { orderId: " padded " }]) {
    setResult(value);
    await expect(f.make().purchase({ sku: "coins", processProductGrant: async () => true })).rejects.toMatchObject({ code: "INVALID_RESULT" });
  }
  setResult({ order_id: "original", displayName: "Coins", amount: 100 });
  expect(await f.make().purchase({ sku: "coins", processProductGrant: async () => true })).toMatchObject({ orderId: "original", amount: 100 });
});

test("future string login referrers reach the backend unchanged", async () => {
  const f = fixture(); f.api.TossAuth.login = async () => ({ authorizationCode: "real-code", referrer: "FUTURE_FLOW" });
  expect(await f.make().login()).toEqual({ authorizationCode: "real-code", referrer: "FUTURE_FLOW" });
});

for (const subscription of [false, true]) {
  for (const granted of [false, true]) {
    test(`${subscription ? "subscription" : "purchase"} waits for backend ${granted} after early SDK success`, async () => {
      const f = fixture(); let settleGrant!: (value: boolean) => void; let cleanups = 0; let backendCalls = 0;
      const deferred = new Promise<boolean>(resolve => { settleGrant = resolve; });
      const method = subscription ? "createSubscriptionPurchaseOrder" : "createOneTimePurchaseOrder";
      (f.api.IAP as any)[method] = available((options: any) => {
        void options.options.processProductGrant({ orderId: "same-order" });
        void options.options.processProductGrant({ orderId: "same-order" });
        options.onEvent({ type: "success", data: { orderId: "same-order" } });
        return () => { cleanups++; };
      });
      const adapter = f.make(); const input = { sku: "sku", processProductGrant: () => { backendCalls++; return deferred; } };
      const result = subscription ? adapter.subscribe(input) : adapter.purchase(input);
      let settled = false; void result.then(() => { settled = true; }, () => { settled = true; });
      await new Promise(resolve => setTimeout(resolve, 1));
      expect(settled).toBe(false); expect(cleanups).toBe(0); expect(backendCalls).toBe(1);
      settleGrant(granted);
      if (granted) expect((await result).orderId).toBe("same-order");
      else await expect(result).rejects.toMatchObject({ code: "SDK_ERROR" });
      expect(cleanups).toBe(1);
    });
  }
}

test("a different order's grant cannot complete a success event", async () => {
  const f = fixture(); let backendCalls = 0;
  (f.api.IAP as any).createOneTimePurchaseOrder = available((options: any) => {
    options.onEvent({ type: "success", data: { orderId: "other" } });
    void options.options.processProductGrant({ orderId: "original" });
    return () => {};
  });
  await expect(f.make().purchase({ sku: "sku", processProductGrant: async () => { backendCalls++; return true; } })).rejects.toMatchObject({ code: "INVALID_RESULT" });
  expect(backendCalls).toBe(0);
});

test("timeout prevents new late grants even if the SDK supplies no disposer", async () => {
  const f = fixture(); let callback: any; let backendCalls = 0;
  (f.api.IAP as any).createOneTimePurchaseOrder = available((options: any) => { callback = options.options.processProductGrant; });
  await expect(f.make(5).purchase({ sku: "sku", processProductGrant: async () => { backendCalls++; return true; } })).rejects.toMatchObject({ code: "TIMEOUT" });
  expect(await callback({ orderId: "late" })).toBe(false); expect(backendCalls).toBe(0);
});

test("queued grant IDs cannot be changed by SDK mutation", async () => {
  const f = fixture(); const seen: unknown[] = [];
  (f.api.IAP as any).createOneTimePurchaseOrder = available((options: any) => {
    const input = { orderId: "original" };
    void options.options.processProductGrant(input);
    input.orderId = "mutated";
    options.onEvent({ type: "success", data: { orderId: "original" } });
    return () => {};
  });
  const result = await f.make().purchase({ sku: "sku", processProductGrant: async input => { seen.push(input); return true; } });
  expect(result.orderId).toBe("original"); expect(seen).toEqual([{ orderId: "original" }]);
});

test("SDK startup errors stop queued new grants", async () => {
  const f = fixture(); let calls = 0;
  (f.api.IAP as any).createOneTimePurchaseOrder = available((options: any) => {
    void options.options.processProductGrant({ orderId: "queued" });
    throw new Error("SDK startup failed");
  });
  await expect(f.make().purchase({ sku: "sku", processProductGrant: async () => { calls++; return true; } })).rejects.toMatchObject({ code: "SDK_ERROR" });
  expect(calls).toBe(0);
});

for (const completed of [false, true]) {
  test(`different subscription IDs cannot reuse a ${completed ? "completed" : "pending"} grant`, async () => {
    const f = fixture(); let sdk: any; const seen: unknown[] = [];
    let settleGrant!: (value: boolean) => void;
    const deferred = new Promise<boolean>(resolve => { settleGrant = resolve; });
    (f.api.IAP as any).createSubscriptionPurchaseOrder = available((options: any) => { sdk = options; });
    const result = f.make().subscribe({ sku: "sku", processProductGrant: input => { seen.push(input); return deferred; } });
    const outcome = result.then(value => ({ value }), error => ({ error }));
    await new Promise(resolve => setTimeout(resolve, 1));
    const original = { orderId: "order", subscriptionId: "subscription-a" };
    const first = sdk.options.processProductGrant(original);
    await Promise.resolve();
    sdk.onEvent({ type: "success", data: { orderId: "order" } });
    if (completed) { settleGrant(true); await result; }
    expect(await sdk.options.processProductGrant({ ...original, subscriptionId: "subscription-b" })).toBe(false);
    settleGrant(true);
    expect(await first).toBe(true);
    if (completed) {
      expect(await sdk.options.processProductGrant(original)).toBe(true);
      expect(await outcome).toMatchObject({ value: { orderId: "order" } });
    } else expect(await outcome).toMatchObject({ error: { code: "INVALID_RESULT" } });
    expect(seen).toEqual([original]);
  });
}

for (const subscription of [false, true]) {
  test(`explicit ${subscription ? "subscription" : "purchase"} cancellation settles and disposes immediately`, async () => {
    const f = fixture(); let cleanup = 0; let grants = 0; let grant: any;
    const method = subscription ? "createSubscriptionPurchaseOrder" : "createOneTimePurchaseOrder";
    (f.api.IAP as any)[method] = available((options: any) => {
      grant = options.options.processProductGrant;
      options.onError({ code: "USER_CANCELED", message: "PRIVATE-CANARY" });
      return () => { cleanup++; };
    });
    const adapter = f.make();
    const input = { sku: "sku", processProductGrant: async () => { grants++; return true; } };
    const outcome = subscription ? adapter.subscribe(input) : adapter.purchase(input);
    await expect(outcome).rejects.toMatchObject({ code: "USER_CANCELED", providerCode: "USER_CANCELED" });
    await expect(outcome).rejects.not.toThrow("PRIVATE-CANARY");
    expect(cleanup).toBe(1);
    expect(await grant({ orderId: "late" })).toBe(false);
    expect(grants).toBe(0);
  });
}
test("an error after a grant started remains eligible for purchase recovery", async () => {
  const f = fixture();
  (f.api.IAP as any).createOneTimePurchaseOrder = available((options: any) => {
    void options.options.processProductGrant({orderId:"paid"});
    options.onError({code:"USER_CANCELED"});
    return () => {};
  });
  await expect(f.make().purchase({sku:"sku",processProductGrant:async()=>true})).rejects.toMatchObject({code:"SDK_ERROR",providerCode:"USER_CANCELED"});
});
test("a purchase SDK error keeps its provider code and drops anything else", async () => {
  for (const [error, providerCode] of [[{code:"PRODUCT_NOT_GRANTED_BY_PARTNER"},"PRODUCT_NOT_GRANTED_BY_PARTNER"],[{code:"secret value"},undefined],["PRIVATE-CANARY",undefined]] as const) {
    const f = fixture();
    (f.api.IAP as any).createOneTimePurchaseOrder = available((options: any) => { options.onError(error); return () => {}; });
    const outcome = f.make().purchase({sku:"sku",processProductGrant:async()=>true});
    await expect(outcome).rejects.toMatchObject({code:"SDK_ERROR"});
    expect((await outcome.catch(e => e)).providerCode).toBe(providerCode);
  }
});
