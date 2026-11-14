// Trang công khai cho máy tìm kiếm (SEO), tiếng Việt:
//   Người xem có IP ngoài Việt Nam (CF-IPCountry) vào / hoặc /support thì được chuyển sang bản tiếng Anh (prefersEnglish).
//   /en               bản tiếng Anh của trang chủ (không có ô tra số: kết quả tra chỉ có tiếng Việt)
//   /                 hướng dẫn "cách chặn số trên iPhone" và giới thiệu app
//   /so/:q            tra một số (hoặc dãy có chữ x) có nằm trong danh sách đang chặn không; không cho lập chỉ mục
//   /sitemap.xml, /robots.txt
// Không đăng các dãy số lên web: phần lớn số lấy từ nguồn khác, nên trang chỉ trả lời từng số khi có người tra.
// Chỉ tra trong danh sách công khai (không ẩn, trong giới hạn số), đúng như app thấy qua /api/v1/lists.
// Trang không tính lượt tải và không ghi gì về người xem.
import { Hono } from 'hono';
import { html, raw } from 'hono/html';
import { MAX_NUMBERS_PER_LIST, normalizePattern, patternError, wildcards } from './patterns.js';

export const APP_STORE_ID = '6831969401';
export const APP_STORE_URL = `https://apps.apple.com/vn/app/id${APP_STORE_ID}`;
/** Không ghi mã nước: App Store tự mở đúng cửa hàng của người xem. */
export const APP_STORE_URL_EN = `https://apps.apple.com/app/id${APP_STORE_ID}`;
const SITE_NAME = 'Chanso';
const GOOGLE_VERIFICATION_FILE = 'google4957a185296334da.html';
/** Ngày đăng bài hướng dẫn ở trang chủ. */
const ARTICLE_PUBLISHED = '2026-11-13';

