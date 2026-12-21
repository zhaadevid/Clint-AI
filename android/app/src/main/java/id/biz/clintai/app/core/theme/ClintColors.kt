package id.biz.clintai.app.core.theme

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

@Immutable
data class ClintColors(
    val bg: Color,
    val sidebar: Color,
    val surface: Color,
    val bubble: Color,
    val hover: Color,
    val border: Color,
    val text: Color,
    val textMuted: Color,
    val accent: Color,
    val accentHover: Color,
    val accentStrong: Color,
    val accentStrongHover: Color,
    val success: Color,
    val successBg: Color,
    val warning: Color,
    val warningBg: Color,
    val danger: Color,
    val dangerBg: Color,
    val mentionBlue: Color,
    val isDark: Boolean,
)

val LightClintColors = ClintColors(
    bg = Color(0xFFFAF9F5),
    sidebar = Color(0xFFF4F3EE),
    surface = Color(0xFFFFFFFF),
    bubble = Color(0xFFEFECE6),
    hover = Color(0xFFEAE7DF),
    border = Color(0xFFE4E1D8),
    text = Color(0xFF1F1E1C),
    textMuted = Color(0xFF6E6B63),
    accent = Color(0xFFD97757),
    accentHover = Color(0xFFC86747),
    accentStrong = Color(0xFFC25A38),
    accentStrongHover = Color(0xFFAE4D2D),
    success = Color(0xFF059669),
    successBg = Color(0xFFECFDF5),
    warning = Color(0xFFD97706),
    warningBg = Color(0xFFFFFBEB),
    danger = Color(0xFFDC2626),
    dangerBg = Color(0xFFFEF2F2),
    mentionBlue = Color(0xFF2563EB),
    isDark = false,
)

val DarkClintColors = ClintColors(
    bg = Color(0xFF262624),
    sidebar = Color(0xFF1F1E1C),
    surface = Color(0xFF30302E),
    bubble = Color(0xFF373734),
    hover = Color(0xFF353532),
    border = Color(0xFF3E3E3A),
    text = Color(0xFFECEAE4),
    textMuted = Color(0xFF9E9C95),
    accent = Color(0xFFD97757),
    accentHover = Color(0xFFE08566),
    accentStrong = Color(0xFFC25A38),
    accentStrongHover = Color(0xFFAE4D2D),
    success = Color(0xFF34D399),
    successBg = Color(0xFF102A22),
    warning = Color(0xFFFBBF24),
    warningBg = Color(0xFF2C2314),
    danger = Color(0xFFF87171),
    dangerBg = Color(0xFF2F1A1A),
    mentionBlue = Color(0xFF60A5FA),
    isDark = true,
)

val LocalClintColors = staticCompositionLocalOf { LightClintColors }
