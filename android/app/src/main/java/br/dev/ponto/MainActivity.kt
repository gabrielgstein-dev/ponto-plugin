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
import android.os.Build
import android.text.InputType
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Switch
import android.widget.TextView
import android.widget.Toast
import org.json.JSONTokener
import java.text.DateFormat
import java.util.Date
import kotlin.concurrent.thread

/**
 * Tela única: botão que bate ponto pela API do Senior (minuto exato) + batida automática
 * (AutoPunch, com variação). O WebView só aparece para o login SSO; dele sai o bearer token.
 */
class MainActivity : Activity() {
    private val prefs by lazy { getSharedPreferences("ponto", MODE_PRIVATE) }
    private lateinit var main: LinearLayout
    private lateinit var status: TextView
    private lateinit var punchBtn: Button
    private lateinit var log: TextView
    private lateinit var today: TextView
    private lateinit var web: WebView
    /** Batidas de hoje lidas do servidor; null = ainda não carregou. */
    private var punches: List<Int>? = null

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
        today = TextView(this).apply { textSize = 16f }

        main = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad * 2, pad, pad)
            addView(status)
            addView(today, LinearLayout.LayoutParams(-1, -2).apply { topMargin = pad / 2 })
            addView(punchBtn, LinearLayout.LayoutParams(-1, -2).apply { topMargin = pad })
            addView(loginBtn, LinearLayout.LayoutParams(-1, -2).apply { topMargin = pad / 2 })
            addView(autoSection(pad), LinearLayout.LayoutParams(-1, -2).apply { topMargin = pad })
            addView(log, LinearLayout.LayoutParams(-1, -2).apply { topMargin = pad })
        }
        web = buildWebView()

        setContentView(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(ScrollView(this@MainActivity).apply { addView(main) }, LinearLayout.LayoutParams(-1, -1))
            addView(web, LinearLayout.LayoutParams(-1, -1))
        })
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(arrayOf("android.permission.POST_NOTIFICATIONS"), 1)
        showMain()
        if (token() == null) showLogin()
    }

    override fun onResume() {
        super.onResume()
        if (web.visibility != View.VISIBLE) loadToday()
    }

    /** Horários da automação. Mudou → replaneja o alarme. */
    private fun autoSection(pad: Int): View {
        val cfg = AutoPunch.config(prefs)
        fun field(label: String, value: String, numeric: Boolean) = EditText(this).apply {
            hint = label; setText(value)
            inputType = if (numeric) InputType.TYPE_CLASS_NUMBER else InputType.TYPE_CLASS_DATETIME or InputType.TYPE_DATETIME_VARIATION_TIME
        }
        val sw = Switch(this).apply {
            text = "Batida automática (seg a sex)"; textSize = 16f
            isChecked = prefs.getBoolean("autoOn", false)
        }
        val ent = field("Entrada (HH:MM)", Schedule.fmt(cfg.entrada), false)
        val alm = field("Almoço (HH:MM)", Schedule.fmt(cfg.almoco), false)
        val dur = field("Duração do almoço (min)", cfg.almocoDur.toString(), true)
        val jor = field("Jornada (HH:MM)", Schedule.fmt(cfg.jornada), false)
        val save = Button(this).apply {
            text = "Salvar horários"
            setOnClickListener {
                val e = Schedule.toMin(ent.text.toString()); val a = Schedule.toMin(alm.text.toString())
                val d = dur.text.toString().toIntOrNull(); val j = Schedule.toMin(jor.text.toString())
                if (e == null || a == null || d == null || d !in 0..240 || j == null || j == 0 || a <= e) {
                    Toast.makeText(this@MainActivity, "Horários inválidos", Toast.LENGTH_LONG).show()
                    return@setOnClickListener
                }
                prefs.edit().putInt("cfgEntrada", e).putInt("cfgAlmoco", a)
                    .putInt("cfgAlmocoDur", d).putInt("cfgJornada", j).apply()
                Toast.makeText(this@MainActivity, "Salvo", Toast.LENGTH_SHORT).show()
                loadToday()
            }
        }
        sw.setOnCheckedChangeListener { _, on -> prefs.edit().putBoolean("autoOn", on).apply(); loadToday() }
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            listOf(sw, label("Entrada"), ent, label("Almoço"), alm, label("Duração do almoço (min)"), dur,
                label("Jornada"), jor, save).forEach { addView(it) }
        }
    }

    private fun label(t: String) = TextView(this).apply { text = t; textSize = 12f }

    /** Lê as batidas do dia, mostra a próxima automática e replaneja o alarme. */
    private fun loadToday() {
        val t = token() ?: return
        today.text = "Carregando batidas de hoje..."
        thread {
            // tick primeiro: se for a hora de uma batida automática, ela sai antes de mostrar.
            runCatching { AutoPunch.tick(applicationContext) }
            val r = runCatching { SeniorApi.todayPunches(t) }
            val next = r.getOrNull()?.let { AutoPunch.nextToday(this, it) }
            r.getOrNull()?.let { InsiX.maybeNotify(this, it) } // cobre a automática desligada
            runOnUiThread {
                punches = r.getOrNull()
                today.text = r.fold({ list ->
                    val done = if (list.isEmpty()) "Nenhuma batida hoje."
                    else "Hoje: " + list.mapIndexed { i, m ->
                        "${Schedule.SLOTS.getOrElse(i) { "extra" }} ${Schedule.fmt(m)}" }.joinToString(" · ")
                    val auto = when {
                        !prefs.getBoolean("autoOn", false) -> "Automática: desligada."
                        next == null -> "Automática: nada mais hoje."
                        else -> "Próxima automática: ${Schedule.SLOTS[next.slot]} às ${Schedule.fmt(next.fireMin)}."
                    }
                    "$done\n$auto"
                }, { e ->
                    if (e is SeniorApi.UnauthorizedException) {
                        prefs.edit().putString("rejected", t).remove("token").apply()
                        refreshStatus()
                        "Login expirou. Toque em \"Entrar\"."
                    } else "Não consegui ler as batidas de hoje: ${e.message}"
                })
            }
        }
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
        (main.parent as View).visibility = View.VISIBLE
        refreshStatus()
    }

    private fun showLogin() {
        (main.parent as View).visibility = View.GONE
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
                log.text = "Login OK."
                loadToday()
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
        val list = punches
        // Mostra o que já existe: bater a 2ª achando que é a 1ª foi o erro de 09/12.
        val msg = when {
            list == null -> "Não consegui ler as batidas de hoje. Bater mesmo assim?"
            list.isEmpty() -> "Esta será a ENTRADA."
            else -> "Já há ${list.size} batida(s) hoje: ${list.joinToString(", ") { Schedule.fmt(it) }}.\n" +
                "Esta será: ${Schedule.SLOTS.getOrElse(list.size) { "extra" }.uppercase()}."
        }
        AlertDialog.Builder(this)
            .setTitle("Bater ponto agora?")
            .setMessage(msg)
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
                    is SeniorApi.Result.Ok -> {
                        log.text = "✅ Ponto registrado: ${r.clientDateTime}\n\n${r.logs.joinToString("\n")}"
                        loadToday() // recalcula a próxima automática em cima desta batida
                    }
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
