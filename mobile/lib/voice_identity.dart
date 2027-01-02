import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:crypto/crypto.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:path_provider/path_provider.dart';
import 'package:record/record.dart';
import 'package:sherpa_onnx/sherpa_onnx.dart' as sherpa;

/// Device-local speaker matching for EJ Nexus.
///
/// This is an experimental voice-match gate, not liveness detection or strong
/// authentication. Never use it to approve payments, account changes or other
/// sensitive actions. Raw enrollment/test WAV files are deleted after use;
/// only encrypted speaker embeddings are retained in Android secure storage.
class VoiceIdentityService {
  static const String _modelFile =
      '3dspeaker_speech_campplus_sv_en_voxceleb_16k.onnx';
  static const String _modelUrl =
      'https://github.com/k2-fsa/sherpa-onnx/releases/download/'
      'speaker-recongition-models/3dspeaker_speech_campplus_sv_en_voxceleb_16k.onnx';
  static const String _modelSha256 =
      '98daf9bcf1c8abf3db374fec4c27a5eda7c58705bb3f180d057b085a72a88bb5';

  // sherpa-onnx uses 0.6 in its sample. This is a provisional starting point,
  // not a calibrated operating point for Nigerian English or this phone.
  static const double _provisionalThreshold = 0.6;
  static const FlutterSecureStorage _secureStorage = FlutterSecureStorage();

  final AudioRecorder _recorder = AudioRecorder();
  final http.Client _http = http.Client();
  sherpa.SpeakerEmbeddingExtractor? _extractor;
  bool _bindingsReady = false;
  bool _busy = false;

  String _storageKey(String profileId) {
    final normalized = profileId.trim();
    if (normalized.isEmpty || normalized.length > 256) {
      throw ArgumentError('A valid EJ Nexus profile identifier is required.');
    }
    return 'ej_voice_embedding_v1_${sha256.convert(utf8.encode(normalized))}';
  }

  Future<bool> hasProfile(String profileId) async {
    try {
      final value = await _secureStorage.read(key: _storageKey(profileId));
      if (value == null || value.isEmpty) return false;
      final decoded = jsonDecode(value);
      return decoded is Map &&
          decoded['version'] == 1 &&
          decoded['embeddings'] is List &&
          (decoded['embeddings'] as List).length >= 3;
    } catch (_) {
      return false;
    }
  }

  Future<File> _ensureModel(void Function(String)? onStatus) async {
    final support = await getApplicationSupportDirectory();
    final directory = Directory('${support.path}/ej-nexus-voice-models');
    if (!await directory.exists()) {
      await directory.create(recursive: true);
    }
    final model = File('${directory.path}/$_modelFile');
    if (await model.exists()) {
      final digest = sha256.convert(await model.readAsBytes()).toString();
      if (digest == _modelSha256) return model;
      await model.delete();
    }

    onStatus?.call('Downloading the 29 MB offline voice model. Keep EJ Nexus online for this one-time setup.');
    final response = await _http
        .get(Uri.parse(_modelUrl))
        .timeout(const Duration(minutes: 3));
    if (response.statusCode != 200) {
      throw Exception('Voice model download failed (HTTP ${response.statusCode}).');
    }
    final digest = sha256.convert(response.bodyBytes).toString();
    if (digest != _modelSha256) {
      throw Exception('Voice model integrity check failed. The file was rejected.');
    }
    final temporary = File('${model.path}.download');
    await temporary.writeAsBytes(response.bodyBytes, flush: true);
    await temporary.rename(model.path);
    return model;
  }

  Future<sherpa.SpeakerEmbeddingExtractor> _getExtractor(
      void Function(String)? onStatus) async {
    if (_extractor != null) return _extractor!;
    if (!_bindingsReady) {
      await sherpa.initBindingsAsync();
      _bindingsReady = true;
    }
    final model = await _ensureModel(onStatus);
    _extractor = sherpa.SpeakerEmbeddingExtractor(
      config: sherpa.SpeakerEmbeddingExtractorConfig(
        model: model.path,
        numThreads: 1,
        debug: false,
        provider: 'cpu',
      ),
    );
    if (_extractor!.dim <= 0) {
      _extractor!.free();
      _extractor = null;
      throw Exception('The offline speaker model could not be initialized.');
    }
    return _extractor!;
  }

