package id.biz.clintai.app.ui.components

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * Luminous animated orb for Live Call voice UI (mirrors web .siri-orb).
 */
@Composable
fun SiriOrb(
    size: Dp = 180.dp,
    amplitude: Float = 0.1f,
    isSpeaking: Boolean = false,
    isListening: Boolean = false,
    modifier: Modifier = Modifier,
) {
    val transition = rememberInfiniteTransition(label = "orb")
    val angle by transition.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = if (isSpeaking) 4500 else 9000, easing = LinearEasing),
            repeatMode = RepeatMode.Restart,
        ),
        label = "orbAngle",
    )
    val pulse by transition.animateFloat(
        initialValue = 0.94f,
        targetValue = 1.06f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = if (isSpeaking) 700 else 2200, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "orbPulse",
    )

    val dynamicScale = (pulse + amplitude.coerceIn(0f, 0.8f) * 0.16f).coerceIn(0.88f, 1.24f)

    Canvas(modifier = modifier.size(size)) {
        val center = Offset(this.size.width / 2f, this.size.height / 2f)
        val baseR = (minOf(this.size.width, this.size.height) / 2f) * 0.78f * dynamicScale

        // Outer ambient halo
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(
                    (if (isSpeaking) Color(0xFFD97757) else if (isListening) Color(0xFF60A5FA) else Color(0xFFC25A38)).copy(alpha = 0.42f),
                    Color.Transparent,
                ),
                center = center,
                radius = baseR * 1.32f,
            ),
            radius = baseR * 1.32f,
            center = center,
        )

        // Core rotating sweep gradient
        rotate(degrees = angle, pivot = center) {
            drawCircle(
                brush = Brush.sweepGradient(
                    colors = listOf(
                        Color(0xFFD97757),
                        Color(0xFFF5B789),
                        Color(0xFF60A5FA),
                        Color(0xFF9E6DE3),
                        Color(0xFFD97757),
                    ),
                    center = center,
                ),
                radius = baseR,
                center = center,
            )
        }

        // Inner soft glass highlight
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(
                    Color.White.copy(alpha = if (isSpeaking) 0.55f else 0.34f),
                    Color(0xFFD97757).copy(alpha = 0.15f),
                    Color(0xFF1F1E1C).copy(alpha = 0.22f),
                ),
                center = Offset(center.x - baseR * 0.18f, center.y - baseR * 0.22f),
                radius = baseR * 1.05f,
            ),
            radius = baseR * 0.94f,
            center = center,
        )
    }
}
