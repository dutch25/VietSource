# VietSourceTools.dylib

Tweak `.dylib` (ARM64 iOS) hỗ trợ inject vào **Paperback** qua Sideloadly / ESign / TrollStore / Theos.

## Tính năng
- **Nút nổi `VS`** (kéo thả tự do, chạm **3 ngón tay** lên màn hình để ẩn/hiện).
- **TTS đọc truyện chữ (`vi-VN`)**: Tự lấy nội dung text trên màn hình đọc Novel (`WKWebView` / `UITextView`), hỗ trợ đọc nền khi khóa màn hình, Play / Pause / Stop và đổi tốc độ.
- **Xóa Cache Network (Giữ Cookie)**: Xóa `NSURLCache` + cache đĩa/RAM của `WKWebView` (không xóa cookies Cloudflare) để app nhận ngay `versioning.json` mới.
- **Xóa Cache & Thoát Nhanh App**: Xóa cache rồi thoát sạch tiến trình để mở lại nhanh thay vì vuốt đa nhiệm.

## Cách lấy file `.dylib`
File `VietSourceTools.dylib` được build tự động trên GitHub Actions (`macos-latest`, Xcode `iphoneos` SDK `arm64`) tại workflow **Build iOS Dylib** (tải về từ mục **Artifacts** của run).
