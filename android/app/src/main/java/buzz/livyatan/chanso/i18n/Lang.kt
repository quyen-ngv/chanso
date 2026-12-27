package buzz.livyatan.chanso.i18n

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.text.NumberFormat
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.Locale

/**
 * Ngôn ngữ của app. Chuỗi trong mã là tiếng Việt; mỗi ngôn ngữ khác tra trong assets/<code>.json.
 * Thêm ngôn ngữ: thêm một dòng ở đây, một tệp assets/<code>.json cùng bộ khoá với en.json, và một dòng trong
 * res/xml/locales_config.xml.
 */
enum class AppLanguage(val code: String, val nativeName: String) {
    VIETNAMESE("vi", "Tiếng Việt"),
    ENGLISH("en", "English"),
    SPANISH("es", "Español"),
    PORTUGUESE("pt", "Português"),
    FRENCH("fr", "Français"),
    GERMAN("de", "Deutsch"),
    ITALIAN("it", "Italiano"),
    POLISH("pl", "Polski"),
    RUSSIAN("ru", "Русский"),
    TURKISH("tr", "Türkçe"),
    INDONESIAN("id", "Bahasa Indonesia"),
    MALAY("ms", "Bahasa Melayu"),
    HINDI("hi", "हिन्दी"),
    THAI("th", "ไทย"),
    JAPANESE("ja", "日本語"),
    KOREAN("ko", "한국어"),
    CHINESE_SIMPLIFIED("zh-Hans", "简体中文"),
    CHINESE_TRADITIONAL("zh-Hant", "繁體中文");

    /**
     * Ngôn ngữ của app ghép với vùng của máy, để ngày và số đếm đúng kiểu nơi người dùng sống
     * (en-GB: 27/12/2026, en-DE: 1.000, es-MX khác es-ES) chứ không ép một kiểu cho cả thế giới.
     */
    val locale: Locale get() {
        if (this == VIETNAMESE) return Locale.forLanguageTag("vi-VN")
        val region = Locale.getDefault().country
        return runCatching { Locale.Builder().setLanguageTag(code).setRegion(region).build() }
            .getOrElse { Locale.forLanguageTag(code) }
    }

    companion object {
        /** Mặc định theo ngôn ngữ của máy; máy dùng ngôn ngữ app chưa có thì tiếng Anh. */
        fun systemDefault(locale: Locale = Locale.getDefault()): AppLanguage = when (val language = locale.language) {
            "zh" -> if (locale.script == "Hant" || locale.country in setOf("TW", "HK", "MO")) CHINESE_TRADITIONAL else CHINESE_SIMPLIFIED
            "in" -> INDONESIAN // mã cũ của Java cho tiếng Indonesia
            else -> entries.firstOrNull { it.code == language } ?: ENGLISH
        }

        fun fromCode(code: String?): AppLanguage? = entries.firstOrNull { it.code == code }
    }
}

/**
 * Đổi ngôn ngữ ngay trong app. `current` là state của Compose: đổi là mọi màn vẽ lại.
 * Khoá là câu tiếng Việt có `%s` / `%d`; bản dịch có thể dùng `%1$s` để đổi thứ tự.
 */
object Lang {
    private const val PREFS = "settings"
    private const val KEY = "language"

    private var english: Map<String, String> = emptyMap()
    private var table: Map<String, String> = emptyMap()
    private lateinit var appContext: Context

    var current by mutableStateOf(AppLanguage.VIETNAMESE)
        private set

    val locale: Locale get() = current.locale

    fun init(context: Context) {
        appContext = context.applicationContext
        english = load(AppLanguage.ENGLISH)
        val saved = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)
        use(AppLanguage.fromCode(saved) ?: AppLanguage.systemDefault())
    }

    fun set(language: AppLanguage) {
        use(language)
        appContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, language.code).apply()
    }

    private fun use(language: AppLanguage) {
        table = when (language) {
            AppLanguage.VIETNAMESE -> emptyMap()
            AppLanguage.ENGLISH -> english
            else -> load(language)
        }
        current = language
    }

    private fun load(language: AppLanguage): Map<String, String> = runCatching {
        val text = appContext.assets.open("${language.code}.json").bufferedReader(Charsets.UTF_8).use { it.readText() }
        (Json.parseToJsonElement(text) as JsonObject).mapValues { it.value.jsonPrimitive.content }
    }.getOrDefault(emptyMap())

    /** Chuỗi chưa dịch sang ngôn ngữ đang chọn thì dùng tiếng Anh; chưa có cả tiếng Anh thì giữ tiếng Việt. */
    fun translate(key: String): String =
        if (current == AppLanguage.VIETNAMESE) key else table[key] ?: english[key] ?: key

    /** Có trong bảng dịch chưa (dùng để kiểm tra khi viết thêm chuỗi). */
    fun hasEnglish(key: String): Boolean = english.containsKey(key)
}

