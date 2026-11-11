import SwiftUI

struct SettingsView: View {
    @EnvironmentObject private var store: BlockStore
    @EnvironmentObject private var callDirectory: CallDirectoryService
    @EnvironmentObject private var trial: TrialManager
    @EnvironmentObject private var storeKit: StoreService
    @EnvironmentObject private var settings: AppSettings
    @EnvironmentObject private var router: Router

    var body: some View {
        TabScreen {
            ScreenTitle(text: L("Cài đặt"))

            if callDirectory.status == .enabled {
                HStack(spacing: 14) {
                    StatusIcon(systemName: "checkmark.shield.fill", color: .csGreen, tint: .csGreenTint)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Đã bật chặn cuộc gọi").font(CSFont.subheading).foregroundStyle(Color.csGreen)
                        Text("Chanso đang hoạt động trong iPhone.").font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                    }
                }
                .csCard()
            } else {
                enableCard
            }

            VStack(spacing: 0) {
                VStack(alignment: .leading, spacing: 12) {
                    Text("Ngôn ngữ").font(CSFont.bodySemibold)
                    HStack(spacing: 10) {
                        ForEach(AppLanguage.allCases) { lang in
                            languageButton(lang)
                        }
                    }
                }
                .padding(EdgeInsets(top: 16, leading: 20, bottom: 16, trailing: 20))
                Divider().overlay(Color.csLine)

                if storeKit.isPurchased {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Bản đầy đủ").font(CSFont.bodySemibold)
                            Text("Đã mua, cảm ơn bạn.").font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                            if let r = storeKit.receipt {
                                Text("Mua ngày \(r.date.formatted(date: .abbreviated, time: .omitted)) · mã \(String(r.transactionID))")
                                    .font(CSFont.small).foregroundStyle(Color.csTextSecondary).monospacedDigit()
                            }
                        }
                        Spacer()
                        Image(systemName: "checkmark").font(.system(size: 22, weight: .bold)).foregroundStyle(Color.csGreen)
                    }
                    .padding(EdgeInsets(top: 16, leading: 20, bottom: 16, trailing: 20))
                } else {
                    Button { router.showPaywall = true } label: {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Mua bản đầy đủ").font(CSFont.bodySemibold).foregroundStyle(Color.csText)
                                Text(trial.isActive
                                     ? "Còn \(trial.daysLeft) ngày dùng thử · trả một lần \(storeKit.displayPrice)"
                                     : "Hết dùng thử · trả một lần \(storeKit.displayPrice)")
                                    .font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                            }
                            Spacer()
                            ChevronIcon()
                        }
                        .padding(EdgeInsets(top: 16, leading: 20, bottom: 16, trailing: 20))
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    Divider().overlay(Color.csLine)

