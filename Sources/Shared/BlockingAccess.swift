import Foundation

/// Quyền chặn số, app ghi vào App Group, extension đọc mỗi lần iOS nạp lại.
/// Hết dùng thử mà chưa mua thì extension không thêm số nào: kể cả khi iOS tự nạp lại
/// (sau cập nhật app, hay người dùng tắt bật trong Cài đặt) cũng không chặn tiếp.
/// Chưa có tệp (bản app cũ chưa ghi) thì coi như được chặn, để không tắt nhầm của người dùng cũ.
struct BlockingAccess: Codable, Equatable {
    var purchased: Bool
    /// Thời điểm hết dùng thử.
    var trialEnd: Date
    var updatedAt: Date = Date()

    func isActive(at now: Date = Date()) -> Bool { purchased || now < trialEnd }

    static func read(from url: URL = AppGroup.accessURL) -> BlockingAccess? {
        guard let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder.chanso.decode(BlockingAccess.self, from: data)
    }

    func write(to url: URL = AppGroup.accessURL) {
        AppGroup.ensureContainer()
        if let data = try? JSONEncoder.chanso.encode(self) {
            try? data.write(to: url, options: .atomic)
        }
    }

    /// Extension dùng: true nếu được nạp số (chưa có tệp thì được).
    static func allowsBlocking(at now: Date = Date()) -> Bool {
        read()?.isActive(at: now) ?? true
    }
}
