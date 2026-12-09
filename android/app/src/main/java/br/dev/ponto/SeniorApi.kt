package br.dev.ponto

import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter

/**
 * Porte do SeniorPunchRegistrar do plugin (lib/infrastructure/senior/senior-registrar.ts):
 * mesmo par config + import, mesmo payload, mesma assinatura. Aqui roda direto do
 * celular, sem depender do front do Senior X.
 */
object SeniorApi {
    private const val BASE = "https://platform.senior.com.br/t/senior.com.br/bridge/1.0/rest"
    private const val PUNCH_URL = "$BASE/hcm/pontomobile_clocking_event/actions/clockingEventImportByBrowser"
    private const val CONFIG_URL = "$BASE/hcm/pontomobile_bff/queries/getEmployeeClockingConfigQuery"

    // Tenant da Insi (SENIOR_TENANT no plugin): abre direto o login SSO da empresa.
    const val LOGIN_URL = "https://platform.senior.com.br/login/?redirectTo=" +
        "https%3A%2F%2Fplatform.senior.com.br%2Fsenior-x%2F&tenant=meta.com.br"

    sealed class Result {
        data class Ok(val clientDateTime: String, val logs: List<String>) : Result()
        /** Token morto: precisa relogar no WebView. */
        data class Unauthorized(val logs: List<String>) : Result()
        /** Import pode ter chegado ao servidor: NÃO tentar de novo às cegas. */
        data class Unknown(val logs: List<String>) : Result()
        data class Fail(val logs: List<String>) : Result()
    }

    class UnauthorizedException : IOException("401")

    private const val PUNCHES_URL = "$BASE/hcm/pontomobile/queries/clockingEventByActiveUserQuery"

    /**
     * Batidas de hoje no servidor, em minutos, ordenadas. Qualquer origem (app, web, plugin),
     * em tempo real (ver docs/mobile-sync.md). pageSize é STRING e pageInfo fica dentro de filter.
     */
    fun todayPunches(token: String, today: String = java.time.LocalDate.now().toString()): List<Int> {
        val body = """{"filter":{"activePlatformUser":true,"pageInfo":{"page":0,"pageSize":"50"},""" +
            """"nameSearch":"","sort":{"field":null,"order":"ASC"}}}"""
        val r = post(PUNCHES_URL, token, body)
        if (r.code == 401) throw UnauthorizedException()
        if (r.code !in 200..299) throw IOException("batidas: HTTP ${r.code}")
        return parsePunches(r.body, today)
    }

    fun parsePunches(json: String, today: String): List<Int> {
        val arr = JSONObject(json).optJSONArray("result") ?: return emptyList()
        return (0 until arr.length()).mapNotNull { i ->
            val e = arr.optJSONObject(i) ?: return@mapNotNull null
            if (e.optString("dateEvent") != today) null else Schedule.toMin(e.optString("timeEvent"))
        }.sorted()
    }

    private class Resp(val code: Int, val body: String)

    private fun post(url: String, token: String, body: String): Resp {
        val c = URL(url).openConnection() as HttpURLConnection
        try {
            c.requestMethod = "POST"
            // Curto: a batida automática roda num BroadcastReceiver (goAsync), que tem ~60s.
            c.connectTimeout = 8_000
            c.readTimeout = 15_000
            c.doOutput = true
            c.setRequestProperty("Authorization", "bearer $token")
            c.setRequestProperty("Content-Type", "application/json")
            c.outputStream.use { it.write(body.toByteArray()) }
            val stream = if (c.responseCode in 200..299) c.inputStream else c.errorStream
            return Resp(c.responseCode, stream?.bufferedReader()?.use { it.readText() } ?: "")
        } finally {
            c.disconnect()
        }
    }

