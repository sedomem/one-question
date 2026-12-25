// react-native-web always reports a running screen reader, which switches the app to its "send button" flow. Phones without one use a single tap.
const off = () => Promise.resolve(false);
const sub = { remove() {} };
const AccessibilityInfo = { isScreenReaderEnabled: off, isReduceMotionEnabled: off, addEventListener: () => sub, announceForAccessibility() {}, setAccessibilityFocus() {} };
module.exports = { __esModule: true, default: AccessibilityInfo };
