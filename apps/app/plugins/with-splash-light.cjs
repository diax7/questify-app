/**
 * Keeps the lantern's light warm on the opening screen. Expo fits the splash picture with Jimp's `contain`, which darkens
 * every see-through pixel, so the light turned grey on both systems. This writes the same files again with `cover`, which
 * keeps the colour; for a square picture both give the same size. `plugins.test.ts` says when Expo no longer needs it.
 */
const { existsSync, writeFileSync } = require("node:fs");
const { dirname, join } = require("node:path");
const { IOSConfig, withFinalizedMod } = require("expo/config-plugins");

// The picture tool of the splash package itself, so both always use the same one.
const near = { paths: [dirname(require.resolve("expo-splash-screen/package.json"))] };
const images = require(require.resolve("@expo/image-utils", near));

/** Android draws the picture in the middle of a canvas this wide (dp) and cuts it to a circle of 192. */
const CANVAS = 288;
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const SCALES = { "": 1, "@2x": 2, "@3x": 3 };

async function fitted(projectRoot, image, size, resizeMode = "cover") {
  const wanted = { src: join(projectRoot, image), width: size, height: size, resizeMode };
  return (await images.generateImageAsync({ projectRoot }, wanted)).source;
}

async function onCanvas(picture, size, scale) {
  const canvas = CANVAS * scale;
  const empty = { width: canvas, height: canvas, backgroundColor: "transparent" };
  const at = (canvas - size) / 2;
  return images.compositeImagesAsync({
    background: await images.generateImageBackgroundAsync({ ...empty, resizeMode: "cover" }),
    foreground: picture,
    x: at,
    y: at,
  });
}

function replace(file, picture) {
  if (!existsSync(file)) {
    throw new Error(`with-splash-light: Expo did not write ${file}; its splash plugin changed`);
  }
  writeFileSync(file, picture);
}

const isSplash = (entry) => Array.isArray(entry) && entry[0] === "expo-splash-screen";

module.exports = (config) => {
  const { image, imageWidth } = config.plugins.find(isSplash)[1];
  const android = async (mod) => {
    const { projectRoot, platformProjectRoot } = mod.modRequest;
    const res = join(platformProjectRoot, "app/src/main/res");
    const one = async ([density, scale]) => {
      const size = imageWidth * scale;
      const picture = await fitted(projectRoot, image, size);
      const file = join(res, `drawable-${density}/splashscreen_logo.png`);
      replace(file, await onCanvas(picture, size, scale));
    };
    await Promise.all(Object.entries(DENSITIES).map(one));
    return mod;
  };
  const ios = async (mod) => {
    const { projectRoot } = mod.modRequest;
    const root = IOSConfig.Paths.getSourceRoot(projectRoot);
    const one = async ([suffix, scale]) => {
      const file = join(root, `Images.xcassets/SplashScreenLogo.imageset/image${suffix}.png`);
      replace(file, await fitted(projectRoot, image, imageWidth * scale));
    };
    await Promise.all(Object.entries(SCALES).map(one));
    return mod;
  };
  return withFinalizedMod(withFinalizedMod(config, ["android", android]), ["ios", ios]);
};
Object.assign(module.exports, { fitted });
