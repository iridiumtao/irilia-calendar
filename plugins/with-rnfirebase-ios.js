const fs = require('node:fs');
const path = require('node:path');
const { withXcodeProject } = require('expo/config-plugins');
const withBuildProperties = require('expo-build-properties').default;
const { sdkVersions } = require('@react-native-firebase/app/package.json');

const modules = {
  app: 'RNFBApp',
  auth: 'RNFBAuth',
  firestore: 'RNFBFirestore',
};

const generatedDirectory = 'RNFirebase';
const sourceTypes = {
  '.swift': 'sourcecode.swift',
  '.m': 'sourcecode.c.objc',
  '.mm': 'sourcecode.cpp.objcpp',
  '.cpp': 'sourcecode.cpp.cpp',
};

module.exports = function withRnFirebaseIos(config) {
  if (config.ios?.useCocoaPods !== false) return config;

  config = withBuildProperties(config, {
    ios: {
      swiftPackages: [{
        url: sdkVersions.ios.firebaseSpmUrl,
        version: sdkVersions.ios.firebase,
        products: ['FirebaseCore', 'FirebaseInstallations', 'FirebaseAuth', 'FirebaseFirestore'],
      }],
    },
  });

  return withXcodeProject(config, config => {
    const project = config.modResults;
    const { uuid: targetUuid, firstTarget } = project.getFirstTarget();
    const projectName = config.modRequest.projectName;
    const iosRoot = config.modRequest.platformProjectRoot;
    const sourceRoot = path.join(iosRoot, projectName, generatedDirectory);
    const headerPaths = new Set();
    const group = project.findPBXGroupKey({ name: projectName });

    const addSources = (from, to, allow) => {
      fs.mkdirSync(to, { recursive: true });
      for (const file of fs.readdirSync(from).filter(allow).sort()) {
        const output = path.join(to, file);
        fs.copyFileSync(path.join(from, file), output);
        const fileType = sourceTypes[path.extname(file)];
        if (fileType) {
          project.addSourceFile(path.relative(iosRoot, output), {
            target: targetUuid,
            lastKnownFileType: fileType,
          }, group);
        }
      }
      headerPaths.add(`"$(SRCROOT)/${path.relative(iosRoot, to)}"`);
    };

    for (const [name, moduleName] of Object.entries(modules)) {
      const packageRoot = path.dirname(require.resolve(`@react-native-firebase/${name}/package.json`));
      const ios = path.join(packageRoot, 'ios');
      const codegenName = `${moduleName}TurboModules`;
      const moduleRoot = path.join(sourceRoot, moduleName);
      addSources(path.join(ios, moduleName), moduleRoot,
        file => /\.(h|inc|swift|m|mm|cpp)$/.test(file));
      // RNFirebase expects one Swift header per module. Xcode generates one for the app target.
      fs.writeFileSync(path.join(moduleRoot, `${moduleName}-Swift.h`),
        `#import "${projectName}-Swift.h"\n`);
      addSources(path.join(ios, 'generated'), sourceRoot, file => file === `${codegenName}JSI.h`);
      addSources(path.join(ios, 'generated', codegenName), path.join(sourceRoot, codegenName),
        file => /\.(h|mm)$/.test(file));
    }

    const configurations = project.pbxXCConfigurationList()[firstTarget.buildConfigurationList];
    for (const { value } of configurations.buildConfigurations) {
      const settings = project.pbxXCBuildConfigurationSection()[value].buildSettings;
      settings.HEADER_SEARCH_PATHS = ['"$(inherited)"', ...headerPaths];
      settings.SWIFT_ENABLE_EXPLICIT_MODULES = 'NO';
      settings.CLANG_ENABLE_EXPLICIT_MODULES = 'NO';
      // Xcode's precompiled bridging header can lose the SwiftPM Firebase module map.
      settings.SWIFT_PRECOMPILE_BRIDGING_HEADER = 'NO';
    }

    // The Firestore Swift sources call Objective-C helpers from their original module.
    const bridgingHeader = path.join(iosRoot, projectName, `${projectName}-Bridging-Header.h`);
    const header = fs.readFileSync(bridgingHeader, 'utf8');
    const imports = ['RNFBFirestoreCommon', 'RNFBFirestoreQuery', 'RNFBFirestoreSerialize']
      .map(name => `#import "${name}.h"`)
      .filter(line => !header.includes(line));
    if (imports.length) {
      fs.appendFileSync(bridgingHeader, `\n${imports.join('\n')}\n`);
    }

    const configPhase = '[RNFB] Core Configuration';
    if (!firstTarget.buildPhases.some(phase => phase.comment === configPhase)) {
      const { buildPhase } = project.addBuildPhase(
        [], 'PBXShellScriptBuildPhase', configPhase, targetUuid, {
          shellPath: '/bin/bash',
          shellScript: 'exec /bin/bash "$SRCROOT/../node_modules/@react-native-firebase/app/ios_config.sh"',
        }
      );
      buildPhase.inputPaths = ['"$(TARGET_BUILD_DIR)/$(INFOPLIST_PATH)"'];
      buildPhase.alwaysOutOfDate = 1;
    }

    return config;
  });
};
