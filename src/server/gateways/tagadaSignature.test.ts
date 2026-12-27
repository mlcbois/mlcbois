import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { verifyTagadaSignature } from "./tagadaSignature";

const SECRET = "whsec_test";
const BODY = '{"id":"evt_1","type":"payment/succeeded","data":{}}';
const sign = (body: string, secret = SECRET) =>
  `sha256=${createHmac("sha256", secret).update(body, "utf8").digest("hex")}`;

test("accepte une signature correcte", () => {
  assert.equal(verifyTagadaSignature(BODY, sign(BODY), SECRET), true);
});

test("refuse un corps modifié", () => {
  assert.equal(verifyTagadaSignature(BODY.replace("evt_1", "evt_2"), sign(BODY), SECRET), false);
});

test("refuse un autre secret", () => {
  assert.equal(verifyTagadaSignature(BODY, sign(BODY, "autre"), SECRET), false);
});

test("refuse un en-tête absent ou mal formé", () => {
  assert.equal(verifyTagadaSignature(BODY, null, SECRET), false);
  assert.equal(verifyTagadaSignature(BODY, "md5=abc", SECRET), false);
  assert.equal(verifyTagadaSignature(BODY, sign(BODY).slice(0, -2), SECRET), false);
});
