import SwiftUI
import UIKit

// MARK: - Màu (DESIGN.md mục 1)

extension Color {
    init(hex: UInt32) {
        self.init(
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255
        )
    }

    static let csBlue = Color(hex: 0x0B63CE)
    static let csBluePressed = Color(hex: 0x094FA6)
    static let csBlueTint = Color(hex: 0xE8F0FC)
    static let csKeyX = Color(hex: 0xD6E4F7)
    static let csGreen = Color(hex: 0x1B873F)
    static let csGreenTint = Color(hex: 0xE3F3E8)
    static let csRed = Color(hex: 0xC8102E)
    static let csRedTint = Color(hex: 0xFBE4E8)
    static let csOrangeText = Color(hex: 0x8A5300)
    static let csOrangeTint = Color(hex: 0xFFF0D6)
    static let csText = Color(hex: 0x1C1C1E)
    static let csTextSecondary = Color(hex: 0x5C5C61)
    static let csBackground = Color(hex: 0xF2F2F7)
    static let csCard = Color.white
    static let csLine = Color(hex: 0xE5E5EA)
    static let csSwitchOff = Color(hex: 0xC7C7CC)
    static let csChevron = Color(hex: 0x8E8E93)
}

// MARK: - Chữ (DESIGN.md mục 2): 7 cỡ, SF Pro, có Dynamic Type

enum CSFont {
    /// Cỡ theo bảng, tự phóng theo Dynamic Type (giới hạn AX2 ở gốc app).
    static func size(_ points: CGFloat, _ weight: Font.Weight = .regular) -> Font {
        let scaled = UIFontMetrics.default.scaledValue(for: points)
        return .system(size: scaled, weight: weight)
    }

    static let display = size(48, .heavy)
    static let title = size(34, .heavy)
    static let heading = size(26, .heavy)
    static let subheading = size(22, .bold)
    static let largeButton = size(22, .semibold)
    static let body = size(20)
    static let bodyMedium = size(20, .medium)
    static let bodySemibold = size(20, .semibold)
    static let secondary = size(17)
    static let secondarySemibold = size(17, .semibold)
    static let small = size(15, .semibold)
    static let smallBold = size(15, .bold)
}

// MARK: - Khoảng cách và bo góc (mục 4)

enum CSSpacing {
    static let screenPadding: CGFloat = 20
    static let wideScreenPadding: CGFloat = 28
    static let cardPadding: CGFloat = 20
    static let cardGap: CGFloat = 16
    static let inCardGap: CGFloat = 10
    static let topToTitle: CGFloat = 8
    static let bottom: CGFloat = 8
}

enum CSRadius {
    static let card: CGFloat = 20
    static let largeButton: CGFloat = 16
    static let mediumButton: CGFloat = 14
    static let smallButton: CGFloat = 12
    static let badge: CGFloat = 12
    static let input: CGFloat = 16
}

// MARK: - Nút (mục 3): đúng 3 cỡ, chữ không bao giờ xuống 2 dòng

enum CSButtonTone {
    case blue, red, green, gray, blueTint, redTint, outline

    var background: Color {
        switch self {
        case .blue: return .csBlue
        case .red: return .csRed
        case .green: return .csGreen
        case .gray: return .csLine
        case .blueTint: return .csBlueTint
        case .redTint: return .csRedTint
        case .outline: return .csCard
        }
    }

    var foreground: Color {
        switch self {
        case .blue, .red, .green: return .white
        case .gray: return .csText
        case .blueTint, .outline: return .csBlue
        case .redTint: return .csRed
        }
    }
}

struct LargeButtonStyle: ButtonStyle {
    var tone: CSButtonTone = .blue

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(CSFont.largeButton)
            .lineLimit(1)
            .minimumScaleFactor(0.85)
            .foregroundStyle(tone.foreground)
            .frame(maxWidth: .infinity, minHeight: 60, maxHeight: 60)
            .background(tone.background.opacity(configuration.isPressed ? 0.85 : 1))
            .overlay {
                if tone == .outline {
                    RoundedRectangle(cornerRadius: CSRadius.largeButton).stroke(Color.csBlue, lineWidth: 2)
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: CSRadius.largeButton))
            .contentShape(Rectangle())
    }
}

struct MediumButtonStyle: ButtonStyle {
    var tone: CSButtonTone = .blue

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(CSFont.bodySemibold)
            .lineLimit(1)
            .minimumScaleFactor(0.85)
            .foregroundStyle(tone.foreground)
            .frame(maxWidth: .infinity, minHeight: 52, maxHeight: 52)
            .background(tone.background.opacity(configuration.isPressed ? 0.85 : 1))
            .clipShape(RoundedRectangle(cornerRadius: CSRadius.mediumButton))
            .contentShape(Rectangle())
    }
}

struct SmallButtonStyle: ButtonStyle {
    var tone: CSButtonTone = .redTint

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(CSFont.secondarySemibold)
            .lineLimit(1)
            .minimumScaleFactor(0.85)
            .foregroundStyle(tone.foreground)
            .padding(.horizontal, 16)
            .frame(minHeight: 44, maxHeight: 44)
            .background(tone.background.opacity(configuration.isPressed ? 0.85 : 1))
            .clipShape(RoundedRectangle(cornerRadius: CSRadius.smallButton))
            .contentShape(Rectangle())
    }
}

/// Liên kết chữ 20/600 xanh, vùng chạm 44.
struct TextLinkStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(CSFont.bodySemibold)
            .lineLimit(1)
            .foregroundStyle(configuration.isPressed ? Color.csBluePressed : Color.csBlue)
            .frame(minHeight: 44)
            .contentShape(Rectangle())
    }
}

