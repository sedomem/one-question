/**
 * expo-widgets plus what its plugin does not cover:
 *  - `ios: false` (WIDGET_IOS=0) leaves the iOS target, app group and extra signing out; Android stays.
 *  - Android: a periodic refresh, so a stale day shows without opening the app (the plugin hardcodes 0).
 *  - iOS: the extension gets its own privacy manifest (it reads the app group's UserDefaults) and is
 *    iPhone-only like the app.
 * Mods registered last run first, so ours are registered before expo-widgets' to run after them.
 */
const fs = require('node:fs');
const path = require('node:path');
const { withDangerousMod, withXcodeProject } = require('expo/config-plugins');
const withWidgets = require('expo-widgets/app.plugin').default;
const withAndroidWidgets = require('expo-widgets/plugin/build/android/withAndroidWidgets').default;

const TARGET = 'ExpoWidgetsTarget';
const REFRESH_MS = 30 * 60 * 1000; // the shortest period Android allows

const PRIVACY = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>NSPrivacyTracking</key>
  <false/>
  <key>NSPrivacyTrackingDomains</key>
  <array/>
  <key>NSPrivacyCollectedDataTypes</key>
  <array/>
  <key>NSPrivacyAccessedAPITypes</key>
  <array>
    <dict>
      <key>NSPrivacyAccessedAPIType</key>
      <string>NSPrivacyAccessedAPICategoryUserDefaults</string>
      <key>NSPrivacyAccessedAPITypeReasons</key>
      <array>
        <string>1C8F.1</string>
      </array>
    </dict>
  </array>
</dict>
</plist>
`;

const withAndroidRefresh = (config) =>
  withDangerousMod(config, [
    'android',
    (c) => {
      const dir = path.join(c.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      const files = fs.readdirSync(dir).filter((f) => fs.readFileSync(path.join(dir, f), 'utf8').includes('<appwidget-provider'));
      for (const f of files) {
        const xml = fs.readFileSync(path.join(dir, f), 'utf8');
        const next = xml.replace('android:updatePeriodMillis="0"', `android:updatePeriodMillis="${REFRESH_MS}"`);
        if (next === xml) throw new Error(`withTodayWidget: updatePeriodMillis not found in ${f}; expo-widgets changed`);
        fs.writeFileSync(path.join(dir, f), next);
      }
      if (!files.length) throw new Error('withTodayWidget: no Android widget was generated');
      return c;
    },
  ]);

const withIosExtras = (config) => {
  config = withDangerousMod(config, [
    'ios',
    (c) => {
      fs.writeFileSync(path.join(c.modRequest.platformProjectRoot, TARGET, 'PrivacyInfo.xcprivacy'), PRIVACY);
      return c;
    },
  ]);
  return withXcodeProject(config, (c) => {
    const project = c.modResults;
    const target = project.findTargetKey(TARGET);
    if (!target) throw new Error(`withTodayWidget: target ${TARGET} is missing`);
    if (!project.hasFile('PrivacyInfo.xcprivacy')) {
      project.addResourceFile('PrivacyInfo.xcprivacy', { target }, project.findPBXGroupKey({ name: TARGET }));
    }
    for (const { buildSettings } of Object.values(project.pbxXCBuildConfigurationSection())) {
      if (buildSettings?.INFOPLIST_FILE === `${TARGET}/Info.plist`) buildSettings.TARGETED_DEVICE_FAMILY = '"1"';
    }
    return c;
  });
};

module.exports = (config, { ios, ...props }) => {
  config = withAndroidRefresh(config);
  return ios ? withWidgets(withIosExtras(config), { ...props, enableAndroid: true }) : withAndroidWidgets(config, props);
};
