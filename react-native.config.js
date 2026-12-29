const { expo } = require('./app.json');

// The Expo plugin compiles RNFirebase's mixed-language sources in the iOS app target.
module.exports = {
  dependencies: expo.ios.useCocoaPods === false ? {
    '@react-native-firebase/app': { platforms: { ios: null } },
    '@react-native-firebase/auth': { platforms: { ios: null } },
    '@react-native-firebase/firestore': { platforms: { ios: null } },
  } : {},
};
