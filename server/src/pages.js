// Trang tĩnh cho App Store: /privacy (Chính sách quyền riêng tư) và /support (Hỗ trợ).
// /privacy có cả tiếng Việt và tiếng Anh trên một trang; Hỗ trợ tách hai địa chỉ: /support (Việt) và /en/support (Anh). Nội dung về máy chủ phải khớp cấu hình thật:
// - Hono không ghi nhật ký truy cập; cơ sở dữ liệu không có cột IP (src/db.js).
// - Ra Internet qua Cloudflare Tunnel; cloudflared chỉ ghi lỗi và sự kiện kết nối, không ghi IP người dùng.
// Đổi cấu hình (ví dụ bật access log ở proxy) thì phải sửa trang này.
import { Hono } from 'hono';
import { html } from 'hono/html';
import { MAX_NUMBERS_PER_LIST, MAX_WILDCARDS } from './patterns.js';
import { PER_VIEWER_CACHE, prefersEnglish, shell, toEnglish } from './site.js';

export const CONTACT_EMAIL = 'ngquangdat13@gmail.com';
const UPDATED = '2027-01-01';
const MAX_VI = MAX_NUMBERS_PER_LIST.toLocaleString('vi-VN');
const MAX_EN = MAX_NUMBERS_PER_LIST.toLocaleString('en-US');

/** Trang hai thứ tiếng, dùng chung khung và giao diện với các trang ở src/site.js. */
function page(title, description, body) {
  return shell({
    title,
    description,
    body: html`<p class="langs"><a href="#vi">Tiếng Việt</a><a href="#en">English</a></p>
      ${body}`,
  });
}

/** Hai địa chỉ của trang Hỗ trợ: tiếng Việt ở /support, tiếng Anh ở /en/support. */
const supportAlternates = (base) =>
  base
    ? [
        { hreflang: 'vi', href: base + '/support' },
        { hreflang: 'en', href: base + '/en/support' },
        { hreflang: 'x-default', href: base + '/en/support' },
      ]
    : [];
const supportLangs = html`<p class="langs"><a href="/support?hl=vi">Tiếng Việt</a><a href="/en/support">English</a></p>`;

// Cloudflare (Email Address Obfuscation bật cho cả zone) mã hoá email, cần JavaScript mới hiện lại.
// Bọc email_off để email đọc được cả khi không có JavaScript.
const mail = html`<!--email_off--><a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a><!--/email_off-->`;