// MARK: - Thẻ, nhãn, dòng

struct CardModifier: ViewModifier {
    var padding: CGFloat = CSSpacing.cardPadding
    var border: Color? = nil

    func body(content: Content) -> some View {
        content
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.csCard)
            .overlay {
                if let border {
                    RoundedRectangle(cornerRadius: CSRadius.card).stroke(border, lineWidth: 2)
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: CSRadius.card))
    }
}

extension View {
    func csCard(padding: CGFloat = CSSpacing.cardPadding, border: Color? = nil) -> some View {
        modifier(CardModifier(padding: padding, border: border))
    }

    /// Ô xem trước / ô giải thích: nền xanh nhạt, bo 16.
    func csHintBox() -> some View {
        self
            .padding(EdgeInsets(top: 14, leading: 18, bottom: 14, trailing: 18))
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.csBlueTint)
            .clipShape(RoundedRectangle(cornerRadius: 16))
    }
}

struct CSBadge: View {
    enum Tone { case red, orange, green }
    var text: String
    var tone: Tone

    var body: some View {
        Text(text)
            .font(CSFont.smallBold)
            .lineLimit(1)
            .foregroundStyle(tone == .red ? Color.csRed : tone == .orange ? Color.csOrangeText : Color.csGreen)
            .padding(.horizontal, 12)
            .padding(.vertical, 6)
            .background(tone == .red ? Color.csRedTint : tone == .orange ? Color.csOrangeTint : Color.csGreenTint)
            .clipShape(RoundedRectangle(cornerRadius: CSRadius.badge))
    }
}

/// Huy hiệu số bước: tròn 44 nền xanh nhạt, hoặc tròn 32 nền xám khi trong thẻ chật.
struct StepBadge: View {
    var number: Int
    var compact = false

    var body: some View {
        Text("\(number)")
            .font(compact ? CSFont.secondarySemibold : CSFont.subheading)
            .foregroundStyle(compact ? Color.csText : Color.csBlue)
            .frame(width: compact ? 32 : 44, height: compact ? 32 : 44)
            .background(compact ? Color.csLine : Color.csBlueTint)
            .clipShape(Circle())
    }
}

/// Biểu tượng tròn 60 của thẻ trạng thái.
struct StatusIcon: View {
    var systemName: String
    var color: Color
    var tint: Color

    var body: some View {
        Image(systemName: systemName)
            .font(.system(size: 30, weight: .semibold))
            .foregroundStyle(color)
            .frame(width: 60, height: 60)
            .background(tint)
            .clipShape(Circle())
    }
}

struct SectionHeader: View {
    var text: String
    var body: some View {
        Text(text)
            .font(CSFont.secondarySemibold)
            .foregroundStyle(Color.csTextSecondary)
            .padding(.leading, 4)
    }
}

/// Công tắc 62×36 theo bảng quy tắc.
struct CSToggle: View {
    @Binding var isOn: Bool
    var label: String

    var body: some View {
        Toggle(isOn: $isOn) {
            Text(label).font(CSFont.body).foregroundStyle(Color.csText)
        }
        .tint(.csGreen)
        .scaleEffect(x: 1, y: 1, anchor: .trailing)
    }
}

struct ChevronIcon: View {
    var body: some View {
        Image(systemName: "chevron.right")
            .font(.system(size: 20, weight: .semibold))
            .foregroundStyle(Color.csChevron)
    }
}

/// Nút quay lại ghi tên màn trước (mục 6, quy tắc 5).
struct BackLink: View {
    var title: String
    var action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 4) {
                Image(systemName: "chevron.left").font(.system(size: 20, weight: .semibold))
                Text(title).font(CSFont.bodyMedium)
            }
        }
        .buttonStyle(TextLinkStyle())
        .accessibilityLabel(Text("Quay lại \(title)"))
    }
}

/// Khung chuẩn của một màn: nền xám, lề 20, cuộn phần giữa, nút lớn đứng yên ở đáy.
struct ScreenScaffold<Content: View, Footer: View>: View {
    var padding: CGFloat = CSSpacing.screenPadding
    var background: Color = .csBackground
    @ViewBuilder var content: () -> Content
    @ViewBuilder var footer: () -> Footer

    /// Màn không có nút lớn thì không vẽ khung chân.
    private var hasFooter: Bool { Footer.self != EmptyView.self }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: CSSpacing.cardGap) {
                content()
            }
            .padding(.horizontal, padding)
            .padding(.top, CSSpacing.topToTitle)
            .padding(.bottom, CSSpacing.cardGap)
        }
        .scrollBounceBehavior(.basedOnSize)
        .background(background)
        .safeAreaInset(edge: .bottom) {
            if hasFooter {
                VStack(spacing: 14) { footer() }
                    .padding(.horizontal, padding)
                    .padding(.top, 12)
                    .padding(.bottom, CSSpacing.bottom)
                    .background(background)
            }
        }
    }
}

extension ScreenScaffold where Footer == EmptyView {
    init(padding: CGFloat = CSSpacing.screenPadding, background: Color = .csBackground, @ViewBuilder content: @escaping () -> Content) {
        self.init(padding: padding, background: background, content: content, footer: { EmptyView() })
    }
}

struct ScreenTitle: View {
    var text: String
    var body: some View {
        Text(text)
            .font(CSFont.title)
            .foregroundStyle(Color.csText)
            .fixedSize(horizontal: false, vertical: true)
    }
}
