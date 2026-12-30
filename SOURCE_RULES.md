# Paperback 0.9 Source Rules & Test Checklist (A–Z)

Tài liệu chuẩn hóa quy trình phát triển, metadata, parser và bộ test case cho mọi source (Manga, Comic, Novel/EPUB) trong repo **VietSource**.

---

## 1. Cấu Trúc Thư Mục & Metadata Chuẩn

Mỗi source nằm trong `src/<SourceId>/` (tên thư mục trùng khớp chính xác với `id` trong `versioning.json`):

```text
src/<SourceId>/
├── pbconfig.ts        # ExtensionInfo (Paperback 0.9) hoặc SourceInfo (0.8 compat)
├── main.ts            # Logic source chính
└── static/
    └── icon.png       # Icon vuông chuẩn PNG (khuyến nghị 512x512 hoặc 256x256, nền rõ nét)
```

### Quy chuẩn `pbconfig.ts` / `SourceInfo`
- **`version`**: Semantic version (`x.y.z`). **Bắt buộc tăng version (trong `pbconfig.ts`, `info.json`, và `versioning.json`) sau MỌI lần sửa code hoặc rebuild bundle `index.js`** — nếu giữ nguyên số version cũ, app Paperback sẽ không thấy bản mới để tự động cập nhật.
- **`name`**: Tên hiển thị ngắn gọn, đúng chính tả.
- **`icon`**: `'icon.png'` (nằm tại `static/icon.png`, không dùng SVG/WebP, không để trống).
- **`description`**: Mô tả ngắn gọn nội dung + tên domain chính.
- **`contentRating`**:
  - `ContentRating.SAFE`: Truyện phổ thông (Doraemon, Dragon Ball, Conan, Manga/Comic sạch...).
  - `ContentRating.MATURE`: Ecchi, bạo lực nhẹ, tiểu thuyết tổng hợp.
  - `ContentRating.ADULT`: Chỉ dùng cho nguồn 18+ / Hentai / Porn Comics.
- **`language`**: `'vi'` (hoặc `'en'` nếu là nguồn tiếng Anh).
- **`badges`**: Gắn badge rõ ràng (`Novel`, `EPUB->HTML`, `18+`...).
- **`capabilities` (`SourceIntents`)**: Khai báo **đúng và đủ** những interface mà source thực sự implement (khai báo thừa sẽ gây lỗi `Method ... is not implemented`).

---

## 2. Quy Chuẩn Parse Dữ Liệu

### A. Homepage / Discover Sections (`DiscoverSectionProviding`)
- Mỗi section có `id`, `title`, `type` (`simpleCarousel`, `prominentCarousel`, `featured`, `genres`).
- Card item (`DiscoverSectionItem`) bắt buộc có:
  - `mangaId`: ID sạch hoặc path tương đối (không chứa domain cứng nếu site hay đổi domain).
  - `title`: Không chứa HTML tag thừa, không lấy nhầm slug URL (vd: `33051-absolute-batman.html`).
  - `imageUrl`: URL tuyệt đối hợp lệ (`https://...`), xử lý `data-src` / `data-lazy-src` / protocol-relative `//`, và thêm `Referer` interceptor nếu ảnh bị hotlink protection (403).
  - `subtitle` *(khuyến khích)*: Chương mới nhất / trạng thái / lượt xem / đánh giá để hiển thị ngay dưới tên truyện.
- **View More & Pagination**:
  - Implement `getViewMoreItems(id, metadata)` (hoặc `getDiscoverSectionItems(section, metadata)`).
  - Trả về `metadata` cho trang kế tiếp khi còn trang, và `metadata: undefined` khi hết trang để tránh load lặp vô tận.
  - **Tỷ lệ ảnh trong View More**: Không dùng `prominentCarousel` cho bìa truyện dọc (khi bấm `View More` app sẽ render ô ngang 2 dòng bị cắt/xấu); dùng `simpleCarousel` cho bìa dọc chuẩn và kiểm tra thực tế màn `View More`.

