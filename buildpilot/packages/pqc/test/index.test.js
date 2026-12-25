import assert from "node:assert/strict";
import * as nodeCrypto from "node:crypto";
import { test } from "node:test";
import {
  decapsulateAsync,
  encapsulateAsync,
  generateKemKeyPair,
  generateSignatureKeyPair,
  signMessage,
  verifyMessage,
} from "../src/index.js";

const supportsNativePqc = typeof nodeCrypto.encapsulate === "function";

test("rejects non-standard algorithm names", async () => {
  await assert.rejects(
    generateKemKeyPair({ algorithm: "custom-kem" }),
    /Unsupported key encapsulation algorithm/,
  );
  await assert.rejects(
    generateSignatureKeyPair({ algorithm: "custom-signature" }),
    /Unsupported signature algorithm/,
  );
});

test(
  "establishes matching ML-KEM shared keys",
  { skip: !supportsNativePqc && "Requires Node.js 24.7+ native ML-KEM support." },
  async () => {
    const { publicKey, privateKey } = await generateKemKeyPair();
    const encapsulated = await encapsulateAsync(publicKey);
    const decapsulated = await decapsulateAsync(
      privateKey,
      encapsulated.ciphertext,
    );

    assert.deepEqual(decapsulated, encapsulated.sharedKey);
  },
);

test(
  "signs and verifies messages with ML-DSA",
  { skip: !supportsNativePqc && "Requires Node.js 24.7+ native ML-DSA support." },
  async () => {
    const { publicKey, privateKey } = await generateSignatureKeyPair();
    const message = new TextEncoder().encode("BuildPilot signed message");
    const signature = signMessage(message, privateKey);

    assert.equal(verifyMessage(message, signature, publicKey), true);
    assert.equal(
      verifyMessage(new TextEncoder().encode("changed message"), signature, publicKey),
      false,
    );
  },
);

test("requires byte arrays for signed content", () => {
  assert.throws(() => signMessage("message", {}), /Uint8Array or Buffer/);
});

test(
  "explains when the current Node runtime lacks native post-quantum APIs",
  { skip: supportsNativePqc },
  async () => {
    await assert.rejects(
      generateKemKeyPair(),
      /requires Node\.js 24\.7\+ with native post-quantum crypto support/,
    );
  },
);
