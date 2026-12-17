import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const java = "android/app/src/main/java/app/watchbox/player";
mkdirSync(java, { recursive: true });
for (const name of ["MainActivity.java", "MediaLibraryPlugin.java"]) {
  copyFileSync("native/android/" + name, java + "/" + name);
}
const manifest = "android/app/src/main/AndroidManifest.xml";
let xml = readFileSync(manifest, "utf8");
const permissions = [
  'android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32',
  "android.permission.READ_MEDIA_VIDEO",
  "android.permission.READ_MEDIA_IMAGES",
  "android.permission.READ_MEDIA_VISUAL_USER_SELECTED",
];
for (const permission of permissions) {
  const name = permission.split('"')[0];
  if (!xml.includes('android:name="' + name + '"')) {
    xml = xml.replace("<application", '<uses-permission android:name="' + permission + '" />\n    <application');
  }
}
writeFileSync(manifest, xml);