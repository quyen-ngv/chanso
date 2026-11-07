import SwiftUI

struct AddBlockView: View {
    @EnvironmentObject private var store: BlockStore
    @EnvironmentObject private var router: Router

    @State private var isPattern = true
    @State private var raw = ""
    @State private var error: String?

    private var country: Country { store.country }

    private var isValid: Bool {
        let s = BlockPattern.normalize(raw)
        return !s.isEmpty && BlockPattern.validate(s, country: country) == nil
    }

    private var preview: (title: String, detail: String)? {
        let s = BlockPattern.normalize(raw)
        guard !s.isEmpty else {
            return isPattern
                ? (String(localized: "Ví dụ: 0241 234 xxx"), String(localized: "Chặn mọi số bắt đầu bằng 0241 234, tổng 1.000 số."))
                : (String(localized: "Ví dụ: 0938 123 456"), String(localized: "Chặn đúng một số."))
        }
        if let e = BlockPattern.validate(s, country: country) {
            switch e {
            case .badLength(let allowed):
                return (String(localized: "Gõ tiếp cho đủ số"), String(localized: "Số thường dài \(allowed.lowerBound) đến \(allowed.upperBound) chữ số."))
            case .tooManyWildcards:
                return (String(localized: "Nhiều x quá"), String(localized: "Nhiều nhất 6 chữ x. Hãy gõ thêm số đầu."))
            default:
                return nil
            }
        }
        let p = BlockPattern(raw: s, countryCode: country.code)
        if p.isPattern {
            return (String(localized: "Sẽ chặn mọi số bắt đầu bằng \(p.displayPrefix)"),
                    String(localized: "Tổng cộng \(p.expandedCount.formatted()) số."))
        }
        return (String(localized: "Sẽ chặn đúng số này"), String(localized: "Cuộc gọi từ \(p.display) sẽ không đổ chuông."))
    }

    var body: some View {
        ScreenScaffold {
            BackLink(title: String(localized: "Trang chính")) { router.pop() }
            ScreenTitle(text: String(localized: "Chặn số mới"))

            segmented

            Text(isPattern ? "Gõ số đầu, số bất kỳ thì gõ **x**" : "Gõ đủ số điện thoại")
                .font(CSFont.body).foregroundStyle(Color.csTextSecondary)

            inputField

            // Ô gợi ý luôn chiếm chỗ cố định để bàn phím không nhảy.
            Group {
                if let error {
                    Text(error).font(CSFont.secondarySemibold).foregroundStyle(Color.csRed).lineLimit(2)
                        .padding(EdgeInsets(top: 14, leading: 18, bottom: 14, trailing: 18))
                        .frame(maxWidth: .infinity, minHeight: 84, alignment: .leading)
                        .background(Color.csRedTint).clipShape(RoundedRectangle(cornerRadius: 16))
                } else if let preview {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(preview.title).font(CSFont.bodySemibold).foregroundStyle(Color.csBlue).lineLimit(1).minimumScaleFactor(0.8)
                        Text(preview.detail).font(CSFont.secondary).foregroundStyle(Color.csTextSecondary).lineLimit(1).minimumScaleFactor(0.8)
                    }
                    .frame(minHeight: 56, alignment: .leading)
                    .csHintBox()
                }
            }
            .animation(nil, value: raw)

            Keypad(allowX: isPattern) { key in
                error = nil
                switch key {
                case .digit(let d): if raw.count < 16 { raw.append(d) }
                case .x: if raw.count < 16 { raw.append("x") }
                case .delete: if !raw.isEmpty { raw.removeLast() }
                }
            }
        } footer: {
            Button(isPattern ? "Chặn dãy số này" : "Chặn số này") { submit() }
                .buttonStyle(LargeButtonStyle())
                .disabled(!isValid)
                .opacity(isValid ? 1 : 0.5)
        }
        .toolbar(.hidden, for: .navigationBar)
    }

    private var segmented: some View {
        HStack(spacing: 4) {
            segment("Một số", selected: !isPattern) { isPattern = false; raw = raw.replacingOccurrences(of: "x", with: "") }
            segment("Dãy số", selected: isPattern) { isPattern = true }
        }
        .padding(4)
        .frame(height: 52)
        .background(Color.csLine)
        .clipShape(RoundedRectangle(cornerRadius: CSRadius.mediumButton))
    }

    private func segment(_ title: LocalizedStringKey, selected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(selected ? CSFont.size(20, .bold) : CSFont.bodySemibold)
                .lineLimit(1)
                .foregroundStyle(selected ? Color.csBlue : Color.csText)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(selected ? Color.csCard : Color.clear)
                .clipShape(RoundedRectangle(cornerRadius: 11))
                .shadow(color: selected ? .black.opacity(0.12) : .clear, radius: 2, y: 1)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }

    private var inputField: some View {
        HStack {
            Text(raw.isEmpty ? (isPattern ? "0241 234 xxx" : "0938 123 456") : country.format(raw))
                .font(CSFont.size(30, .bold))
                .monospacedDigit()
                .lineLimit(1).minimumScaleFactor(0.6)
                .foregroundStyle(raw.isEmpty ? Color.csSwitchOff : Color.csText)
            Spacer()
        }
        .padding(.horizontal, 20)
        .frame(height: 64)
        .background(Color.csCard)
        .overlay(RoundedRectangle(cornerRadius: CSRadius.input).stroke(raw.isEmpty ? Color.csSwitchOff : Color.csBlue, lineWidth: 2))
        .clipShape(RoundedRectangle(cornerRadius: CSRadius.input))
        .accessibilityLabel(Text("Số đang gõ"))
        .accessibilityValue(Text(raw.isEmpty ? "trống" : country.format(raw)))
    }

    private func submit() {
        do {
            let p = try store.add(raw: raw)
            let summary: String
            if p.isPattern {
                summary = String(localized: "\(p.expandedCount.formatted()) số bắt đầu bằng \(p.displayPrefix)")
            } else {
                summary = String(localized: "Số \(p.display)")
            }
            raw = ""
            router.push(.reload(ReloadJob(summary: summary)))
        } catch {
            self.error = error.localizedDescription
        }
    }
}

