# 240 fitur wajib dan penting

Semua butir di bawah adalah usulan fitur, belum dikerjakan. Kolom prioritas: P0 = wajib sebelum rilis publik, P1 = penting untuk live harian, P2 = menaikkan kualitas.

## A. Host AI & Percakapan (1-40)

1. P0 Persona per tema bisa diedit dari panel, bukan hanya `theme.json`.
2. P0 Daftar kata terlarang per tema yang bisa diubah host.
3. P0 Batas panjang balasan (kata) sebagai setelan.
4. P0 Mode "hanya balas gift" untuk live ramai.
5. P0 Tombol jeda AI (pause) tanpa mematikan overlay.
6. P1 Antrean balasan dengan posisi terlihat (1/3).
7. P1 Prioritas komentar dari pengirim gift.
8. P1 Balas komentar yang mengandung pertanyaan lebih dulu.
9. P1 Deteksi komentar duplikat dan lewati.
10. P1 Filter komentar berisi link otomatis.
11. P1 Filter komentar berisi kata kasar dengan daftar bawaan Indonesia.
12. P1 Riwayat 20 balasan terakhir di panel, bisa disalin.
13. P1 Tombol "ulangi balasan terakhir".
14. P1 Pilih mood manual dari panel untuk tes.
15. P1 Setelan suhu/kreativitas AI (temperature).
16. P1 Setelan panjang konteks percakapan (0-10 putaran).
17. P1 Beberapa persona (lembut, ceria, jutek) yang bisa diganti cepat.
18. P1 Sapaan otomatis untuk penonton baru (dengan nama).
19. P1 Ucapan terima kasih otomatis untuk gift dengan nama gift.
20. P1 Balasan khusus untuk gift besar per jenis gift.
21. P1 Mode "diam saat sepi" mengikuti jumlah komentar.
22. P1 Ringkasan harian: jumlah komentar, balasan, gift.
23. P1 Simpan transkrip sesi ke `data/` (bisa dimatikan).
24. P1 Ekspor transkrip CSV/JSON.
25. P1 Deteksi bahasa komentar; balas Indonesia walau komentar Inggris.
26. P2 Terjemahan komentar asing ke Indonesia di bubble kecil.
27. P2 Saran balasan sebelum dikirim (mode review).
28. P2 Tolak balasan yang menyebut merek/link.
29. P2 Tolak balasan yang menyinggung penampilan penonton.
30. P2 Fallback lokal dengan variasi lebih banyak per mood.
31. P2 Fallback lokal memakai nama gift sebenarnya.
32. P2 Cache balasan AI untuk komentar identik (hemat kuota).
33. P2 Hitung biaya token per sesi (perkiraan).
34. P2 Peringatan saat kuota API hampir habis.
35. P2 Dukungan endpoint OpenAI-compatible lain (Groq, OpenRouter).
36. P2 Uji koneksi endpoint tanpa mengirim komentar.
37. P2 Timeout adaptif (naik saat jaringan lambat).
38. P2 Coba ulang 1x saat error 429 dengan jeda.
39. P2 Log alasan fallback (key kosong, timeout, diblokir filter).
40. P2 Status "AI siap" dengan latensi terakhir.

## B. Suara & Audio (41-75)

41. P0 Tombol uji suara di panel (dengar contoh).
42. P0 Pilih voice perempuan Indonesia lain sebagai alternatif.
43. P0 Volume musik dan volume suara terpisah.
44. P0 Mute total satu tombol.
45. P1 Pitch/rate sebagai slider, bukan hanya tema.
46. P1 Preset suara: lembut, ceria, tenang.
47. P1 Efek gema/ruang kelas opsional.
48. P1 Ducking musik saat Niszaaa bicara.
49. P1 Musik latar loop 60 detik (piano lembut).
50. P1 Fade in/out musik saat mulai/selesai.
51. P1 SFX: notifikasi komentar, gift kecil, gift besar.
52. P1 Suara khusus saat mood berubah.
53. P1 Antrean TTS dengan batas 3 klip.
54. P1 Batalkan klip lama saat balasan baru datang.
55. P1 Indikator klip yang sedang diputar.
56. P1 Cache TTS per teks untuk hemat.
57. P1 Bersihkan cache TTS dari panel.
58. P1 Batas durasi satu klip TTS.
59. P2 Suara tawa/ekspresi pendek (non-TTS).
60. P2 Napas/jeda alami antar kalimat.
61. P2 Normalisasi angka dan singkatan sebelum TTS.
62. P2 Ejaan nama penonton yang sulit.
63. P2 Ucapkan emoji sebagai kata (opsional).
64. P2 Volume per mood.
65. P2 Mode "bisik" saat jam sepi.
66. P3 Output audio ke perangkat lain (cast).
67. P3 Rekaman sesi audio (opsional).
68. P3 Spektrum audio di panel host.
69. P3 Uji latensi TTS di panel.
70. P3 Dukungan voice pria untuk NPC tamu.
71. P3 Dua suara berdialog (Niszaaa + tamu).
72. P3 Musik bertingkat mengikuti jumlah penonton.
73. P3 SFX kebisingan kelas sangat halus.
74. P3 Pengaturan loudness target (LUFS) sederhana.
75. P3 Peringatan klip terlalu keras/terlalu pelan.

