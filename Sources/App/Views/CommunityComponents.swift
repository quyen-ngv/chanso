import SwiftUI

/// Xếp các phần tử thành hàng, hết chỗ thì xuống dòng (chip tag).
struct FlowLayout: Layout {
    var spacing: CGFloat = 8
    var lineSpacing: CGFloat = 8

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let rows = arrange(width: proposal.width ?? .infinity, subviews: subviews)
        let width = rows.map(\.width).max() ?? 0
        let height = rows.reduce(0) { $0 + $1.height } + lineSpacing * CGFloat(max(rows.count - 1, 0))
        return CGSize(width: proposal.width ?? width, height: height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var y = bounds.minY
        for row in arrange(width: bounds.width, subviews: subviews) {
            var x = bounds.minX
            for (index, size) in zip(row.indices, row.sizes) {
                subviews[index].place(at: CGPoint(x: x, y: y + (row.height - size.height) / 2),
                                      proposal: ProposedViewSize(size))
                x += size.width + spacing
            }
            y += row.height + lineSpacing
        }
    }

    private struct Row {
        var indices: [Int] = []
        var sizes: [CGSize] = []
        var width: CGFloat = 0
        var height: CGFloat = 0
    }

    private func arrange(width: CGFloat, subviews: Subviews) -> [Row] {
        var rows: [Row] = []
        var row = Row()
        for index in subviews.indices {
            var size = subviews[index].sizeThatFits(.unspecified)
            size.width = min(size.width, width)
            let needed = row.indices.isEmpty ? size.width : row.width + spacing + size.width
            if needed > width, !row.indices.isEmpty {
                rows.append(row)
                row = Row()
            }
            row.width = row.indices.isEmpty ? size.width : row.width + spacing + size.width
            row.height = max(row.height, size.height)
            row.indices.append(index)
            row.sizes.append(size)
        }
        if !row.indices.isEmpty { rows.append(row) }
        return rows
    }
}

/// Chip chọn tag, cao 44 như nút nhỏ. Đang chọn: nền xanh nhạt, viền và chữ xanh, dấu tích (không chỉ đổi màu).
struct TagChip: View {
    var title: String
    var symbol: String?
    var isOn: Bool
    var action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 6) {
                if isOn {
                    Image(systemName: "checkmark").font(.system(size: 16, weight: .bold))
                } else if let symbol {
                    Image(systemName: symbol).font(.system(size: 16, weight: .semibold))
                }
                Text(title).lineLimit(1)
            }
            .font(CSFont.secondarySemibold)
            .foregroundStyle(isOn ? Color.csBlue : Color.csText)
            .padding(.horizontal, 14)
            .frame(minHeight: 44)
            .background(isOn ? Color.csBlueTint : Color.csCard)
            .overlay(RoundedRectangle(cornerRadius: CSRadius.smallButton)
                .stroke(isOn ? Color.csBlue : Color.csSwitchOff, lineWidth: isOn ? 2 : 1))
            .clipShape(RoundedRectangle(cornerRadius: CSRadius.smallButton))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isOn ? .isSelected : [])
    }
}

/// Các tag của một danh sách: nhãn nhỏ, không bấm được. Trên thẻ trắng nền xám; trên nền màn thì `background: .csCard`.
struct TagLabels: View {
    var tags: [CommunityTag]
    var background: Color = .csBackground
    /// Huy hiệu xác minh gọn, xếp cùng hàng sau các tag.
    var stats: CommunityStats? = nil

    private var hasStats: Bool {
        guard let stats else { return false }
        return stats.reporters + stats.verified + stats.scans + stats.sourceCount > 0
    }

    var body: some View {
        if !tags.isEmpty || hasStats {
            FlowLayout(spacing: 6, lineSpacing: 6) {
                ForEach(tags) { tag in
                    Text(tag.label)
                        .font(CSFont.small)
                        .lineLimit(1)
                        .foregroundStyle(Color.csTextSecondary)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 4)
                        .background(background)
                        .clipShape(RoundedRectangle(cornerRadius: CSRadius.badge))
                }
                if let stats { VerificationBadges(stats: stats, font: CSFont.small, iconSize: 12) }
            }
        }
    }
}

/// Câu xác minh đầy đủ cho VoiceOver: "37 người báo · 12 máy xác thực · 5 quét từ ảnh · 2 nguồn web". Bỏ mục bằng 0.
enum VerificationText {
    static func sentence(_ stats: CommunityStats) -> String {
        var parts: [String] = []
        if stats.reporters > 0 { parts.append(L("\(stats.reporters) người báo")) }
        if stats.verified > 0 { parts.append(L("\(stats.verified) máy xác thực")) }
        if stats.scans > 0 { parts.append(L("\(stats.scans) quét từ ảnh")) }
        if stats.sourceCount > 0 { parts.append(L("\(stats.sourceCount) nguồn web")) }
        return parts.joined(separator: " · ")
    }
}

/// Huy hiệu xác minh dạng biểu tượng + số, dùng ở thẻ danh sách và từng dãy cho gọn:
/// người báo, máy đã xác thực (xanh), quét từ ảnh, nguồn web. Ẩn mục bằng 0. VoiceOver đọc câu đầy đủ (VerificationText).
struct VerificationBadges: View {
    var stats: CommunityStats
    var font: Font = CSFont.secondary
    var iconSize: CGFloat = 13

    private var items: [(symbol: String, value: Int, highlight: Bool)] {
        [("person.2.fill", stats.reporters, false),
         ("checkmark.shield.fill", stats.verified, true),
         ("camera.fill", stats.scans, false),
         ("globe", stats.sourceCount, false)].filter { $0.value > 0 }
    }

    var body: some View {
        ForEach(items, id: \.symbol) { item in
            HStack(spacing: 4) {
                Image(systemName: item.symbol)
                    .font(.system(size: iconSize, weight: .semibold))
                    .foregroundStyle(item.highlight ? Color.csGreen : Color.csTextSecondary)
                Text(item.value.formatted())
                    .font(font)
                    .monospacedDigit()
                    .foregroundStyle(item.highlight ? Color.csGreen : Color.csTextSecondary)
            }
            .padding(.vertical, 4)
            .accessibilityHidden(true)
        }
        if !items.isEmpty {
            // VoiceOver đọc câu đầy đủ thay cho các biểu tượng.
            Color.clear.frame(width: 0, height: 0)
                .accessibilityElement()
                .accessibilityLabel(VerificationText.sentence(stats))
        }
    }
}