### B. Manga / Novel Details (`MangaProviding`)
- `primaryTitle`, `secondaryTitles`, `thumbnailUrl`, `synopsis` (text sạch, bỏ tag rác/quảng cáo).
- `author`, `artist`, `status` (`ONGOING`, `COMPLETED`, `HIATUS`, `UNKNOWN`).
- `tagGroups`: Đẩy nhóm quan trọng (như **Artist** hoặc **Thể loại**) lên trước cho dễ bấm; mỗi tag có `id` và `title` hợp lệ để bấm từ màn chi tiết ra danh sách lọc.
- Với Novel: Đặt `contentType: 'novel'`.

### C. Chapters & History (`ChapterProviding`)
- **Bắt buộc cho History**:
  - `chapNum`: Số thực (`number`) chính xác (hỗ trợ số thập phân như `12.5`), không bị `NaN` hay ghép nhầm số ngày tháng (`Ch78 - Chương 786.3699 tháng trước`).
  - `title`: Tên chương rõ ràng (không để trống nếu site có tên chương, tránh app hiển thị `No Title` trong History).
  - `langCode`: `'vi'` (hoặc `'en'`).
  - `publishDate`: `Date` hợp lệ (nếu parse được).
  - `sortingIndex`: Đảm bảo thứ tự chương chuẩn (`0` = chương cũ nhất → `N-1` = chương mới nhất, đồng bộ với chiều tăng của `chapNum`). Khi DOM liệt kê mới nhất lên đầu, phải scope selector đúng container danh sách chương (loại nút `Đọc từ đầu` / `Đọc mới nhất`) và gán `sortingIndex` + fallback `chapNum` theo chiều từ cũ đến mới.
- **Load Full Chapters**: Với site phân trang danh sách chương hoặc load qua Ajax/API, phải duyệt hết các trang hoặc gọi đủ API để không bị thiếu chương đầu/cuối.

### D. Chapter Details (`ChapterDetails`)
- **Manga/Comic**: `pages: string[]` chứa toàn bộ URL ảnh hợp lệ theo đúng thứ tự, không dính ảnh quảng cáo/banner/loading placeholder.
- **Novel / EPUB**: `type: 'html'`, `html: string` UTF-8 sạch (loại script/style rác, giữ đoạn văn rõ ràng).

### E. Search & Filters (`SearchResultProviding`)
- **`getSearchFilters()` & `query.filters` (Bắt buộc cho Paperback 0.9)**:
  - Paperback 0.9 (`@paperback/types` 1.0.0-alpha.92) gọi **`getSearchFilters(): Promise<SearchFilter[]>`** và gửi dữ liệu lọc qua **`query.filters`** (`multiselect` với `included`/`excluded`, `dropdown` với `value: string`), **không** gọi `getAdvancedSearchForm` trực tiếp.
  - Mọi source dùng `expose09Extension` / `exposeNovelSource` phải đảm bảo `getSearchFilters()` trả về `SearchFilter[]` hợp lệ (`options` luôn là mảng `{ id, value }`), và `getSearchResults` xử lý an toàn cả `query.filters`, `query.metadata`, lẫn `filters: undefined`.
- `getSearchResults(query, metadata, sortingOption)`:
  - Hỗ trợ tìm theo `query.title` (encode UTF-8 chuẩn), tìm rỗng (`title: ''`, `filters: []`), và tìm **kết hợp** từ khóa + filter + sort (`sortingOption`) mà không làm rơi từ khóa `q`/`keyword`.
  - Bắt buộc bọc `try/catch` nếu danh sách thể loại lấy động từ API/HTML (như `ensureGenres`), để không crash `getSearchFilters()` khi gặp Cloudflare hoặc HTML lỗi.
  - **Không đoán mò URL thể loại**: Mọi URL thể loại/bộ lọc (như `/the-loai/{slug}` vs `/truyen-{slug}/` vs `/search/advanced`) **bắt buộc phải kiểm tra live HTTP 200** và có kết quả trả về, không được suy đoán.
  - **`SelectRow` tương thích iOS (`options` + `items`)**: Khi tạo `SelectRow` trong `AdvancedSearchForm` hoặc `SettingsForm`, **bắt buộc** truyền cả `options` và `items` (vì app iOS đọc `accessedKey=options`), tránh lỗi `Expected value of type array, found undefined instead.; additionalInfo: accessedKey=options`.
  - **Sắp xếp thể loại theo A–Z**: Mọi danh sách thể loại trong `DiscoverSectionType.genres` và `getSearchFilters()` / `AdvancedSearchForm` **bắt buộc** sắp xếp theo thứ tự bảng chữ cái A–Z (`localeCompare(..., 'vi', { sensitivity: 'base' })`), trừ các mục cố định như `Trạng thái`.
  - **Giữ nguyên `subtitle` (chương mới / lượt xem)**: Khi chuyển parser 0.8 sang 0.9, bắt buộc đọc cả `subtitle` lẫn `subtitleText` để không làm mất subtitle dưới card truyện.
  - Hỗ trợ phân trang `metadata` và trả về `{ items: [] }` sạch khi không có kết quả.