export function privacyPage({ adminWeb = false } = {}) {
  return page(
    'Chanso: Quyền riêng tư · Privacy Policy',
    'Chính sách quyền riêng tư của ứng dụng Chanso. Chanso privacy policy.',
    html`<section id="vi">
        <h1>Chính sách quyền riêng tư</h1>
        <p class="muted">Ứng dụng Chanso (chặn cuộc gọi theo dãy số). Cập nhật ${UPDATED}.</p>

        <h2>Tóm tắt</h2>
        <ul>
          <li>Không có tài khoản, không quảng cáo, không công cụ phân tích hay theo dõi.</li>
          <li>Danh sách số bạn chặn chỉ lưu trên máy của bạn, trừ khi bạn tự chọn chia sẻ.</li>
          <li>Ảnh chụp màn hình được đọc ngay trên máy, không tải lên đâu cả.</li>
          <li>Chỉ khi bạn dùng tính năng cộng đồng, app mới kết nối máy chủ Chanso.</li>
        </ul>

        <h2>Dữ liệu trên iPhone của bạn</h2>
        <p>
          Các số và dãy số bạn chặn được lưu trong app và trong phần chặn cuộc gọi của iOS trên máy của bạn. Chanso
          không đọc danh bạ, không đọc lịch sử cuộc gọi và không gửi các danh sách này đi, trừ khi bạn tự chọn chia sẻ
          (xem bên dưới).
        </p>
        <p>
          Khi bạn chọn một ảnh chụp màn hình (ví dụ màn Gần đây của ứng dụng Điện thoại), app dùng công nghệ nhận dạng
          chữ Vision của Apple ngay trên iPhone để tìm số điện thoại. Ảnh không được tải lên máy chủ nào.
        </p>
        <p>
          Mua app và ngày bắt đầu dùng thử do Apple xử lý: giao dịch qua App Store; ngày dùng thử lưu trong Keychain và
          iCloud của bạn (nếu bật) để không bị đặt lại. Chanso không nhận thông tin thanh toán của bạn.
        </p>

        <h2>Bản Android</h2>
        <p>Trên Android, các điểm sau khác với bản iPhone; phần Thông báo và App Attest bên dưới chỉ áp dụng cho iPhone.</p>
        <ul>
          <li>
            Khi có cuộc gọi từ số ngoài danh bạ, Android đưa số gọi đến cho Chanso để quyết định chặn hay không. Việc này
            làm ngay trên máy. Nhật ký cuộc gọi đã chặn chỉ lưu trên máy, không gửi đi và không được sao lưu.
          </li>
          <li>
            Chanso không xin quyền đọc danh bạ hay nhật ký cuộc gọi. Lời nhắc hết dùng thử và cảnh báo mất quyền chặn do
            app tự hẹn trên máy.
          </li>
          <li>
            Chữ trong ảnh chụp được đọc trên máy bằng thư viện Google ML Kit; ảnh không được tải lên. Thư viện này có thể
            gửi cho Google thông tin chẩn đoán và sử dụng (kiểu máy, phiên bản app, mã theo lần cài, hiệu năng, mã lỗi),
            được mã hoá khi truyền. Xem
            <a href="https://developers.google.com/ml-kit/android-data-disclosure">công bố dữ liệu của ML Kit</a>.
          </li>
          <li>Thanh toán do Google Play xử lý. Chanso không nhận thông tin thanh toán của bạn.</li>
          <li>
            Nếu bạn bật sao lưu Android, danh sách chặn, cài đặt và ngày bắt đầu dùng thử được sao lưu vào tài khoản Google
            của bạn.
          </li>
          <li>App tự kiểm tra bản mới của các danh sách cộng đồng bạn đang dùng, tối đa mỗi 24 giờ một lần.</li>
        </ul>

        <h2>Thông báo</h2>
        <p>
          Nếu bạn bật thông báo, app gửi lên máy chủ mã nhận thông báo do Apple cấp cho lần cài app này (không gắn với
          tên, số điện thoại hay Apple ID), cùng mã nước, ngôn ngữ, ngày hết dùng thử, đã mua hay chưa, các loại thông báo
          bạn bật và mã các danh sách cộng đồng bạn đang dùng. Máy chủ dùng chúng chỉ để gửi thông báo bạn đã chọn: danh
          sách bạn chia sẻ được duyệt, có danh sách cộng đồng mới, danh sách bạn dùng có số mới, và nhắc mua quanh lúc hết
          dùng thử nếu bạn chọn nhận. Khi bạn chia sẻ danh sách, mã này đi kèm bản gửi để báo lại khi được duyệt và bị xoá
          cùng bản gửi. Tắt hết thông báo trong app thì máy chủ xoá mã của bạn; gỡ app thì Apple báo mã hết hiệu lực và máy
          chủ xoá ở lần gửi sau.
        </p>

        <h2>Tính năng cộng đồng</h2>
        <p>Khi bạn xem hoặc tải danh sách cộng đồng, app gửi mã nước (ví dụ <code>VN</code>) để lấy danh sách của nước đó.</p>
        <p>Khi bạn chọn chia sẻ danh sách của mình, app gửi:</p>
        <ul>
          <li>tên danh sách bạn đặt,</li>
          <li>mã nước,</li>
          <li>các dãy số chặn (ví dụ <code>0241234xxx</code>),</li>
          <li>tag phân loại bạn chọn (ví dụ Bảo hiểm, Lừa đảo),</li>
          <li>với mỗi dãy, dãy đó lấy từ ảnh chụp màn hình, tự nhập hay từ danh sách cộng đồng,</li>
          <li>số phiên bản app (máy chủ nhận nhưng không lưu),</li>
          <li>
            trên iPhone hỗ trợ: một mã xác thực Apple App Attest, chứng minh bản gửi đến từ app Chanso thật trên một
            iPhone thật. Mã này dùng một khoá ngẫu nhiên do chip bảo mật tạo cho mỗi lần cài app, không gắn với tên, số
            điện thoại hay Apple ID của bạn; cài lại app là khoá mới. Máy chủ lưu khoá công khai đó và, cùng các dãy số đã
            gửi, một mã rút gọn từ khoá để đếm số máy khác nhau đã báo một dãy, không phải để biết bạn là ai.
          </li>
        </ul>
        <p>
          App <strong>không</strong> gửi tên của bạn, số điện thoại của bạn, danh bạ hay mã quảng cáo. Máy chủ
          lưu bản chia sẻ cùng ngày gửi (không có giờ) để người quản trị duyệt; duyệt hoặc từ chối xong thì bản gửi bị
          xoá, danh sách được duyệt trở thành danh sách công khai cho người dùng cùng nước. Để duyệt, máy chủ gửi tên
          danh sách, mã nước và các dãy số tới người quản trị qua Telegram. Mỗi lần tải một danh sách, máy chủ chỉ tăng
          một bộ đếm lượt tải, không ghi ai tải.
        </p>
        <p>
          Để biết số nào bị nhiều người gặp, máy chủ giữ riêng các dãy số đã gửi cùng mã nước và ngày gửi trong tối đa
          365 ngày, kể cả sau khi bản gửi đã được duyệt hoặc từ chối. Phần này không kèm tên danh sách hay thông tin nào
          về bạn; chỉ kèm dãy đó lấy từ ảnh chụp hay tự nhập và, nếu bản gửi có mã App Attest, mã rút gọn nói trên để một
          máy gửi nhiều lần chỉ được đếm là một. Số người đã báo, số máy đã xác thực và số dãy lấy từ ảnh chụp được hiện
          trong app cạnh mỗi danh sách cộng đồng.
        </p>

        <h2>Địa chỉ IP và nhật ký máy chủ</h2>
        <p>
          Máy chủ Chanso (<code>chanso.livyatan.buzz</code>, đặt trên Google Cloud) <strong>không ghi địa chỉ IP</strong>
          của người dùng app vào nhật ký hay cơ sở dữ liệu: phần mềm máy chủ không bật nhật ký truy cập, và đường hầm
          Cloudflare nối tới máy chủ chỉ ghi lỗi và sự kiện kết nối, không ghi IP người gửi yêu cầu.
        </p>
        <p>
          Kết nối đi qua mạng Cloudflare (cung cấp HTTPS và chống tấn công). Như mọi nhà mạng trung gian, Cloudflare
          phải thấy địa chỉ IP để chuyển kết nối và xử lý theo
          <a href="https://www.cloudflare.com/privacypolicy/">chính sách của Cloudflare</a>.
        </p>
        ${adminWeb
          ? html`<p>
              Riêng trang quản trị (không dành cho người dùng app), máy chủ giữ IP của lần đăng nhập sai trong bộ nhớ
              tối đa 15 phút để chặn dò mã PIN, không ghi ra đĩa.
            </p>`
          : ''}

        <h2>Trẻ em</h2>
        <p>Chanso không thu thập thông tin cá nhân của bất kỳ ai, kể cả trẻ em.</p>

        <h2>Liên hệ</h2>
        <p>Câu hỏi về quyền riêng tư, hoặc muốn gỡ một danh sách bạn đã chia sẻ: ${mail}.</p>
      </section>

      <section id="en">
        <h1>Privacy Policy</h1>
        <p class="muted">Chanso app (call blocking by number pattern). Updated ${UPDATED}.</p>

        <h2>Summary</h2>
        <ul>
          <li>No accounts, no ads, no analytics or tracking.</li>
          <li>The numbers you block are stored only on your device, unless you choose to share them.</li>
          <li>Screenshots are read on your device and never uploaded.</li>
          <li>The app contacts the Chanso server only when you use the community feature.</li>
        </ul>

        <h2>Data on your iPhone</h2>
        <p>
          The numbers and patterns you block are stored in the app and in iOS call blocking on your device. Chanso does
          not read your contacts or your call history, and does not send these lists anywhere unless you choose to share
          one (see below).
        </p>
        <p>
          When you pick a screenshot (for example of the Phone app's Recents), the app uses Apple's on-device Vision text
          recognition to find phone numbers. The image is not uploaded to any server.
        </p>
        <p>
          Purchases and the trial start date are handled by Apple: payment goes through the App Store; the trial date is
          kept in your Keychain and iCloud (if enabled) so it is not reset. Chanso never receives your payment details.
        </p>

        <h2>Android version</h2>
        <p>On Android the following differs from iPhone; the Notifications and App Attest parts below apply to iPhone only.</p>
        <ul>
          <li>
            When a number outside your contacts calls, Android passes the calling number to Chanso to decide whether to
            block it. This happens on your device. The blocked-call log stays on your device; it is not sent or backed up.
          </li>
          <li>
            Chanso does not ask for permission to read your contacts or call log. Trial reminders and the warning that
            call blocking is off are scheduled by the app on your device.
          </li>
          <li>
            Text in screenshots is read on your device with the Google ML Kit library; the image is not uploaded. The
            library may send Google diagnostic and usage information (device model, app version, a per-installation
            identifier, performance, error codes), encrypted in transit. See the
            <a href="https://developers.google.com/ml-kit/android-data-disclosure">ML Kit data disclosure</a>.
          </li>
          <li>Google Play handles payments. Chanso never receives your payment details.</li>
          <li>
            If Android backup is on, your block list, settings and trial start date are backed up to your Google account.
          </li>
          <li>The app checks for new versions of the community lists you use, at most once every 24 hours.</li>
        </ul>

        <h2>Notifications</h2>
        <p>
          If you turn on notifications, the app sends the server the notification token Apple issues for this app install
          (not linked to your name, phone number or Apple ID), together with your country code, language, trial end date,
          whether you bought the app, the notification types you turned on and the IDs of the community lists you use. The
          server uses them only to send the notifications you chose: a list you shared was approved, a new community list,
          new numbers in a list you use, and purchase reminders around the end of the trial if you opted in. When you share
          a list, the token goes with the submission to tell you when it is approved and is deleted with the submission.
          Turning off all notifications in the app deletes your token from the server; uninstalling makes Apple report the
          token as invalid and the server deletes it on the next send.
        </p>

        <h2>Community feature</h2>
        <p>When you browse or download community lists, the app sends a country code (for example <code>VN</code>).</p>
        <p>When you choose to share your list, the app sends:</p>
        <ul>
          <li>the list name you type,</li>
          <li>the country code,</li>
          <li>the blocked number patterns (for example <code>0241234xxx</code>),</li>
          <li>the category tags you pick (for example Insurance, Scam),</li>
          <li>for each pattern, whether it came from a screenshot, was typed, or came from a community list,</li>
          <li>the app version (received but not stored),</li>
          <li>
            on supported iPhones: an Apple App Attest code proving the submission comes from the genuine Chanso app on a
            real iPhone. It uses a random key that the Secure Enclave creates for each app install, not linked to your
            name, phone number or Apple ID; reinstalling the app creates a new key. The server stores that public key and,
            with the shared patterns, a short code derived from it to count how many different devices reported a
            pattern, not to identify you.
          </li>
        </ul>
        <p>
          The app does <strong>not</strong> send your name, your phone number, your contacts or an advertising identifier.
          The server keeps the shared list with the date (no time) for an administrator to review; after approval or
          rejection the submission is deleted, and an approved list becomes public for users in the same country. For
          review, the server sends the list name, country code and patterns to the administrator via Telegram. Each
          download only increments an anonymous download counter.
        </p>
        <p>
          To see which numbers many people run into, the server separately keeps the shared patterns with the country
          code and date for up to 365 days, also after the submission is approved or rejected. This part has no list
          name and nothing about you; only whether each pattern came from a screenshot and, if the submission had an App
          Attest code, the short code above so one device sending many times counts once. The number of reporters,
          verified devices and screenshot reports is shown in the app next to each community list.
        </p>

        <h2>IP addresses and server logs</h2>
        <p>
          The Chanso server (<code>chanso.livyatan.buzz</code>, hosted on Google Cloud) <strong>does not log app users'
          IP addresses</strong> or store them in its database: the server software has no access log, and the Cloudflare
          tunnel to the server logs only errors and connection events, not the IP of whoever made a request.
        </p>
        <p>
          Connections pass through Cloudflare's network (HTTPS and attack protection). Like any network provider in the
          middle, Cloudflare sees IP addresses to route traffic and handles them under the
          <a href="https://www.cloudflare.com/privacypolicy/">Cloudflare privacy policy</a>.
        </p>
        ${adminWeb
          ? html`<p>
              For the admin page only (not used by app users), the server keeps the IP of failed sign-in attempts in
              memory for up to 15 minutes to stop PIN guessing; it is never written to disk.
            </p>`
          : ''}

        <h2>Children</h2>
        <p>Chanso does not collect personal information from anyone, including children.</p>

        <h2>Contact</h2>
        <p>Privacy questions, or to remove a list you shared: ${mail}.</p>
      </section>`,
  );
}

