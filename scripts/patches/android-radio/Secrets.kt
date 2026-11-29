package dev.exact.canvas

/** Roam Radio has no secret-store grant. Preserve the JNI contract and fail closed. */
object Secrets {
    @Suppress("UNUSED_PARAMETER")
    @JvmStatic fun crypt(op: Int, context: String, value: String): String =
        "err:credential storage is unavailable in this app"
}