### F. Cloudflare & Domain Settings
- **Cloudflare (`CLOUDFLARE_BYPASS_PROVIDING`)**:
  - Khi gặp `403` / `503` hoặc HTML chứa `cf-challenge` / `Just a moment...`, ném `new CloudflareError({ url, method: 'GET', headers: { Referer, 'User-Agent': await Application.getDefaultUserAgent() } })`.
  - **Bắt buộc** dùng cùng `User-Agent` giữa request thường và `CloudflareError`.
  - **Bắt buộc** implement `cloudflareBypassCompleted(request, cookies, localStorage)` + `saveCloudflareBypassCookies(cookies)` và đăng ký `CookieStorageInterceptor` trong `initialise()`.
- **Custom Domain & Auto-Redirect (`SETTINGS_FORM_PROVIDING`)**:
  - Cho phép người dùng đổi URL cơ sở trong `SettingsForm` (tự trim `/` cuối và fallback về `DEFAULT_BASE_URL` nếu để trống).
  - Các site hay đổi domain phải gắn `detectRedirectOrigin` (bắt redirect URL / `canonical` / `og:url`) và `probeNextNumberedDomain` (cho site tăng số như `zettruyen4 -> 6`, `toptruyenzone13 -> 15`).
- **Trang Index (`bundles/directory/`)**:
  - Không tải hàng loạt icon trực tiếp từ `github.io` (tránh HTTP 429); dùng favicon qua Google S2 + `loading="lazy"` và đặt cooldown cho nút `Check Live`.

---

## 3. Bộ Test Case Bắt Buộc (A–Z) Trước Khi Push

1. **Bundle & Exports Check**:
   - Bundle sạch bằng `format: 'iife', globalName: 'source'` (tạo `var source=(...)()`, **tuyệt đối không** dùng `format: 'cjs'` / `module.exports` vì JavaScriptCore trên iOS sẽ báo `Can't find variable: module`).
   - Test sandbox không có `module`/`exports`/`require` để đảm bảo `source.<SourceId>` khởi tạo sạch.
   - `info.json` và `versioning.json` đúng `id`, `version`, `capabilities`, `contentRating`, `icon: "icon.png"`.
   - File `static/icon.png` tồn tại và copy đúng vào thư mục bundle.
2. **Polyfill Smoke Test**:
   - Gọi `initialise()` không lỗi.
   - Kiểm tra đủ các hàm được export theo `capabilities` (đặc biệt `cloudflareBypassCompleted` nếu có `CLOUDFLARE_BYPASS_PROVIDING`).
3. **Homepage & View More Test**:
   - `getDiscoverSections()` trả về >= 1 section, mỗi section có `id`, `title`, `type`.
   - `getDiscoverSectionItems()` trả về `items` có `mangaId`, `title`, `imageUrl` hợp lệ (`https://...`), có `subtitle` nếu site hỗ trợ.
   - `getViewMoreItems()` trang 1 và trang 2 không trùng lặp vô tận, dừng đúng khi hết trang.
4. **Searchable & Filter Test (Edge Cases)**:
   - Tìm từ khóa tiếng Việt/có dấu (`query.title`) và tìm rỗng (`title: ''`, `filters: []`) không crash.
   - Kiểm tra `getSearchFilters()` trả về mảng `SearchFilter[]` hợp lệ (`options` là array), và `getSearchResults()` chạy an toàn với: `filters: undefined`, `multiselect` (`included` + `excluded`), `dropdown`, và `title` + `filters` + `sortingOption` cùng lúc.
   - Kiểm tra từng `genresCarouselItem` trả về HTTP 200 + danh sách truyện không rỗng (không 404).
   - Tìm từ khóa không tồn tại trả về `{ items: [] }`.
