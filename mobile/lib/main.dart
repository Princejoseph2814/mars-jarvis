import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:file_picker/file_picker.dart';
import 'package:image_picker/image_picker.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';
import 'package:speech_to_text/speech_to_text.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:android_intent_plus/android_intent.dart';
import 'voice_identity.dart';

const _siteUrl = 'https://princejoseph2814.github.io/mars-jarvis/';
const _callChannel = AndroidNotificationChannel(
  'ej_nexus_calls',
  'EJ Nexus calls',
  description: 'Incoming calls from Jarvis',
  importance: Importance.max,
  playSound: true,
);
final FlutterLocalNotificationsPlugin _localNotifications = FlutterLocalNotificationsPlugin();
bool _firebaseReady = false;

@pragma('vm:entry-point')
Future<void> _firebaseBackgroundHandler(RemoteMessage message) async {
  try {
    await Firebase.initializeApp();
    final android = _localNotifications.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
    await android?.createNotificationChannel(_callChannel);
    await _localNotifications.initialize(const InitializationSettings(android: AndroidInitializationSettings('@mipmap/ic_launcher')));
    if (message.data['type'] == 'incoming_call') {
      await _showCallNotification(message);
    } else {
      await _showAppNotification(message);
    }
  } catch (error) {
    debugPrint('EJ Nexus background push unavailable: $error');
  }
}

Future<void> _showAppNotification(RemoteMessage message) async {
  const channelId = 'ej_nexus_updates';
  const channelName = 'EJ Nexus notifications';
  final android = _localNotifications.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
  await android?.createNotificationChannel(const AndroidNotificationChannel(
    channelId, channelName,
    description: 'Reminders and updates from EJ Nexus',
    importance: Importance.high,
  ));
  final title = (message.data['title'] ?? message.notification?.title ?? 'EJ Nexus · Jarvis update').toString();
  final body = (message.data['body'] ?? message.notification?.body ?? 'You have an update from Jarvis.').toString();
  final tag = (message.data['tag'] ?? message.messageId ?? DateTime.now().millisecondsSinceEpoch.toString()).toString();
  await _localNotifications.show(
    tag.hashCode,
    title,
    body,
    const NotificationDetails(android: AndroidNotificationDetails(
      channelId, channelName,
      channelDescription: 'Reminders and updates from EJ Nexus',
      importance: Importance.high,
      priority: Priority.high,
      category: AndroidNotificationCategory.message,
      autoCancel: true,
    )),
    payload: 'general',
  );
}

Future<void> _showCallNotification(RemoteMessage message) async {
  final callId = (message.data['callId'] ?? '').toString();
  await _localNotifications.show(
    callId.hashCode,
    'Incoming call from Jarvis',
    'Jarvis is calling. Tap to answer.',
    NotificationDetails(android: AndroidNotificationDetails(
      _callChannel.id, _callChannel.name,
      channelDescription: _callChannel.description,
      importance: Importance.max, priority: Priority.max,
      category: AndroidNotificationCategory.call,
      fullScreenIntent: true, ongoing: true, autoCancel: false,
      actions: const <AndroidNotificationAction>[
        AndroidNotificationAction('ANSWER', 'Answer', showsUserInterface: true),
        AndroidNotificationAction('DECLINE', 'Decline', showsUserInterface: true, cancelNotification: true),
      ],
    )),
    payload: callId,
  );
}

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  try {
    await Firebase.initializeApp();
    _firebaseReady = true;
    FirebaseMessaging.onBackgroundMessage(_firebaseBackgroundHandler);
  } catch (error) {
    debugPrint('EJ Nexus Firebase not configured: $error');
  }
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

