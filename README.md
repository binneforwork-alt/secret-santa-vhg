# Santa Bí Mật VHG 🎅

Trang bốc thăm Secret Santa Giáng sinh cho Tập đoàn Việt Hương, chạy trên **Google Sheets + Google Apps Script** (ai có link là vào được, không cần tài khoản).

**Trang cho mọi người (GitHub Pages):** https://binneforwork-alt.github.io/secret-santa-vhg/

**Link Apps Script (backend):** https://script.google.com/macros/s/AKfycbyjDJuz3NKJwoyGXuR5I_5JqrC8ZSC7Dk2mZjlv4DkEPW6eIA2qlI5gtvcTXyRM2JNE/exec

## Các file

| File | Vai trò |
|---|---|
| `Code.gs` | Backend Apps Script: đọc/ghi tab `NhanSu`, bốc thăm, chọc Santa, trang Ban tổ chức |
| `index.html` | Toàn bộ giao diện (HTML/CSS/JS trong một file) |
| `index.html` trên GitHub Pages | Cùng file đó, gọi Apps Script qua `API_URL` (đầu thẻ `<script>`) nên không có dòng cảnh báo của Google |
| `appsscript.json` | Cấu hình dự án (múi giờ VN, V8, web app cho mọi người) |

Danh sách nhân sự (`roster.json`, file `.xlsx`) **cố ý không đưa lên repo** vì chứa tên và mã nhân viên thật. Dữ liệu thật nằm trong Google Sheet.

## Cấu trúc Google Sheet

Tab **`NhanSu`** (dòng 1 là tiêu đề):

`A Mã NV | B Họ tên | C Phòng ban | D Khóa thiết bị | E Điều ước | F Gửi lúc | G Đã bốc | H Có Santa | I Bị chọc lúc`

- Cột D do trang tự điền khi một người gửi điều ước lần đầu (khóa tên vào trình duyệt đó). Xóa ô D để mở khóa cho người đó dùng máy khác.
- Tab **`BocTham`** tự tạo và tự ẩn, lưu ai bốc trúng ai.

## Luật chơi

Gửi điều ước trước, mỗi người bốc một lần, không bốc trúng mình, mỗi chiếc vớ chỉ có một Santa. Quà dưới 100.000đ.

## Triển khai lại sau khi sửa code

### Cách 1: dán tay
1. Mở Google Sheet → **Tiện ích mở rộng → Apps Script**.
2. Dán nội dung `Code.gs` và `index.html` (tên file HTML phải là `index`).
3. Đổi `ADMIN_CODE` trong `Code.gs` (mã vào trang Ban tổ chức). **Đừng commit mã thật lên repo.**
4. **Triển khai → Quản lý các lần triển khai → ✏️ Chỉnh sửa → Phiên bản: Phiên bản mới → Triển khai.** Làm vậy thì link `/exec` giữ nguyên.

### Cách 2: dùng clasp
```bash
npm i -g @google/clasp
clasp login
# Lấy Script ID ở Apps Script → Cài đặt dự án
echo '{"scriptId":"<SCRIPT_ID>","rootDir":"."}' > .clasp.json
clasp push
clasp deploy -i <DEPLOYMENT_ID> -d "cập nhật"
```
`DEPLOYMENT_ID` là đoạn `AKfycb…` trong link `/exec`, giữ đúng ID đó thì link không đổi.
