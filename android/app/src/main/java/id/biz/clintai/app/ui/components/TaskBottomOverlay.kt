package id.biz.clintai.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.biz.clintai.app.core.theme.ClintThemeTokens
import id.biz.clintai.app.domain.model.ClarificationRequest

@Composable
fun TaskBottomOverlay(
    request: ClarificationRequest,
    onSubmit: (Map<String, String>) -> Unit,
    onSkip: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = ClintThemeTokens.colors
    val answers = remember(request.id) { mutableStateMapOf<String, String>() }

    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .background(colors.surface)
            .border(1.dp, colors.accent.copy(alpha = 0.5f), RoundedCornerShape(18.dp))
            .padding(14.dp)
            .verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(
            text = request.title.ifBlank { "Klarifikasi Kebutuhan" },
            fontSize = 14.sp,
            fontWeight = FontWeight.SemiBold,
            color = colors.text,
        )
        if (!request.context.isNullOrBlank()) {
            Text(text = request.context, fontSize = 12.5.sp, color = colors.textMuted)
        }

        request.questions.forEach { q ->
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    text = q.question,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Medium,
                    color = colors.text,
                )
                q.options.forEach { opt ->
                    val selected = answers[q.id] == opt
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(if (selected) colors.accent.copy(alpha = 0.16f) else colors.bubble)
                            .border(
                                1.dp,
                                if (selected) colors.accent else colors.border,
                                RoundedCornerShape(10.dp),
                            )
                            .clickable { answers[q.id] = opt }
                            .padding(horizontal = 10.dp, vertical = 8.dp),
                    ) {
                        Text(
                            text = opt,
                            fontSize = 12.5.sp,
                            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                            color = colors.text,
                        )
                    }
                }
                if (q.allowCustom) {
                    OutlinedTextField(
                        value = answers[q.id].orEmpty(),
                        onValueChange = { answers[q.id] = it },
                        placeholder = { Text("Jawaban lainnya...", fontSize = 12.sp) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(4.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Button(
                onClick = onSkip,
                colors = ButtonDefaults.buttonColors(
                    containerColor = colors.bubble,
                    contentColor = colors.text,
                ),
                modifier = Modifier.weight(1f),
            ) {
                Text("Lewati", fontSize = 13.sp)
            }
            Button(
                onClick = { onSubmit(answers.toMap()) },
                colors = ButtonDefaults.buttonColors(
                    containerColor = colors.accent,
                    contentColor = Color.White,
                ),
                modifier = Modifier.weight(1f),
            ) {
                Text("Lanjutkan", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}
