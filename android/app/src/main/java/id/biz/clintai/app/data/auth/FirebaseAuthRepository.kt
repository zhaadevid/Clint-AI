package id.biz.clintai.app.data.auth

import android.content.Context
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.auth.UserProfileChangeRequest
import id.biz.clintai.app.domain.model.AuthUserSummary
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.tasks.await

/**
 * Handles Firebase Authentication (email/password, Google Credential Manager, password reset)
 * and gracefully reports when google-services.json has not yet been placed in app/.
 */
class FirebaseAuthRepository(private val context: Context) {

    val isConfigured: Boolean
        get() = runCatching { FirebaseApp.getApps(context).isNotEmpty() }.getOrDefault(false)

    private fun authOrNull(): FirebaseAuth? =
        if (isConfigured) runCatching { FirebaseAuth.getInstance() }.getOrNull() else null

    val currentUser: AuthUserSummary?
        get() = authOrNull()?.currentUser?.let {
            AuthUserSummary(
                uid = it.uid,
                email = it.email,
                displayName = it.displayName,
                photoUrl = it.photoUrl?.toString(),
            )
        }

    fun observeAuthState(): Flow<AuthUserSummary?> {
        val auth = authOrNull() ?: return flowOf(null)
        return callbackFlow {
            val listener = FirebaseAuth.AuthStateListener { firebaseAuth ->
                val user = firebaseAuth.currentUser
                trySend(
                    user?.let {
                        AuthUserSummary(
                            uid = it.uid,
                            email = it.email,
                            displayName = it.displayName,
                            photoUrl = it.photoUrl?.toString(),
                        )
                    }
                )
            }
            auth.addAuthStateListener(listener)
            awaitClose { auth.removeAuthStateListener(listener) }
        }
    }

    suspend fun getIdToken(forceRefresh: Boolean = false): String? {
        val user = authOrNull()?.currentUser ?: return null
        return runCatching { user.getIdToken(forceRefresh).await().token }.getOrNull()
    }

    suspend fun signInWithEmail(email: String, password: String): Result<AuthUserSummary> {
        val auth = authOrNull() ?: return Result.failure(
            IllegalStateException("Tambahkan file google-services.json di folder app/ untuk mengaktifkan login Firebase.")
        )
        return runCatching {
            val res = auth.signInWithEmailAndPassword(email.trim(), password).await()
            val u = res.user ?: throw IllegalStateException("Gagal memuat data akun.")
            AuthUserSummary(u.uid, u.email, u.displayName, u.photoUrl?.toString())
        }.recoverCatching { throw IllegalStateException(translateAuthError(it.message)) }
    }

    suspend fun signUpWithEmail(name: String, email: String, password: String): Result<AuthUserSummary> {
        val auth = authOrNull() ?: return Result.failure(
            IllegalStateException("Tambahkan file google-services.json di folder app/ untuk mengaktifkan pendaftaran Firebase.")
        )
        return runCatching {
            val res = auth.createUserWithEmailAndPassword(email.trim(), password).await()
            val u = res.user ?: throw IllegalStateException("Gagal membuat akun.")
            if (name.isNotBlank()) {
                val req = UserProfileChangeRequest.Builder().setDisplayName(name.trim()).build()
                u.updateProfile(req).await()
            }
            AuthUserSummary(u.uid, u.email, name.trim().ifEmpty { u.displayName }, u.photoUrl?.toString())
        }.recoverCatching { throw IllegalStateException(translateAuthError(it.message)) }
    }

    suspend fun sendPasswordReset(email: String): Result<Unit> {
        val auth = authOrNull() ?: return Result.failure(
            IllegalStateException("Tambahkan file google-services.json di folder app/ untuk reset password.")
        )
        return runCatching {
            auth.sendPasswordResetEmail(email.trim()).await()
            Unit
        }.recoverCatching { throw IllegalStateException(translateAuthError(it.message)) }
    }

    suspend fun signInWithGoogle(activityContext: Context, webClientId: String): Result<AuthUserSummary> {
        val auth = authOrNull() ?: return Result.failure(
            IllegalStateException("Tambahkan file google-services.json di folder app/ untuk masuk dengan Google.")
        )
        if (webClientId.isBlank()) {
            return Result.failure(
                IllegalStateException("Web Client ID Google belum tersedia di default_web_client_id.")
            )
        }
        return runCatching {
            val credentialManager = CredentialManager.create(activityContext)
            val googleIdOption = GetGoogleIdOption.Builder()
                .setFilterByAuthorizedAccounts(false)
                .setServerClientId(webClientId)
                .setAutoSelectEnabled(false)
                .build()
            val request = GetCredentialRequest.Builder()
                .addCredentialOption(googleIdOption)
                .build()
            val result = credentialManager.getCredential(activityContext, request)
            val credential = result.credential
            if (credential is CustomCredential && credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                val googleCred = GoogleIdTokenCredential.createFrom(credential.data)
                val firebaseCred = GoogleAuthProvider.getCredential(googleCred.idToken, null)
                val authRes = auth.signInWithCredential(firebaseCred).await()
                val u = authRes.user ?: throw IllegalStateException("Gagal masuk dengan Google.")
                AuthUserSummary(u.uid, u.email, u.displayName, u.photoUrl?.toString())
            } else {
                throw IllegalStateException("Kredensial Google tidak valid.")
            }
        }.recoverCatching { throw IllegalStateException(translateAuthError(it.message)) }
    }

    fun signOut() {
        authOrNull()?.signOut()
    }

    private fun translateAuthError(raw: String?): String {
        val msg = raw.orEmpty()
        return when {
            msg.contains("INVALID_LOGIN_CREDENTIALS", true) || msg.contains("wrong password", true) || msg.contains("invalid-credential", true) ->
                "Email atau kata sandi tidak sesuai."
            msg.contains("EMAIL_EXISTS", true) || msg.contains("already in use", true) ->
                "Email ini sudah terdaftar. Silakan masuk."
            msg.contains("WEAK_PASSWORD", true) || msg.contains("at least 6", true) ->
                "Kata sandi minimal 6 karakter."
            msg.contains("INVALID_EMAIL", true) || msg.contains("badly formatted", true) ->
                "Format email tidak valid."
            msg.contains("network", true) ->
                "Tidak dapat terhubung ke server autentikasi. Periksa koneksi internet."
            msg.contains("cancelled", true) || msg.contains("canceled", true) ->
                "Login dibatalkan."
            else -> msg.ifBlank { "Terjadi kesalahan autentikasi." }
        }
    }
}
