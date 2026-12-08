# Plate recognition models — data and license

`public/models/plate/plate.onnx` (plate detector) and `chars.onnx` (character detector) are
YOLO11n models trained on the **IR-LPR** dataset of Iranian license plates and quantized to int8.

- Dataset: IR-LPR: Large Scale of Iranian License Plate Recognition Dataset — https://github.com/mut-deep/IR-LPR
  (M. Rahmani, M. Sabaghian, S. M. Moghadami, M. M. Talaie, M. Naghibi, M. A. Keyvanrad, IEEE 2022)
- Dataset license: **GPL-3.0**. The trained weights are distributed under the same license.
- Training framework: Ultralytics YOLO (AGPL-3.0); base weights `yolo11n.pt`.
- Labels with missing or extra characters (about 6%) were excluded from training and testing.

Measured on the dataset's held-out test split:
- character model, ground-truth plate crops: whole plate 95.8%, letter 99.3%
- end-to-end on 3,513 car photos: plate found 100%, whole plate read correctly 97.0%
- int8 vs fp32: no measurable difference (96.3% vs 96.1% on 1,500 plates)

The training pipeline lives outside this repository (~/plate-training).
Letters missing from the dataset (D/S, ژ, ف, ک, گ, …) fall back to the template recognizer;
diplomatic plates are detected by background color and get «D» marked as uncertain.
