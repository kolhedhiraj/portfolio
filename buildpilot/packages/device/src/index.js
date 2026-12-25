const deviceApis = Object.freeze({
  bluetooth: ["bluetooth", "requestDevice"],
  hid: ["hid", "requestDevice"],
  serial: ["serial", "requestPort"],
  usb: ["usb", "requestDevice"],
});

export function detectDeviceCapabilities(
  navigatorObject = globalThis.navigator,
  secureContext = globalThis.isSecureContext === true,
) {
  return Object.freeze({
    secureContext,
    bluetooth: typeof navigatorObject?.bluetooth?.requestDevice === "function",
    hid: typeof navigatorObject?.hid?.requestDevice === "function",
    serial: typeof navigatorObject?.serial?.requestPort === "function",
    usb: typeof navigatorObject?.usb?.requestDevice === "function",
    camera: typeof navigatorObject?.mediaDevices?.getUserMedia === "function",
    geolocation:
      typeof navigatorObject?.geolocation?.getCurrentPosition === "function",
    webgpu: typeof navigatorObject?.gpu?.requestAdapter === "function",
  });
}

export function requestDeviceCapability(
  capability,
  options,
  { navigatorObject = globalThis.navigator } = {},
) {
  if (typeof capability !== "string" || !Object.hasOwn(deviceApis, capability)) {
    throw new TypeError(
      `Unsupported device capability: ${String(capability)}.`,
    );
  }

  const [apiName, methodName] = deviceApis[capability];
  const api = navigatorObject?.[apiName];
  if (typeof api?.[methodName] !== "function") {
    throw new Error(`The browser does not support ${capability} access.`);
  }
  if (options == null || typeof options !== "object" || Array.isArray(options)) {
    throw new TypeError(`${capability} access requires explicit options.`);
  }

  return api[methodName](options);
}

export function requestMediaStream(
  constraints,
  { navigatorObject = globalThis.navigator } = {},
) {
  if (
    constraints == null ||
    typeof constraints !== "object" ||
    Array.isArray(constraints)
  ) {
    throw new TypeError("Media access requires explicit constraints.");
  }

  const getUserMedia = navigatorObject?.mediaDevices?.getUserMedia;
  if (typeof getUserMedia !== "function") {
    throw new Error("The browser does not support media-device access.");
  }
  return getUserMedia.call(navigatorObject.mediaDevices, constraints);
}
