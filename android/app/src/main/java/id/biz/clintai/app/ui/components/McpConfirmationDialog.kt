package id.biz.clintai.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.biz.clintai.app.core.theme.ClintMonoFont
import id.biz.clintai.app.core.theme.ClintThemeTokens
import id.biz.clintai.app.domain.model.McpConfirmationRequest

@Composable
fun McpConfirmationDialog(
    request: McpConfirmationRequest,
    onConfirm: () -> Unit,
    onCancel: () -> Unit,
) {
    val colors = ClintThemeTokens.colors
    AlertDialog(
        onDismissRequest = onCancel,
        containerColor = colors.surface,
        title = {
            Text(
                text = request.title.ifBlank { "Konfirmasi Aksi ${request.pluginName}" },
                fontWeight = FontWeight.SemiBold,
                fontSize = 16.sp,
                color = colors.text,
            )
        },
        text = {
            Column {
                Text(
                    text = request.description.ifBlank { "Izinkan Clint AI menjalankan ${request.toolName} pada ${request.pluginName}?" },
                    fontSize = 13.5.sp,
                    color = colors.textMuted,
                )
                Spacer(modifier = Modifier.height(10.dp))
                Text(
                    text = request.argsJson.take(400),
                    fontFamily = ClintMonoFont,
                    fontSize = 11.5.sp,
                    color = colors.text,
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(8.dp))
                        .background(colors.bubble)
                        .padding(8.dp),
                )
            }
        },
        confirmButton = {
            Button(
                onClick = onConfirm,
                colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = Color.White),
            ) {
                Text("Izinkan")
            }
        },
        dismissButton = {
            TextButton(onClick = onCancel) {
                Text("Batal", color = colors.textMuted)
            }
        },
    )
}
