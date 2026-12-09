package br.dev.ponto

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId
import kotlin.concurrent.thread

/**
 * Batida automática. Um único alarme por vez: o da próxima batida. Ao disparar, relê as
 * batidas do servidor e só bate se a contagem ainda for a da posição esperada. Batida
 * manual (de qualquer origem) mudou a contagem → não bate e reagenda em cima do real.
 */
object AutoPunch {
    private const val ACTION = "br.dev.ponto.AUTO"
    private const val CHANNEL = "auto"

    fun prefs(ctx: Context): SharedPreferences = ctx.getSharedPreferences("ponto", Context.MODE_PRIVATE)

    fun config(p: SharedPreferences) = Schedule.Config(
        entrada = p.getInt("cfgEntrada", 8 * 60),
        almoco = p.getInt("cfgAlmoco", 12 * 60),
        almocoDur = p.getInt("cfgAlmocoDur", 60),
        jornada = p.getInt("cfgJornada", 8 * 60),
    )

    /** Offsets estáveis no dia: a mesma tupla vale da entrada à saída. */
    private fun offsets(p: SharedPreferences): IntArray {
        val today = LocalDate.now().toString()
        val saved = p.getString("offsets", null)?.split(",")?.mapNotNull { it.toIntOrNull() }
        if (p.getString("offsetsDate", null) == today && saved?.size == 4) return saved.toIntArray()
        val o = Schedule.generateOffsets()
        p.edit().putString("offsets", o.joinToString(",")).putString("offsetsDate", today).apply()
        return o
    }

    fun nowMin(): Int = LocalTime.now().let { it.hour * 60 + it.minute }

    private fun isWorkday() = LocalDate.now().dayOfWeek !in setOf(DayOfWeek.SATURDAY, DayOfWeek.SUNDAY)

    /** Próxima batida automática de hoje, ou null. Bloqueante (rede). */
    fun nextToday(ctx: Context, punches: List<Int>): Schedule.Next? {
        val p = prefs(ctx)
        if (!p.getBoolean("autoOn", false) || !isWorkday()) return null
        return Schedule.next(punches, config(p), offsets(p))
    }

    private fun alarmIntent(ctx: Context) = PendingIntent.getBroadcast(
        ctx, 0, Intent(ctx, Receiver::class.java).setAction(ACTION),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    private fun setAlarm(ctx: Context, at: LocalDateTime) {
        val ms = at.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
        ctx.getSystemService(AlarmManager::class.java)
            .setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, ms, alarmIntent(ctx))
        prefs(ctx).edit().putLong("alarmAt", ms).apply()
    }

    private fun todayAt(min: Int) = LocalDate.now().atStartOfDay().plusMinutes(min.toLong())
    private fun tomorrowEarly() = LocalDate.now().plusDays(1).atTime(4, 0)
    private fun retrySoon() = LocalDateTime.now().plusMinutes(15)

    /** Pede o replanejamento fora da main thread (app aberto, boot, troca de config). */
    fun replanAsync(ctx: Context) {
        val app = ctx.applicationContext
        thread { runCatching { tick(app) } }
    }

    /**
     * Coração da automação. Chamado pelo alarme (e no replanejamento).
     * Lê as batidas reais, decide se bate agora e agenda o próximo alarme.
     */
    fun tick(ctx: Context) {
        val p = prefs(ctx)
        if (!p.getBoolean("autoOn", false)) {
            ctx.getSystemService(AlarmManager::class.java).cancel(alarmIntent(ctx))
            p.edit().remove("alarmAt").apply()
            return
        }
        if (!isWorkday()) return setAlarm(ctx, tomorrowEarly())
        val token = p.getString("token", null)
            ?: return notifyOnce(ctx, "nologin", "Batida automática parada", "Abra o app e faça login.")
                .also { setAlarm(ctx, tomorrowEarly()) }

        // Rede de segurança: se o processo morrer no meio, o alarme volta em 15 min.
        setAlarm(ctx, retrySoon())

        val punches = try {
            SeniorApi.todayPunches(token)
        } catch (e: SeniorApi.UnauthorizedException) {
            p.edit().putString("rejected", token).remove("token").apply()
            notifyOnce(ctx, "nologin", "Login do Senior expirou",
                "A batida automática está parada. Abra o app e entre de novo.")
            return setAlarm(ctx, tomorrowEarly())
        } catch (e: Exception) {
            return // sem rede: o alarme de 15 min tenta de novo
        }

        InsiX.maybeNotify(ctx, punches)
        val next = nextToday(ctx, punches) ?: return setAlarm(ctx, tomorrowEarly())
        val now = nowMin()
        val slot = Schedule.SLOTS[next.slot]
        when {
            now < next.fireMin -> setAlarm(ctx, todayAt(next.fireMin))
            now > next.fireMin + Schedule.LATE_LIMIT_MIN -> {
                // Passou da hora (celular desligado, sem rede...): não bate atrasado sozinho.
                // Continua olhando a cada 15 min para pegar a batida manual e seguir o dia.
                notifyOnce(ctx, "missed-${LocalDate.now()}-${next.slot}", "Batida de $slot não feita",
                    "Era às ${Schedule.fmt(next.fireMin)}. Bata manualmente; o resto do dia segue automático.")
            }
            else -> punchNow(ctx, token, punches, slot)
        }
    }

