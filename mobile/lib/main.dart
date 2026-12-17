import 'dart:async';

import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:file_picker/file_picker.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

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
            // Keep EJ Nexus pages and its authentication redirects in the
            // same WebView so the original website experience is preserved.
            return NavigationDecision.navigate;
          },
        ),
      )
      ..loadRequest(Uri.parse(_siteUrl));
    unawaited(_configureAndroidFilePicker());
  }

  Future<void> _configureAndroidFilePicker() async {
    if (WebViewPlatform.instance is! AndroidWebViewPlatform) return;
    final androidController = _controller.platform as AndroidWebViewController;
    await androidController.setOnShowFileSelector((params) async {
      final current = Uri.tryParse(await _controller.currentUrl() ?? '');
      if (current?.host != 'princejoseph2814.github.io') return <String>[];
      try {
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