/// Bàn phím số có phím x, theo bảng quy tắc: phím 52, bo 12, chữ 26/500.
struct Keypad: View {
    enum Key { case digit(Character), x, delete }
    var allowX: Bool
    var onKey: (Key) -> Void

    private let rows: [[String]] = [["1", "2", "3"], ["4", "5", "6"], ["7", "8", "9"], ["x", "0", "⌫"]]

    var body: some View {
        VStack(spacing: 8) {
            ForEach(rows, id: \.self) { row in
                HStack(spacing: 8) {
                    ForEach(row, id: \.self) { k in key(k) }
                }
            }
        }
    }

    @ViewBuilder
    private func key(_ k: String) -> some View {
        if k == "⌫" {
            Button { onKey(.delete) } label: {
                Image(systemName: "delete.left").font(.system(size: 26, weight: .medium)).foregroundStyle(Color.csText)
                    .frame(maxWidth: .infinity, minHeight: 52, maxHeight: 52)
                    .background(Color.csLine).clipShape(RoundedRectangle(cornerRadius: CSRadius.smallButton))
            }
            .buttonStyle(.plain)
            .accessibilityLabel(Text("Xoá một số"))
        } else if k == "x" {
            Button { onKey(.x) } label: {
                Text("x").font(CSFont.size(26, .bold)).foregroundStyle(allowX ? Color.csBlue : Color.csChevron)
                    .frame(maxWidth: .infinity, minHeight: 52, maxHeight: 52)
                    .background(allowX ? Color.csKeyX : Color.csLine).clipShape(RoundedRectangle(cornerRadius: CSRadius.smallButton))
            }
            .buttonStyle(.plain)
            .disabled(!allowX)
            .accessibilityLabel(Text("Số bất kỳ"))
        } else {
            Button { onKey(.digit(k.first!)) } label: {
                Text(k).font(CSFont.size(26, .medium)).foregroundStyle(Color.csText)
                    .frame(maxWidth: .infinity, minHeight: 52, maxHeight: 52)
                    .background(Color.csCard).clipShape(RoundedRectangle(cornerRadius: CSRadius.smallButton))
            }
            .buttonStyle(.plain)
        }
    }
}
