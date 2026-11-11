#if DEBUG
import SwiftUI

/// Công cụ đo giới hạn thực tế của iOS (chỉ có trong bản debug): ghi N số giả vào tệp,
/// nạp theo đợt như thật, báo kết quả, rồi khôi phục danh sách thật.
struct LimitTestView: View {
    @EnvironmentObject private var store: BlockStore
    @EnvironmentObject private var callDirectory: CallDirectoryService
    @EnvironmentObject private var router: Router

    @State private var log: [String] = []
    @State private var running = false
    private let targets = [3_000_000, 10_000_000, 20_000_000, 40_000_000, 70_000_000, 100_000_000]

    var body: some View {
        ScreenScaffold {
            BackLink(title: "Cài đặt") { router.pop() }
            ScreenTitle(text: "Thử giới hạn iPhone")
            Text("Nạp số giả theo đợt \(ReloadProgress.batchSize.formatted()) để xem iPhone chịu được bao nhiêu. Xong sẽ tự nạp lại danh sách thật.")
                .font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
            ForEach(targets, id: \.self) { n in
                Button("Thử \(n.formatted()) số") { Task { await run(n) } }
                    .buttonStyle(MediumButtonStyle(tone: .blue))
                    .disabled(running)
            }
            if let p = callDirectory.progress, running {
                Text("Đang nạp \(p.added.formatted()) / \(p.total.formatted())")
                    .font(CSFont.body).monospacedDigit()
            }
            VStack(alignment: .leading, spacing: 6) {
                ForEach(Array(log.enumerated()), id: \.offset) { _, line in
                    Text(line).font(CSFont.secondary).foregroundStyle(Color.csText)
                }
            }
            .csCard(padding: 16)
        }
        .toolbar(.hidden, for: .navigationBar)
    }

    private func run(_ count: Int) async {
        running = true
        defer { running = false }
        let started = Date()
        log.append("— Bắt đầu \(count.formatted()) số")
        do {
            try writeSynthetic(count: count)
            try await callDirectory.reload(expectedTotal: count)
            let secs = Int(Date().timeIntervalSince(started))
            log.append("✅ \(count.formatted()) số nạp xong sau \(secs) giây")
        } catch {
            let secs = Int(Date().timeIntervalSince(started))
            let added = callDirectory.progress?.added ?? 0
            log.append("❌ Lỗi sau \(secs) giây, đã nạp \(added.formatted()): \(error.localizedDescription)")
        }
        // Khôi phục danh sách thật.
        do {
            let real = try await store.writeNumberFile()
            try await callDirectory.reload(expectedTotal: real)
            log.append("↩︎ Đã nạp lại danh sách thật (\(real.formatted()) số)")
        } catch {
            log.append("⚠️ Không nạp lại được danh sách thật: \(error.localizedDescription)")
        }
    }

    /// Số giả tăng dần từ 84 2000000000, ghi theo khối để không tốn bộ nhớ.
    private func writeSynthetic(count: Int) throws {
        AppGroup.ensureContainer()
        let url = AppGroup.numbersURL
        FileManager.default.createFile(atPath: url.path, contents: nil)
        let handle = try FileHandle(forWritingTo: url)
        defer { try? handle.close() }
        var value: Int64 = 842_000_000_000
        var remaining = count
        let chunk = 1_000_000
        while remaining > 0 {
            let n = min(chunk, remaining)
            var data = Data(capacity: n * 8)
            for _ in 0..<n {
                var le = value.littleEndian
                withUnsafeBytes(of: &le) { data.append(contentsOf: $0) }
                value += 1
            }
            try handle.write(contentsOf: data)
            remaining -= n
        }
    }
}
#endif