class _EjNexusWebAppState extends State<EjNexusWebApp> with WidgetsBindingObserver {
  late final WebViewController _controller;
  final SpeechToText _speech = SpeechToText();
  final VoiceIdentityService _voiceIdentity = VoiceIdentityService();
  final FlutterTts _nativeTts = FlutterTts();
  Future<void>? _nativeTtsSetup;
  String? _activeNativeTtsRequestId;
  bool _speechInitialized = false;
  Timer? _nativeSpeechTimeout;
  int _progress = 0;
  bool _hasError = false;
  bool _canGoBack = false;
  StreamSubscription<RemoteMessage>? _foregroundPush;
  StreamSubscription<RemoteMessage>? _openedPush;
  StreamSubscription<String>? _tokenRefresh;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _nativeTtsSetup = _configureNativeTts();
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
            if (_firebaseReady) {
              try {
                final token = await FirebaseMessaging.instance.getToken();
                if (token != null && token.isNotEmpty) {
                  await _sendPushTokenToWeb(token);
                } else {
                  await _sendPushStatusToWeb('Firebase Messaging did not return a device token. Check the Firebase Android app configuration and try again.');
                }
              } catch (error) {
                await _sendPushStatusToWeb('Firebase Messaging could not start: $error');
              }
            } else {
              await _sendPushStatusToWeb('Firebase Android configuration is missing from this APK. Add the Android google-services.json configuration to the build, then rebuild the app.');
            }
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
      );
    unawaited(_prepareWebViewAndLoad());
    unawaited(_configureNativePush());
  }

  Future<void> _prepareWebViewAndLoad() async {
    // Register Android geolocation and media policies before the page can
    // request location or start its voice services.
    try {
      await _configureAndroidFilePicker();
    } catch (error) {
      debugPrint('EJ Nexus WebView permission setup unavailable: $error');
    }
    await _controller.loadRequest(Uri.parse(_siteUrl));
  }

  Future<void> _configureNativePush() async {
    await _localNotifications.initialize(
      const InitializationSettings(android: AndroidInitializationSettings('@mipmap/ic_launcher')),
      onDidReceiveNotificationResponse: (response) {
        unawaited(_handleCallNotificationAction(response.actionId ?? 'OPEN', response.payload ?? ''));
      },
    );
    final launchDetails = await _localNotifications.getNotificationAppLaunchDetails();
    if (launchDetails?.didNotificationLaunchApp == true) {
      final response = launchDetails?.notificationResponse;
      if (response != null) {
        unawaited(_handleCallNotificationAction(response.actionId ?? 'OPEN', response.payload ?? ''));
      }
    }
    if (!_firebaseReady) return;
    final android = _localNotifications.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
    await android?.createNotificationChannel(_callChannel);
    await android?.requestNotificationsPermission();
    await FirebaseMessaging.instance.requestPermission(alert: true, badge: true, sound: true);
    _foregroundPush = FirebaseMessaging.onMessage.listen((message) {
      if (message.data['type'] == 'incoming_call') {
        unawaited(_showCallNotification(message));
      } else {
        unawaited(_showAppNotification(message));
      }
    });
    _openedPush = FirebaseMessaging.onMessageOpenedApp.listen((message) {
      if (message.data['type'] == 'incoming_call') {
        unawaited(_openCallInWebView((message.data['callId'] ?? '').toString(), 'answer'));
      } else {
        unawaited(_controller.loadRequest(Uri.parse(_siteUrl)));
      }
    });
    final initial = await FirebaseMessaging.instance.getInitialMessage();
    if (initial != null && initial.data['type'] == 'incoming_call') {
      unawaited(_openCallInWebView((initial.data['callId'] ?? '').toString(), 'answer'));
    }
    try {
      final token = await FirebaseMessaging.instance.getToken();
      if (token != null) await _sendPushTokenToWeb(token);
      _tokenRefresh = FirebaseMessaging.instance.onTokenRefresh.listen((token) => unawaited(_sendPushTokenToWeb(token)));
    } catch (error) {
      debugPrint('EJ Nexus FCM token unavailable: $error');
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && _firebaseReady) {
      unawaited(_refreshPushToken());
    }
  }

  Future<void> _refreshPushToken() async {
    try {
      final token = await FirebaseMessaging.instance.getToken();
      if (token != null && token.isNotEmpty) await _sendPushTokenToWeb(token);
    } catch (error) {
      debugPrint('EJ Nexus could not refresh its background notification token: $error');
    }
  }

  Future<void> _sendPushTokenToWeb(String token) async {
    final encoded = jsonEncode(token);
    try {
      await _controller.runJavaScript("window.dispatchEvent(new CustomEvent('ej-native-push-token', {detail: {token: $encoded}}));");
    } catch (_) {}
  }

  Future<void> _sendPushStatusToWeb(String reason) async {
    final encoded = jsonEncode(reason);
    try {
      await _controller.runJavaScript("window.dispatchEvent(new CustomEvent('ej-native-push-unavailable', {detail: {reason: $encoded}}));");
    } catch (_) {}
  }

  Future<void> _handleCallNotificationAction(String action, String callId) async {
    if (action == 'DECLINE') {
      try { await _localNotifications.cancel(callId.hashCode); } catch (_) {}
      await _openCallInWebView(callId, 'decline');
      return;
    }
    await _openCallInWebView(callId, 'answer');
  }

  Future<void> _openCallInWebView(String callId, String action) async {
    final uri = Uri.parse(_siteUrl).replace(queryParameters: {
      if (callId.isNotEmpty) 'incomingCall': callId,
      if (action == 'answer') 'answer': '1',
      if (action == 'decline') 'decline': '1',
    });
    try { await _controller.loadRequest(uri); } catch (_) {}
  }

  Future<void> _handleNativeMessage(String raw) async {
    try {
      final message = jsonDecode(raw) as Map<String, dynamic>;
      // Native Pilot commands are accepted only from the official EJ Nexus origin.
      final current = Uri.tryParse(await _controller.currentUrl() ?? '');
      if (current?.host != 'princejoseph2814.github.io') return;
      const pilot = MethodChannel('ej_nexus/pilot');
      switch (message['action']) {
        case 'pilotEnable':
          await pilot.invokeMethod('openAccessibilitySettings');
          break;
        case 'pilotStatus':
          final enabled = await pilot.invokeMethod<bool>('isEnabled') ?? false;
          final active = await pilot.invokeMethod<bool>('isActive') ?? false;
          await _sendPilotEvent('status', {'enabled': enabled, 'active': active});
          break;
        case 'pilotStart':
          final started = await pilot.invokeMethod<bool>('start') ?? false;
          await _sendPilotEvent('status', {'enabled': await pilot.invokeMethod<bool>('isEnabled') ?? false, 'active': started});
          break;
        case 'pilotStop':
          await pilot.invokeMethod('stop');
          await _sendPilotEvent('status', {'enabled': await pilot.invokeMethod<bool>('isEnabled') ?? false, 'active': false});
          break;
        case 'pilotInspect':
          final controls = await pilot.invokeMethod<List<dynamic>>('inspect') ?? <dynamic>[];
          await _sendPilotEvent('inspection', {'controls': controls});
          break;
        case 'pilotClick':
          final index = message['index'] is int ? message['index'] as int : -1;
          final clicked = await pilot.invokeMethod<bool>('click', {'index': index}) ?? false;
          await _sendPilotEvent('click', {'index': index, 'clicked': clicked});
          break;
        case 'pilotScroll':
          final moved = await pilot.invokeMethod<bool>('scroll') ?? false;
          await _sendPilotEvent('scroll', {'moved': moved});
          break;
        // Request scan permission only after the user explicitly starts a nearby-network scan.
        case 'wifiScan':
          final permission = await Permission.locationWhenInUse.request();
          if (!permission.isGranted) {
            await _sendWifiEvent('error', {'message': 'Android requires location permission to expose nearby Wi-Fi scan results. EJ Nexus will use it only for this scan.'});
            break;
          }
          try {
            final scan = await const MethodChannel('ej_nexus/wifi').invokeMapMethod<dynamic, dynamic>('scanNetworks') ?? <dynamic, dynamic>{};
            final networks = scan['networks'] is List ? scan['networks'] as List : <dynamic>[];
            await _sendWifiEvent('results', {
              'networks': networks,
              'scanFresh': scan['scanFresh'] == true,
              'scanRequested': scan['scanRequested'] == true,
            });
          } catch (error) {
            await _sendWifiEvent('error', {'message': 'Wi-Fi scan unavailable: $error'});
          }
          break;
        case 'voiceIdentityStatus':
          final profileId = (message['profileId'] ?? '').toString();
          final enrolled = await _voiceIdentity.hasProfile(profileId);
          await _sendVoiceIdentityEvent('status', {'enrolled': enrolled});
          break;
        case 'voiceIdentityEnroll':
          final profileId = (message['profileId'] ?? '').toString();
          if (message['consent'] != true) {
            await _sendVoiceIdentityEvent('error', {'message': 'Explicit local voice-processing consent is required before enrolment.'});
            break;
          }
          if (profileId.isEmpty) {
            await _sendVoiceIdentityEvent('error', {'message': 'An EJ Nexus profile is required.'});
            break;
          }
          final microphonePermission = await Permission.microphone.request();
          if (!microphonePermission.isGranted) {
            await _sendVoiceIdentityEvent('error', {'message': 'Microphone permission is required to enrol your voice.'});
            break;
          }
          await _sendVoiceIdentityEvent('progress', {'message': 'Preparing offline speaker verification…'});
          try {
            await _voiceIdentity.enroll(
              profileId,
              onStatus: (message) => unawaited(_sendVoiceIdentityEvent('progress', {'message': message})),
            );
            await _sendVoiceIdentityEvent('enrolled', {'enrolled': true});
          } catch (error) {
            await _sendVoiceIdentityEvent('error', {'message': error.toString()});
          }
          break;
        case 'voiceIdentityVerify':
          final profileId = (message['profileId'] ?? '').toString();
          final microphonePermission = await Permission.microphone.request();
          if (!microphonePermission.isGranted) {
            await _sendVoiceIdentityEvent('error', {'message': 'Microphone permission is required to test your voice profile.'});
            break;
          }
          try {
            final matched = await _voiceIdentity.verify(
              profileId,
              onStatus: (message) => unawaited(_sendVoiceIdentityEvent('progress', {'message': message})),
            );
            await _sendVoiceIdentityEvent('verified', {'matched': matched});
          } catch (error) {
            await _sendVoiceIdentityEvent('error', {'message': error.toString()});
          }
          break;
        case 'voiceIdentityDelete':
          final profileId = (message['profileId'] ?? '').toString();
          await _voiceIdentity.deleteProfile(profileId);
          await _sendVoiceIdentityEvent('deleted', {'enrolled': false});
          break;
        case 'startSpeech':
          await _startNativeSpeech(
            (message['lang'] ?? 'en-NG').toString(),
            (message['profileId'] ?? '').toString(),
          );
          break;
        case 'stopSpeech':
          await _stopNativeSpeech();
          break;
        case 'speakNative':
          final requestId = (message['requestId'] ?? '').toString();
          final text = (message['text'] ?? '').toString().trim();
          if (text.isEmpty || text.length > 4000) {
            await _sendNativeTtsEvent('error', requestId, {'message': 'The voice reply is empty or too long.'});
            break;
          }
          try {
            await _nativeTtsSetup;
            _activeNativeTtsRequestId = requestId;
            await _nativeTts.stop();
            final result = await _nativeTts.speak(text, focus: true);
            if (_activeNativeTtsRequestId != requestId) break;
            if (result != 1) throw Exception('The Android text-to-speech engine did not start.');
            await _sendNativeTtsEvent('complete', requestId, {});
          } catch (error) {
            if (_activeNativeTtsRequestId == requestId) {
              await _sendNativeTtsEvent('error', requestId, {'message': error.toString()});
            }
          } finally {
            if (_activeNativeTtsRequestId == requestId) _activeNativeTtsRequestId = null;
          }
          break;
        case 'stopNativeSpeech':
          final cancelledRequest = _activeNativeTtsRequestId;
          _activeNativeTtsRequestId = null;
          await _nativeTts.stop();
          if (cancelledRequest != null) {
            await _sendNativeTtsEvent('cancelled', cancelledRequest, {});
          }
          break;
      }
    } catch (_) {
      await _sendSpeechEvent('error', 'The native voice request could not be processed.');
    }
  }

  Future<void> _configureNativeTts() async {
    try {
      await _nativeTts.awaitSpeakCompletion(true);
      final enNgAvailable = await _nativeTts.isLanguageAvailable('en-NG').catchError((_) => false);
      await _nativeTts.setLanguage(enNgAvailable == true ? 'en-NG' : 'en-US');
      await _nativeTts.setSpeechRate(0.48);
      await _nativeTts.setPitch(1.0);
    } catch (error) {
      debugPrint('EJ Nexus native Android TTS setup unavailable: $error');
    }
  }

  Future<void> _sendNativeTtsEvent(String type, String requestId, Map<String, dynamic> detail) async {
    final encoded = jsonEncode(detail);
    try {
      await _controller.runJavaScript(
        "window.dispatchEvent(new CustomEvent('ej-native-tts', {detail: {type: ${jsonEncode(type)}, requestId: ${jsonEncode(requestId)}, data: $encoded}}));",
      );
    } catch (_) {}
  }

  Future<void> _sendVoiceIdentityEvent(String type, Map<String, dynamic> detail) async {
    final encoded = jsonEncode(detail);
    try {
      await _controller.runJavaScript(
        "window.dispatchEvent(new CustomEvent('ej-native-voice-identity', {detail: {type: ${jsonEncode(type)}, data: $encoded}}));",
      );
    } catch (_) {}
  }

  Future<void> _sendWifiEvent(String type, Map<String, dynamic> detail) async {
    final encoded = jsonEncode(detail);
    try {
      await _controller.runJavaScript(
        "window.dispatchEvent(new CustomEvent('ej-native-wifi', {detail: {type: ${jsonEncode(type)}, data: $encoded}}));",
      );
    } catch (_) {}
  }

  Future<void> _sendPilotEvent(String type, Map<String, dynamic> detail) async {
    final encoded = jsonEncode(detail);
    try {
      await _controller.runJavaScript(
        "window.dispatchEvent(new CustomEvent('ej-native-pilot', {detail: {type: ${jsonEncode(type)}, data: $encoded}}));",
      );
    } catch (_) {}
  }

  Future<void> _startNativeSpeech(String language, String profileId) async {
    final permission = await Permission.microphone.request();
    if (!permission.isGranted) {
      await _sendSpeechEvent('error', 'Microphone permission was not granted.');
      return;
    }
    if (profileId.trim().isEmpty || !await _voiceIdentity.hasProfile(profileId)) {
      await _sendSpeechEvent('error', 'Voice activation is locked. Enrol your voice in Settings on this device first.');
      return;
    }
    await _sendSpeechEvent('status', 'Checking your enrolled voice. Speak naturally for four seconds, then speak your command when listening begins.');
    var voiceMatched = false;
    try {
      voiceMatched = await _voiceIdentity.verify(
        profileId,
        onStatus: (message) => unawaited(_sendSpeechEvent('status', message)),
      );
    } catch (error) {
      await _sendSpeechEvent('error', 'Voice verification failed closed: $error');
      return;
    }
    if (!voiceMatched) {
      await _sendSpeechEvent('error', 'Voice did not match the enrolled profile. Voice activation was blocked.');
      return;
    }
    if (!_speechInitialized) {
      _speechInitialized = await _speech.initialize(
        onStatus: (status) {
          if (status == 'done' || status == 'notListening') {
            _nativeSpeechTimeout?.cancel();
            _nativeSpeechTimeout = null;
            unawaited(_sendSpeechEvent('end'));
          }
        },
        onError: (error) {
          _nativeSpeechTimeout?.cancel();
          _nativeSpeechTimeout = null;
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
      _nativeSpeechTimeout?.cancel();
      await _speech.listen(
        onResult: (result) {
          if (result.finalResult) {
            _nativeSpeechTimeout?.cancel();
            _nativeSpeechTimeout = null;
          }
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
      // Recover if a vendor speech service never emits done/notListening.
      _nativeSpeechTimeout = Timer(const Duration(seconds: 27), () {
        _nativeSpeechTimeout = null;
        unawaited(_stopNativeSpeech(notifyEnd: true));
      });
    } catch (error) {
      await _sendSpeechEvent('error', error.toString());
    }
  }

  Future<void> _stopNativeSpeech({bool notifyEnd = true}) async {
    _nativeSpeechTimeout?.cancel();
    _nativeSpeechTimeout = null;
    try {
      if (await _speech.isListening) {
        await _speech.stop();
      } else {
        await _speech.cancel();
      }
    } catch (_) {}
    if (notifyEnd) await _sendSpeechEvent('end');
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
    // Voice replies are generated after network work; Android WebView must not
    // reject audio playback merely because it is no longer in the original tap.
    await androidController.setMediaPlaybackRequiresUserGesture(false);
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

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _foregroundPush?.cancel();
    _openedPush?.cancel();
    _tokenRefresh?.cancel();
    _nativeSpeechTimeout?.cancel();
    unawaited(_speech.cancel());
    unawaited(_nativeTts.stop().then<void>((_) {}));
    unawaited(_voiceIdentity.dispose());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: !_canGoBack,
      onPopInvokedWithResult: (didPop, result) {
        if (!didPop) unawaited(_controller.goBack().catchError((_) {}));
      },
      child: Scaffold(
        backgroundColor: const Color(0xFF020817),
        body: SafeArea(
          top: false,
          bottom: false,
          child: Stack(
            children: [
              WebViewWidget.fromPlatformCreationParams(
                params: AndroidWebViewWidgetCreationParams(
                  controller: _controller.platform,
                  // Use Android native Hybrid Composition instead of the
                  // default texture-backed surface to avoid known
                  // SurfaceTexture/platform-view rendering edge cases.
                  displayWithHybridComposition: true,
                ),
              ),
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
