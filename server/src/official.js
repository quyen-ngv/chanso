// Đầu số mà cơ quan quản lý viễn thông của từng nước dành riêng cho cuộc gọi quảng cáo, bán hàng.
// Chỉ đưa vào đây dãy có văn bản chính thức và gần như không có người thường dùng; tra cứu tháng 12/2026.
// Tên danh sách viết bằng tiếng của nước đó vì người ở nước đó đọc.
//
// Đã tra và cố ý KHÔNG đưa vào:
// - Ấn Độ 160/1600: ngân hàng, bảo hiểm, cơ quan nhà nước gọi giao dịch; TRAI cấm chặn.
// - Chile 600: cuộc gọi người dùng đã yêu cầu (nhắc lịch khám, giao hàng, chăm sóc khách hàng).
// - Ý 0844/0843: có quy định từ 2018 nhưng AGCOM ghi nhận chưa từng được dùng, không rõ độ dài số.
// - Hàn 070, Nhật 0120/050, Trung Quốc 95/400, Thổ Nhĩ Kỳ 0850, Việt Nam 024/028: đầu số chung,
//   ngân hàng và doanh nghiệp thật cũng dùng.
// Các nước còn lại đã tra (Mỹ, Anh, Đức, Úc, Nhật, Hàn, Indonesia, ...) không có đầu số riêng cho quảng cáo.
export const OFFICIAL_RANGES = [
  {
    name: 'Llamadas comerciales (prefijo 400)',
    countryCode: 'ES',
    // Bắt buộc cho mọi cuộc gọi chào bán từ 17/10/2026; chỉ gọi đi, chăm sóc khách hàng phải dùng dãy khác.
    patterns: ['400xxxxxx'],
    tags: ['telesale'],
    sources: [
      { title: 'BOE-A-2026-8409: atribución del rango 400', url: 'https://boe.es/buscar/epub/2026/BOE-A-2026-8409-consolidado.epub' },
      { title: 'La Moncloa: las llamadas comerciales deberán usar el prefijo 400', url: 'https://www.lamoncloa.gob.es/serviciosdeprensa/notasprensa/transformacion-digital-y-funcion-publica/paginas/2026/160426-prefijo-400-llamadas-comerciales.aspx' },
    ],
  },
  {
    name: 'Démarchage et appels automatisés (numéros polyvalents vérifiés)',
    countryCode: 'FR',
    // Dãy duy nhất hệ thống gọi tự động được hiện số. Không chỉ telesale: nhắc lịch hẹn, thông báo giao hàng
    // tự động cũng đi qua đây. Người quay số tay vẫn dùng được số thường.
    patterns: [
      '0162xxxxxx', '0163xxxxxx', '0270xxxxxx', '0271xxxxxx', '0377xxxxxx', '0378xxxxxx',
      '0424xxxxxx', '0425xxxxxx', '0568xxxxxx', '0569xxxxxx', '0948xxxxxx', '0949xxxxxx',
      // Hải ngoại: Guadeloupe, Guyane, Martinique, La Réunion, Mayotte.
      '05987xxxxx', '05988xxxxx', '05989xxxxx', '02688xxxxx', '02689xxxxx',
      '09475xxxxx', '09476xxxxx', '09477xxxxx', '09478xxxxx', '09479xxxxx',
    ],
    tags: ['telesale'],
    sources: [
      { title: 'Arcep: plan national de numérotation (décision 2025-2215)', url: 'https://www.arcep.fr/uploads/tx_gsavis/25-2215.pdf' },
      { title: 'Arcep: fiche pratique plan de numérotation', url: 'https://www.arcep.fr/mes-demarches-et-services/entreprises/fiches-pratiques/plan-numerotation-professionnels.html' },
    ],
  },
  {
    name: 'Marketingové hovory (0888)',
    countryCode: 'SK',
    // Bắt buộc cho tiếp thị trực tiếp và khảo sát từ 19/8/2022.
    patterns: ['0888xxxxxx'],
    tags: ['telesale'],
    sources: [
      { title: 'Slov-Lex: vyhláška 286/2022 Z. z. o národnom číslovacom pláne', url: 'https://static.slov-lex.sk/pdf/SK/ZZ/2022/286/ZZ_2022_286_20230401.pdf' },
      { title: 'TouchIT: marketingové volania už len z čísiel začínajúcich na 0888', url: 'https://touchit.sk/marketingove-volania-uz-len-z-cisla-zacinajuce-na-0888/441203/' },
    ],
  },
  {
    name: 'Llamadas masivas no solicitadas (809)',
    countryCode: 'CL',
    // Bắt buộc từ 13/8/2025 cho cuộc gọi hàng loạt người nhận không yêu cầu.
    patterns: ['809xxxxxx'],
    tags: ['telesale'],
    sources: [
      { title: 'Subtel: Oficio Circular N° 575/2025', url: 'https://www.subtel.gob.cl/wp-content/uploads/2025/03/Oficio_Circular_N575_2025_Inf_aplicacion_Resolucion_1319_de_2024.pdf' },
      { title: 'SERNAC: prefijos 600 y 809', url: 'https://www.sernac.cl/604/w3-article-88723.html' },
    ],
  },
  {
    name: 'Llamadas comerciales (serie 500)',
    countryCode: 'PE',
    // DS 018-2026-MTC. Nhà mạng có khoảng 180 ngày để triển khai (dự kiến tháng 3/2027); trước đó dãy này chưa có cuộc gọi.
    patterns: ['500xxxxxx'],
    tags: ['telesale'],
    sources: [
      { title: 'El Peruano: prefijo 500 para llamadas spam (DS 018-2026-MTC)', url: 'https://elperuano.pe/noticia/304853-mtc-estima-que-en-marzo-del-2027-se-podra-acceder-al-prefijo-500-para-llamadas-spam' },
      { title: 'El Peruano: Decreto Supremo', url: 'https://busquedas.elperuano.pe/dispositivo/NL/2554556-3' },
    ],
  },
  {
    name: 'Telemarketing (0303)',
    countryCode: 'BR',
    // Mã riêng cho telemarketing từ 2022; Anatel cho phép không dùng từ 8/2025 nên chỉ bắt được một phần.
    patterns: ['0303xxxxxxx'],
    tags: ['telesale'],
    sources: [
      { title: 'Teletime: Anatel determina uso do código 0303 (Ato 10.413/2021)', url: 'https://teletime.com.br/10/12/2021/anatel-determina-uso-do-codigo-0303-para-identificar-chamadas-de-telemarketing/' },
      { title: 'Teletime: Anatel flexibiliza uso do prefixo 0303 (2025)', url: 'https://teletime.com.br/07/08/2025/anatel-flexibiliza-uso-do-prefixo-0303-para-chamadas-massivas/' },
    ],
  },
  {
    name: 'Telemarketing calls (140 series)',
    countryCode: 'IN',
    // TRAI: dãy 140 dành cho cuộc gọi quảng cáo của mọi ngành.
    patterns: ['140xxxxxxx'],
    tags: ['telesale'],
    sources: [
      { title: 'TRAI Press Release No. 91 of 2026', url: 'https://trai.gov.in/sites/default/files/2026-07/PR_No91of2026.pdf' },
      { title: 'SCC Online: TRAI clarifies 1600 and 140 series', url: 'https://www.scconline.com/blog/post/2026/07/18/trai-clarifies-1600-and-140-series-number-framework/' },
    ],
  },
];
