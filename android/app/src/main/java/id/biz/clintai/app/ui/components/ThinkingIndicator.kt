package id.biz.clintai.app.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.biz.clintai.app.core.theme.ClintSansFont
import id.biz.clintai.app.core.theme.ClintThemeTokens

@Composable
fun TriDotLoader(
    dotSize: Dp = 6.dp,
    modifier: Modifier = Modifier,
) {
    val colors = ClintThemeTokens.colors
    val transition = rememberInfiniteTransition(label = "tridot")
    Row(
        horizontalArrangement = Arrangement.spacedBy(5.dp),
        verticalAlignment = Alignment.CenterVertically,
        modifier = modifier,
    ) {
        repeat(3) { index ->
            val phase by transition.animateFloat(
                initialValue = 0f,
                targetValue = 1f,
                animationSpec = infiniteRepeatable(
                    animation = tween(durationMillis = 900, delayMillis = index * 140, easing = LinearEasing),
                    repeatMode = RepeatMode.Reverse,
                ),
                label = "dot$index",
            )
            val s = 0.72f + phase * 0.34f
            Box(
                modifier = Modifier
                    .size(dotSize)
                    .scale(s)
                    .alpha(0.45f + phase * 0.55f)
                    .background(colors.accent, CircleShape),
            )
        }
    }
}

@Composable
fun ShimmerText(
    text: String,
    fontSize: TextUnit = 13.5.sp,
    fontWeight: FontWeight = FontWeight.Medium,
    modifier: Modifier = Modifier,
) {
    val colors = ClintThemeTokens.colors
    val transition = rememberInfiniteTransition(label = "shimmer")
    val offset by transition.animateFloat(
        initialValue = -200f,
        targetValue = 600f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1900, easing = LinearEasing),
            repeatMode = RepeatMode.Restart,
        ),
        label = "shimmerX",
    )
    val brush = Brush.linearGradient(
        colors = listOf(colors.textMuted, colors.text, colors.accent, colors.textMuted),
        start = Offset(offset, 0f),
        end = Offset(offset + 220f, 0f),
    )
    Text(
        text = text,
        style = TextStyle(
            brush = brush,
            fontFamily = ClintSansFont,
            fontSize = fontSize,
            fontWeight = fontWeight,
        ),
        modifier = modifier,
    )
}
