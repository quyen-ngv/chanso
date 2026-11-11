import SwiftUI
import UIKit

/// Các màn ẩn thanh điều hướng (`.toolbar(.hidden, for: .navigationBar)`) mất cử chỉ vuốt từ mép trái để quay lại của iOS.
/// Gắn lại delegate cho cử chỉ đó để vuốt back chạy ở mọi màn được đẩy vào NavigationStack
/// (Tìm số, Chặn số, Danh sách cộng đồng…), trừ màn gọi `.swipeBackDisabled()`.
enum SwipeBack {
    /// Số màn đang chặn vuốt back (ví dụ đang nạp số vào iPhone).
    @MainActor static var disabledCount = 0
}

extension UINavigationController: @retroactive UIGestureRecognizerDelegate {
    override open func viewDidLoad() {
        super.viewDidLoad()
        interactivePopGestureRecognizer?.delegate = self
    }

    public func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
        guard gestureRecognizer === interactivePopGestureRecognizer else { return true }
        return viewControllers.count > 1 && MainActor.assumeIsolated { SwipeBack.disabledCount == 0 }
    }
}

extension View {
    /// Tắt vuốt back khi màn này đang hiện (dùng cho màn không được rời giữa chừng).
    func swipeBackDisabled() -> some View {
        onAppear { SwipeBack.disabledCount += 1 }
            .onDisappear { SwipeBack.disabledCount = max(0, SwipeBack.disabledCount - 1) }
    }
}