export function supportPage({ base } = {}) {
  return shell({
    title: 'Hỗ trợ Chanso',
    description: 'Hỗ trợ Chanso: bật chặn cuộc gọi trong Cài đặt, tìm số từ ảnh chụp, giới hạn số, liên hệ.',
    ...(base && { canonical: base + '/support' }),
    alternates: supportAlternates(base),
    body: html`${supportLangs}
      <section id="vi">
        <h1>Hỗ trợ Chanso</h1>
        <p class="muted">Chanso chặn cuộc gọi làm phiền theo số hoặc theo dãy số (<code>x</code> = một chữ số bất kỳ).</p>

        <h2>1. Bật Chanso trong Cài đặt (làm một lần)</h2>
        <ol>
          <li>Mở <strong>Cài đặt</strong> → <strong>Điện thoại</strong>. Trên iOS 18 trở lên: <strong>Cài đặt</strong> → <strong>Ứng dụng</strong> → <strong>Điện thoại</strong>.</li>
          <li>Chọn <strong>Chặn cuộc gọi &amp; Nhận dạng</strong>.</li>
          <li>Bật công tắc cạnh <strong>Chanso</strong>.</li>
        </ol>
        <p>Trong app cũng có nút <strong>Mở Cài đặt</strong> để tới nhanh. Nếu chưa bật, iPhone sẽ không chặn số nào.</p>

        <h2>2. Tìm số từ ảnh chụp màn hình Gần đây</h2>
        <p>iPhone không cho app nào đọc lịch sử cuộc gọi, nên Chanso đọc số từ ảnh chụp:</p>
        <ol>
          <li>Mở ứng dụng <strong>Điện thoại</strong>, bấm <strong>Gần đây</strong>.</li>
          <li>Chụp màn hình: bấm cùng lúc nút sườn và nút tăng âm lượng (máy có nút Home: nút sườn và nút Home).</li>
          <li>Trong Chanso, chọn <strong>Từ ảnh chụp màn hình cuộc gọi</strong> rồi chọn ảnh vừa chụp.</li>
          <li>App gợi ý các số và dãy số tìm thấy; bạn chọn số muốn chặn. Ảnh được đọc ngay trên máy, không tải lên.</li>
        </ol>

        <h2>3. Giới hạn ${MAX_VI} số</h2>
        <p>
          Mỗi chữ <code>x</code> nhân số lượng lên 10 lần: <code>0241234xxx</code> là 1.000 số,
          <code>02412xxxxxx</code> là 1.000.000 số. Tổng mọi danh sách chặn tối đa ${MAX_VI} số, mỗi dãy tối đa ${MAX_WILDCARDS} chữ
          <code>x</code>. Nạp nhiều số vào iPhone mất thời gian (10 triệu số khoảng một phút rưỡi), hãy giữ app mở tới khi
          xong.
        </p>

        <h2>4. Số có trong Danh bạ có thể không bị chặn</h2>
        <p>
          Đây là giới hạn của iOS: cuộc gọi từ số đã lưu trong Danh bạ có thể vẫn đổ chuông dù số đó nằm trong dãy bị
          chặn. Muốn chặn số đó, hãy xoá nó khỏi Danh bạ hoặc chặn trực tiếp trong ứng dụng Điện thoại.
        </p>

        <h2>Liên hệ</h2>
        <p>Gửi email tới ${mail}. Nên kèm đời iPhone, phiên bản iOS và mô tả lỗi (có thể kèm ảnh chụp).</p>
      </section>`,
  });
}