    private fun punchNow(ctx: Context, token: String, before: List<Int>, slot: String) {
        val p = prefs(ctx)
        when (val r = SeniorApi.punch(token)) {
            is SeniorApi.Result.Ok -> {
                // Confirmação independente no servidor (como o verifyOnServer do plugin).
                Thread.sleep(3000)
                val after = runCatching { SeniorApi.todayPunches(token) }.getOrNull()
                val confirmed = after != null && after.size > before.size
                notify(ctx, "auto-$slot",
                    if (confirmed) "✅ $slot batida automaticamente" else "⚠️ $slot enviada, sem confirmação",
                    if (confirmed) "Às ${r.clientDateTime.takeLast(8).take(5)}."
                    else "O Senior aceitou, mas a batida ainda não aparece. Confira no app.")
                // Próximo slot: replaneja já com a contagem nova.
                if (after != null) {
                    val next = nextToday(ctx, after)
                    setAlarm(ctx, if (next == null) tomorrowEarly() else todayAt(maxOf(next.fireMin, nowMin() + 1)))
                }
            }
            is SeniorApi.Result.Unauthorized -> {
                p.edit().putString("rejected", token).remove("token").apply()
                notify(ctx, "nologin", "❌ $slot NÃO batida: login expirou", "Abra o app, entre e bata manualmente.")
                setAlarm(ctx, tomorrowEarly())
            }
            is SeniorApi.Result.Unknown ->
                // Pode ter entrado. Não retenta agora: o alarme de 15 min relê o servidor e só
                // bate de novo se a contagem mostrar que a batida NÃO entrou (e ainda na janela).
                notify(ctx, "auto-$slot", "⚠️ $slot: sem resposta do servidor", "Pode ter entrado. Confira no app.")
            is SeniorApi.Result.Fail ->
                notify(ctx, "auto-$slot", "❌ $slot NÃO batida", r.logs.lastOrNull() ?: "Bata manualmente.")
        }
    }

    private fun notifyOnce(ctx: Context, key: String, title: String, text: String) {
        val p = prefs(ctx)
        if (p.getString("notified-$key", null) == LocalDate.now().toString()) return
        p.edit().putString("notified-$key", LocalDate.now().toString()).apply()
        notify(ctx, key, title, text)
    }

    fun notify(ctx: Context, key: String, title: String, text: String) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CHANNEL, "Batida automática", NotificationManager.IMPORTANCE_HIGH))
        val open = PendingIntent.getActivity(ctx, 0, Intent(ctx, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        nm.notify(key.hashCode(), android.app.Notification.Builder(ctx, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(title).setContentText(text)
            .setStyle(android.app.Notification.BigTextStyle().bigText(text))
            .setContentIntent(open).setAutoCancel(true).build())
    }

    /** Alarme e boot caem aqui. goAsync: a rede não pode rodar na main thread. */
    class Receiver : BroadcastReceiver() {
        override fun onReceive(ctx: Context, intent: Intent) {
            if (intent.action == InsiX.ACTION_DONE) return InsiX.markResponded(ctx)
            val pending = goAsync()
            thread {
                try { tick(ctx.applicationContext) } catch (_: Exception) {} finally { pending.finish() }
            }
        }
    }
}
