const fs = require('fs');
const path = require('path');
const {
  AndroidConfig,
  createRunOncePlugin,
  withAndroidManifest,
  withAppBuildGradle,
  withDangerousMod,
  withStringsXml,
} = require('expo/config-plugins');

const PLUGIN_NAME = 'with-android-release-config';
const PLUGIN_VERSION = '1.0.0';

function escapeAndroidXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '\\"')
    .replace(/'/g, "\\'");
}

function readAppName(projectRoot, filename, fallback) {
  const filePath = path.join(projectRoot, 'src', filename);
  if (!fs.existsSync(filePath)) {
    return fallback;
  }
  const strings = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  return typeof strings['app-name'] === 'string' && strings['app-name'].trim()
    ? strings['app-name'].trim()
    : fallback;
}

function writeAppNameXml(resDir, subdir, appName) {
  const targetDir = path.join(resDir, subdir);
  fs.mkdirSync(targetDir, { recursive: true });
  const xml = `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <string name="app_name">${escapeAndroidXml(appName)}</string>\n</resources>\n`;
  fs.writeFileSync(path.join(targetDir, 'app_name.xml'), xml, 'utf8');
}

function configureReleaseSigning(gradleContents) {
  let contents = gradleContents;

  if (!contents.includes('// airwave-release-signing')) {
    const releaseSigningBlock = `        // airwave-release-signing
        release {
            def keystorePath = System.getenv('ANDROID_KEYSTORE_PATH')
            if (keystorePath) {
                storeFile file(keystorePath)
                if (keystorePath.toLowerCase(Locale.ROOT).endsWith('.p12')) {
                    storeType 'PKCS12'
                }
                storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD') ?: ''
                keyAlias System.getenv('ANDROID_KEY_ALIAS') ?: ''
                keyPassword System.getenv('ANDROID_KEY_PASSWORD') ?: ''
            }
        }`;

    const signingConfigsPattern = /(signingConfigs\s*\{[\s\S]*?debug\s*\{[\s\S]*?\n\s*\})/;
    if (!signingConfigsPattern.test(contents)) {
      throw new Error('Could not locate signingConfigs.debug block in android/app/build.gradle');
    }
    contents = contents.replace(signingConfigsPattern, `$1\n${releaseSigningBlock}`);
  }

  const releaseBuildTypeSigning =
    `signingConfig System.getenv('ANDROID_KEYSTORE_PATH') ? signingConfigs.release : signingConfigs.debug`;

  if (!contents.includes(releaseBuildTypeSigning)) {
    const releaseBlockPattern = /(buildTypes\s*\{[\s\S]*?\brelease\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.\w+/;
    if (!releaseBlockPattern.test(contents)) {
      throw new Error('Could not locate signingConfig inside buildTypes.release in android/app/build.gradle');
    }
    contents = contents.replace(releaseBlockPattern, `$1${releaseBuildTypeSigning}`);
  }

  return contents;
}

const withAndroidReleaseConfig = (config) => {
  config = withAppBuildGradle(config, (modConfig) => {
    if (modConfig.modResults.language !== 'groovy') {
      throw new Error(`Expected Groovy build.gradle, got ${modConfig.modResults.language}`);
    }
    modConfig.modResults.contents = configureReleaseSigning(modConfig.modResults.contents);
    return modConfig;
  });

  config = withAndroidManifest(config, (modConfig) => {
    const mainApplication = AndroidConfig.Manifest.getMainApplicationOrThrow(modConfig.modResults);
    mainApplication.$['android:allowBackup'] = 'false';
    return modConfig;
  });

  // Remove app_name from values/strings.xml so localized values*/app_name.xml files never trigger AAPT2 duplicate resource errors.
  config = withStringsXml(config, (modConfig) => {
    const resources = modConfig.modResults.resources;
    if (Array.isArray(resources.string)) {
      resources.string = resources.string.filter((item) => item?.$?.name !== 'app_name');
    }
    return modConfig;
  });

  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const projectRoot = modConfig.modRequest.projectRoot;
      const resDir = path.join(modConfig.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res');
      const enName = readAppName(projectRoot, 'strings-en.json', 'Roam Radio');
      const zhName = readAppName(projectRoot, 'strings-zh.json', '漫游电台');

      writeAppNameXml(resDir, 'values', enName);
      writeAppNameXml(resDir, 'values-zh', zhName);
      writeAppNameXml(resDir, 'values-b+zh+Hant', zhName);

      return modConfig;
    },
  ]);

  return config;
};

module.exports = createRunOncePlugin(withAndroidReleaseConfig, PLUGIN_NAME, PLUGIN_VERSION);