    /** sha256(pis + cnpj + clientDateTime) em hex, depois base64 do hex — igual ao front. */
    fun signature(pis: String, cnpj: String, clientDateTime: String): String {
        val hash = MessageDigest.getInstance("SHA-256").digest("$pis$cnpj$clientDateTime".toByteArray())
        val hex = hash.joinToString("") { "%02x".format(it) }
        return java.util.Base64.getEncoder().encodeToString(hex.toByteArray())
    }

    fun buildClockingInfo(config: JSONObject, clientDateTime: String): JSONObject? {
        val emp = config.optJSONObject("employee") ?: return null
        val comp = emp.optJSONObject("company") ?: config.optJSONObject("company") ?: return null
        val cnpj = comp.optString("cnpj").ifEmpty { comp.optString("identifier") }
        val useCode = config.optJSONArray("clockingEventUses")?.optJSONObject(0)?.optString("code")
            ?.ifEmpty { null } ?: "02"
        return JSONObject()
            .put("company", JSONObject()
                .put("id", comp.opt("id")).put("arpId", comp.opt("arpId"))
                .put("identifier", cnpj)
                .put("caepf", comp.optString("caepf").ifEmpty { "0" })
                .put("cnoNumber", comp.optString("cnoNumber").ifEmpty { "0" }))
            .put("employee", JSONObject()
                .put("id", emp.opt("id")).put("arpId", emp.opt("arpId"))
                .put("cpf", emp.opt("cpf")).put("pis", emp.opt("pis")))
            .put("appVersion", "3.22.1")
            .put("timeZone", config.optString("timeZone").ifEmpty { "America/Sao_Paulo" })
            .put("skipValidation", false)
            .put("clientDateTimeEvent", clientDateTime)
            .put("signature", JSONObject()
                .put("signatureVersion", 1)
                .put("signature", signature(emp.optString("pis"), cnpj, clientDateTime)))
            .put("use", useCode)
    }

    /** Bloqueante: chamar fora da main thread. */
    fun punch(token: String): Result {
        val logs = mutableListOf<String>()
        val config = try {
            val r = post(CONFIG_URL, token, "{}")
            logs += "Config → ${r.code}"
            if (r.code == 401) return Result.Unauthorized(logs)
            if (r.code !in 200..299) return Result.Fail(logs + r.body.take(300))
            JSONObject(r.body).optJSONObject("employeeClockingConfig")
        } catch (e: Exception) {
            // Nada foi enviado ainda: seguro tentar de novo.
            return Result.Fail(logs + "Config erro: ${e.message}")
        } ?: return Result.Fail(logs + "Sem config do colaborador")

        val clientDateTime = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"))
        val info = buildClockingInfo(config, clientDateTime)
            ?: return Result.Fail(logs + "Config sem employee/company")

        // Mesmas 3 tentativas do plugin; cada uma só roda após RECUSA explícita do servidor.
        val attempts = listOf<Pair<String, () -> Unit>>(
            "Enviando ponto" to {},
            "skipValidation=true" to { info.put("skipValidation", true) },
            "sem signature" to { info.remove("signature"); info.put("skipValidation", false) },
        )
        for ((label, mutate) in attempts) {
            mutate()
            val r = try {
                post(PUNCH_URL, token, JSONObject().put("clockingInfo", info).toString())
            } catch (e: IOException) {
                // Timeout/queda depois do envio: o ponto pode ter entrado. Não retentar
                // (o plugin retenta, mas rede de celular cai muito mais).
                return Result.Unknown(logs + "$label → erro de rede: ${e.message}")
            }
            logs += "$label → ${r.code}"
            if (r.code == 401) return Result.Unauthorized(logs)
            if (r.code in 200..299) {
                val imported = runCatching {
                    JSONObject(r.body).optJSONObject("clockingResult")?.opt("clockingEventImported")
                }.getOrNull()
                if (imported != null && imported != JSONObject.NULL) return Result.Ok(clientDateTime, logs)
            }
            logs += r.body.take(300)
        }
        return Result.Fail(logs)
    }
}
