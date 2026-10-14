// Config plugin: firma los builds release de Android con la llave propia de Fiaka.
//
// `android/` no está en el repo (lo genera `expo prebuild`), así que editar la
// firma a mano ahí se pierde en el próximo prebuild y el release vuelve a salir
// firmado con debug.keystore sin avisar. Este plugin la vuelve a poner siempre.
//
// La llave y la contraseña NUNCA van en el repo: Gradle las lee de
// ~/.gradle/gradle.properties (FIAKA_UPLOAD_STORE_FILE, FIAKA_UPLOAD_KEY_ALIAS,
// FIAKA_UPLOAD_STORE_PASSWORD, FIAKA_UPLOAD_KEY_PASSWORD). Si faltan, el build
// release falla con un mensaje claro; los builds debug no se ven afectados.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = 'FIAKA_UPLOAD_STORE_FILE';

const RELEASE_SIGNING = `
        release {
            if (project.hasProperty('FIAKA_UPLOAD_STORE_FILE')) {
                storeFile file(FIAKA_UPLOAD_STORE_FILE)
                storePassword FIAKA_UPLOAD_STORE_PASSWORD
                keyAlias FIAKA_UPLOAD_KEY_ALIAS
                keyPassword FIAKA_UPLOAD_KEY_PASSWORD
            }
        }`;

const MISSING_CHECK = `
// Fiaka: un release sin la llave propia no se arma (ver plugins/withReleaseSigning.js).
gradle.taskGraph.whenReady { graph ->
    def wantsRelease = graph.allTasks.any { it.name.toLowerCase().contains('release') }
    if (wantsRelease && !project.hasProperty('FIAKA_UPLOAD_STORE_FILE')) {
        throw new GradleException('Falta la llave de Fiaka: definí FIAKA_UPLOAD_STORE_FILE y las contraseñas en ~/.gradle/gradle.properties')
    }
}
`;

function applySigning(contents) {
  if (contents.includes(MARKER)) return contents;

  const withConfig = contents.replace(/signingConfigs \{/, (m) => m + RELEASE_SIGNING);
  if (withConfig === contents) throw new Error('withReleaseSigning: no encontré "signingConfigs {" en app/build.gradle');

  // Dentro de buildTypes, el bloque release trae `signingConfig signingConfigs.debug`.
  const withRelease = withConfig.replace(
    /(buildTypes \{[\s\S]*?release \{[\s\S]*?)signingConfig signingConfigs\.debug/,
    '$1signingConfig signingConfigs.release',
  );
  if (withRelease === withConfig) throw new Error('withReleaseSigning: no encontré la firma del buildType release');

  return withRelease + MISSING_CHECK;
}

const withReleaseSigning = (config) =>
  withAppBuildGradle(config, (cfg) => {
    cfg.modResults.contents = applySigning(cfg.modResults.contents);
    return cfg;
  });

module.exports = withReleaseSigning;
module.exports.applySigning = applySigning;
