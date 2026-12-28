name: Laporan bug
description: Sesuatu tidak berjalan seperti seharusnya
labels: [bug]
body:
  - type: markdown
    attributes:
      value: |
        Jangan sertakan API key, token kontrol, atau isi `data/` di laporan. Untuk masalah keamanan, pakai tab Security, bukan issue.
  - type: input
    id: versi
    attributes:
      label: Versi
      description: Dari halaman Setelan atau `/api/health`
      placeholder: 2.0.0-build.6
    validations:
      required: true
  - type: dropdown
    id: platform
    attributes:
      label: Platform
      options:
        - Desktop (Node, browser)
        - Android (APK)
        - iOS
        - PWA
    validations:
      required: true
  - type: dropdown
    id: tema
    attributes:
      label: Tema aktif
      options:
        - mbg-sawit
        - meme-battle
        - niszaaa
        - template
        - lain
    validations:
      required: true
  - type: textarea
    id: langkah
    attributes:
      label: Langkah reproduksi
      placeholder: |
        1. Buka /live
        2. Sambungkan username
        3. Kirim gift
    validations:
      required: true
  - type: textarea
    id: harapan
    attributes:
      label: Yang diharapkan
    validations:
      required: true
  - type: textarea
    id: nyata
    attributes:
      label: Yang terjadi
    validations:
      required: true
  - type: textarea
    id: log
    attributes:
      label: Log atau tangkapan layar
      description: Tempel log server (tanpa token) atau gambar layar