  Future<Float32List> _recordEmbedding(
    sherpa.SpeakerEmbeddingExtractor extractor,
    Duration duration,
    void Function(String)? onStatus,
  ) async {
    if (!await _recorder.hasPermission()) {
      throw Exception('Microphone permission is required for voice verification.');
    }
    final temp = await getTemporaryDirectory();
    final file = File('${temp.path}/ej-voice-${DateTime.now().microsecondsSinceEpoch}.wav');
    try {
      onStatus?.call('Recording. Speak naturally and clearly until the prompt finishes.');
      await _recorder.start(
        const RecordConfig(
          encoder: AudioEncoder.wav,
          sampleRate: 16000,
          numChannels: 1,
          autoGain: true,
          echoCancel: true,
          noiseSuppress: true,
        ),
        path: file.path,
      );
      await Future.delayed(duration);
      await _recorder.stop();
      if (!await file.exists() || await file.length() < 12000) {
        throw Exception('The recording was too short or empty. Please try again.');
      }

      final wave = sherpa.readWave(file.path);
      if (wave.sampleRate != 16000 || wave.samples.length < 16000) {
        throw Exception('The microphone did not provide enough 16 kHz voice audio.');
      }
      final stream = extractor.createStream();
      try {
        stream.acceptWaveform(samples: wave.samples, sampleRate: wave.sampleRate);
        stream.inputFinished();
        if (!extractor.isReady(stream)) {
          throw Exception('There was not enough clear speech. Please speak for the full recording.');
        }
        final embedding = extractor.compute(stream);
        if (embedding.isEmpty) {
          throw Exception('The voice model could not process that recording.');
        }
        return embedding;
      } finally {
        stream.free();
      }
    } finally {
      try {
        if (await _recorder.isRecording()) await _recorder.stop();
      } catch (_) {}
      try {
        if (await file.exists()) await file.delete();
      } catch (_) {}
    }
  }

  Future<void> enroll(
    String profileId, {
    void Function(String)? onStatus,
  }) async {
    if (_busy) throw Exception('A voice operation is already running.');
    _busy = true;
    try {
      final extractor = await _getExtractor(onStatus);
      final embeddings = <Float32List>[];
      for (var i = 1; i <= 3; i++) {
        onStatus?.call('Voice enrolment sample $i of 3. Speak for five seconds.');
        embeddings.add(await _recordEmbedding(
          extractor,
          const Duration(seconds: 5),
          onStatus,
        ));
      }
      final value = jsonEncode({
        'version': 1,
        'createdAt': DateTime.now().toUtc().toIso8601String(),
        'model': _modelFile,
        'embeddings': embeddings
            .map((embedding) => embedding.map((v) => v.toDouble()).toList())
            .toList(),
      });
      await _secureStorage.write(key: _storageKey(profileId), value: value);
      onStatus?.call('Voice profile saved securely on this device.');
    } finally {
      _busy = false;
    }
  }

  Future<bool> verify(
    String profileId, {
    void Function(String)? onStatus,
  }) async {
    if (_busy) throw Exception('A voice operation is already running.');
    _busy = true;
    try {
      final raw = await _secureStorage.read(key: _storageKey(profileId));
      if (raw == null) throw Exception('No voice profile is enrolled on this device.');
      final decoded = jsonDecode(raw);
      final rows = decoded is Map ? decoded['embeddings'] : null;
      if (decoded is! Map || decoded['version'] != 1 || rows is! List || rows.length < 3) {
        throw Exception('The saved voice profile is incomplete. Delete it and enrol again.');
      }
      final extractor = await _getExtractor(onStatus);
      final manager = sherpa.SpeakerEmbeddingManager(extractor.dim);
      try {
        final embeddings = rows.map((row) {
          if (row is! List || row.length != extractor.dim) {
            throw Exception('The saved voice profile does not match this model. Re-enrol your voice.');
          }
          return Float32List.fromList(row.map((value) => (value as num).toDouble()).toList());
        }).toList();
        if (!manager.addMulti(name: 'owner', embeddingList: embeddings)) {
          throw Exception('The saved voice profile could not be loaded.');
        }
        final candidate = await _recordEmbedding(
          extractor,
          const Duration(seconds: 4),
          onStatus,
        );
        final accepted = manager.verify(
          name: 'owner',
          embedding: candidate,
          threshold: _provisionalThreshold,
        );
        onStatus?.call(accepted
            ? 'Voice matched the enrolled profile.'
            : 'Voice did not match the enrolled profile. Voice activation was blocked.');
        return accepted;
      } finally {
        manager.free();
      }
    } finally {
      _busy = false;
    }
  }

  Future<void> deleteProfile(String profileId) async {
    await _secureStorage.delete(key: _storageKey(profileId));
  }

  Future<void> dispose() async {
    _extractor?.free();
    _extractor = null;
    _http.close();
    await _recorder.dispose();
  }
}
