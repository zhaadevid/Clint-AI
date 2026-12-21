package id.biz.clintai.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.biz.clintai.app.core.theme.ClintThemeTokens
import id.biz.clintai.app.core.util.ProviderCatalog

/**
 * Side-by-side provider switcher: Qwen, Gemini, Meta, DeepSeek, GLM.
 * Shows ONLY provider name, brand logo, and subtle lock overlay when Plan is required.
 */
@Composable
fun HorizontalModelSwitcher(
    selectedModel: String,
    isPremium: Boolean,
    onSelect: (String) -> Unit,
    onLockedClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = ClintThemeTokens.colors
    val normalizedSelected = ProviderCatalog.normalizeModelId(selectedModel)

    Row(
        modifier = modifier.horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        ProviderCatalog.agents.forEach { agent ->
            val isSelected = normalizedSelected == agent.id
            val isLocked = agent.planRequired && !isPremium
            val shape = RoundedCornerShape(10.dp)
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                modifier = Modifier
                    .clip(shape)
                    .background(
                        if (isSelected) colors.accent.copy(alpha = if (colors.isDark) 0.22f else 0.14f)
                        else colors.bubble.copy(alpha = 0.65f)
                    )
                    .border(
                        width = if (isSelected) 1.dp else 0.8.dp,
                        color = if (isSelected) colors.accent else colors.border,
                        shape = shape,
                    )
                    .alpha(if (isLocked) 0.78f else 1f)
                    .clickable {
                        if (isLocked) onLockedClick() else onSelect(agent.id)
                    }
                    .padding(horizontal = 9.dp, vertical = 5.dp),
            ) {
                ProviderBrandIcon(
                    modelId = agent.id,
                    size = 16.dp,
                    locked = isLocked,
                )
                Text(
                    text = agent.name,
                    fontSize = 12.sp,
                    fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Medium,
                    color = if (isSelected) colors.accentStrong else colors.text,
                    maxLines = 1,
                )
            }
        }
    }
}
