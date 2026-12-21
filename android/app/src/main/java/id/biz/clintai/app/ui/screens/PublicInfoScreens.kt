package id.biz.clintai.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowBack
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.biz.clintai.app.core.theme.ClintDisplayFont
import id.biz.clintai.app.core.theme.ClintThemeTokens
import id.biz.clintai.app.data.content.BlogRepository
import id.biz.clintai.app.domain.model.BlogPost

@Composable
fun BlogIndexScreen(
    onBack: () -> Unit,
    onOpenPost: (String) -> Unit,
) {
    val colors = ClintThemeTokens.colors
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.bg)
            .statusBarsPadding()
            .navigationBarsPadding(),
    ) {
        PublicHeader(title = "Blog Clint AI", onBack = onBack)
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 18.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            items(BlogRepository.posts, key = { it.slug }) { post ->
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(colors.surface)
                        .border(0.8.dp, colors.border, RoundedCornerShape(16.dp))
                        .clickable { onOpenPost(post.slug) }
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        text = "${post.category} · ${post.readTime}",
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = colors.accentStrong,
                    )
                    Text(
                        text = post.title,
                        fontFamily = ClintDisplayFont,
                        fontSize = 20.sp,
                        lineHeight = 25.sp,
                        color = colors.text,
                    )
                    Text(post.summary, fontSize = 13.sp, lineHeight = 19.sp, color = colors.textMuted)
                    Text("${post.author} · ${post.publishedAt}", fontSize = 11.5.sp, color = colors.textMuted)
                }
            }
            item { Spacer(modifier = Modifier.height(20.dp)) }
        }
    }
}

@Composable
fun BlogDetailScreen(
    post: BlogPost?,
    onBack: () -> Unit,
) {
    val colors = ClintThemeTokens.colors
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.bg)
            .statusBarsPadding()
            .navigationBarsPadding(),
    ) {
        PublicHeader(title = "Artikel", onBack = onBack)
        if (post == null) {
            Column(modifier = Modifier.padding(20.dp)) {
                Text("Artikel tidak ditemukan.", fontSize = 15.sp, color = colors.textMuted)
            }
            return@Column
        }
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text(
                text = "${post.category} · ${post.publishedAt} · ${post.readTime}",
                fontSize = 12.sp,
                color = colors.accentStrong,
                fontWeight = FontWeight.SemiBold,
            )
            Text(
                text = post.title,
                fontFamily = ClintDisplayFont,
                fontSize = 26.sp,
                lineHeight = 32.sp,
                color = colors.text,
            )
            Text(post.summary, fontSize = 14.5.sp, lineHeight = 22.sp, color = colors.textMuted)

            if (post.incidentTimeline.isNotEmpty()) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(colors.surface)
                        .border(0.8.dp, colors.border, RoundedCornerShape(14.dp))
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(post.aboutLabel, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = colors.text)
                    post.incidentTimeline.forEach { item ->
                        Column {
                            Text(item.step, fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold, color = colors.accentStrong)
                            Text(item.detail, fontSize = 12.5.sp, lineHeight = 18.sp, color = colors.textMuted)
                        }
                    }
                }
            }

            post.sections.forEach { sec ->
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(sec.heading, fontFamily = ClintDisplayFont, fontSize = 20.sp, color = colors.text)
                    sec.body.forEach { p ->
                        Text(p, fontSize = 14.5.sp, lineHeight = 22.sp, color = colors.text)
                    }
                    sec.bullets.forEach { b ->
                        Text("• $b", fontSize = 14.sp, lineHeight = 20.sp, color = colors.textMuted)
                    }
                }
            }
            Spacer(modifier = Modifier.height(24.dp))
        }
    }
}

@Composable
fun PrivacyPolicyScreen(onBack: () -> Unit) {
    LegalDocumentScreen(
        title = "Kebijakan Privasi",
        updated = "Diperbarui 19 Desember 2026",
        sections = listOf(
            "Data yang Kami Kumpulkan" to "Clint AI menyimpan data akun dasar (email, nama tampilan), riwayat percakapan, serta preferensi aplikasi untuk menyinkronkan pengalaman Anda lintas perangkat.",
            "Keamanan & Autentikasi" to "Seluruh komunikasi menggunakan HTTPS terenkripsi, token autentikasi diverifikasi di sisi server, dan kredensial sensitif tidak pernah disimpan di dalam aplikasi.",
            "Kontrol Pengguna" to "Anda dapat menghapus percakapan, fakta memori, atau memutus koneksi plugin OAuth kapan saja melalui menu Pengaturan.",
        ),
        onBack = onBack,
    )
}

@Composable
fun TermsOfServiceScreen(onBack: () -> Unit) {
    LegalDocumentScreen(
        title = "Ketentuan Layanan",
        updated = "Diperbarui 19 Desember 2026",
        sections = listOf(
            "Penggunaan Layanan" to "Dengan menggunakan Clint AI (clintai.biz.id), Anda setuju untuk memanfaatkan platform secara bertanggung jawab dan mematuhi hukum yang berlaku.",
            "Langganan & Kuota" to "Paket gratis menyediakan kuota konteks 1M token per jendela 12 jam. Clint AI Plan (50.000 IDR / Bulan) membuka Gemini, DeepSeek, GLM, serta kuota konteks 3M token.",
            "Hak Kepemilikan" to "Kode dan konten yang Anda buat melalui Clint AI tetap menjadi milik Anda sesuai ketentuan hukum yang berlaku.",
        ),
        onBack = onBack,
    )
}

@Composable
private fun LegalDocumentScreen(
    title: String,
    updated: String,
    sections: List<Pair<String, String>>,
    onBack: () -> Unit,
) {
    val colors = ClintThemeTokens.colors
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.bg)
            .statusBarsPadding()
            .navigationBarsPadding(),
    ) {
        PublicHeader(title = title, onBack = onBack)
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text(updated, fontSize = 12.sp, color = colors.textMuted)
            sections.forEach { (heading, body) ->
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(heading, fontFamily = ClintDisplayFont, fontSize = 20.sp, color = colors.text)
                    Text(body, fontSize = 14.5.sp, lineHeight = 22.sp, color = colors.text)
                }
            }
        }
    }
}

@Composable
private fun PublicHeader(title: String, onBack: () -> Unit) {
    val colors = ClintThemeTokens.colors
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 8.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        IconButton(onClick = onBack) {
            Icon(Icons.Rounded.ArrowBack, "Kembali", tint = colors.text)
        }
        Text(title, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, color = colors.text)
    }
}
