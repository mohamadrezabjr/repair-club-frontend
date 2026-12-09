# Plate recognition models — data and license

`public/models/plate/plate.onnx` (plate detector) and `chars.onnx` (character detector) are
YOLO11n models trained on Iranian license plates and quantized to int8.

Data:
- **IR-LPR** — Large Scale of Iranian License Plate Recognition Dataset — https://github.com/mut-deep/IR-LPR
  (M. Rahmani, M. Sabaghian, S. M. Moghadami, M. M. Talaie, M. Naghibi, M. A. Keyvanrad, IEEE 2022). **GPL-3.0**.
- **Iranis** — A Large-scale Dataset of Farsi License Plate Characters — https://github.com/alitourani/Iranis-dataset
  (A. Tourani et al., IPRIA 2021, DOI 10.1109/IPRIA53572.2021.9483461). **GPL-3.0**.
  Its 2,519 real «پ» crops (green police plates) were pasted into real IR-LPR plates recoloured green.
- Synthetic letters for plates the public data lacks: «ث» (green, IRGC), «ش» (khaki, army), «ز» / «ف» (blue),
  rendered with Noto Arabic fonts onto recoloured real IR-LPR plates. Tested with a font not used in training (DejaVu).
  «ش» is also built from real Iranis «س» bodies plus three drawn dots (a real blurry army plate was read as «ص»).

The trained weights are distributed under GPL-3.0. Training framework: Ultralytics YOLO (AGPL-3.0); base `yolo11n.pt`.
Labels with missing or extra characters (about 6%) were excluded from training and testing.

Measured on held-out test data (character model `chars_v7`):
- 9,485 real plate crops: whole plate 95.74% (earlier model 95.75%); س 98.1% (96.2%), ص 96.5% (97.7%)
- end-to-end on 3,513 car photos: plate found 100%, whole plate read correctly 97.4% (earlier 97.0%)
- real «پ»/«ث» plates in the test split: 3/3 (earlier 0/3)
- synthetic coloured plates (unseen font / unseen Iranis crops), whole plate / letter:
  پ 92.6% / 99.8% · ث 90.7% / 95.7% · ش 95.5% / 99.5% (from real «س»: 93.7% / 99.7%) · ز 78.0% / 81.0% · ف 92.3% / 99.0%
- single-frame lock (every character ≥ 0.84): 19.3% of plates, 99.84% correct — recalibrate this after every retrain

The training pipeline lives outside this repository (~/plate-training; scripts/build_police.py and build_sh_real.py build the coloured plates).
Letters still missing (D/S, ژ, ک, گ) fall back to the template recognizer; diplomatic plates are detected by
background colour and get «D» marked as uncertain.