const CSS = `
:root{--bg:#fff;--text:#1d1d1f;--muted:#6e6e73;--line:#d2d2d7;--accent:#0066cc;--btn:#0071e3;--box:#f5f5f7;--nav:rgba(255,255,255,.8);--kicker:#bf4800}
@media (prefers-color-scheme:dark){:root{--bg:#000;--text:#f5f5f7;--muted:#a1a1a6;--line:#424245;--accent:#2997ff;--btn:#0071e3;--box:#1d1d1f;--nav:rgba(22,22,23,.8);--kicker:#ff9f0a}}
*{box-sizing:border-box}
html{scroll-padding-top:64px}
body{margin:0;background:var(--bg);color:var(--text);font:19px/1.58 -apple-system,BlinkMacSystemFont,"SF Pro Text","Helvetica Neue",Helvetica,Arial,sans-serif;letter-spacing:-.011em;-webkit-font-smoothing:antialiased}
header.top{position:sticky;top:0;z-index:10;background:var(--nav);-webkit-backdrop-filter:saturate(180%) blur(20px);backdrop-filter:saturate(180%) blur(20px);border-bottom:1px solid var(--line)}
header.top .in{max-width:980px;margin:0 auto;padding:0 22px;height:48px;display:flex;align-items:center;gap:26px;font-size:13px;letter-spacing:-.01em}
header.top .brand{font-size:19px;font-weight:600;letter-spacing:-.02em;color:var(--text);text-decoration:none;margin-right:auto}
header.top a:not(.brand){color:var(--text);opacity:.8;text-decoration:none}
header.top a:not(.brand):hover{opacity:1}
header.top a.get{opacity:1;background:var(--btn);color:#fff;padding:4px 12px;border-radius:980px}
@media (max-width:520px){header.top .in{gap:16px;padding:0 16px}header.top a.hide-s{display:none}}
main{max-width:692px;margin:0 auto;padding:56px 22px 80px}
a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}
.kicker,.crumb{font-size:14px;font-weight:600;color:var(--kicker);letter-spacing:0;margin:0 0 10px}
.crumb a{color:inherit}
h1{font-size:48px;line-height:1.08;font-weight:700;letter-spacing:-.03em;margin:0 0 18px}
h2{font-size:30px;line-height:1.15;font-weight:700;letter-spacing:-.022em;margin:56px 0 14px}
h3{font-size:21px;line-height:1.25;font-weight:600;letter-spacing:-.015em;margin:30px 0 6px}
@media (max-width:520px){main{padding-top:36px}h1{font-size:34px}h2{font-size:25px;margin-top:44px}body{font-size:17px}}
p{margin:0 0 20px}
.lead{font-size:24px;line-height:1.35;font-weight:600;letter-spacing:-.018em;margin-bottom:20px}
@media (max-width:520px){.lead{font-size:20px}}
.byline{font-size:14px;color:var(--muted);letter-spacing:0;border-bottom:1px solid var(--line);padding:0 0 22px;margin:0 0 30px}
.muted{color:var(--muted);font-size:14px;letter-spacing:0}
ol,ul{padding-left:26px;margin:0 0 20px}li{margin:8px 0}li::marker{color:var(--muted);font-weight:600}
code,.num{font-family:"SF Mono",ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.9em;letter-spacing:0}
.card{background:var(--box);border-radius:18px;padding:28px 28px 30px;margin:40px 0}
@media (max-width:520px){.card{padding:22px 20px 24px;margin:32px 0}}
.card h2{font-size:24px;margin:0 0 6px}.card p{margin-bottom:16px}.card strong{display:block;font-size:19px;font-weight:600;margin-bottom:12px}
form.lookup{display:flex;gap:10px;flex-wrap:wrap}
/* iPhone tự phóng to khi chạm vào ô nhập có chữ dưới 16px, nên ô nhập luôn ghi cỡ chữ rõ ràng (17px). */
form.lookup input{flex:1;min-width:0;font-family:inherit;font-size:17px;line-height:1.2;padding:13px 16px;border:1px solid var(--line);border-radius:12px;background:var(--bg);color:var(--text);outline:0}
form.lookup input:focus{border-color:var(--btn);box-shadow:0 0 0 4px rgba(0,125,250,.25)}
form.lookup button,.cta{font-family:inherit;font-size:17px;font-weight:400;line-height:1.2;padding:13px 24px;border:0;border-radius:980px;background:var(--btn);color:#fff;cursor:pointer;display:inline-block}
.cta:hover,form.lookup button:hover{background:#0077ed;text-decoration:none}
.tag{font-size:12px;font-weight:600;color:var(--kicker);margin-right:10px;letter-spacing:0}
.verdict{background:var(--box);border-radius:18px;padding:20px 24px;margin:0 0 28px;font-size:21px;line-height:1.35;font-weight:600;letter-spacing:-.015em}
table{border-collapse:collapse;width:100%;font-size:17px;margin:8px 0 32px}
td,th{text-align:left;padding:14px 12px 14px 0;border-bottom:1px solid var(--line);vertical-align:top}
th{font-size:12px;color:var(--muted);font-weight:600;letter-spacing:0;padding-bottom:8px}
.hero{text-align:center;padding:16px 0 8px}.hero h1{font-size:56px}.hero .lead{font-weight:400;color:var(--muted);max-width:560px;margin:0 auto 26px}.hero .cta{font-size:19px;padding:15px 30px}.hero.end{padding:40px 0 0}
@media (max-width:520px){.hero h1{font-size:38px}}
.steps li{margin:12px 0;padding-left:4px}
section{border-top:1px solid var(--line);margin-top:64px;padding-top:56px}section:first-of-type{border:0;margin:0;padding:0}
.langs{font-size:14px;letter-spacing:0;margin:0 0 28px}.langs a{margin-right:18px}
.note{color:var(--muted);font-size:14px;letter-spacing:0;border-top:1px solid var(--line);padding-top:18px;margin-top:56px}
footer{background:var(--box);font-size:12px;line-height:1.5;color:var(--muted);letter-spacing:0}
footer .in{max-width:980px;margin:0 auto;padding:20px 22px 28px}
footer a{color:var(--text);opacity:.8;margin-right:22px}footer p{margin:12px 0 0}footer p a{margin:0;color:var(--accent);opacity:1}
`;