/** Tra chuỗi theo ngôn ngữ đang chọn rồi điền tham số. */
fun L(key: String, vararg args: Any?): String {
    val format = applyPlurals(Lang.translate(key), args, Lang.current.code)
    return if (args.isEmpty()) format else String.format(Lang.locale, format, *args)
}

private val pluralToken = Regex("""\{(\d+):([^{}]*)\}""")

/**
 * Số ít/số nhiều trong bản dịch: `{n:một|nhiều}` chọn chữ theo tham số thứ n (đếm từ 1), ví dụ
 * "Blocking %1$d {1:pattern|patterns}". Tham số là chữ đã định dạng ("1", "1.000") cũng được.
 * Tiếng Nga và Ba Lan có ba dạng: `{n:một|vài|nhiều}`, ví dụ "{1:номер|номера|номеров}".
 * Tiếng Việt không có số nhiều nên khoá tiếng Việt không dùng cú pháp này.
 */
internal fun applyPlurals(template: String, args: Array<out Any?>, language: String = "en"): String {
    if ('{' !in template) return template
    return pluralToken.replace(template) { m ->
        val forms = m.groupValues[2].split('|')
        if (forms.size < 2) return@replace m.value
        val n = when (val arg = args.getOrNull(m.groupValues[1].toInt() - 1)) {
            is Number -> arg.toLong()
            is String -> arg.filter { it.isDigit() }.toLongOrNull()
            else -> null
        }
        when {
            n == null -> forms.last()
            forms.size == 2 -> if (n == 1L) forms[0] else forms[1]
            else -> forms[slavicForm(n, language)]
        }
    }
}

/** 0 = một, 1 = vài (2 đến 4, trừ 12 đến 14), 2 = nhiều. Tiếng Nga coi 21, 31… là "một"; tiếng Ba Lan thì không. */
private fun slavicForm(n: Long, language: String): Int {
    val mod10 = n % 10
    val mod100 = n % 100
    return when {
        if (language == "pl") n == 1L else mod10 == 1L && mod100 != 11L -> 0
        mod10 in 2..4 && mod100 !in 12..14 -> 1
        else -> 2
    }
}

/** Số đếm theo ngôn ngữ: 1.000 (tiếng Việt) hoặc 1,000 (tiếng Anh). */
fun fmt(n: Long): String = NumberFormat.getIntegerInstance(Lang.locale).format(n)
fun fmt(n: Int): String = fmt(n.toLong())

/** Ngày ngắn, ví dụ 07/11/2026. */
fun fmtDate(epochMillis: Long): String =
    DateTimeFormatter.ofLocalizedDate(FormatStyle.SHORT).withLocale(Lang.locale)
        .format(Instant.ofEpochMilli(epochMillis).atZone(ZoneId.systemDefault()))

/** Ngày và giờ, cho biên nhận mua. */
fun fmtDateTime(epochMillis: Long): String =
    DateTimeFormatter.ofLocalizedDateTime(FormatStyle.MEDIUM, FormatStyle.SHORT).withLocale(Lang.locale)
        .format(Instant.ofEpochMilli(epochMillis).atZone(ZoneId.systemDefault()))

/** Ngày ISO 8601 từ máy chủ sang mili giây; lỗi thì 0. */
fun parseIso(text: String?): Long {
    if (text.isNullOrBlank()) return 0
    return runCatching { Instant.parse(text).toEpochMilli() }
        .recoverCatching { java.time.OffsetDateTime.parse(text).toInstant().toEpochMilli() }
        .getOrDefault(0)
}
