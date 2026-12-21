package id.biz.clintai.app.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CallEnd
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.MicOff
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material.icons.rounded.Subtitles
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.biz.clintai.app.core.theme.ClintDisplayFont
import id.biz.clintai.app.core.theme.ClintThemeTokens
import id.biz.clintai.app.domain.model.CallTranscriptEntry
import id.biz.clintai.app.domain.model.CallVoiceOption
import id.biz.clintai.app.ui.components.SiriOrb

/**
 * Voice-only Live Call overlay — intentionally has NO text input area.
 */
@Composable
fun LiveCallScreen(
    status: String,
    isListening: Boolean,
    isSpeaking: Boolean,
    isProcessing: Boolean,
    isMuted: Boolean,
    amplitude: Float,
    voices: List<CallVoiceOption>,
    selectedVoiceId: String,
    selectedMood: String,
    transcripts: List<CallTranscriptEntry>,
    onSelectVoice: (String) -> Unit,
    onSelectMood: (String) -> Unit,
    onToggleMic: () -> Unit,
    onToggleMute: () -> Unit,
    onInterrupt: () -> Unit,
    onEndCall: () -> Unit,
) {
    val colors = ClintThemeTokens.colors
    var showTranscript by remember { mutableStateOf(false) }
    val moods = listOf("auto" to "Auto", "friendly" to "Ramah", "calm" to "Tenang", "concise" to "Ringkas")

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.bg)
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(horizontal = 20.dp, vertical = 14.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        // Top bar
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = "Panggilan Langsung",
                fontFamily = ClintDisplayFont,
                fontSize = 20.sp,
                color = colors.text,
            )
            Row {
                IconButton(onClick = { showTranscript = !showTranscript }) {
                    Icon(
                        imageVector = Icons.Rounded.Subtitles,
                        contentDescription = "Transkrip",
                        tint = if (showTranscript) colors.accent else colors.textMuted,
                    )
                }
                IconButton(onClick = onEndCall) {
                    Icon(Icons.Rounded.Close, "Tutup", tint = colors.textMuted)
                }
            }
        }

        // Voice selector chips
        if (voices.isNotEmpty()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(vertical = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                voices.forEach { v ->
                    val active = v.id == selectedVoiceId
                    Text(
                        text = v.name,
                        fontSize = 12.5.sp,
                        fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                        color = if (active) Color.White else colors.text,
                        modifier = Modifier
                            .clip(RoundedCornerShape(10.dp))
                            .background(if (active) colors.accent else colors.bubble)
                            .clickable { onSelectVoice(v.id) }
                            .padding(horizontal = 12.dp, vertical = 6.dp),
                    )
                }
            }
        }

        // Mood selector chips
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(bottom = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            moods.forEach { (id, label) ->
                val active = selectedMood == id
                Text(
                    text = label,
                    fontSize = 11.5.sp,
                    color = if (active) colors.accentStrong else colors.textMuted,
                    fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal,
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(if (active) colors.accent.copy(alpha = 0.14f) else Color.Transparent)
                        .border(0.8.dp, if (active) colors.accent else colors.border, RoundedCornerShape(8.dp))
                        .clickable { onSelectMood(id) }
                        .padding(horizontal = 10.dp, vertical = 4.dp),
                )
            }
        }

        Spacer(modifier = Modifier.weight(1f))

        SiriOrb(
            size = 210.dp,
            amplitude = amplitude,
            isSpeaking = isSpeaking,
            isListening = isListening,
            modifier = Modifier.clickable { onToggleMic() },
        )

        Spacer(modifier = Modifier.height(22.dp))
        Text(
            text = when {
                isMuted -> "Mikrofon dibisukan"
                isListening -> "Mendengarkan..."
                isProcessing -> "Memproses suara..."
                isSpeaking -> "Clint AI berbicara..."
                else -> status
            },
            fontSize = 16.sp,
            fontWeight = FontWeight.Medium,
            color = colors.text,
        )

        Spacer(modifier = Modifier.weight(1f))

        AnimatedVisibility(visible = showTranscript && transcripts.isNotEmpty()) {
            LazyColumn(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(140.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(colors.surface)
                    .border(0.8.dp, colors.border, RoundedCornerShape(16.dp))
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                items(transcripts, key = { it.id }) { t ->
                    Column {
                        Text(
                            text = if (t.role == "user") "Anda" else "Clint AI",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = if (t.role == "user") colors.accentStrong else colors.textMuted,
                        )
                        Text(t.text, fontSize = 13.sp, color = colors.text)
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(18.dp))

        // Controls row
        Row(
            horizontalArrangement = Arrangement.spacedBy(20.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier
                    .size(54.dp)
                    .clip(CircleShape)
                    .background(if (isMuted) colors.warningBg else colors.bubble)
                    .clickable { onToggleMute() },
            ) {
                Icon(
                    imageVector = if (isMuted) Icons.Rounded.MicOff else Icons.Rounded.Mic,
                    contentDescription = "Bisukan",
                    tint = if (isMuted) colors.warning else colors.text,
                )
            }

            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier
                    .size(72.dp)
                    .clip(CircleShape)
                    .background(if (isListening) colors.accentStrong else colors.accent)
                    .clickable(enabled = !isMuted && !isProcessing) {
                        if (isSpeaking) onInterrupt() else onToggleMic()
                    },
            ) {
                Icon(
                    imageVector = if (isListening || isSpeaking) Icons.Rounded.Stop else Icons.Rounded.Mic,
                    contentDescription = "Bicara",
                    tint = Color.White,
                    modifier = Modifier.size(30.dp),
                )
            }

            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier
                    .size(54.dp)
                    .clip(CircleShape)
                    .background(colors.danger)
                    .clickable { onEndCall() },
            ) {
                Icon(Icons.Rounded.CallEnd, "Akhiri panggilan", tint = Color.White)
            }
        }
        Spacer(modifier = Modifier.height(12.dp))
    }
}
