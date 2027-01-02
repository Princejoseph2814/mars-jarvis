# EJ Nexus Android — third-party notices

## 3D-Speaker CAM++ English speaker-embedding model

- Model file: `3dspeaker_speech_campplus_sv_en_voxceleb_16k.onnx`
- Downloaded at first explicit enrolment from the official sherpa-onnx `speaker-recongition-models` release.
- SHA-256 pinned in `mobile/lib/voice_identity.dart`: `357a834f702b80161e5b981182c038e18553c1f2ca752ed6cec2052365d4129b`.
- Original model project: ModelScope / Alibaba 3D-Speaker CAM++ (VoxCeleb).
- Project/model license: Apache License 2.0. A copy is included in [APACHE-2.0.txt](APACHE-2.0.txt).
- Upstream sources: https://github.com/modelscope/3D-Speaker and https://github.com/k2-fsa/sherpa-onnx/releases/tag/speaker-recongition-models
- Research citation: Hui Wang et al., “CAM++: A Fast and Efficient Network for Speaker Verification Using Context-Aware Masking,” Interspeech 2023.

## sherpa_onnx Flutter runtime

The app uses the `sherpa_onnx` Flutter package for local speaker embedding extraction and matching. It is an upstream open-source dependency; see https://github.com/k2-fsa/sherpa-onnx and its Apache License 2.0. The same license text is included above.

The model and runtime are third-party materials, not EJ Nexus original intellectual property. Their respective upstream authors retain their rights and attribution.
