import SwiftUI
import PhotosUI

struct ScanGuideView: View {
    @EnvironmentObject private var store: BlockStore
    @EnvironmentObject private var router: Router

    @State private var selection: [PhotosPickerItem] = []
    @State private var isReading = false
    @State private var error: String?

    var body: some View {
        ScreenScaffold {
            BackLink(title: String(localized: "Trang chính")) { router.pop() }
            ScreenTitle(text: String(localized: "Tìm số làm phiền"))
            Text("iPhone không cho app xem cuộc gọi. Bạn chụp màn hình, app đọc số từ ảnh.")
                .font(CSFont.body).foregroundStyle(Color.csTextSecondary)

            VStack(spacing: 0) {
                step(1, "Mở ứng dụng **Điện thoại**, bấm **Gần đây**.")
                Divider().overlay(Color.csLine)
                step(2, "Ở trên cùng bấm **Cuộc gọi nhỡ**. Muốn chặn cả số đã nghe mà làm phiền thì bấm **Tất cả**.")
                Divider().overlay(Color.csLine)
                step(3, "Chụp màn hình: bấm cùng lúc **nút nguồn** và **nút tăng âm lượng**.")
            }
            .csCard(padding: 0)

            VStack(alignment: .leading, spacing: 4) {
                Text("Chụp nhiều ảnh cũng được").font(CSFont.bodySemibold).foregroundStyle(Color.csBlue)
                Text("Danh sách dài thì cuộn xuống chụp tiếp. App gộp các ảnh lại và chỉ gợi ý số gọi từ 2 lần trở lên.")
                    .font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
            }
            .csHintBox()

            if let error {
                Text(error).font(CSFont.secondarySemibold).foregroundStyle(Color.csRed)
                    .padding(EdgeInsets(top: 14, leading: 18, bottom: 14, trailing: 18))
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Color.csRedTint).clipShape(RoundedRectangle(cornerRadius: 16))
            }
        } footer: {
            PhotosPicker(selection: $selection, maxSelectionCount: 8, matching: .screenshots) {
                HStack(spacing: 12) {
                    Image(systemName: "photo.on.rectangle").font(.system(size: 24, weight: .semibold))
                    Text("Chọn ảnh đã chụp")
                }
            }
            .buttonStyle(LargeButtonStyle())
            .disabled(isReading)
            Text("Ảnh chỉ được xử lý trên máy của bạn, không gửi đi đâu.")
                .font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                .multilineTextAlignment(.center).frame(maxWidth: .infinity)
        }
        .overlay {
            if isReading {
                VStack(spacing: 16) {
                    ProgressView().controlSize(.large).tint(.csBlue)
                    Text("Đang đọc số từ ảnh…").font(CSFont.bodySemibold).foregroundStyle(Color.csText)
                }
                .padding(32)
                .background(Color.csCard)
                .clipShape(RoundedRectangle(cornerRadius: CSRadius.card))
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Color.black.opacity(0.25))
            }
        }
        .onChange(of: selection) { _, items in
            guard !items.isEmpty else { return }
            Task { await read(items) }
        }
        .toolbar(.hidden, for: .navigationBar)
    }

    private func step(_ n: Int, _ text: LocalizedStringKey) -> some View {
        HStack(spacing: 16) {
            StepBadge(number: n)
            Text(text).font(CSFont.body).foregroundStyle(Color.csText)
            Spacer(minLength: 0)
        }
        .padding(EdgeInsets(top: 18, leading: 20, bottom: 18, trailing: 20))
    }

    private func read(_ items: [PhotosPickerItem]) async {
        isReading = true
        error = nil
        defer { isReading = false; selection = [] }
        var images: [UIImage] = []
        for item in items {
            if let data = try? await item.loadTransferable(type: Data.self), let img = UIImage(data: data) {
                images.append(img)
            }
        }
        guard !images.isEmpty else { error = OCRService.OCRError.noImage.localizedDescription; return }
        do {
            let numbers = try await OCRService.recognize(in: images, country: store.country)
            router.push(.suggestions(numbers))
        } catch {
            self.error = error.localizedDescription
        }
    }
}
