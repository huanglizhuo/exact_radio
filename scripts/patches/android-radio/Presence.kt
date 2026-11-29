package dev.exact.canvas

import android.content.Context
import org.json.JSONObject

/** No presence-protected credentials or authenticator are offered by Roam Radio. */
object Presence {
    internal var application: Context? = null

    @Suppress("UNUSED_PARAMETER")
    @JvmStatic fun keystore(op: Int, request: String, value: String): String =
        if (op == 5) "ok:0" else "err:presence-protected storage is unavailable in this app"

    fun check(body: String) {
        val call = JSONObject(body).getLong("call")
        Exact.presence(JSONObject().put("call", call).put("status", "failed")
            .put("code", "NotSupportedError").put("message", "user presence is unavailable in this app").toString())
    }
}
