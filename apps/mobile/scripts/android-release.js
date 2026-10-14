// npm run android:release — arma el APK firmado con la llave de Fiaka.
//
// EXPO_NO_METRO_WORKSPACE_ROOT=1: en este monorepo Metro toma por defecto la
// raíz del repo como base y el empaquetado del release no encuentra
// expo-router (que vive en apps/mobile/node_modules). En desarrollo no hace falta.
// La firma la pone plugins/withReleaseSigning.js con la llave de ~/.gradle/gradle.properties.
const { spawnSync } = require('child_process');
const path = require('path');

const androidDir = path.join(__dirname, '..', 'android');
// Ruta completa: desde algunas consolas Windows no busca .bat en la carpeta actual.
const gradlew = path.join(androidDir, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');

// Solo arm64-v8a (todos los celulares actuales, incluido el Samsung A14): compilar
// las 4 arquitecturas en Windows falla en el C++ de x86 con "cannot open file ...
// unspecified system_category error". Para Play Store se publica un AAB y ahí
// conviene sumar armeabi-v7a.
const archs = process.env.FIAKA_ARCHS || 'arm64-v8a';

// --max-workers=2: con ~10 GB de RAM, compilar todo en paralelo (C++ de
// reanimated/worklets/expo + empaquetado de JS) agota la memoria y Windows
// empieza a fallar al abrir archivos ("cannot open file", configs leídas vacías).
// Cerrar Metro (npx expo start) antes de compilar también ayuda.
const r = spawnSync(gradlew, ['app:assembleRelease', '-x', 'lint', `-PreactNativeArchitectures=${archs}`, '--max-workers=2'], {
  cwd: androidDir,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, EXPO_NO_METRO_WORKSPACE_ROOT: '1' },
});

if (r.status === 0) {
  console.log('\nAPK listo: android/app/build/outputs/apk/release/app-release.apk');
}
process.exit(r.status ?? 1);
