package id.biz.clintai.app.core.theme

import android.app.Activity
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat

private val LightColorScheme = lightColorScheme(
    primary = LightClintColors.accent,
    onPrimary = Color.White,
    secondary = LightClintColors.accentStrong,
    onSecondary = Color.White,
    background = LightClintColors.bg,
    onBackground = LightClintColors.text,
    surface = LightClintColors.surface,
    onSurface = LightClintColors.text,
    surfaceVariant = LightClintColors.sidebar,
    onSurfaceVariant = LightClintColors.textMuted,
    outline = LightClintColors.border,
    error = LightClintColors.danger,
)

private val DarkColorScheme = darkColorScheme(
    primary = DarkClintColors.accent,
    onPrimary = Color.White,
    secondary = DarkClintColors.accentStrong,
    onSecondary = Color.White,
    background = DarkClintColors.bg,
    onBackground = DarkClintColors.text,
    surface = DarkClintColors.surface,
    onSurface = DarkClintColors.text,
    surfaceVariant = DarkClintColors.sidebar,
    onSurfaceVariant = DarkClintColors.textMuted,
    outline = DarkClintColors.border,
    error = DarkClintColors.danger,
)

object ClintThemeTokens {
    val colors: ClintColors
        @Composable
        @ReadOnlyComposable
        get() = LocalClintColors.current
}

@Composable
fun ClintTheme(
    darkTheme: Boolean,
    content: @Composable () -> Unit,
) {
    val colors = if (darkTheme) DarkClintColors else LightClintColors
    val view = LocalView.current
    if (!view.isInEditMode) {
        SideEffect {
            val window = (view.context as? Activity)?.window ?: return@SideEffect
            val controller = WindowCompat.getInsetsController(window, view)
            controller.isAppearanceLightStatusBars = !darkTheme
            controller.isAppearanceLightNavigationBars = !darkTheme
        }
    }

    CompositionLocalProvider(LocalClintColors provides colors) {
        MaterialTheme(
            colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme,
            typography = ClintTypography,
            content = content,
        )
    }
}
