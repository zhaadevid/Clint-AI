package id.biz.clintai.app.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.biz.clintai.app.R
import id.biz.clintai.app.core.theme.ClintDisplayFont
import id.biz.clintai.app.core.theme.ClintThemeTokens
import id.biz.clintai.app.core.util.ProviderCatalog

@Composable
fun ClintLogo(
    size: Dp = 28.dp,
    showWordmark: Boolean = true,
    wordmarkSizeSp: Float = 18f,
    modifier: Modifier = Modifier,
) {
    val colors = ClintThemeTokens.colors
    Row(verticalAlignment = Alignment.CenterVertically, modifier = modifier) {
        Image(
            painter = painterResource(id = R.drawable.ic_clint_logo),
            contentDescription = "Clint AI",
            contentScale = ContentScale.Crop,
            modifier = Modifier
                .size(size)
                .clip(RoundedCornerShape((size.value * 0.28f).dp)),
        )
        if (showWordmark) {
            Spacer(modifier = Modifier.width(8.dp))
            Text(
                text = "Clint AI",
                fontFamily = ClintDisplayFont,
                fontWeight = FontWeight.Medium,
                fontSize = wordmarkSizeSp.sp,
                color = colors.text,
            )
        }
    }
}

@Composable
fun AstroidIcon(
    size: Dp = 44.dp,
    tint: Color = ClintThemeTokens.colors.accent,
    modifier: Modifier = Modifier,
) {
    Canvas(modifier = modifier.size(size)) {
        val w = this.size.width
        val h = this.size.height
        val cx = w / 2f
        val cy = h / 2f
        val r = minOf(w, h) * 0.46f
        val c = r * 0.22f
        val path = Path().apply {
            moveTo(cx, cy - r)
            quadraticTo(cx + c, cy - c, cx + r, cy)
            quadraticTo(cx + c, cy + c, cx, cy + r)
            quadraticTo(cx - c, cy + c, cx - r, cy)
            quadraticTo(cx - c, cy - c, cx, cy - r)
            close()
        }
        drawPath(path = path, color = tint, style = Fill)
    }
}

@Composable
fun ProviderBrandIcon(
    modelId: String,
    size: Dp = 18.dp,
    locked: Boolean = false,
    modifier: Modifier = Modifier,
) {
    val agent = ProviderCatalog.agentById(modelId)
    val colors = ClintThemeTokens.colors
    Box(modifier = modifier.size(size), contentAlignment = Alignment.Center) {
        Image(
            painter = painterResource(id = agent.iconRes),
            contentDescription = agent.name,
            contentScale = ContentScale.Crop,
            modifier = Modifier
                .fillMaxSize()
                .clip(CircleShape)
                .border(0.5.dp, colors.border.copy(alpha = 0.6f), CircleShape),
        )
        if (locked) {
            Box(
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .size((size.value * 0.56f).coerceAtLeast(10f).dp)
                    .clip(CircleShape)
                    .background(colors.accentStrong)
                    .border(1.dp, colors.surface, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = Icons.Rounded.Lock,
                    contentDescription = "Perlu Plan",
                    tint = Color.White,
                    modifier = Modifier.size((size.value * 0.34f).coerceAtLeast(7f).dp),
                )
            }
        }
    }
}
