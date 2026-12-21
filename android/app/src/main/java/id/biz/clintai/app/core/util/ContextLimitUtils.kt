package id.biz.clintai.app.core.util

import id.biz.clintai.app.domain.model.ContextUsageState
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

object ContextLimitUtils {
    const val MAX_CONTEXT_TOKENS = 1_000_000
    const val PREMIUM_MAX_CONTEXT_TOKENS = 3_000_000
    const val CONTEXT_RESET_INTERVAL_MS = 12L * 60L * 60L * 1000L

    fun totalTokens(usage: ContextUsageState): Int =
        max(0, usage.inputTokens + usage.outputTokens + usage.reasoningTokens)

    fun estimateTokens(text: String): Int {
        val clean = text.trim()
        if (clean.isEmpty()) return 0
        return max(1, ceil(clean.length / 4.0).toInt())
    }

    fun getLimitResetTimestamp(usage: ContextUsageState, now: Long = System.currentTimeMillis()): Long {
        val locked = usage.lockedUntil
        if (locked != null && locked > now) return locked
        val base = if (usage.windowStart > 0L) usage.windowStart else now
        return base + CONTEXT_RESET_INTERVAL_MS
    }

    fun getRemainingResetMs(usage: ContextUsageState, now: Long = System.currentTimeMillis()): Long {
        val locked = usage.lockedUntil
        if (locked != null && locked > now) return max(0L, locked - now)
        val elapsed = max(0L, now - usage.windowStart)
        return max(0L, CONTEXT_RESET_INTERVAL_MS - elapsed)
    }

    fun isLimitReached(
        usage: ContextUsageState,
        now: Long = System.currentTimeMillis(),
        maxTokens: Int = MAX_CONTEXT_TOKENS,
    ): Boolean {
        val locked = usage.lockedUntil
        if (locked != null && now < locked) return true
        if (now - usage.windowStart >= CONTEXT_RESET_INTERVAL_MS) return false
        return totalTokens(usage) >= maxTokens
    }

    fun resetIfExpired(
        usage: ContextUsageState,
        now: Long = System.currentTimeMillis(),
    ): ContextUsageState {
        val locked = usage.lockedUntil
        if (locked != null && now < locked) return usage
        if (usage.windowStart <= 0L || now - usage.windowStart >= CONTEXT_RESET_INTERVAL_MS) {
            return ContextUsageState(windowStart = now)
        }
        if (locked != null && now >= locked) {
            return ContextUsageState(windowStart = now)
        }
        return usage
    }

    fun applyDelta(
        current: ContextUsageState,
        inputDelta: Int,
        outputDelta: Int,
        reasoningDelta: Int,
        now: Long = System.currentTimeMillis(),
        maxTokens: Int = MAX_CONTEXT_TOKENS,
    ): ContextUsageState {
        if (isLimitReached(current, now, maxTokens)) {
            val resetAt = getLimitResetTimestamp(current, now)
            return if (current.lockedUntil == resetAt) current else current.copy(lockedUntil = resetAt)
        }
        val base = resetIfExpired(current, now)
        val next = base.copy(
            inputTokens = base.inputTokens + max(0, inputDelta),
            outputTokens = base.outputTokens + max(0, outputDelta),
            reasoningTokens = base.reasoningTokens + max(0, reasoningDelta),
        )
        return if (totalTokens(next) >= maxTokens) {
            next.copy(lockedUntil = base.windowStart + CONTEXT_RESET_INTERVAL_MS)
        } else {
            next
        }
    }

    fun applyExternalLock(
        current: ContextUsageState,
        resetAt: Long,
        now: Long = System.currentTimeMillis(),
    ): ContextUsageState {
        val safeReset = if (resetAt > now) resetAt else now + 60_000L
        val existing = current.lockedUntil ?: 0L
        return current.copy(lockedUntil = max(existing, safeReset))
    }

    fun formatCompact(tokens: Int): String {
        val safe = max(0, tokens)
        return when {
            safe >= 1_000_000 -> {
                val m = safe / 1_000_000.0
                if (m % 1.0 == 0.0) "${m.toInt()}M" else String.format("%.1fM", m)
            }
            safe >= 1_000 -> {
                val k = safe / 1_000.0
                if (k >= 100 || k % 1.0 == 0.0) "${k.roundToInt()}K" else String.format("%.1fK", k)
            }
            else -> safe.toString()
        }
    }

    fun formatPercent(used: Int, maxTokens: Int = MAX_CONTEXT_TOKENS): String {
        val ratio = min(1.0, max(0.0, used.toDouble() / max(1, maxTokens).toDouble()))
        val pct = ratio * 100.0
        return when {
            pct == 0.0 -> "0%"
            pct < 1.0 -> String.format("%.2f%%", pct)
            else -> String.format("%.1f%%", pct)
        }
    }

    fun formatCountdown(ms: Long): String {
        val totalSeconds = ceil(max(0L, ms) / 1000.0).toLong()
        val hours = totalSeconds / 3600
        val minutes = (totalSeconds % 3600) / 60
        val seconds = totalSeconds % 60
        return when {
            hours > 0 -> "${hours}j ${minutes}m"
            minutes > 0 -> "${minutes}m ${seconds}d"
            else -> "${seconds}d"
        }
    }

    fun formatLimitWaitMessage(ms: Long): String {
        val totalMinutes = ceil(max(0L, ms) / 60_000.0).toLong()
        val hours = totalMinutes / 60
        val minutes = totalMinutes % 60
        return "Anda sudah mencapai batas limit tunggu ( $hours jam $minutes menit) tunggu sampai selesai untuk melanjutkan"
    }
}