/** JSON-LD an toàn để nhúng trong <script>. */
const jsonLd = (data) => raw(`<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`);

/** Chữ của thanh trên cùng và chân trang theo ngôn ngữ. */
const CHROME = {
  vi: {
    home: '/',
    store: APP_STORE_URL,
    locale: 'vi_VN',
    nav: [['/', 'Hướng dẫn', true], ['/#tra-so', 'Tra số', false], ['/support', 'Hỗ trợ', true], ['/en', 'English', false]],
    get: 'Tải về',
    foot: [['/', 'Cách chặn số trên iPhone'], ['/support', 'Hỗ trợ'], ['/privacy', 'Quyền riêng tư'], ['/en', 'English']],
    note: html`Kết quả tra số chỉ để tham khảo. Thấy số của bạn bị chặn nhầm? Xem cách liên hệ ở trang
      <a href="/support">Hỗ trợ</a>. iPhone và App Store là nhãn hiệu của Apple Inc.`,
  },
  en: {
    home: '/en',
    store: APP_STORE_URL_EN,
    locale: 'en_US',
    nav: [['/en', 'Guide', true], ['/en/support', 'Support', true], ['/?hl=vi', 'Tiếng Việt', false]],
    get: 'Get',
    foot: [['/en', 'How to block numbers on iPhone'], ['/en/support', 'Support'], ['/privacy#en', 'Privacy'], ['/?hl=vi', 'Tiếng Việt']],
    note: html`iPhone and App Store are trademarks of Apple Inc.`,
  },
};

export function shell({ title, description, canonical, noindex = false, ld = [], ogType = 'website', lang = 'vi', alternates = [], body }) {
  const t = CHROME[lang];
  return html`<!doctype html>
    <html lang="${lang}">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>${title}</title>
        <meta name="description" content="${description}" />
        ${noindex ? html`<meta name="robots" content="noindex" />` : canonical ? html`<link rel="canonical" href="${canonical}" />` : ''}
        <meta name="apple-itunes-app" content="app-id=${APP_STORE_ID}" />
        <meta property="og:type" content="${ogType}" />
        <meta property="og:site_name" content="${SITE_NAME}" />
        <meta property="og:title" content="${title}" />
        <meta property="og:description" content="${description}" />
        ${alternates.map((a) => html`<link rel="alternate" hreflang="${a.hreflang}" href="${a.href}" />`)}
        <meta property="og:locale" content="${t.locale}" />
        ${noindex || !canonical ? '' : html`<meta property="og:url" content="${canonical}" />`}
        <style>
          ${raw(CSS)}
        </style>
        ${ld.map(jsonLd)}
      </head>
      <body>
        <header class="top">
          <div class="in">
            <a class="brand" href="${t.home}">Chanso</a>
            ${t.nav.map(([href, text, hide]) => html`<a class="${hide ? 'hide-s' : ''}" href="${href}">${text}</a>`)}
            <a class="get" href="${t.store}">${t.get}</a>
          </div>
        </header>
        <main>${body}</main>
        <footer>
          <div class="in">
            ${t.foot.map(([href, text]) => html`<a href="${href}">${text}</a>`)}
            <p>${t.note}</p>
          </div>
        </footer>
      </body>
    </html>`;
}

const vi = (n) => n.toLocaleString('vi-VN');
const lookupForm = (value = '') => html`<form class="lookup" action="/so" method="get">
  <input name="q" inputmode="tel" autocomplete="off" placeholder="Ví dụ 02873001234" value="${value}" aria-label="Số điện thoại cần tra" />
  <button type="submit">Tra số</button>
</form>`;
const cta = (text = 'Tải Chanso trên App Store') => html`<a class="cta" href="${APP_STORE_URL}">${text}</a>`;
const isoDate = (s) => String(s ?? '').slice(0, 10);

