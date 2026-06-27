const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

if (!config.resolver.extraNodeModules) {
  config.resolver.extraNodeModules = {};
}

// Polyfill the Node standard library module 'punycode'
config.resolver.extraNodeModules.punycode = require.resolve('punycode/');

module.exports = config;
