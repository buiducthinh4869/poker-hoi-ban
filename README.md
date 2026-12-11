# Poker hội bạn

Texas Hold'em no-limit cho tối đa 10 người, chạy hoàn toàn trên trình duyệt (GitHub Pages, không cần máy chủ riêng).

- Mỗi người vào bàn với 10.000 USD tiền ảo, mù nhỏ 5, mù lớn 10. Hết tiền thì nạp lại 10.000 (bảng tiền tính lãi/lỗ theo tổng tiền đã nạp).
- **Chơi với bot**: 9 bot, mỗi bot một bộ tham số chiến thuật và tính cách (duy lý, chặt, hung hăng, trạm gọi, trêu đùa cảm xúc, dễ cay cú, nhút nhát, bluff nhiều tầng...).
- **Mở phòng / Vào phòng**: chủ phòng giữ ván, bạn bè vào bằng mã 5 ký tự hoặc link `?room=MÃ`. Kết nối WebRTC qua PeerJS.
- **Công bằng**: bộ bài xáo lại mỗi ván bằng Fisher–Yates với `crypto.getRandomValues` (loại bỏ sai lệch modulo). Mã băm SHA-256 của bộ bài công bố trước khi chia, bộ bài công bố sau ván để kiểm tra. Bot chỉ thấy bài của nó và lá chung. Bài tẩy của mỗi người chơi online được mã hoá AES-GCM riêng (khoá ECDH), người khác không đọc được.

## Tệp

- `engine.js`: luật chơi, đánh giá bài, pot phụ, bot (không có DOM, chạy được bằng Node).
- `index.html`: giao diện, hoạt ảnh, âm thanh, mạng.
- `tests/engine.test.js`: `node tests/engine.test.js` (so bộ đánh giá bài với cách vét cạn, kiểm tra xáo bài, mô phỏng hàng nghìn ván kiểm tra bảo toàn tiền, pot phụ, luật tố tối thiểu).

## Giới hạn

- Chủ phòng giữ toàn bộ ván trong trình duyệt của mình: chủ phòng đóng tab thì phòng đóng. Về lý thuyết chủ phòng có thể xem bộ bài bằng công cụ dev.
- Một số mạng (NAT đối xứng, mạng công ty) có thể chặn WebRTC.
