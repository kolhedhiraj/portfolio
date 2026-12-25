import assert from "node:assert/strict";
import test from "node:test";
import {
  detectDeviceCapabilities,
  requestDeviceCapability,
  requestMediaStream,
} from "../src/index.js";

test("detects browser capabilities without requesting permissions", () => {
  let requested = false;
  const navigatorObject = {
    bluetooth: {
      requestDevice() {
        requested = true;
      },
    },
    mediaDevices: {
      getUserMedia() {
        requested = true;
      },
    },
  };

  assert.deepEqual(detectDeviceCapabilities(navigatorObject, true), {
    secureContext: true,
    bluetooth: true,
    hid: false,
    serial: false,
    usb: false,
    camera: true,
    geolocation: false,
    webgpu: false,
  });
  assert.equal(requested, false);
});

test("requests hardware or media only when explicitly invoked", async () => {
  const options = { filters: [{ name: "test device" }] };
  const constraints = { audio: false, video: true };
  const navigatorObject = {
    bluetooth: {
      requestDevice(value) {
        assert.equal(value, options);
        return Promise.resolve("device");
      },
    },
    mediaDevices: {
      getUserMedia(value) {
        assert.equal(value, constraints);
        return Promise.resolve("stream");
      },
    },
  };

  assert.equal(
    await requestDeviceCapability("bluetooth", options, { navigatorObject }),
    "device",
  );
  assert.equal(
    await requestMediaStream(constraints, { navigatorObject }),
    "stream",
  );
  assert.throws(
    () => requestDeviceCapability("serial", {}, { navigatorObject }),
    /does not support serial/,
  );
  assert.throws(
    () => requestMediaStream(undefined, { navigatorObject }),
    /explicit constraints/,
  );
});
