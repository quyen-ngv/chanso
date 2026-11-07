import Foundation

/// Nơi app và Call Directory Extension dùng chung dữ liệu.
enum AppGroup {
    static let identifier = "group.buzz.livyatan.chanso"
    static let callDirectoryExtensionID = "buzz.livyatan.chanso.calldirectory"

    /// Thư mục chung. Trên simulator không có chữ ký vẫn trả về đường dẫn dùng được.
    static var containerURL: URL {
        if let url = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: identifier) {
            return url
        }
        // Dự phòng khi chưa có entitlement (chỉ xảy ra khi debug không ký): dùng Application Support.
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return base.appendingPathComponent("chanso-shared", isDirectory: true)
    }

    /// Dữ liệu của app: dãy số, số, danh sách cộng đồng.
    static var storeURL: URL { containerURL.appendingPathComponent("store.json") }
    /// Toàn bộ số đã mở rộng, đã sắp xếp, dạng Int64 little-endian, để extension nạp.
    static var numbersURL: URL { containerURL.appendingPathComponent("numbers.bin") }
    /// Tiến độ nạp số do extension ghi, app đọc để vẽ vòng tiến độ.
    static var progressURL: URL { containerURL.appendingPathComponent("progress.json") }
    /// Bản sao danh sách mà iPhone đang giữ (sau lần nạp thành công gần nhất), để tính phần khác biệt.
    static var loadedURL: URL { containerURL.appendingPathComponent("loaded.bin") }
    /// Phần khác biệt cho lần nạp bổ sung: số cần gỡ và số cần thêm, đều sắp xếp tăng dần.
    static var deltaRemoveURL: URL { containerURL.appendingPathComponent("delta-remove.bin") }
    static var deltaAddURL: URL { containerURL.appendingPathComponent("delta-add.bin") }

    static func ensureContainer() {
        try? FileManager.default.createDirectory(at: containerURL, withIntermediateDirectories: true)
    }
}
