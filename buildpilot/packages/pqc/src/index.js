import * as crypto from "node:crypto";

const kemAlgorithms = new Set(["ml-kem-512", "ml-kem-768", "ml-kem-1024"]);
const signatureAlgorithms = new Set(["ml-dsa-44", "ml-dsa-65", "ml-dsa-87"]);

function assertSupportedApi() {
  if (
    typeof crypto.encapsulate !== "function" ||
    typeof crypto.decapsulate !== "function"
  ) {
    throw new Error(
      "@buildpilot/pqc requires Node.js 24.7+ with native post-quantum crypto support.",
    );
  }
}

function assertAlgorithm(algorithm, allowedAlgorithms, operation) {
  if (!allowedAlgorithms.has(algorithm)) {
    throw new TypeError(`Unsupported ${operation} algorithm: ${algorithm}`);
  }
}

function generateKeyPairAsync(algorithm) {
  return new Promise((resolve, reject) => {
    crypto.generateKeyPair(algorithm, {}, (error, publicKey, privateKey) => {
      if (error) {
        reject(error);
        return;
      }
      resolve({ publicKey, privateKey });
    });
  });
}

function toBytes(value, label) {
  if (!(value instanceof Uint8Array)) {
    throw new TypeError(`${label} must be a Uint8Array or Buffer.`);
  }
  return Buffer.from(value);
}

function encapsulateAsync(publicKey) {
  assertSupportedApi();
  return new Promise((resolve, reject) => {
    crypto.encapsulate(publicKey, (error, result) => {
      if (error) {
        reject(error);
        return;
      }
      resolve({
        ciphertext: Buffer.from(result.ciphertext),
        sharedKey: Buffer.from(result.sharedKey),
      });
    });
  });
}

function decapsulateAsync(privateKey, ciphertext) {
  assertSupportedApi();
  const input = toBytes(ciphertext, "ciphertext");
  return new Promise((resolve, reject) => {
    crypto.decapsulate(privateKey, input, (error, sharedKey) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(Buffer.from(sharedKey));
    });
  });
}

async function generateKemKeyPair({ algorithm = "ml-kem-768" } = {}) {
  assertAlgorithm(algorithm, kemAlgorithms, "key encapsulation");
  assertSupportedApi();
  return generateKeyPairAsync(algorithm);
}

async function generateSignatureKeyPair({ algorithm = "ml-dsa-65" } = {}) {
  assertAlgorithm(algorithm, signatureAlgorithms, "signature");
  assertSupportedApi();
  return generateKeyPairAsync(algorithm);
}

function signMessage(message, privateKey) {
  const input = toBytes(message, "message");
  assertSupportedApi();
  return crypto.sign(null, input, privateKey);
}

function verifyMessage(message, signature, publicKey) {
  const input = toBytes(message, "message");
  const signed = toBytes(signature, "signature");
  assertSupportedApi();
  return crypto.verify(
    null,
    input,
    publicKey,
    signed,
  );
}

export {
  decapsulateAsync,
  encapsulateAsync,
  generateKemKeyPair,
  generateSignatureKeyPair,
  signMessage,
  verifyMessage,
};
