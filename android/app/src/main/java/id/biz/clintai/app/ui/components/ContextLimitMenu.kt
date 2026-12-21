package id.biz.clintai.app.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupProperties
import id.biz.clintai.app.core.theme.ClintMonoFont
import id.biz.clintai.app.core.theme.ClintThemeTokens
import id.biz.clintai.app.core.util.ContextLimitUtils
import id.biz.clintai.app.domain.model.ContextUsageState

/**
 * Circular context ring button next to the Web App / Mobile App toggle.
 * Displays real-time token breakdown; reset countdown is hidden unless limit is reached.
 */
@Composable
fun ContextLimitMenu(
    usage: ContextUsageState,
    maxTokens: Int,
    liveDraftTokens: Int,
    liveInputTokens: Int,
    liveOutputTokens: Int,
    liveReasoningTokens: Int,
    remainingResetMs: Long,
    modifier: Modifier = Modifier,
) {
    val colors = ClintThemeTokens.colors
    var expanded by remember { mutableStateOf(false) }

    val displayInput = usage.inputTokens + liveInputTokens + liveDraftTokens
    val displayOutput = usage.outputTokens + liveOutputTokens
    val displayReasoning = usage.reasoningTokens + liveReasoningTokens
    val displayTotal = displayInput + displayOutput + displayReasoning
    val progress = (displayTotal.toFloat() / maxTokens.coerceAtLeast(1).toFloat()).coerceIn(0f, 1f)
    val isLimited = ContextLimitUtils.isLimitReached(usage, maxTokens = maxTokens)
    val ringColor = when {
        isLimited || progress >= 0.92f -> colors.danger
        progress >= 0.72f -> colors.warning
        else -> colors.accent
    }

    Box(modifier = modifier) {
        Box(
            contentAlignment = Alignment.Center,
            modifier = Modifier
                .size(28.dp)
                .clip(CircleShape)
                .clickable { expanded = !expanded },
        ) {
            Canvas(modifier = Modifier.size(20.dp)) {
                val stroke = Stroke(width = 2.6.dp.toPx(), cap = StrokeCap.Round)
                drawArc(
                    color = colors.border,
                    startAngle = 0f,
                    sweepAngle = 360f,
                    useCenter = false,
                    style = stroke,
                )
                if (progress > 0f) {
                    drawArc(
                        color = ringColor,
                        startAngle = -90f,
                        sweepAngle = progress * 360f,
                        useCenter = false,
                        style = stroke,
                    )
                }
            }
        }

        if (expanded) {
            Popup(
                alignment = Alignment.BottomEnd,
                onDismissRequest = { expanded = false },
                properties = PopupProperties(focusable = true),
            ) {
                Column(
                    modifier = Modifier
                        .width(236.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(colors.surface)
                        .border(1.dp, colors.border, RoundedCornerShape(14.dp))
                        .padding(14.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = "Batas Konteks",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = colors.text,
                        )
                        Text(
                            text = ContextLimitUtils.formatPercent(displayTotal, maxTokens),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            fontFamily = ClintMonoFont,
                            color = ringColor,
                        )
                    }
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = "${ContextLimitUtils.formatCompact(displayTotal)} / ${ContextLimitUtils.formatCompact(maxTokens)} token",
                        fontSize = 11.5.sp,
                        fontFamily = ClintMonoFont,
                        color = colors.textMuted,
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(6.dp)
                            .clip(RoundedCornerShape(3.dp))
                            .background(colors.bubble),
                    ) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth(progress)
                                .height(6.dp)
                                .clip(RoundedCornerShape(3.dp))
                                .background(ringColor),
                        )
                    }
                    Spacer(modifier = Modifier.height(10.dp))
                    HorizontalDivider(color = colors.border)
                    Spacer(modifier = Modifier.height(8.dp))
                    TokenMetricRow("Input", ContextLimitUtils.formatCompact(displayInput))
                    TokenMetricRow("Output", ContextLimitUtils.formatCompact(displayOutput))
                    TokenMetricRow("Reasoning", ContextLimitUtils.formatCompact(displayReasoning))

                    if (isLimited && remainingResetMs > 0L) {
                        Spacer(modifier = Modifier.height(8.dp))
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(8.dp))
                                .background(colors.dangerBg)
                                .padding(horizontal = 10.dp, vertical = 6.dp),
                        ) {
                            Text(
                                text = "Reset otomatis dalam ${ContextLimitUtils.formatCountdown(remainingResetMs)}",
                                fontSize = 11.sp,
                                color = colors.danger,
                                fontWeight = FontWeight.Medium,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun TokenMetricRow(label: String, value: String) {
    val colors = ClintThemeTokens.colors
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 2.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(text = label, fontSize = 12.sp, color = colors.textMuted)
        Text(
            text = value,
            fontSize = 12.sp,
            fontFamily = ClintMonoFont,
            fontWeight = FontWeight.Medium,
            color = colors.text,
        )
    }
}
