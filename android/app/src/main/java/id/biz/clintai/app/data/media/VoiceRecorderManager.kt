package id.biz.clintai.app.data.media

import android.content.Context
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.os.Build
import android.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

/**
 * Records voice prompts as AAC/M4A, polls microphone amplitude for live waveform bars,
 * encodes recorded audio to Base64 for /api/transcribe and /api/call/turn, and plays TTS audio.
 */
class VoiceRecorderManager(private val context: Context) {
    private var recorder: MediaRecorder? = null
    private var outputFile: File? = null
    private var mediaPlayer: MediaPlayer? = null
    private var recording = false

    val isRecording: Boolean
        get() = recording

    fun startRecording(): Result<Unit> = runCatching {
        stopRecordingCleanup()
        val file = File(context.cacheDir, "clint_voice_${System.currentTimeMillis()}.m4a")
        outputFile = file
        val rec = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            MediaRecorder(context)
        } else {
            @Suppress("DEPRECATION")
            MediaRecorder()
        }
        rec.apply {
            setAudioSource(MediaRecorder.AudioSource.MIC)
            setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            setAudioEncodingBitRate(96_000)
            setAudioSamplingRate(16_000)
            setOutputFile(file.absolutePath)
            prepare()
            start()
        }
        recorder = rec
        recording = true
    }

    fun pollAmplitudeNormalized(): Float {
        val amp = runCatching { recorder?.maxAmplitude ?: 0 }.getOrDefault(0)
        return (amp / 16_000f).coerceIn(0.06f, 1f)
    }

    suspend fun stopAndEncodeBase64(): Result<Pair<String, String>> = withContext(Dispatchers.IO) {
        runCatching {
            val file = outputFile
            runCatching { recorder?.stop() }
            stopRecordingCleanup()
            if (file == null || !file.exists() || file.length() < 128L) {
                throw IllegalStateException("Rekaman audio terlalu pendek.")
            }
            val bytes = file.readBytes()
            file.delete()
            outputFile = null
            Base64.encodeToString(bytes, Base64.NO_WRAP) to "audio/mp4"
        }
    }

    fun cancelRecording() {
        runCatching { recorder?.stop() }
        stopRecordingCleanup()
        outputFile?.delete()
        outputFile = null
    }

    private fun stopRecordingCleanup() {
        runCatching { recorder?.release() }
        recorder = null
        recording = false
    }

    fun playAudioBytes(bytes: ByteArray, mimeType: String = "audio/mpeg", onComplete: () -> Unit = {}) {
        stopPlayback()
        runCatching {
            val ext = when {
                mimeType.contains("wav") -> "wav"
                mimeType.contains("ogg") -> "ogg"
                mimeType.contains("mp4") || mimeType.contains("m4a") -> "m4a"
                else -> "mp3"
            }
            val tmp = File(context.cacheDir, "clint_tts_${System.currentTimeMillis()}.$ext")
            tmp.writeBytes(bytes)
            val player = MediaPlayer().apply {
                setDataSource(tmp.absolutePath)
                setOnCompletionListener {
                    tmp.delete()
                    stopPlayback()
                    onComplete()
                }
                setOnErrorListener { _, _, _ ->
                    tmp.delete()
                    stopPlayback()
                    onComplete()
                    true
                }
                prepare()
                start()
            }
            mediaPlayer = player
        }.onFailure {
            onComplete()
        }
    }

    fun stopPlayback() {
        runCatching {
            mediaPlayer?.stop()
            mediaPlayer?.release()
        }
        mediaPlayer = null
    }

    fun release() {
        cancelRecording()
        stopPlayback()
    }
}