export function supportPageEn({ base } = {}) {
  return shell({
    title: 'Chanso Support',
    description: 'Chanso support: turn on call blocking in Settings, find numbers from a screenshot, the number limit, contact.',
    lang: 'en',
    ...(base && { canonical: base + '/en/support' }),
    alternates: supportAlternates(base),
    body: html`${supportLangs}
      <section id="en">
        <h1>Chanso Support</h1>
        <p class="muted">Chanso blocks nuisance calls by number or number pattern (<code>x</code> = any digit).</p>

        <h2>1. Turn on Chanso in Settings (once)</h2>
        <ol>
          <li>Open <strong>Settings</strong> → <strong>Phone</strong>. On iOS 18 and later: <strong>Settings</strong> → <strong>Apps</strong> → <strong>Phone</strong>.</li>
          <li>Choose <strong>Call Blocking &amp; Identification</strong>.</li>
          <li>Turn on the switch next to <strong>Chanso</strong>.</li>
        </ol>
        <p>The app also has an <strong>Open Settings</strong> button. Until Chanso is on, your iPhone blocks nothing.</p>

        <h2>2. Find numbers from a Recents screenshot</h2>
        <p>iPhone doesn't let any app read your call history, so Chanso reads numbers from a screenshot:</p>
        <ol>
          <li>Open the <strong>Phone</strong> app and tap <strong>Recents</strong>.</li>
          <li>Take a screenshot: press the side button and volume up together (Home button models: side button and Home).</li>
          <li>In Chanso, choose <strong>From a screenshot of your calls</strong> and pick the screenshot.</li>
          <li>The app suggests the numbers and patterns it found; choose the ones to block. The image is read on your device and never uploaded.</li>
        </ol>

        <h2>3. The ${MAX_EN} number limit</h2>
        <p>
          Each <code>x</code> multiplies the count by 10: <code>0241234xxx</code> is 1,000 numbers,
          <code>02412xxxxxx</code> is 1,000,000. All your block lists together can hold up to ${MAX_EN} numbers, with at
          most ${MAX_WILDCARDS} <code>x</code> per pattern. Loading many numbers into iPhone takes a while (10 million takes about a
          minute and a half); keep the app open until it finishes.
        </p>

        <h2>4. Numbers in your Contacts may not be blocked</h2>
        <p>
          This is an iOS limitation: a call from a number saved in Contacts may still ring even if it matches a blocked
          pattern. To block it, remove it from Contacts or block it directly in the Phone app.
        </p>

        <h2>Contact</h2>
        <p>Email ${mail}. Please include your iPhone model, iOS version and a description of the problem (screenshots help).</p>
      </section>`,
  });
}

export function pageRoutes({ adminWeb = false, base } = {}) {
  const r = new Hono();
  const send = (c, body) => {
    c.header('Cache-Control', 'public, max-age=3600');
    return c.html(body);
  };
  r.get('/privacy', (c) => send(c, privacyPage({ adminWeb })));
  r.get('/support', (c) => {
    if (prefersEnglish(c)) return toEnglish(c, '/en/support');
    c.header('Cache-Control', PER_VIEWER_CACHE);
    return c.html(supportPage({ base }));
  });
  r.get('/en/support', (c) => send(c, supportPageEn({ base })));
  return r;
}
