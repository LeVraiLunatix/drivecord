// Injected before the site's scripts. The Android WebView has no Media Session and no screen
// wake lock: provide both, backed by ShellPlugin, so the web code works unchanged.
(() => {
  const call = (method, options) =>
    Promise.resolve(window.Capacitor?.Plugins?.DrivecordShell?.[method](options)).catch(() => {});

  const handlers = {};
  let metadata = null;
  let state = "none";
  let position = null;
  const push = () =>
    call("media", {
      state,
      title: metadata?.title ?? "",
      artist: metadata?.artist ?? "",
      duration: position?.duration ?? 0,
      position: position?.position ?? 0,
      rate: position?.playbackRate ?? 1,
    });

  window.MediaMetadata = class {
    constructor(init = {}) { Object.assign(this, init); }
  };
  Object.defineProperty(navigator, "mediaSession", {
    configurable: true,
    value: {
      get metadata() { return metadata; },
      set metadata(value) { metadata = value; position = null; push(); },
      get playbackState() { return state; },
      set playbackState(value) { state = value; push(); },
      setActionHandler(action, handler) {
        if (handler) handlers[action] = handler;
        else delete handlers[action];
      },
      setPositionState(value) { position = value ?? null; push(); },
    },
  });
  window.__dcMediaAction = (action, seekTime) => handlers[action]?.({ action, seekTime, seekOffset: 10 });

  Object.defineProperty(navigator, "wakeLock", {
    configurable: true,
    value: {
      async request() {
        await call("keepAwake", { on: true });
        return { released: false, release: () => call("keepAwake", { on: false }) };
      },
    },
  });
})();