/** Dãy p (có thể có x) có phủ hết q không (q là số hoặc dãy cùng độ dài). */
export function covers(p, q) {
  if (p.length !== q.length) return false;
  for (let i = 0; i < p.length; i++) if (p[i] !== 'x' && p[i] !== q[i]) return false;
  return true;
}

/** Chuẩn hoá thứ người dùng gõ: bỏ dấu, +84/84 đầu thành 0. Trả null nếu không phải số hay dãy hợp lệ. */
export function cleanQuery(input) {
  let q = normalizePattern(String(input ?? '').trim());
  if (q.startsWith('+84')) q = '0' + q.slice(3);
  else if (/^84\d{9,10}$/.test(q)) q = '0' + q.slice(2);
  return patternError(q) ? null : q;
}

/** Các cách viết khác của một số Việt Nam, để người tìm kiểu nào cũng khớp. */
function variants(q) {
  if (!/^0\d{9,10}$/.test(q)) return [];
  const rest = q.slice(1);
  return [`+84${rest}`, `84${rest}`, `${q.slice(0, 4)} ${q.slice(4, 7)} ${q.slice(7)}`];
}

const FAQ = [
  [
    'iPhone có chặn được cả đầu số không?',
    'Không có sẵn. iPhone chỉ chặn từng số hoặc tắt tiếng mọi số lạ. Với Chanso, gõ 0287300xxxx là chặn 10.000 số cùng đầu.',
  ],
  [
    'Vì sao chặn rồi mà số máy bàn 024, 028 vẫn gọi tiếp?',
    'Tổng đài thuê cả dải số, mỗi lần gọi đổi vài chữ số cuối. Chặn theo dãy số mới chặn được cả dải.',
  ],
  [
    'Số bị chặn gọi đến thì sao?',
    'iPhone của bạn không đổ chuông và không hiện cuộc gọi.',
  ],
  [
    'Chanso có đọc danh bạ hay lịch sử cuộc gọi không?',
    'Không. Danh sách chặn chỉ lưu trên iPhone của bạn.',
  ],
];

