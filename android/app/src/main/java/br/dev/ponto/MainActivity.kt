package br.dev.ponto

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.graphics.Color
import android.os.Bundle
import android.view.View
import android.webkit.CookieManager
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import org.json.JSONTokener
import java.text.DateFormat
import java.util.Date
import kotlin.concurrent.thread

/**
 * Tela única: botão que bate ponto pela API do Senior.
 * O WebView só aparece para o login SSO (Insi → Microsoft); dele sai o bearer token.
 */
class MainActivity : Activity() {
    private val prefs by lazy { getSharedPreferences("ponto", MODE_PRIVATE) }
    private lateinit var main: LinearLayout
    private lateinit var status: TextView
    private lateinit var punchBtn: Button
    private lateinit var log: TextView
    private lateinit var web: WebView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val pad = (24 * resources.displayMetrics.density).toInt()

        status = TextView(this).apply { textSize = 16f }
        punchBtn = Button(this).apply {
            text = "BATER PONTO"
            textSize = 26f
            setBackgroundColor(Color.parseColor("#1B7F3B"))
            setTextColor(Color.WHITE)
            minHeight = pad * 6
            setOnClickListener { confirmPunch() }
        }
        val loginBtn = Button(this).apply {
            text = "Entrar / renovar login"
            setOnClickListener { showLogin() }
        }
        log = TextView(this).apply { textSize = 12f; setTextIsSelectable(true) }

        main = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad * 2, pad, pad)
            addView(status)
            addView(punchBtn, LinearLayout.LayoutParams(-1, -2).apply { topMargin = pad })
            addView(loginBtn, LinearLayout.LayoutParams(-1, -2).apply { topMargin = pad / 2 })
            addView(ScrollView(this@MainActivity).apply { addView(log) },
                LinearLayout.LayoutParams(-1, 0, 1f).apply { topMargin = pad })
        }
        web = buildWebView()

        setContentView(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(main, LinearLayout.LayoutParams(-1, -1))
            addView(web, LinearLayout.LayoutParams(-1, -1))
        })
        showMain()
        if (token() == null) showLogin()
    }

    private fun token(): String? = prefs.getString("token", null)

    private fun refreshStatus() {
        val ts = prefs.getLong("tokenTs", 0)
        status.text = if (token() == null) "Sem login. Toque em \"Entrar\"."
        else "Login capturado em ${DateFormat.getDateTimeInstance().format(Date(ts))}"
        punchBtn.isEnabled = token() != null
        punchBtn.alpha = if (punchBtn.isEnabled) 1f else 0.4f
    }

    private fun showMain() {
        web.visibility = View.GONE
        main.visibility = View.VISIBLE
        refreshStatus()
    }

    private fun showLogin() {
        main.visibility = View.GONE
        web.visibility = View.VISIBLE
        web.loadUrl(SeniorApi.LOGIN_URL)
    }

    @Deprecated("Activity sem AndroidX")
    override fun onBackPressed() {
        if (web.visibility == View.VISIBLE) showMain() else super.onBackPressed()
    }

    /** Guarda o token capturado; ignora o que a API já recusou (evita loop relogar→401). */
    private fun saveToken(t: String) {
        if (t.length < 20 || t == prefs.getString("rejected", null) || t == token()) return
        prefs.edit().putString("token", t).putLong("tokenTs", System.currentTimeMillis()).apply()
        CookieManager.getInstance().flush()
        runOnUiThread {
            if (web.visibility == View.VISIBLE) {
                showMain()
                log.text = "Login OK. Pode bater o ponto."
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun buildWebView() = WebView(this).apply {
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        CookieManager.getInstance().setAcceptCookie(true)
        webViewClient = object : WebViewClient() {
            // Mesma ideia do webRequest.onSendHeaders do plugin: pega o bearer que a SPA envia.
            override fun shouldInterceptRequest(view: WebView, req: WebResourceRequest): WebResourceResponse? {
                if (req.url.host == "platform.senior.com.br") {
                    val auth = req.requestHeaders.entries
                        .firstOrNull { it.key.equals("Authorization", true) }?.value
                    if (auth != null && auth.startsWith("bearer ", true)) saveToken(auth.substring(7).trim())
                }
                return null
            }

            // Reserva: token do sessionStorage (`<x>-HCM` → {expires, payload:{token}}), igual SeniorPageAuth.
            override fun onPageFinished(view: WebView, url: String) {
                if (!url.startsWith("https://platform.senior.com.br/senior-x")) return
                view.evaluateJavascript(TOKEN_JS) { raw ->
                    val t = runCatching { JSONTokener(raw).nextValue() as? String }.getOrNull()
                    if (!t.isNullOrEmpty()) saveToken(t)
                }
            }
        }
    }

    private fun confirmPunch() {
        AlertDialog.Builder(this)
            .setTitle("Bater ponto agora?")
            .setPositiveButton("Bater") { _, _ -> punch() }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    private fun punch() {
        val t = token() ?: return showLogin()
        punchBtn.isEnabled = false
        log.text = "Enviando..."
        thread {
            val r = SeniorApi.punch(t)
            runOnUiThread {
                refreshStatus()
                when (r) {
                    is SeniorApi.Result.Ok ->
                        log.text = "✅ Ponto registrado: ${r.clientDateTime}\n\n${r.logs.joinToString("\n")}"
                    is SeniorApi.Result.Unauthorized -> {
                        prefs.edit().putString("rejected", t).remove("token").apply()
                        refreshStatus()
                        log.text = "Sessão expirou. Faça login e toque em BATER PONTO de novo."
                        showLogin()
                    }
                    is SeniorApi.Result.Unknown ->
                        log.text = "⚠️ Sem resposta do servidor. O ponto PODE ter entrado: " +
                            "confira no Senior antes de bater de novo.\n\n${r.logs.joinToString("\n")}"
                    is SeniorApi.Result.Fail ->
                        log.text = "❌ Ponto NÃO registrado.\n\n${r.logs.joinToString("\n")}"
                }
            }
        }
    }

    private companion object {
        val TOKEN_JS = """
            (function(){
              var today = new Date().toISOString().slice(0,10);
              var keys = Object.keys(sessionStorage).sort(function(a,b){
                return (/-HCM$/.test(b)?1:0) - (/-HCM$/.test(a)?1:0);
              });
              for (var i=0;i<keys.length;i++){
                try {
                  var o = JSON.parse(sessionStorage.getItem(keys[i]));
                  var t = o && o.payload && o.payload.token;
                  if (typeof t === 'string' && t.length >= 20 && !(o.expires && o.expires < today)) return t;
                } catch(e){}
              }
              return '';
            })()
        """.trimIndent()
    }
}