5. **Manga Details & Chapters & History Test**:
   - `getMangaDetails()` trả về `primaryTitle` sạch, `thumbnailUrl` load được (không 403/404), `synopsis`, `author`, `tagGroups`.
   - `getChapters()` lấy đủ **toàn bộ** chương (test truyện có > 100 chương nếu site phân trang), không trùng `chapterId`, không dính nút `Đọc từ đầu` / `Đọc mới nhất`, `chapNum` và `sortingIndex` đồng bộ cùng chiều tăng (cũ → mới), `title` không rỗng để History hiển thị đúng.
6. **Chapter Reader Test**:
   - `getChapterDetails()` trả về danh sách ảnh (`pages.length > 0`) hoặc HTML (`html.length > 0`), kiểm tra ít nhất 1 ảnh/chương tải được HTTP 200 với header tương ứng.
7. **Regression Suite**:
   - Chạy `node scripts/test-novel-view-more.mjs`, `node scripts/test-novel-fixtures.mjs`, `node scripts/test-novel-repository.mjs`.

---

## 4. Toàn Bộ Khả Năng Của Paperback NPM (`@paperback/types` & `@paperback/toolchain`)

Trong `@paperback/types` (`1.0.0-alpha.92` / `0.9`), một extension có thể khai báo các interface sau trong `SourceIntents`:

| Capability (`SourceIntents`) | Interface | Chức năng hỗ trợ |
| :--- | :--- | :--- |
| `CHAPTER_PROVIDING` | `ChapterProviding` | Lấy danh sách chương (`getChapters`) và nội dung chương (`getChapterDetails`: ảnh `pages` hoặc tiểu thuyết `type: 'html'`) |
| `DISCOVER_SECTION_PROVIDING` | `DiscoverSectionProviding` | Trang chủ Discover: `simpleCarousel`, `prominentCarousel`, `featured`, `genres`, phân trang View More |
| `SEARCH_RESULT_PROVIDING` | `SearchResultsProviding` | Tìm kiếm theo từ khóa (`getSearchResults`), bộ lọc động (`getSearchFilters`: dropdown, multiselect, tags, sort), phân trang |
| `MANGA_PROVIDING` | `MangaProviding` | Lấy thông tin chi tiết truyện (`getMangaDetails`), `contentType` (`manga`/`novel`), tagGroups, rating, status |
| `CLOUDFLARE_BYPASS_PROVIDING` | `CloudflareBypassRequestProviding` | Mở WebView vượt Cloudflare qua `CloudflareError` và nhận cookie qua `cloudflareBypassCompleted` |
| `SETTINGS_FORM_PROVIDING` | `SettingsFormProviding` | Tạo giao diện cài đặt (`Form`, `InputRow`, `SelectRow`, `ToggleRow`, `ButtonRow`, `Section`) lưu bằng `Application.setState` / `getSecureState` |
| `PROGRESS_PROVIDING` | `MangaProgressProviding` | Đồng bộ tiến độ đọc / đánh dấu chương đã đọc / đồng bộ tracker (như AniList/MAL/đồng bộ tài khoản nguồn) |
| `MANAGED_COLLECTION_PROVIDING` | `ManagedCollectionProviding` | Quản lý thư viện/bộ sưu tập từ xa (tạo/sửa/đồng bộ collection trên server nguồn hoặc tracker) |

### Các công cụ built-in khác trong `@paperback/types` & `@paperback/toolchain`
- **Interceptors**: `PaperbackInterceptor`, `CookieStorageInterceptor` (tự động lưu & gắn cookie), `BasicRateLimiter` (giới hạn tốc độ request tránh bị ban IP).
- **State & Storage**: `Application.getState` / `setState` (lưu cấu hình), `Application.getSecureState` / `setSecureState` (lưu token/mật khẩu đăng nhập nguồn).
- **Network & Crypto**: `Application.scheduleRequest`, `Application.getDefaultUserAgent`, `Application.arrayBufferToUTF8String`, `URL` builder.
- **Toolchain CLI (`paperback-cli`)**: `paperback-cli bundle` (đóng gói production + sinh `versioning.json`), `paperback-cli serve` (chạy local dev server test trực tiếp trên app iOS qua LAN).