function homePage({ base, lists, patternTotal }) {
  const title = 'Cách chặn số điện thoại trên iPhone, chặn cả dãy số máy bàn | Chanso';
  const latest = lists.map((l) => isoDate(l.updatedAt)).sort().pop() || ARTICLE_PUBLISHED;
  const description =
    'Hướng dẫn chặn số trên iPhone: chặn một số, tắt tiếng số lạ, và chặn cả dãy số máy bàn 024, 028 bằng Chanso. Tra cứu số máy bàn làm phiền.';
  const ld = [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: 'Cách chặn số điện thoại trên iPhone',
      inLanguage: 'vi',
      datePublished: ARTICLE_PUBLISHED,
      dateModified: latest,
      author: { '@type': 'Organization', name: 'Chanso', url: base + '/' },
      publisher: { '@type': 'Organization', name: 'Chanso' },
      mainEntityOfPage: base + '/',
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'MobileApplication',
      name: 'Chanso – Chặn số làm phiền',
      operatingSystem: 'iOS',
      applicationCategory: 'UtilitiesApplication',
      url: base + '/',
      downloadUrl: APP_STORE_URL,
      description: 'Chặn cuộc gọi làm phiền trên iPhone theo số hoặc theo cả dãy số.',
    },
    {
      '@context': 'https://schema.org',
      '@type': 'HowTo',
      name: 'Cách chặn cả dãy số điện thoại trên iPhone',
      step: [
        { '@type': 'HowToStep', name: 'Cài Chanso', text: 'Tải Chanso từ App Store.' },
        { '@type': 'HowToStep', name: 'Bật Chanso trong Cài đặt', text: 'Mở Cài đặt → Ứng dụng → Điện thoại → Chặn cuộc gọi & Nhận dạng, bật Chanso.' },
        { '@type': 'HowToStep', name: 'Nhập dãy số', text: 'Gõ dãy số muốn chặn, dùng chữ x cho chữ số bất kỳ, ví dụ 0287300xxxx.' },
      ],
    },
  ];
  const body = html`
    <div class="hero">
      <h1>Cách chặn số điện thoại trên iPhone</h1>
      <p class="lead">Chặn từng số, hoặc chặn cả dãy số máy bàn làm phiền trong một lần bằng Chanso.</p>
      <p>${cta()}</p>
      <p class="muted">Dùng thử 3 ngày. Mua một lần. Không tài khoản, không quảng cáo.</p>
    </div>

    <h2 id="cach-chan">Chặn cả dãy số bằng Chanso</h2>
    <ol class="steps">
      <li>Tải <a href="${APP_STORE_URL}">Chanso trên App Store</a>.</li>
      <li>
        Mở <strong>Cài đặt</strong> → <strong>Ứng dụng</strong> → <strong>Điện thoại</strong> →
        <strong>Chặn cuộc gọi &amp; Nhận dạng</strong>, bật <strong>Chanso</strong>.
      </li>
      <li>
        Trong app, gõ dãy số muốn chặn, ví dụ <span class="num">0287300xxxx</span> (mỗi chữ <code>x</code> là một chữ
        số bất kỳ), hoặc tải một danh sách có sẵn.
      </li>
    </ol>
    <p>Tổng đài đổi số liên tục trong cùng một dãy, nên chặn cả dãy mới hết.</p>

    <h2>Chặn một số có sẵn trên iPhone</h2>
    <ol class="steps">
      <li>Mở <strong>Điện thoại</strong>, chọn <strong>Gần đây</strong>.</li>
      <li>Bấm <strong>ⓘ</strong> cạnh số muốn chặn.</li>
      <li>Chọn <strong>Chặn người gọi</strong>.</li>
    </ol>

    <div class="card" id="tra-so">
      <h2>Số vừa gọi cho bạn là số gì?</h2>
      <p class="muted">Xem số đó có nằm trong ${vi(patternTotal)} dãy số làm phiền mà Chanso đang chặn không.</p>
      ${lookupForm()}
    </div>

    <h2>Câu hỏi thường gặp</h2>
    ${FAQ.map(([q, a]) => html`<h3>${q}</h3><p>${a}</p>`)}

    <div class="hero end">
      <p>${cta()}</p>
    </div>
  `;
  return shell({ title, description, canonical: base + '/', ld, ogType: 'article', alternates: homeAlternates(base), body });
}

/** Trình thu thập của máy tìm kiếm và mạng xã hội: luôn thấy đúng trang ở địa chỉ được hỏi, không bị chuyển. */
const BOT_RE = /bot|crawl|spider|slurp|facebookexternalhit|preview|lighthouse|inspection/i;

/**
 * Người xem có nên được chuyển sang bản tiếng Anh không: Cloudflare cho biết IP của họ ở ngoài Việt Nam
 * (header CF-IPCountry). Máy chủ chỉ đọc mã nước Cloudflare gửi kèm, không thấy và không lưu IP.
 * Không có header hoặc không rõ nước (XX, T1) thì giữ bản tiếng Việt. ?hl=vi là người xem tự chọn tiếng Việt.
 */
export function prefersEnglish(c) {
  if (c.req.query('hl') === 'vi') return false;
  if (BOT_RE.test(c.req.header('User-Agent') ?? '')) return false;
  const country = (c.req.header('CF-IPCountry') ?? '').toUpperCase();
  return /^[A-Z]{2}$/.test(country) && !['VN', 'XX', 'T1'].includes(country);
}

/** Chuyển sang bản tiếng Anh; không cho cache vì câu trả lời tuỳ nơi người xem đang ở. */
export function toEnglish(c, path) {
  c.header('Cache-Control', 'private, no-store');
  return c.redirect(path, 302);
}

/** Trang có thể bị chuyển theo nước thì chỉ trình duyệt của người xem được giữ lại, bộ nhớ đệm dùng chung thì không. */
export const PER_VIEWER_CACHE = 'private, max-age=300';

