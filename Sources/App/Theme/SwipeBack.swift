import UIKit

/// Các màn ẩn thanh điều hướng (`.toolbar(.hidden, for: .navigationBar)`) mất cử chỉ vuốt từ mép trái để quay lại của iOS.
/// Gắn lại delegate cho cử chỉ đó để vuốt back chạy ở mọi màn được đẩy vào NavigationStack
/// (Tìm số, Chặn số, Danh sách cộng đồng…).
///
/// Màn không được rời giữa chừng (đang nạp số) dùng `.navigationBarBackButtonHidden(true)`: SwiftUI đặt
/// `hidesBackButton` cho màn đó và cử chỉ không chạy. Xét trực tiếp màn trên cùng thay vì giữ bộ đếm,
/// để không bị kẹt khi SwiftUI gọi onAppear/onDisappear lệch nhau.
extension UINavigationController: @retroactive UIGestureRecognizerDelegate {
    override open func viewDidLoad() {
        super.viewDidLoad()
        interactivePopGestureRecognizer?.delegate = self
    }

    public func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
        guard gestureRecognizer === interactivePopGestureRecognizer else { return true }
        guard viewControllers.count > 1, let top = topViewController else { return false }
        return !top.navigationItem.hidesBackButton
    }
}
