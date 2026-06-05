// ─── Fix 1: __FUSEBOX_REACT_DEVTOOLS_DISPATCHER__ ────────────────────────────
(function () {
  var props = [
    '__FUSEBOX_REACT_DEVTOOLS_DISPATCHER__',
    '__REACT_DEVTOOLS_GLOBAL_HOOK__',
  ];
  props.forEach(function (prop) {
    try {
      var existing = global[prop];
      Object.defineProperty(global, prop, {
        configurable: true,
        writable: true,
        value: existing,
      });
    } catch (_e) {}
  });
})();

// ─── Fix 2: Silence known Fabric/New-Architecture JS errors ───────────────────
(function () {
  try {
    var _origHandler = ErrorUtils.getGlobalHandler();
    ErrorUtils.setGlobalHandler(function (error, isFatal) {
      var msg = (error && error.message) ? error.message : String(error);
      if (msg.indexOf('Animated node') !== -1) return;
      if (msg.indexOf('Unsupported top level event type') !== -1) return;
      if (_origHandler) _origHandler(error, isFatal);
    });
  } catch (_e) {}
})();

// ─── Fix 3: Silence Fabric event errors from console.error ───────────────────
(function () {
  try {
    var _origConsoleError = console.error;
    console.error = function () {
      var msg = arguments[0] ? String(arguments[0]) : '';
      if (msg.indexOf('Unsupported top level event type') !== -1) return;
      if (msg.indexOf('Animated node') !== -1) return;
      _origConsoleError.apply(console, arguments);
    };
  } catch (_e) {}
})();

// ─── Fix 3: Completely prevent LogBox from mounting (avoids Animated.Image crash) ──
(function () {
  // Step A: ignore all log display
  try {
    var LogBoxModule = require('react-native/Libraries/LogBox/LogBox');
    var LogBox = LogBoxModule && (LogBoxModule.default || LogBoxModule);
    if (LogBox) {
      if (typeof LogBox.ignoreAllLogs === 'function') LogBox.ignoreAllLogs(true);
      if (typeof LogBox.uninstall === 'function') LogBox.uninstall();
    }
  } catch (_e) {}

  // Step B: make LogBoxData.install() a no-op so LogBox UI never mounts
  try {
    var LBData = require('react-native/Libraries/LogBox/LogBoxData');
    var data = LBData && (LBData.default || LBData);
    if (data && typeof data.install === 'function') {
      data.install = function () {};
    }
  } catch (_e) {}
})();
