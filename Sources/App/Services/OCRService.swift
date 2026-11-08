import Foundation
import UIKit
import Vision

/// Một số đọc được từ ảnh, kèm số lần gọi nếu iOS ghi "(3)" bên cạnh.
struct OCRNumber: Identifiable, Hashable {
    var id: String { typed }
    var typed: String   // dạng người dùng quen nhìn, chỉ chữ số
    var count: Int
}

enum OCRService {
    enum OCRError: LocalizedError {
        case noImage
        case nothingFound

        var errorDescription: String? {
            switch self {
            case .noImage: return L("Không mở được ảnh.")
            case .nothingFound: return L("Không thấy số điện thoại nào trong ảnh. Hãy chụp lại rõ hơn.")
            }
        }
    }

    /// Đọc mọi số điện thoại trong các ảnh, gộp số trùng và cộng số lần gọi.
    static func recognize(in images: [UIImage], country: Country) async throws -> [OCRNumber] {
        var merged: [String: Int] = [:]
        for image in images {
            let lines = try await recognizeLines(in: image)
            // Màn Gần đây hiện một số hai lần trong cùng một dòng cuộc gọi: dòng chính và dòng xám bên dưới.
            // Số trùng nằm cách nhau chưa tới hai lần chiều cao chữ là cùng một cuộc gọi, chỉ tính một lần.
            var hits: [(typed: String, count: Int, midY: CGFloat, height: CGFloat)] = []
            for line in lines {
                for (typed, count) in extractNumbers(from: line.text, country: country) {
                    let midY = line.box.midY, h = line.box.height
                    if let i = hits.firstIndex(where: { $0.typed == typed && abs($0.midY - midY) < 2 * max($0.height, h) }) {
                        hits[i].count = max(hits[i].count, count)
                    } else {
                        hits.append((typed, count, midY, h))
                    }
                }
            }
            for hit in hits { merged[hit.typed, default: 0] += hit.count }
        }
        if merged.isEmpty { throw OCRError.nothingFound }
        return merged.map { OCRNumber(typed: $0.key, count: $0.value) }
            .sorted { $0.count != $1.count ? $0.count > $1.count : $0.typed < $1.typed }
    }

    private static func recognizeLines(in image: UIImage) async throws -> [(text: String, box: CGRect)] {
        guard let cgImage = image.cgImage else { throw OCRError.noImage }
        return try await withCheckedThrowingContinuation { cont in
            let request = VNRecognizeTextRequest { request, error in
                if let error { cont.resume(throwing: error); return }
                let lines = (request.results as? [VNRecognizedTextObservation])?
                    .compactMap { o in o.topCandidates(1).first.map { (text: $0.string, box: o.boundingBox) } } ?? []
                cont.resume(returning: lines)
            }
            request.recognitionLevel = .accurate
            request.usesLanguageCorrection = false
            request.recognitionLanguages = ["vi-VN", "en-US"]
            let handler = VNImageRequestHandler(cgImage: cgImage, orientation: cgOrientation(image.imageOrientation))
            DispatchQueue.global(qos: .userInitiated).async {
                do { try handler.perform([request]) } catch { cont.resume(throwing: error) }
            }
        }
    }

    /// Tìm số trong một dòng chữ. Chấp nhận "+84 938 123 456", "0938.123.456", "0241 234 5678 (3)".
    static func extractNumbers(from line: String, country: Country) -> [(String, Int)] {
        let pattern = #"(\+?\d[\d\s.\-]{6,18}\d)(?:\s*\((\d{1,3})\))?"#
        guard let regex = try? NSRegularExpression(pattern: pattern) else { return [] }
        let ns = line as NSString
        var out: [(String, Int)] = []
        for m in regex.matches(in: line, range: NSRange(location: 0, length: ns.length)) {
            let rawText = ns.substring(with: m.range(at: 1))
            var digits = rawText.filter { $0.isNumber || $0 == "+" }
            var count = 1
            if m.range(at: 2).location != NSNotFound, let c = Int(ns.substring(with: m.range(at: 2))) {
                count = max(1, c)
            }
            // Dạng quốc tế: +84... hoặc 84... dài hơn số nội địa.
            if digits.hasPrefix("+") {
                digits.removeFirst()
                digits = country.typedDigits(fromE164: digits)
            } else if digits.hasPrefix(country.dialCode), !country.typedLengths.contains(digits.count) {
                digits = country.typedDigits(fromE164: digits)
            }
            guard country.typedLengths.contains(digits.count) else { continue }
            // Loại chuỗi trông như ngày giờ (toàn số nhưng quá ngắn đã bị chặn ở trên); giữ phần còn lại.
            out.append((digits, count))
        }
        return out
    }

    private static func cgOrientation(_ o: UIImage.Orientation) -> CGImagePropertyOrientation {
        switch o {
        case .up: return .up
        case .down: return .down
        case .left: return .left
        case .right: return .right
        case .upMirrored: return .upMirrored
        case .downMirrored: return .downMirrored
        case .leftMirrored: return .leftMirrored
        case .rightMirrored: return .rightMirrored
        @unknown default: return .up
        }
    }
}