                    // Apple bắt buộc có nút khôi phục riêng (Guideline 3.1.1); tự khôi phục lúc mở app không đủ.
                    Button { Task { await storeKit.restore() } } label: {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Đã mua? Khôi phục").font(CSFont.bodySemibold).foregroundStyle(Color.csText)
                                if let error = storeKit.lastError {
                                    Text(error).font(CSFont.secondary).foregroundStyle(Color.csRed)
                                }
                            }
                            Spacer()
                            if storeKit.busyAction == .restore { ProgressView() }
                        }
                        .padding(EdgeInsets(top: 16, leading: 20, bottom: 16, trailing: 20))
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .disabled(storeKit.isBusy)
                }
                Divider().overlay(Color.csLine)

                Button { router.push(.countryPicker) } label: {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Quốc gia").font(CSFont.bodySemibold).foregroundStyle(Color.csText)
                            Text("Dãy số và cộng đồng theo nước này").font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                        }
                        Spacer()
                        Text(store.country.localizedName).font(CSFont.body).foregroundStyle(Color.csTextSecondary).lineLimit(1)
                        ChevronIcon()
                    }
                    .padding(EdgeInsets(top: 16, leading: 20, bottom: 16, trailing: 20))
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
            .csCard(padding: 0)

            #if DEBUG
            if !Demo.isEnabled {
                Button("Thử giới hạn iPhone (bản debug)") { router.push(.limitTest) }
                    .buttonStyle(MediumButtonStyle(tone: .gray))
            }
            #endif

            Text("Chanso \(Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0") · Mọi dữ liệu ở trên máy bạn.")
                .font(CSFont.small).foregroundStyle(Color.csTextSecondary).frame(maxWidth: .infinity)
        }
        .task { await callDirectory.refreshStatus() }
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.didBecomeActiveNotification)) { _ in
            Task { await callDirectory.refreshStatus() }
        }
    }

    private var enableCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 14) {
                StatusIcon(systemName: "exclamationmark.circle.fill", color: .csRed, tint: .csRedTint)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Chưa bật chặn cuộc gọi").font(CSFont.subheading).foregroundStyle(Color.csRed)
                    Text("iPhone cần bạn bật Chanso một lần.").font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                }
            }
            VStack(alignment: .leading, spacing: 8) {
                step(1, "Bấm nút **Mở Cài đặt** bên dưới")
                step(2, "Chọn **Điện thoại**")
                step(3, "Chọn **Chặn cuộc gọi & Nhận dạng**")
                step(4, "Gạt công tắc **Chanso** sang màu xanh")
            }
            Button("Mở Cài đặt") { callDirectory.openSettings() }.buttonStyle(LargeButtonStyle(tone: .red))
        }
        .csCard(padding: 18, border: .csRed)
    }

    private func step(_ n: Int, _ text: LocalizedStringKey) -> some View {
        HStack(spacing: 12) {
            StepBadge(number: n, compact: true)
            Text(text).font(CSFont.body)
        }
    }

    /// Nút chọn ngôn ngữ: cờ + tên, cỡ nút vừa 52; đang chọn thì viền xanh.
    private func languageButton(_ lang: AppLanguage) -> some View {
        let selected = settings.language == lang
        return Button {
            settings.language = lang
        } label: {
            HStack(spacing: 10) {
                FlagView(language: lang)
                Text(lang.nativeName).font(CSFont.bodySemibold).lineLimit(1).minimumScaleFactor(0.8)
            }
            .padding(.horizontal, 8)
            .foregroundStyle(selected ? Color.csBlue : Color.csText)
            .frame(maxWidth: .infinity, minHeight: 52, maxHeight: 52)
            .background(selected ? Color.csBlueTint : Color.csBackground)
            .overlay(RoundedRectangle(cornerRadius: CSRadius.mediumButton).stroke(selected ? Color.csBlue : Color.clear, lineWidth: 2))
            .clipShape(RoundedRectangle(cornerRadius: CSRadius.mediumButton))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(lang.nativeName))
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

struct CountryPickerView: View {
    @EnvironmentObject private var store: BlockStore
    @EnvironmentObject private var router: Router
    @State private var query = ""

    private var countries: [Country] {
        let all = Country.sorted(first: store.country.code)
        let q = query.trimmingCharacters(in: .whitespaces)
        guard !q.isEmpty else { return all }
        return all.filter {
            $0.localizedName.localizedCaseInsensitiveContains(q) || $0.dialCode.hasPrefix(q.replacingOccurrences(of: "+", with: ""))
        }
    }

    var body: some View {
        // Tính danh sách một lần mỗi lần vẽ, không gọi lại `countries` trong từng dòng.
        let list = countries
        ScreenScaffold {
            BackLink(title: L("Cài đặt")) { router.pop() }
            ScreenTitle(text: L("Quốc gia"))
            Text("Chọn nước bạn đang dùng số điện thoại. Dãy số, cách tách số và danh sách cộng đồng sẽ theo nước này.")
                .font(CSFont.body).foregroundStyle(Color.csTextSecondary)

            HStack(spacing: 12) {
                Image(systemName: "magnifyingglass").font(.system(size: 22, weight: .semibold)).foregroundStyle(Color.csChevron)
                TextField(L("Tìm tên nước hoặc mã"), text: $query)
                    .font(CSFont.body)
                    .autocorrectionDisabled()
                    .submitLabel(.done)
            }
            .padding(.horizontal, 20)
            .frame(height: 52)
            .background(Color.csCard)
            .overlay(RoundedRectangle(cornerRadius: CSRadius.input).stroke(query.isEmpty ? Color.csSwitchOff : Color.csBlue, lineWidth: 2))
            .clipShape(RoundedRectangle(cornerRadius: CSRadius.input))

            LazyVStack(spacing: 0) {
                ForEach(list) { c in
                    Button {
                        store.setCountry(c)
                        router.pop()
                    } label: {
                        HStack {
                            Text(c.localizedName).font(CSFont.body).foregroundStyle(Color.csText).lineLimit(1)
                            Spacer()
                            Text("+\(c.dialCode)").font(CSFont.secondary).foregroundStyle(Color.csTextSecondary)
                            if c.code == store.country.code {
                                Image(systemName: "checkmark").font(.system(size: 20, weight: .bold)).foregroundStyle(Color.csBlue)
                            }
                        }
                        .padding(EdgeInsets(top: 16, leading: 20, bottom: 16, trailing: 20))
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    if c.id != list.last?.id { Divider().overlay(Color.csLine) }
                }
                if list.isEmpty {
                    Text("Không có nước nào khớp.").font(CSFont.body).foregroundStyle(Color.csTextSecondary)
                        .padding(20)
                }
            }
            .csCard(padding: 0)
        }
        .toolbar(.hidden, for: .navigationBar)
    }
}
