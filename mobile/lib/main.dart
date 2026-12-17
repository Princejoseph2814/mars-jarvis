import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:file_picker/file_picker.dart';
import 'package:image_picker/image_picker.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';
import 'package:speech_to_text/speech_to_text.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:android_intent_plus/android_intent.dart';

const _siteUrl = 'https://princejoseph2814.github.io/mars-jarvis/';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const EjNexusApp());
}

class EjNexusApp extends StatelessWidget {
  const EjNexusApp({super.key});

  @override
  Widget build(BuildContext context) {
    return const MaterialApp(
      title: 'EJ Nexus',
      debugShowCheckedModeBanner: false,
      home: EjNexusWebApp(),
    );
  }
}

class EjNexusWebApp extends StatefulWidget {
  const EjNexusWebApp({super.key});

  @override
  State<EjNexusWebApp> createState() => _EjNexusWebAppState();
}

class _EjNexusWebAppState extends State<EjNexusWebApp> {
  late final WebViewController _controller;
  final SpeechToText _speech = SpeechToText();
  bool _speechInitialized = false;
  int _progress = 0;
  bool _hasError = false;
  bool _canGoBack = false;

  @override
  void initState() {
    super.initState();
    _controller = WebViewController(
      onPermissionRequest: (request) async {
        // Only the EJ Nexus origin may request native camera or microphone access.
        final current = Uri.tryParse(await _controller.currentUrl() ?? '');
        if (current?.host != 'princejoseph2814.github.io') {
          await request.deny();
          return;
        }
        final permissions = <Permission>[];
        if (request.types.contains(WebViewPermissionResourceType.camera)) {
          permissions.add(Permission.camera);
        }
        if (request.types.contains(WebViewPermissionResourceType.microphone)) {
          permissions.add(Permission.microphone);
        }
        if (permissions.isEmpty) {
          await request.deny();
          return;
        }
        final statuses = await permissions.request();
        if (statuses.values.every((status) => status.isGranted)) {
          await request.grant();
        } else {
          await request.deny();
        }
      },
    )
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..addJavaScriptChannel(
        'EJNative',
        onMessageReceived: (message) {
          unawaited(_handleNativeMessage(message.message));
        },
      )
      ..setBackgroundColor(const Color(0xFF020817))
      ..setNavigationDelegate(
        NavigationDelegate(
          onProgress: (progress) {
            if (!mounted) return;
            setState(() => _progress = progress);
          },
          onPageStarted: (_) {
            if (!mounted) return;
            setState(() {
              _hasError = false;
              _progress = 0;
            });
          },
          onPageFinished: (_) async {
            final back = await _controller.canGoBack();
            if (!mounted) return;
            setState(() {
              _canGoBack = back;
              _progress = 100;
              _hasError = false;
            });
          },
          onWebResourceError: (error) {
            if (error.isForMainFrame == true && mounted) {
              setState(() => _hasError = true);
            }
          },
          onNavigationRequest: (request) {
            final uri = Uri.tryParse(request.url);
            if (uri?.scheme == 'intent') {
              // Preserve Android package targets embedded in intent:// links
              // so tiles open the installed app directly when available.
              unawaited(AndroidIntent.parseAndLaunch(request.url).catchError((_) {}));
              return NavigationDecision.prevent;
            }
            if (uri != null &&
                !const {'http', 'https', 'about', 'data', 'javascript', 'blob'}
                    .contains(uri.scheme)) {
              unawaited(launchUrl(uri, mode: LaunchMode.externalApplication).then<void>((_) {}).catchError((_) {}));
              return NavigationDecision.prevent;
            }
            return NavigationDecision.navigate;
          },
        ),
      )
      ..loadRequest(Uri.parse(_siteUrl));
    unawaited(_configureAndroidFilePicker());
  }

  Future<void> _handleNativeMessage(String raw) async {
    try {
      final message = jsonDecode(raw) as Map<String, dynamic>;
      switch (message['action']) {
        case 'startSpeech':
          await _startNativeSpeech((message['lang'] ?? 'en-NG').toString());
          break;
        case 'stopSpeech':
          await _speech.stop();
          break;
      }
    } catch (_) {
      await _sendSpeechEvent('error', 'The native voice request could not be processed.');
    }
  }

  Future<void> _startNativeSpeech(String language) async {
    final permission = await Permission.microphone.request();
    if (!permission.isGranted) {
      await _sendSpeechEvent('error', 'Microphone permission was not granted.');
      return;
    }
    if (!_speechInitialized) {
      _speechInitialized = await _speech.initialize(
        onStatus: (status) {
          if (status == 'done' || status == 'notListening') {
            unawaited(_sendSpeechEvent('end'));
          }
        },
        onError: (error) {
          unawaited(_sendSpeechEvent('error', error.errorMsg));
        },
      );
    }
    if (!_speechInitialized) {
      await _sendSpeechEvent('error', 'Speech recognition is unavailable on this device. Check that an Android speech service is installed.');
      return;
    }
    try {
      var localeId = language.replaceAll('-', '_');
      final availableLocales = await _speech.locales();
      final preferredLocale = availableLocales.where(
        (locale) => locale.localeId.toLowerCase() == localeId.toLowerCase(),
      );
      if (preferredLocale.isEmpty) {
        final englishLocales = availableLocales.where(
          (locale) => locale.localeId.toLowerCase().startsWith('en_'),
        );
        if (englishLocales.isEmpty) {
          await _sendSpeechEvent('error', 'No English speech language is installed on this phone. Install an English speech pack in Android settings.');
          return;
        }
        localeId = englishLocales.first.localeId;
      }
      await _speech.listen(
        onResult: (result) {
          unawaited(_sendSpeechResult(result.recognizedWords, result.finalResult));
        },
        listenOptions: SpeechListenOptions(
          localeId: localeId,
          listenFor: const Duration(seconds: 25),
          pauseFor: const Duration(seconds: 3),
          partialResults: true,
          cancelOnError: true,
        ),
      );
    } catch (error) {
      await _sendSpeechEvent('error', error.toString());
    }
  }

