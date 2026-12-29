const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);
// 3D station model on the map.
if (!config.resolver.assetExts.includes('glb')) config.resolver.assetExts.push('glb');

module.exports = withNativeWind(config, { input: './global.css' });
