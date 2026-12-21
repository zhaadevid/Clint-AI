package id.biz.clintai.app.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import id.biz.clintai.app.core.theme.ClintThemeTokens
import kotlin.math.cos
import kotlin.math.sin

/**
 * Pure Compose Canvas ambient clouds mirroring the web Vanta Clouds hero backdrop
 * with seamless gradient fade into the main page background.
 */
@Composable
fun AnimatedCloudsBackground(
    modifier: Modifier = Modifier,
) {
    val colors = ClintThemeTokens.colors
    val isDark = colors.isDark
    val transition = rememberInfiniteTransition(label = "clouds")
    val drift by transition.animateFloat(
        initialValue = 0f,
        targetValue = (Math.PI * 2).toFloat(),
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 28_000, easing = LinearEasing),
            repeatMode = RepeatMode.Restart,
        ),
        label = "cloudDrift",
    )

    Canvas(modifier = modifier.fillMaxSize()) {
        val w = size.width
        val h = size.height

        // Sky gradient base
        val topSky = if (isDark) Color(0xFF1A1B1E) else Color(0xFFE7EFF7)
        val midSky = if (isDark) Color(0xFF232220) else Color(0xFFF3EFE8)
        drawRect(
            brush = Brush.verticalGradient(
                0f to topSky,
                0.55f to midSky,
                1f to colors.bg,
            )
        )

        // Drifting layered cloud puffs
        val puffs = listOf(
            Triple(0.18f, 0.22f, 0.42f),
            Triple(0.75f, 0.16f, 0.38f),
            Triple(0.50f, 0.32f, 0.48f),
            Triple(0.28f, 0.48f, 0.40f),
            Triple(0.84f, 0.45f, 0.36f),
            Triple(0.58f, 0.62f, 0.44f),
        )
        puffs.forEachIndexed { i, (bx, by, radFactor) ->
            val phase = drift + i * 1.1f
            val cx = w * (bx + sin(phase) * 0.06f)
            val cy = h * (by + cos(phase * 0.8f) * 0.025f)
            val r = maxOf(w, h) * radFactor
            val puffColor = when {
                isDark && i % 2 == 0 -> Color(0xFF3E342D).copy(alpha = 0.34f)
                isDark -> Color(0xFF2D333C).copy(alpha = 0.28f)
                i % 2 == 0 -> Color.White.copy(alpha = 0.72f)
                else -> Color(0xFFD97757).copy(alpha = 0.10f)
            }
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(puffColor, Color.Transparent),
                    center = Offset(cx, cy),
                    radius = r,
                ),
                center = Offset(cx, cy),
                radius = r,
            )
        }

        // Bottom seamless fade into surface bg
        drawRect(
            brush = Brush.verticalGradient(
                0f to Color.Transparent,
                0.6f to Color.Transparent,
                1f to colors.bg,
            )
        )
    }
}
