package id.biz.clintai.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.biz.clintai.app.core.theme.ClintMonoFont
import id.biz.clintai.app.core.theme.ClintThemeTokens
import kotlinx.coroutines.delay

private sealed class MdBlock {
    data class Paragraph(val text: String) : MdBlock()
    data class Heading(val level: Int, val text: String) : MdBlock()
    data class Bullet(val text: String) : MdBlock()
    data class CodeBlock(val language: String, val code: String) : MdBlock()
    data class Quote(val text: String) : MdBlock()
}

@Composable
fun MarkdownText(
    markdown: String,
    fontFamily: FontFamily,
    modifier: Modifier = Modifier,
) {
    val colors = ClintThemeTokens.colors
    val blocks = remember(markdown) { parseMarkdownBlocks(markdown) }

    SelectionContainer(modifier = modifier) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            blocks.forEach { block ->
                when (block) {
                    is MdBlock.Heading -> {
                        val size = when (block.level) {
                            1 -> 21.sp
                            2 -> 18.sp
                            else -> 16.sp
                        }
                        Text(
                            text = parseInline(block.text, colors.accent, colors.bubble),
                            fontFamily = fontFamily,
                            fontSize = size,
                            fontWeight = FontWeight.SemiBold,
                            lineHeight = (size.value * 1.32f).sp,
                            color = colors.text,
                        )
                    }
                    is MdBlock.Paragraph -> {
                        Text(
                            text = parseInline(block.text, colors.accent, colors.bubble),
                            fontFamily = fontFamily,
                            fontSize = 15.5.sp,
                            lineHeight = 24.sp,
                            color = colors.text,
                        )
                    }
                    is MdBlock.Bullet -> {
                        Row(modifier = Modifier.fillMaxWidth()) {
                            Text(
                                text = "•",
                                fontFamily = fontFamily,
                                fontSize = 15.5.sp,
                                color = colors.accent,
                                modifier = Modifier.padding(end = 8.dp, start = 4.dp),
                            )
                            Text(
                                text = parseInline(block.text, colors.accent, colors.bubble),
                                fontFamily = fontFamily,
                                fontSize = 15.5.sp,
                                lineHeight = 24.sp,
                                color = colors.text,
                                modifier = Modifier.weight(1f),
                            )
                        }
                    }
                    is MdBlock.Quote -> {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(topEnd = 8.dp, bottomEnd = 8.dp))
                                .background(colors.bubble.copy(alpha = 0.6f))
                                .padding(horizontal = 12.dp, vertical = 8.dp),
                        ) {
                            Text(
                                text = parseInline(block.text, colors.accent, colors.surface),
                                fontFamily = fontFamily,
                                fontSize = 14.5.sp,
                                fontStyle = FontStyle.Italic,
                                lineHeight = 22.sp,
                                color = colors.textMuted,
                            )
                        }
                    }
                    is MdBlock.CodeBlock -> {
                        CodeBlockCard(language = block.language, code = block.code)
                    }
                }
            }
        }
    }
}

@Composable
private fun CodeBlockCard(language: String, code: String) {
    val colors = ClintThemeTokens.colors
    val clipboard = LocalClipboardManager.current
    var copied by remember { mutableStateOf(false) }

    LaunchedEffect(copied) {
        if (copied) {
            delay(1800)
            copied = false
        }
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(if (colors.isDark) colors.sidebar else colors.bubble)
            .border(1.dp, colors.border, RoundedCornerShape(12.dp)),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(colors.border.copy(alpha = 0.35f))
                .padding(horizontal = 12.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = language.ifBlank { "code" }.lowercase(),
                fontFamily = ClintMonoFont,
                fontSize = 11.sp,
                color = colors.textMuted,
            )
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .clip(RoundedCornerShape(6.dp))
                    .clickable {
                        clipboard.setText(AnnotatedString(code))
                        copied = true
                    }
                    .padding(horizontal = 6.dp, vertical = 2.dp),
            ) {
                Icon(
                    imageVector = if (copied) Icons.Rounded.Check else Icons.Rounded.ContentCopy,
                    contentDescription = "Salin kode",
                    tint = if (copied) colors.success else colors.textMuted,
                    modifier = Modifier.size(13.dp),
                )
                Spacer(modifier = Modifier.width(4.dp))
                Text(
                    text = if (copied) "Tersalin" else "Salin",
                    fontSize = 11.sp,
                    color = if (copied) colors.success else colors.textMuted,
                )
            }
        }
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(12.dp),
        ) {
            Text(
                text = code,
                fontFamily = ClintMonoFont,
                fontSize = 12.5.sp,
                lineHeight = 19.sp,
                color = colors.text,
            )
        }
        Spacer(modifier = Modifier.height(2.dp))
    }
}