const homeAlternates = (base) => [
  { hreflang: 'vi', href: base + '/' },
  { hreflang: 'en', href: base + '/en' },
  { hreflang: 'x-default', href: base + '/en' },
];

const FAQ_EN = [
  [
    'Can iPhone block a whole range of numbers?',
    'Not on its own. iPhone can block numbers one at a time or silence every unknown caller. With Chanso, typing 0287300xxxx blocks all 10,000 numbers that share that prefix.',
  ],
  [
    'Why do the calls keep coming after I block the number?',
    'Call centers rent whole ranges and change the last few digits on every call. Blocking the range stops all of them.',
  ],
  [
    'What happens when a blocked number calls?',
    'Your iPhone does not ring and the call does not show up.',
  ],
  [
    'Does Chanso read my contacts or call history?',
    'No. Your block list stays on your iPhone.',
  ],
];

function homePageEn({ base, lists }) {
  const title = 'How to block phone numbers on iPhone, including whole number ranges | Chanso';
  const description =
    'How to block a number on iPhone, and how to block a whole range of spam numbers at once with Chanso, a call blocker that works by number pattern.';
  const latest = lists.map((l) => isoDate(l.updatedAt)).sort().pop() || ARTICLE_PUBLISHED;
  const ld = [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: 'How to block phone numbers on iPhone',
      inLanguage: 'en',
      datePublished: ARTICLE_PUBLISHED,
      dateModified: latest,
      author: { '@type': 'Organization', name: 'Chanso', url: base + '/en' },
      publisher: { '@type': 'Organization', name: 'Chanso' },
      mainEntityOfPage: base + '/en',
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: FAQ_EN.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'MobileApplication',
      name: 'Chanso – Block Nuisance Calls',
      operatingSystem: 'iOS',
      applicationCategory: 'UtilitiesApplication',
      url: base + '/en',
      downloadUrl: APP_STORE_URL_EN,
      description: 'Block nuisance calls on iPhone by number or by number pattern.',
    },
    {
      '@context': 'https://schema.org',
      '@type': 'HowTo',
      name: 'How to block a range of phone numbers on iPhone',
      step: [
        { '@type': 'HowToStep', name: 'Install Chanso', text: 'Get Chanso from the App Store.' },
        { '@type': 'HowToStep', name: 'Turn on Chanso in Settings', text: 'Open Settings → Apps → Phone → Call Blocking & Identification and turn on Chanso.' },
        { '@type': 'HowToStep', name: 'Enter a pattern', text: 'Type the pattern to block, using x for any digit, for example 0287300xxxx.' },
      ],
    },
  ];
  const get = html`<a class="cta" href="${APP_STORE_URL_EN}">Get Chanso on the App Store</a>`;
  const body = html`
    <div class="hero">
      <h1>How to block phone numbers on iPhone</h1>
      <p class="lead">Block one number, or block a whole range of spam numbers at once with Chanso.</p>
      <p>${get}</p>
      <p class="muted">3-day free trial. Pay once. No account, no ads.</p>
    </div>

    <h2 id="how">Block a whole range with Chanso</h2>
    <ol class="steps">
      <li>Get <a href="${APP_STORE_URL_EN}">Chanso on the App Store</a>.</li>
      <li>
        Open <strong>Settings</strong> → <strong>Apps</strong> → <strong>Phone</strong> →
        <strong>Call Blocking &amp; Identification</strong> and turn on <strong>Chanso</strong>.
      </li>
      <li>
        In the app, type the pattern to block, for example <span class="num">0287300xxxx</span> (each
        <code>x</code> is any digit), or download a ready-made list.
      </li>
    </ol>
    <p>Call centers keep changing numbers within the same range, so blocking the range is what stops them.</p>

    <h2>Block one number, built into iPhone</h2>
    <ol class="steps">
      <li>Open <strong>Phone</strong> and tap <strong>Recents</strong>.</li>
      <li>Tap <strong>ⓘ</strong> next to the number.</li>
      <li>Tap <strong>Block Caller</strong>.</li>
    </ol>

    <h2>Questions</h2>
    ${FAQ_EN.map(([q, a]) => html`<h3>${q}</h3><p>${a}</p>`)}

    <div class="hero end">
      <p>${get}</p>
    </div>
  `;
  return shell({ title, description, canonical: base + '/en', ld, ogType: 'article', lang: 'en', alternates: homeAlternates(base), body });
}