## C. Visual & Overlay (76-115)

76. P0 Kedip mata otomatis tiap 4-8 detik.
77. P0 Gerak kepala halus (idle sway).
78. P0 Batas tinggi bubble + auto-shrink font.
79. P0 Posisi bubble/comment tidak bertumpuk.
80. P0 Semua mood punya aset (tanpa placeholder).
81. P1 4 ekspresi tambahan (tertawa, tepuk, lambai, menunjuk).
82. P1 Aksen warna per mood.
83. P1 Animasi masuk/keluar bubble lebih halus (150ms).
84. P1 Efek partikel debu kelas (hemat, bisa dimatikan).
85. P1 Cahaya jendela bergerak perlahan (opsional).
86. P1 Latar alternatif pagi/sore/malam.
87. P1 Indikator status: Diam/Mendengar/Berbicara.
88. P1 Nama penonton di bubble dengan gaya berbeda.
89. P1 Badge gift besar (ikon kado) saat gift masuk.
90. P1 Animasi terima kasih saat gift besar.
91. P1 Tampilkan jumlah penonton (opsional, dari live).
92. P1 Jam kelas di overlay mengikuti waktu nyata.
93. P1 Teks pengumuman bergulir untuk info host.
94. P1 Safe zone overlay bisa dilihat dari panel.
95. P1 Mode "layar penuh" tombol lebih jelas.
96. P1 Tangkapan layar overlay dari panel.
97. P2 Tema warna overlay (cerah/senja/malam).
98. P2 Efek getar halus saat gift besar.
99. P2 Efek zoom lembut ke wajah saat malu.
100. P2 Bayangan dinamis mengikuti cahaya jendela.
101. P2 Animasi papan tulis untuk teks panjang.
102. P2 Hujan/awan di luar jendela (opsional).
103. P2 Overlay statistik kecil (komentar, gift).
104. P2 Ticker komentar terbaru di bawah.
105. P2 Kartu "penonton teratas" sesi.
106. P2 Efek transisi antar adegan (kelas ke papan tulis).
107. P2 Pose duduk di meja sebagai variasi.
108. P2 Pose berdiri di papan tulis.
109. P3 Efek 3D parallax ringan pada latar.
110. P3 Model karakter 3D (jalur jauh).
111. P3 Ekspresi transisi antar frame (bukan fade).
112. P3 Variasi seragam (rompi, cardigan).
113. P3 Aksesori reaktif (pita bergerak saat kaget).
114. P3 Latar dapat diganti host tanpa restart.
115. P3 Pratinjau overlay di dalam panel.

## D. Panel Host & Kontrol (116-160)

116. P0 Hentikan AI satu tombol.
117. P0 Uji AI dengan nama penonton sendiri.
118. P0 Simpan konfirmasi visual ("Tersimpan").
119. P0 Tampilkan status koneksi live + AI berdampingan.
120. P0 Toggle tampil/sembunyi API key.
121. P1 Hitung mundur jeda balasan.
122. P1 Daftar komentar terbaru bisa diklik untuk dibalas ulang.
123. P1 Filter feed: komentar/gift/balasan.
124. P1 Tombol bersihkan feed dan log.
125. P1 Riwayat 50 baris bertahan sampai reload berikutnya.
126. P1 Pilih mood manual untuk tes visual.
127. P1 Pemicu gift tiruan (simulasi).
128. P1 Pemicu komentar tiruan.
129. P1 Slider jeda dengan angka.
130. P1 Preset kecepatan balasan (cepat/normal/santai).
131. P1 Peringatan bila key tidak valid.
132. P1 Ukuran teks panel bisa diperbesar.
133. P1 Mode gelap/terang panel.
134. P1 Tautan cepat ke `/privacy` dan `/help`.
135. P1 Versi aplikasi + tema di footer.
136. P1 Tombol "salin transkrip".
137. P1 Tombol "buka overlay di jendela baru".
138. P1 Status "Niszaaa berbicara" dengan durasi.
139. P1 Statistik sesi: durasi, komentar, gift.
140. P1 Ekspor statistik CSV.
141. P2 Kontrol dari HP lain via token.
142. P2 Notifikasi browser saat ada gift besar.
143. P2 Jadwal otomatis mulai/selesai live.
144. P2 Daftar tugas (checklist) sebelum live.
145. P2 Tombol "ulang tes terakhir".
146. P2 Catatan host per sesi.
147. P2 Penanda komentar penting (bintang).
148. P2 Sorot penonton yang sering berkomentar.
149. P2 Blokir penonton tertentu (per sesi).
150. P2 Batasi 1 balasan per penonton per menit.
151. P2 Tombol "berhenti balas nama ini".
152. P2 Tampilkan sisa kuota perkiraan.
153. P2 Peringatan saat live sepi >5 menit.
154. P2 Rekomendasi pemicu info otomatis.
155. P2 Panel bisa di-embed di aplikasi lain.
156. P3 Tata letak panel bisa diatur (drag).
157. P3 Banyak panel host sekaligus.
158. P3 Kunci panel agar tidak tersentuh.
159. P3 Pemutar musik dari panel.
160. P3 Tombol panik (mute + hentikan semua).

