# EJ Nexus Android — third-party notices

## 3D-Speaker ERes2Net English speaker-embedding model

- Model file: `3dspeaker_speech_eres2net_sv_en_voxceleb_16k.onnx`
- Downloaded at first explicit enrolment from the official sherpa-onnx `speaker-recongition-models` release.
- SHA-256 pinned in `mobile/lib/voice_identity.dart`: `c59158379255ad66e161679cca6af8d52d51e389e3224ab7d7a7baae295c2db5`.
- Original model project: ModelScope / Alibaba 3D-Speaker ERes2Net (VoxCeleb).
- Project/model license: Apache License 2.0. A copy is included in [APACHE-2.0.txt](APACHE-2.0.txt).
- Upstream sources: https://github.com/modelscope/3D-Speaker and https://github.com/k2-fsa/sherpa-onnx/releases/tag/speaker-recongition-models
- Research citation: Hui Wang et al., “ERes2Net: A Fast and Efficient Network for Speaker Verification Using Context-Aware Masking,” Interspeech 2023.

## sherpa_onnx Flutter runtime

The app uses the `sherpa_onnx` Flutter package for local speaker embedding extraction and matching. It is an upstream open-source dependency; see https://github.com/k2-fsa/sherpa-onnx and its Apache License 2.0. The same license text is included above.

The model and runtime are third-party materials, not EJ Nexus original intellectual property. Their respective upstream authors retain their rights and attribution.
