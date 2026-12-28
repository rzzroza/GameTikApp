name: Usulan tema atau fitur
description: Ide tema baru, perbaikan, atau fitur
labels: [enhancement]
body:
  - type: dropdown
    id: jenis
    attributes:
      label: Jenis usulan
      options:
        - Tema baru
        - Fitur baru
        - Perbaikan tampilan
        - Perbaikan performa
        - Dokumentasi
    validations:
      required: true
  - type: textarea
    id: masalah
    attributes:
      label: Masalah yang ingin diselesaikan
      placeholder: Saat live ramai, Niszaaa tidak sempat membalas gift...
    validations:
      required: true
  - type: textarea
    id: usulan
    attributes:
      label: Usulan
    validations:
      required: true
  - type: textarea
    id: alternatif
    attributes:
      label: Alternatif yang sudah kamu pertimbangkan
  - type: checkboxes
    id: cek
    attributes:
      label: Sebelum mengirim
      options:
        - label: Sudah mencari issue serupa
          required: true
        - label: Usulan ini tidak memuat token atau kunci
          required: true
