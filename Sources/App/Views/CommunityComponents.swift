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

    var body: some View {
        if !tags.isEmpty {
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
            }
        }
    }
}

/// Dòng xác minh gọn: "37 người báo · 12 máy xác thực · 5 quét từ ảnh · 2 nguồn web". Ẩn phần bằng 0, ẩn hẳn khi tất cả bằng 0.
struct VerificationLine: View {
    var stats: CommunityStats
    var font: Font = CSFont.secondary
    var iconSize: CGFloat = 16

    private var parts: [String] {
        var parts: [String] = []
        if stats.reporters > 0 { parts.append(L("\(stats.reporters) người báo")) }
        if stats.verified > 0 { parts.append(L("\(stats.verified) máy xác thực")) }
        if stats.scans > 0 { parts.append(L("\(stats.scans) quét từ ảnh")) }
        if stats.sourceCount > 0 { parts.append(L("\(stats.sourceCount) nguồn web")) }
        return parts
    }

    var body: some View {
        if !parts.isEmpty {
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Image(systemName: stats.verified > 0 ? "checkmark.shield.fill" : "person.2.fill")
                    .font(.system(size: iconSize, weight: .semibold))
                    .foregroundStyle(stats.verified > 0 ? Color.csGreen : Color.csTextSecondary)
                Text(parts.joined(separator: " · "))
                    .font(font)
                    .foregroundStyle(Color.csTextSecondary)
                    .monospacedDigit()
                    .fixedSize(horizontal: false, vertical: true)
            }
            .accessibilityElement(children: .combine)
        }
    }
}