private fun parseMarkdownBlocks(raw: String): List<MdBlock> {
    val lines = raw.replace("\r\n", "\n").split('\n')
    val blocks = mutableListOf<MdBlock>()
    var i = 0
    while (i < lines.size) {
        val line = lines[i]
        val trimmed = line.trim()
        when {
            trimmed.startsWith("```") -> {
                val lang = trimmed.removePrefix("```").trim()
                val buf = StringBuilder()
                i++
                while (i < lines.size && !lines[i].trim().startsWith("```")) {
                    if (buf.isNotEmpty()) buf.append('\n')
                    buf.append(lines[i])
                    i++
                }
                blocks.add(MdBlock.CodeBlock(lang, buf.toString()))
                i++
            }
            trimmed.startsWith("### ") -> {
                blocks.add(MdBlock.Heading(3, trimmed.removePrefix("### ")))
                i++
            }
            trimmed.startsWith("## ") -> {
                blocks.add(MdBlock.Heading(2, trimmed.removePrefix("## ")))
                i++
            }
            trimmed.startsWith("# ") -> {
                blocks.add(MdBlock.Heading(1, trimmed.removePrefix("# ")))
                i++
            }
            trimmed.startsWith("- ") || trimmed.startsWith("* ") -> {
                blocks.add(MdBlock.Bullet(trimmed.drop(2)))
                i++
            }
            Regex("^\\d+\\.\\s+").containsMatchIn(trimmed) -> {
                blocks.add(MdBlock.Bullet(trimmed.replaceFirst(Regex("^\\d+\\.\\s+"), "")))
                i++
            }
            trimmed.startsWith("> ") -> {
                blocks.add(MdBlock.Quote(trimmed.removePrefix("> ")))
                i++
            }
            trimmed.isEmpty() -> {
                i++
            }
            else -> {
                val buf = StringBuilder(trimmed)
                i++
                while (i < lines.size) {
                    val next = lines[i].trim()
                    if (next.isEmpty() || next.startsWith("```") || next.startsWith("#") ||
                        next.startsWith("- ") || next.startsWith("* ") || next.startsWith("> ")
                    ) break
                    buf.append('\n').append(next)
                    i++
                }
                blocks.add(MdBlock.Paragraph(buf.toString()))
            }
        }
    }
    return blocks
}

private fun parseInline(
    text: String,
    accent: androidx.compose.ui.graphics.Color,
    codeBg: androidx.compose.ui.graphics.Color,
): AnnotatedString = buildAnnotatedString {
    var i = 0
    while (i < text.length) {
        when {
            text.startsWith("**", i) -> {
                val end = text.indexOf("**", i + 2)
                if (end > i + 2) {
                    val inner = text.substring(i + 2, end)
                    val start = length
                    append(inner)
                    addStyle(SpanStyle(fontWeight = FontWeight.SemiBold), start, length)
                    i = end + 2
                } else {
                    append(text[i])
                    i++
                }
            }
            text[i] == '`' -> {
                val end = text.indexOf('`', i + 1)
                if (end > i + 1) {
                    val inner = text.substring(i + 1, end)
                    val start = length
                    append(" $inner ")
                    addStyle(
                        SpanStyle(
                            fontFamily = ClintMonoFont,
                            fontSize = 13.sp,
                            background = codeBg,
                            color = accent,
                        ),
                        start,
                        length,
                    )
                    i = end + 1
                } else {
                    append(text[i])
                    i++
                }
            }
            text[i] == '*' && (i + 1 < text.length && text[i + 1] != ' ') -> {
                val end = text.indexOf('*', i + 1)
                if (end > i + 1) {
                    val inner = text.substring(i + 1, end)
                    val start = length
                    append(inner)
                    addStyle(SpanStyle(fontStyle = FontStyle.Italic), start, length)
                    i = end + 1
                } else {
                    append(text[i])
                    i++
                }
            }
            else -> {
                append(text[i])
                i++
            }
        }
    }
}
