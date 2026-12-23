const { withAppBuildGradle } = require('expo/config-plugins');

module.exports = function withTfliteNoCompress(config) {
  return withAppBuildGradle(config, (cfg) => {
    let contents = cfg.modResults.contents;

    if (!contents.includes('noCompress') && /android\s*\{/.test(contents)) {
      contents = contents.replace(
        /android\s*\{/,
        `android {\n    androidResources {\n        noCompress += ["tflite"]\n    }`
      );
    }

    if (/shrinkResources\s+true/.test(contents)) {
      contents = contents.replace(/shrinkResources\s+true/g, 'shrinkResources false');
    }

    cfg.modResults.contents = contents;
    return cfg;
  });
};