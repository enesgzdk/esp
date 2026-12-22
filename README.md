# İspanyolca A1–A2 (Español)

Sıfırdan **A1 → A2** İspanyolca öğreten; **disleksi dostu**, **ses/konuşma odaklı**, **çevrimdışı çalışan (PWA)** statik web uygulaması.

## Özellikler

- **630 Öğelik Birleşik Veri Seti (`./data.json`)**: 6 aşama × (50 kalıp + 50 kelime + 5 mini gramer kuralı).
- **Disleksi Dostu Okuma Ergonomisi**:
  - `Lexend` (varsayılan) ve `Atkinson Hyperlegible` Google Fonts yazı tipi desteği.
  - Geniş satır aralığı (`line-height: 1.65`), rahat harf aralığı (`letter-spacing: 0.02em`), varsayılan göz yormayan **sıcak koyu (dark/slate)** tema + **krem açık** tema geçişi.
  - Çalışma ekranında sıfır karmaşa: aynı anda yalnızca **tek bir büyük odak kartı**.
- **Ortama Göre 3 Çalışma Modu**:
  1. **Sesli / Kalıp Modu (Kulaklık / Yürüyüş)**: Web Speech API (`es-ES` / `es-MX`), Normal (`1.0x`) ve Yavaş (`0.75x`) okuma, shadowing için 2–3 saniye beklemeli **Otomatik Oynat (Auto-Play)**, varsayılan gizli metin + **Metni Göster**.
  2. **Hızlı Kelime Modu (Metro / Kısa Boşluklar)**: Ön yüzde sadece İspanyolca + ses; arka yüzde Türkçe/İngilizce anlam ve ortak kök ipucu. Altında 3 butonlu SRS (**Bilmedim** aynı gün, **Zorlandım** 1 gün, **Biliyorum** 3–4 gün).
  3. **Mini Gramer Modu (Masada / Evde Çalışma)**: Kısa özet kural + ipucu, tıklanabilir büyük şıklar, anlık görsel ve sesli geri bildirim + doğru cümleyi sesli okuma.
- **Klavye Kısayolları (Masaüstü Chrome)**:
  - `Boşluk`: Dinle (Kalıp) / Anlamı Göster (Kelime) / Sonraki (Gramer cevap sonrası)
  - `←` / `→`: Önceki / Sonraki kart
  - `1`–`3`: Kelime SRS değerlendirmesi · `1`–`4`: Gramer şık seçimi
  - `S`: Yavaş (`0.75x`) okuma · `R`: Tekrar dinle · `Esc`: Ana ekrana dön
- **Yedekleme ve Çevrimdışı PWA**:
  - `localStorage` tabanlı, soyutlanmış `./storage.js` veri katmanı + **JSON Dışa/İçe Aktarma**.
  - `./manifest.json` + `./sw.js` + `beforeinstallprompt` destekli tek tıkla **"Uygulamayı Yükle"** butonu.

---

## GitHub Pages ile Yayınlama

Tüm dosya yolları göreceli (`./...`) yazıldığı için uygulama `https://enesgzdk.github.io/esp/` alt dizininde ek ayar gerektirmeden çalışır.

1. GitHub'da **`esp`** deposunu açın (`https://github.com/enesgzdk/esp`).
2. Üst menüden **Settings** → sol menüden **Pages** sekmesine gidin.
3. **Build and deployment** altında:
   - **Source**: `Deploy from a branch`
   - **Branch**: `main` ve klasör `/ (root)` seçip **Save** butonuna tıklayın.
4. 1–2 dakika içinde uygulama **`https://enesgzdk.github.io/esp/`** adresinde yayında olur.

---

## Chrome'da Masaüstü ve Mobil Uygulama (PWA) Olarak Yükleme

### Masaüstü Chrome (Windows / macOS / Linux)
1. Chrome ile `https://enesgzdk.github.io/esp/` adresini açın.
2. Uygulamanın sağ üstündeki **"Uygulamayı Yükle"** butonuna tıklayın *(veya Chrome adres çubuğunun sağındaki yükleme simgesine / Menü `⋮` → **Yayınla, kaydet ve paylaş** → **Sayfayı uygulama olarak yükle** seçeneğine tıklayın)*.
3. **Yükle** onayından sonra **İspanyolca A1–A2 (Español)** bağımsız pencere uygulaması olarak açılır ve çevrimdışı çalışır.

### Mobil Chrome (Android)
1. `https://enesgzdk.github.io/esp/` adresini Chrome ile açın.
2. Uygulama içindeki **"Uygulamayı Yükle"** butonuna dokunun *(veya Menü `⋮` → **Ana ekrana ekle** / **Uygulamayı yükle**)*.

---

## Opsiyonel: İleride Supabase ile Bulut Senkronizasyon

Veri katmanı `./storage.js` içinde `LocalStorageAdapter` ile soyutlanmıştır. İleride kullanıcı bazlı bulut senkronizasyonu eklemek için Supabase SQL Editor üzerinde aşağıdaki tabloyu oluşturabilir ve aynı `load() / save(state) / clear()` arayüzünü uygulayan bir `SupabaseAdapter` bağlayabilirsiniz:

```sql
create table if not exists public.esp_user_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  schema_version integer not null default 1,
  prefs jsonb not null default '{}'::jsonb,
  streak jsonb not null default '{"current":0,"best":0,"lastActiveDate":null}'::jsonb,
  progress jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.esp_user_state enable row level security;

create policy "Users can read own ESP state"
  on public.esp_user_state for select
  using (auth.uid() = user_id);

create policy "Users can upsert own ESP state"
  on public.esp_user_state for insert
  with check (auth.uid() = user_id);

create policy "Users can update own ESP state"
  on public.esp_user_state for update
  using (auth.uid() = user_id);
```

---

## Proje Dosya Yapısı

```text
esp/
├── index.html        # Ana HTML iskeleti (Ana Ekran, Çalışma Ekranı, Ayarlar Modalı)
├── style.css         # Disleksi dostu koyu/açık tema ve responsive tasarım
├── app.js            # 3 çalışma modu, Web Speech API, shadowing, klavye kısayolları, PWA
├── storage.js        # LocalStorage + SRS + günlük seri + JSON yedekleme soyutlaması
├── data.json         # Birleştirilmiş 630 öğelik A1→A2 İspanyolca veri seti
├── manifest.json     # PWA manifesti (standalone, göreceli yollar)
├── sw.js             # Çevrimdışı önbellekleme Service Worker
├── icons/
│   ├── icon-192.png  # 192x192 PWA ikonu
│   ├── icon-512.png  # 512x512 PWA ikonu
│   └── icon.svg      # Vektör favicon
└── README.md
```
