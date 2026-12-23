// metro.config.js
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// TFLite assets
config.resolver.assetExts = [
  ...(config.resolver.assetExts || []),
  'tflite',
].filter((ext, index, self) => self.indexOf(ext) === index);

// Hamarino fa tsy tafiditra ao amin'ny sourceExts ny tflite
config.resolver.sourceExts = (config.resolver.sourceExts || []).filter(
  (ext) => ext !== 'tflite'
);

module.exports = config;
