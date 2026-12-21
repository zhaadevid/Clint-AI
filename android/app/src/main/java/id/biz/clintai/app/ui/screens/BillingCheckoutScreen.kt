package id.biz.clintai.app.ui.screens

import android.graphics.BitmapFactory
import android.util.Base64
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowBack
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import id.biz.clintai.app.core.theme.ClintDisplayFont
import id.biz.clintai.app.core.theme.ClintMonoFont
import id.biz.clintai.app.core.theme.ClintThemeTokens
import id.biz.clintai.app.domain.model.BillingOrder
import java.text.NumberFormat
import java.util.Locale

@Composable
fun BillingCheckoutScreen(
    order: BillingOrder?,
    isPremium: Boolean,
    loading: Boolean,
    cooldownSec: Int,
    error: String?,
    message: String?,
    onBack: () -> Unit,
    onCheckStatus: () -> Unit,
    onDone: () -> Unit,
) {
    val colors = ClintThemeTokens.colors
    val rupiah = remember { NumberFormat.getNumberInstance(Locale("id", "ID")) }

    val decodedQrBitmap = remember(order?.qrisImage) {
        val raw = order?.qrisImage ?: return@remember null
        if (raw.startsWith("http")) return@remember null
        val clean = raw.substringAfter(",", raw)
        runCatching {
            val bytes = Base64.decode(clean, Base64.DEFAULT)
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        }.getOrNull()
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.bg)
            .statusBarsPadding()
            .navigationBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 12.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = onBack) {
                Icon(Icons.Rounded.ArrowBack, "Kembali", tint = colors.text)
            }
            Text(
                text = "Pembayaran QRIS",
                fontSize = 17.sp,
                fontWeight = FontWeight.SemiBold,
                color = colors.text,
            )
        }

        Spacer(modifier = Modifier.height(18.dp))

        if (isPremium || order?.status == "paid" || order?.status == "success") {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .widthIn(max = 420.dp)
                    .clip(RoundedCornerShape(22.dp))
                    .background(colors.surface)
                    .border(1.dp, colors.success.copy(alpha = 0.5f), RoundedCornerShape(22.dp))
                    .padding(26.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Icon(Icons.Rounded.CheckCircle, null, tint = colors.success, modifier = Modifier.size(54.dp))
                Text(
                    text = "Pembayaran Berhasil",
                    fontFamily = ClintDisplayFont,
                    fontSize = 26.sp,
                    color = colors.text,
                )
                Text(
                    text = "Clint AI Plan aktif. Gemini, DeepSeek, GLM, dan Context 3M kini siap digunakan.",
                    fontSize = 13.5.sp,
                    color = colors.textMuted,
                    textAlign = TextAlign.Center,
                )
                Button(
                    onClick = onDone,
                    colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = Color.White),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text("Kembali ke Workspace", fontWeight = FontWeight.SemiBold)
                }
            }
        } else {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .widthIn(max = 440.dp)
                    .clip(RoundedCornerShape(22.dp))
                    .background(colors.surface)
                    .border(1.dp, colors.border, RoundedCornerShape(22.dp))
                    .padding(20.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text(
                    text = "Pindai QRIS untuk membayar",
                    fontSize = 16.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = colors.text,
                )

                // QR code surface
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                        .size(230.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(Color.White)
                        .border(1.dp, colors.border, RoundedCornerShape(16.dp))
                        .padding(12.dp),
                ) {
                    when {
                        decodedQrBitmap != null -> {
                            Image(
                                bitmap = decodedQrBitmap.asImageBitmap(),
                                contentDescription = "Kode QRIS",
                                contentScale = ContentScale.Fit,
                                modifier = Modifier.fillMaxSize(),
                            )
                        }
                        !order?.qrUrl.isNullOrBlank() -> {
                            AsyncImage(
                                model = order?.qrUrl,
                                contentDescription = "Kode QRIS",
                                contentScale = ContentScale.Fit,
                                modifier = Modifier.fillMaxSize(),
                            )
                        }
                        order?.qrisImage?.startsWith("http") == true -> {
                            AsyncImage(
                                model = order.qrisImage,
                                contentDescription = "Kode QRIS",
                                contentScale = ContentScale.Fit,
                                modifier = Modifier.fillMaxSize(),
                            )
                        }
                        loading -> CircularProgressIndicator(color = colors.accent)
                        else -> {
                            Icon(
                                imageVector = Icons.Rounded.QrCode2,
                                contentDescription = "QRIS",
                                tint = Color(0xFF1F1E1C),
                                modifier = Modifier.size(120.dp),
                            )
                        }
                    }
                }

                HorizontalDivider(color = colors.border)

                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("ID Pesanan", fontSize = 12.5.sp, color = colors.textMuted)
                    Text(order?.orderId.orEmpty().ifBlank { "-" }, fontFamily = ClintMonoFont, fontSize = 12.sp, color = colors.text)
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Total", fontSize = 13.5.sp, fontWeight = FontWeight.Medium, color = colors.text)
                    Text(
                        "Rp ${rupiah.format(order?.totalAmount ?: 50_000L)}",
                        fontFamily = ClintMonoFont,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = colors.accentStrong,
                    )
                }

                if (!message.isNullOrBlank()) {
                    Text(message, fontSize = 12.5.sp, color = colors.success, textAlign = TextAlign.Center)
                }
                if (!error.isNullOrBlank()) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(colors.dangerBg)
                            .padding(10.dp),
                    ) {
                        Text(error, fontSize = 12.5.sp, color = colors.danger, textAlign = TextAlign.Center)
                    }
                }

                Button(
                    onClick = onCheckStatus,
                    enabled = !loading && cooldownSec == 0 && !order?.orderId.isNullOrBlank(),
                    colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = Color.White),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp),
                ) {
                    Text(
                        text = if (cooldownSec > 0) "Cek Status (${cooldownSec}d)" else "Cek Status Pembayaran",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.SemiBold,
                    )
                }

                Text(
                    text = "Status diperbarui otomatis melalui webhook setelah transaksi berhasil.",
                    fontSize = 11.5.sp,
                    color = colors.textMuted,
                    textAlign = TextAlign.Center,
                )
            }
        }
    }
}