function numberPage({ q, hits }) {
  const isPattern = q.includes('x');
  const what = isPattern ? 'Đầu số' : 'Số';
  const alt = variants(q);
  if (!hits.length) {
    const body = html`
      <h1><span class="num">${q}</span> là số gì?</h1>
      <div class="verdict none">${what} này chưa có trong các danh sách chặn của Chanso.</div>
      <p>
        Số này chưa có trong danh sách. Nếu số này làm phiền bạn,
        bạn có thể chặn nó, hoặc chặn cả dãy cùng đầu, bằng Chanso.
      </p>
      <p>${cta()}</p>
      <div class="card"><strong>Tra số khác</strong>${lookupForm()}</div>
      <p><a href="/">Cách chặn số điện thoại trên iPhone</a></p>
    `;
    return shell({
      title: `${q} là số gì? Chưa có báo cáo | Chanso`,
      description: `${what} ${q} chưa có trong danh sách số làm phiền của Chanso.`,
      noindex: true,
      body,
    });
  }
  // Chỉ nói số có trong danh sách chặn; không gọi tên loại (lừa đảo, đòi nợ…) vì không kiểm chứng được từng số.
  const title = `${q} là số gì? Có trong danh sách chặn | Chanso`;
  const description = `${what} ${q} có trong danh sách chặn của Chanso. Xem cách chặn cả dãy số này trên iPhone.`;
  const total = isPattern ? 10 ** wildcards(q) : 1;
  const body = html`
    <p class="crumb"><a href="/#tra-so">Tra số</a></p>
    <h1><span class="num">${q}</span> là số gì?</h1>
    <div class="verdict bad">
      ${what} này có trong danh sách chặn của Chanso.
    </div>
    ${isPattern
      ? html`<p>
          <span class="num">${q}</span> là một dãy gồm ${vi(total)} số điện thoại (mỗi chữ <code>x</code> là một chữ số
          bất kỳ).
        </p>`
      : html`<p>
          Số <span class="num">${q}</span>${alt.length ? html` (còn viết là ${alt.map((a, i) => html`${i ? ', ' : ''}<span class="num">${a}</span>`)})` : ''}
          nằm trong một dải số có trong danh sách chặn của Chanso.
        </p>`}
    <table>
      <tr><th>Dãy khớp</th><th>Số lượng</th></tr>
      ${hits.map(
        (h) => html`<tr>
          <td><span class="num">${h.pattern}</span></td>
          <td>${vi(10 ** wildcards(h.pattern))} số</td>
        </tr>`,
      )}
    </table>

    <h2>Cách chặn ${isPattern ? 'cả dãy số này' : 'số này và cả dãy cùng đầu'} trên iPhone</h2>
    <ol>
      <li>Tải <a href="${APP_STORE_URL}">Chanso trên App Store</a> và bật Chanso trong <strong>Cài đặt</strong> → <strong>Ứng dụng</strong> → <strong>Điện thoại</strong> → <strong>Chặn cuộc gọi &amp; Nhận dạng</strong>.</li>
      <li>Trong app, gõ <span class="num">${hits[0].pattern}</span>, hoặc tải một danh sách có sẵn trong mục Cộng đồng.</li>
    </ol>
    <p>${cta()}</p>
    <p class="muted">
      Chặn riêng số này trong ứng dụng Điện thoại thường không đủ: lần sau tổng đài gọi bằng số khác cùng đầu. Xem
      <a href="/">các cách chặn số trên iPhone</a>.
    </p>
    <div class="card"><strong>Tra số khác</strong>${lookupForm()}</div>
  `;
  return shell({ title, description, noindex: true, body });
}

