# Mis mazos: versión Android (APK)

Proyecto [Capacitor](https://capacitorjs.com) que empaqueta la app web de `../mis-mazos` como app Android.

## Qué hay instalado en el ordenador

| Qué | Dónde |
|---|---|
| JDK 21 (Temurin) | `~/.local/jdk/jdk-21.0.13.1+2` |
| Android SDK: platform 37.0, build-tools 37.0.0 y platform-tools | `~/Android/Sdk` |
| Capacitor 9 y los plugins Filesystem y Share | `node_modules/` |

## Volver a compilar después de cambiar la app

```bash
cp ../mis-mazos/index.html www/index.html
npx cap sync android
cd android && JAVA_HOME=$(ls -d ~/.local/jdk/jdk-21*) ANDROID_HOME=$HOME/Android/Sdk ./gradlew assembleDebug
```

El APK sale en `android/app/build/outputs/apk/debug/app-debug.apk`.

Antes de cada versión nueva, sube `versionCode` y `versionName` en `android/app/build.gradle`. Así el teléfono la instala encima de la anterior sin borrar tus datos.

## Instalar en el teléfono

- **Por cable:** activa la depuración USB en el móvil y ejecuta `adb install -r app-debug.apk`.
- **Sin cable:** copia el APK al móvil (Drive, Telegram, USB…), ábrelo y permite «instalar apps desconocidas» para esa app.

## Datos

Se guardan dentro de la app, en el almacenamiento del WebView. **Si desinstalas la app, se borran.** Haz «Exportar copia» desde la Biblioteca: en Android se abre el menú de compartir para guardar el `.json` en Drive o enviártelo.

## Para Google Play (algún día)

El APK de debug **no vale** para la tienda. Hace falta:

1. Crear una clave de firma propia con `keytool` y guardarla bien: si la pierdes, no podrás actualizar la app.
2. Compilar con `./gradlew bundleRelease`, que genera un `.aab` firmado con esa clave.
3. Una cuenta de Google Play Console (25 $, pago único).