  Future<void> _sendSpeechResult(String words, bool isFinal) async {
    final encoded = jsonEncode(words);
    try {
      await _controller.runJavaScript(
        'window.EJNativeSpeech && window.EJNativeSpeech.onResult && window.EJNativeSpeech.onResult($encoded, $isFinal);',
      );
    } catch (_) {}
  }

  Future<void> _sendSpeechEvent(String type, [String detail = '']) async {
    final encoded = jsonEncode(detail);
    try {
      await _controller.runJavaScript(
        'window.EJNativeSpeech && window.EJNativeSpeech.onEvent && window.EJNativeSpeech.onEvent("$type", $encoded);',
      );
    } catch (_) {}
  }

  Future<void> _configureAndroidFilePicker() async {
    if (WebViewPlatform.instance is! AndroidWebViewPlatform) return;
    final androidController = _controller.platform as AndroidWebViewController;
    await androidController.setGeolocationPermissionsPromptCallbacks(
      onShowPrompt: (request) async {
        final origin = Uri.tryParse(request.origin);
        if (origin?.host != 'princejoseph2814.github.io') {
          return const GeolocationPermissionsResponse(allow: false, retain: false);
        }
        final permission = await Permission.locationWhenInUse.request();
        return GeolocationPermissionsResponse(
          allow: permission.isGranted,
          retain: permission.isGranted,
        );
      },
    );
    await androidController.setOnShowFileSelector((params) async {
      final current = Uri.tryParse(await _controller.currentUrl() ?? '');
      if (current?.host != 'princejoseph2814.github.io') return <String>[];
      try {
        if (params.isCaptureEnabled &&
            params.acceptTypes.any((type) => type.startsWith('image/'))) {
          final cameraPermission = await Permission.camera.request();
          if (!cameraPermission.isGranted) return <String>[];
          final photo = await ImagePicker().pickImage(
            source: ImageSource.camera,
            preferredCameraDevice: CameraDevice.rear,
            imageQuality: 88,
          );
          return photo == null ? <String>[] : <String>[Uri.file(photo.path).toString()];
        }
        final result = await FilePicker.platform.pickFiles(
          allowMultiple: params.mode == FileSelectorMode.openMultiple,
          type: FileType.any,
        );
        if (result == null) return <String>[];
        return result.files
            .where((file) => file.path != null && file.path!.isNotEmpty)
            .map((file) => Uri.file(file.path!).toString())
            .toList(growable: false);
      } catch (_) {
        return <String>[];
      }
    });
  }

  Future<bool> _handleBack() async {
    if (await _controller.canGoBack()) {
      await _controller.goBack();
      return false;
    }
    return true;
  }

  @override
  Widget build(BuildContext context) {
    return WillPopScope(
      onWillPop: _handleBack,
      child: Scaffold(
        backgroundColor: const Color(0xFF020817),
        body: SafeArea(
          top: false,
          bottom: false,
          child: Stack(
            children: [
              WebViewWidget(controller: _controller),
              if (_progress < 100 && !_hasError)
                Align(
                  alignment: Alignment.topCenter,
                  child: LinearProgressIndicator(
                    value: _progress == 0 ? null : _progress / 100,
                    minHeight: 2,
                    backgroundColor: Colors.transparent,
                    valueColor: const AlwaysStoppedAnimation<Color>(
                      Color(0xFF5AB4FF),
                    ),
                  ),
                ),
              if (_hasError)
                Positioned.fill(
                  child: ColoredBox(
                    color: const Color(0xFF020817),
                    child: Center(
                      child: Padding(
                        padding: const EdgeInsets.all(28),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(
                              Icons.wifi_off_rounded,
                              color: Color(0xFF5AB4FF),
                              size: 46,
                            ),
                            const SizedBox(height: 16),
                            const Text(
                              'EJ Nexus could not connect',
                              style: TextStyle(
                                color: Colors.white,
                                fontSize: 19,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            const SizedBox(height: 8),
                            const Text(
                              'Check your internet connection and try again.',
                              textAlign: TextAlign.center,
                              style: TextStyle(color: Colors.white70),
                            ),
                            const SizedBox(height: 18),
                            FilledButton.icon(
                              onPressed: () {
                                setState(() {
                                  _hasError = false;
                                  _progress = 0;
                                });
                                _controller.loadRequest(Uri.parse(_siteUrl));
                              },
                              icon: const Icon(Icons.refresh),
                              label: const Text('Try again'),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
