// Used only in the temporary copy made by build-ui.sh: native SDKs are replaced with stubs so the real screens run in a browser.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');
const config = getDefaultConfig(__dirname);
const stub = (f) => ({ type: 'sourceFile', filePath: path.join(__dirname, 'stubs', f) });
const STUBS = {
  'firebase/app': 'firebase.js',
  'firebase/auth': 'firebase.js',
  'firebase/firestore': 'firebase.js',
  'react-native-google-mobile-ads': 'noop.js',
  '@react-native-google-signin/google-signin': 'noop.js',
  'expo-notifications': 'noop.js',
  'expo-apple-authentication': 'noop.js',
  'expo-tracking-transparency': 'noop.js',
  'expo-audio': 'noop.js',
  'expo-widgets': 'noop.js',
  'expo-updates': 'noop.js',
};
config.resolver.resolveRequest = (ctx, name, platform) => (/exports\/AccessibilityInfo(\/index)?$/.test(name) ? stub('a11y.js') : STUBS[name] ? stub(STUBS[name]) : ctx.resolveRequest(ctx, name, platform));
module.exports = config;
