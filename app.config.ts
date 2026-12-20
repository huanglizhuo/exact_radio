import type { ExpoConfig } from 'expo/config';

const appVersion = process.env.APP_VERSION || '1.0.5';
const rawBuildNumber = process.env.APP_BUILD_NUMBER || '25';
const androidVersionCode = Number(rawBuildNumber);
if (!Number.isInteger(androidVersionCode) || androidVersionCode <= 0) {
  throw new Error(`Invalid APP_BUILD_NUMBER: ${rawBuildNumber}`);
}

const easProjectId = process.env.EAS_PROJECT_ID?.trim();
const easUpdateChannel = process.env.EAS_UPDATE_CHANNEL?.trim() || 'production';

const config: ExpoConfig = {
  name: '漫游电台',
  slug: 'roam-radio',
  version: appVersion,
  orientation: 'default',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  runtimeVersion: {
    policy: 'appVersion',
  },
  updates: easProjectId
    ? {
        enabled: true,
        url: `https://u.expo.dev/${easProjectId}`,
        requestHeaders: {
          'expo-channel-name': easUpdateChannel,
        },
      }
    : {
        enabled: false,
      },
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.clothpath.airwave',
    buildNumber: String(androidVersionCode),
    infoPlist: {
      UIBackgroundModes: ['audio'],
    },
  },
  android: {
    package: 'com.clothpath.airwave',
    versionCode: androidVersionCode,
    permissions: [
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
      'android.permission.WAKE_LOCK',
    ],
    blockedPermissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
    intentFilters: [
      {
        action: 'VIEW',
        data: [
          {
            scheme: 'https',
            host: 'radio.clothpath.com',
            pathPrefix: '/app',
          },
        ],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
    adaptiveIcon: {
      foregroundImage: './assets/icon-maskable.png',
      monochromeImage: './assets/icon-monochrome.png',
      backgroundColor: '#FAFBFD',
    },
  },
  web: {
    bundler: 'metro',
    output: 'single',
    favicon: './assets/icon.png',
    name: '漫游电台',
    shortName: '漫游电台',
    themeColor: '#FAFBFD',
    backgroundColor: '#FAFBFD',
  },
  experiments: {
    baseUrl: '/app',
  },
  plugins: [
    [
      'expo-audio',
      {
        recordAudioAndroid: false,
        microphonePermission: false,
        enableBackgroundPlayback: true,
      },
    ],
    'expo-status-bar',
    'expo-localization',
    './plugins/withAndroidReleaseConfig',
  ],
  ...(easProjectId
    ? {
        extra: {
          eas: {
            projectId: easProjectId,
          },
        },
      }
    : {}),
};

export default config;
