# Android installation

The latest release APK is published as the `EJ-Nexus-Android-release` artifact by the **Build EJ Nexus Native Android** GitHub Actions workflow.

1. Open the latest successful workflow run.
2. Download the `EJ-Nexus-Android-release` artifact ZIP.
3. Extract it and install `app-release.apk` on Android.

The Flutter host currently wraps the existing EJ Nexus web app and adds native Android bridges; it is not yet a full native rewrite. Test Google sign-in, voice, camera, Pilot and notifications on the target phone before relying on those features. Push notifications require the owner-managed Firebase Android configuration to be present during the build.