## E. Aplikasi & Mobile (161-200)

161. P0 Matikan `allowBackup`.
162. P0 Batasi cleartext ke loopback.
163. P0 Minta izin notifikasi runtime.
164. P0 Aksi "Hentikan" di notifikasi.
165. P0 Status server lokal gagal + coba lagi.
166. P1 Backoff untuk restart service.
167. P1 Indikator mode lokal vs eksternal jelas.
168. P1 Salin alamat server.
169. P1 Deep link ke halaman Live.
170. P1 Versi build di Setelan.
171. P1 Ukuran unduhan di banner update.
172. P1 Verifikasi hash APK.
173. P1 Panduan TestFlight iOS.
174. P1 Cache aset overlay agar tidak hitam.
175. P1 Panduan baterai per vendor.
176. P1 Jalur tutup port yang eksplisit.
177. P1 Bagikan log tanpa token.
178. P1 Pesan non-loopback yang jelas.
179. P1 Pemeriksaan isi APK di CI.
180. P1 Job `node --check` di CI.
181. P2 Mode kiosk (layar overlay saja).
182. P2 Tetap hidup saat layar mati (uji + dokumentasi).
183. P2 Getar saat gift besar (opsional).
184. P2 Widget ringkasan live.
185. P2 Notifikasi saat live putus.
186. P2 Kontrol mulai/hentikan dari notifikasi.
187. P2 Pintasan cepat (shortcut) ke overlay.
188. P2 Dukungan tablet (tata letak dua kolom).
189. P2 Orientasi terkunci saat live.
190. P2 Ukuran aplikasi lebih kecil (hapus aset ganda).
191. P2 Unduh aset tema sesuai permintaan.
192. P2 Update tema tanpa update APK.
193. P2 Diagnostik jaringan di aplikasi.
194. P2 Uji mikrofon/kamera (jika nanti ada).
195. P3 Multi-akun TikTok.
196. P3 Sinkronisasi setelan antar perangkat.
197. P3 Cadangan/restore setelan.
198. P3 Mode offline penuh.
199. P3 Watch app / companion sederhana.
200. P3 Auto-update senyap dengan persetujuan.

## F. Data, Analitik, dan Operasional (201-240)

201. P0 Catat komentar yang diblokir filter.
202. P0 Rotasi token kontrol dari UI.
203. P0 Retensi log yang bisa diatur.
204. P0 Tombol hapus data sesi.
205. P0 Catatan privasi untuk pengiriman ke DeepSeek.
206. P1 Dashboard sesi: komentar/menit, gift/menit.
207. P1 Grafik sederhana 60 menit terakhir.
208. P1 Ekspor sesi lengkap (JSON).
209. P1 Ringkasan mingguan.
210. P1 Deteksi jam ramai.
211. P1 Rekomendasi jeda berdasarkan data.
212. P1 Uji beban ringan (simulasi 100 komentar).
213. P1 Telemetri lokal saja (tanpa kirim keluar).
214. P1 Peringatan memori/CPU saat live.
215. P1 Monitor ukuran cache TTS.
216. P1 Monitor kuota API harian.
217. P1 Jadwal bersihkan data lama.
218. P1 Kesehatan koneksi TikTok (latensi event).
219. P1 Uji reconnect otomatis.
220. P1 Log terstruktur (level + waktu).
221. P2 Pembanding antar sesi.
222. P2 Ekspor untuk spreadsheet.
223. P2 Laporan bug satu klik (tanpa token).
224. P2 Mode demo yang lebih kaya.
225. P2 Skrip pemuatan ulang tema.
226. P2 Pemeriksaan aset hilang saat start.
227. P2 Validasi tema sebelum diaktifkan.
228. P2 Peringatan tema tidak lengkap.
229. P2 Migrasi setelan antar versi.
230. P2 Rollback tema ke versi sebelumnya.
231. P2 Penjadwalan backup `data/`.
232. P2 Pemulihan cepat dari backup.
233. P2 Pembersihan otomatis cache gambar.
234. P2 Batas penggunaan disk.
235. P3 Metrik lintas sesi.
236. P3 Perbandingan tema.
237. P3 Analitik penonton (tanpa data pribadi).
238. P3 Prediksi jam terbaik.
239. P3 Notifikasi ringkasan harian ke HP.
240. P3 Integrasi webhook ringan (opsional).