/**
 * store: kho dữ liệu; base: địa chỉ gốc công khai.
 */
export function siteRoutes(store, { base = 'https://chanso.livyatan.buzz' } = {}) {
  const r = new Hono();
  base = base.replace(/\/$/, '');

  // Danh sách công khai và bảng tra dãy, dựng lại khi dữ liệu đổi (store.rev).
  let snap = null;
  const snapshot = () => {
    if (snap?.rev === store.rev) return snap;
    const lists = store
      .allLists()
      .filter((l) => !l.hidden && l.numberCount <= MAX_NUMBERS_PER_LIST)
      .sort((a, b) => b.userCount - a.userCount || a.name.localeCompare(b.name, 'vi'));
    const entries = lists.flatMap((list) => list.patterns.map((pattern) => ({ pattern, list })));
    snap = { rev: store.rev, lists, entries, patternTotal: new Set(entries.map((e) => e.pattern)).size };
    return snap;
  };
  const send = (c, body, status = 200) => {
    c.header('Cache-Control', status === 200 ? 'public, max-age=300' : 'no-store');
    return c.html(body, status);
  };

  r.get('/', (c) => {
    if (prefersEnglish(c)) return toEnglish(c, '/en');
    const s = snapshot();
    c.header('Cache-Control', PER_VIEWER_CACHE);
    return c.html(homePage({ base, lists: s.lists, patternTotal: s.patternTotal }));
  });

  r.get('/en', (c) => send(c, homePageEn({ base, lists: snapshot().lists })));

  // Ô tra số: /so?q=… chuyển sang địa chỉ chuẩn /so/<số>.
  r.get('/so', (c) => {
    const q = cleanQuery(c.req.query('q'));
    return q ? c.redirect(`/so/${q}`, 302) : c.redirect('/', 302);
  });

  r.get('/so/:q', (c) => {
    const rawQ = c.req.param('q');
    const q = cleanQuery(rawQ);
    if (!q) return c.notFound();
    if (q !== rawQ) return c.redirect(`/so/${q}`, 301);
    // Một dãy có thể nằm trong nhiều danh sách: chỉ hiện một dòng.
    const seen = new Set();
    const hits = snapshot().entries.filter((e) => covers(e.pattern, q) && !seen.has(e.pattern) && seen.add(e.pattern));
    // Dãy hẹp (ít chữ x) trước: sát với số đang tra nhất.
    hits.sort((a, b) => wildcards(a.pattern) - wildcards(b.pattern));
    return send(c, numberPage({ q, hits }), hits.length ? 200 : 404);
  });

  // Tệp xác minh quyền sở hữu của Google Search Console. Xoá tệp này thì mất xác minh.
  r.get(`/${GOOGLE_VERIFICATION_FILE}`, (c) => c.text(`google-site-verification: ${GOOGLE_VERIFICATION_FILE}`));

  r.get('/robots.txt', (c) => {
    c.header('Cache-Control', 'public, max-age=3600');
    return c.text(`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /so\nDisallow: /admin\nDisallow: /tg\nDisallow: /telegram\nDisallow: /appstore\n\nSitemap: ${base}/sitemap.xml\n`);
  });

  r.get('/sitemap.xml', (c) => {
    const s = snapshot();
    const lastmod = s.lists.map((l) => isoDate(l.updatedAt)).sort().pop();
    const urls = [
      { loc: '/', lastmod },
      { loc: '/en', lastmod },
      { loc: '/support' },
      { loc: '/en/support' },
    ];
    const xml =
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      urls.map((u) => `<url><loc>${base}${u.loc}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`).join('\n') +
      '\n</urlset>\n';
    c.header('Cache-Control', 'public, max-age=3600');
    return c.body(xml, 200, { 'Content-Type': 'application/xml; charset=UTF-8' });
  });

  return r;
}
