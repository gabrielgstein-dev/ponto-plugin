package br.dev.ponto

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.temporal.IsoFields

/**
 * Lembrete Insi X, como o do plugin: terça (prévia) e quarta, depois da 1ª batida do dia,
 * enquanto a semana não foi respondida. No máximo 1 vez por dia e SEM SOM (canal de
 * importância baixa). "Já respondi" na notificação silencia até a semana seguinte.
 */
object InsiX {
    const val URL = "https://app.teamculture.com.br/survey"
    const val ACTION_DONE = "br.dev.ponto.INSIX_DONE"
    private const val CHANNEL = "insix_silencioso"
    private const val NOTIF_ID = 4242

    /** Mesmo formato do getIsoWeekKey do plugin: 2026-W50. */
    fun weekKey(d: LocalDate) =
        "%d-W%02d".format(d.get(IsoFields.WEEK_BASED_YEAR), d.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR))

    fun shouldNotify(today: LocalDate, punchCount: Int, respondedWeek: String?, shownDate: String?): Boolean =
        today.dayOfWeek in setOf(DayOfWeek.TUESDAY, DayOfWeek.WEDNESDAY) &&
            punchCount >= 1 &&
            respondedWeek != weekKey(today) &&
            shownDate != today.toString()

    /** Chamar com as batidas de hoje já lidas do servidor. */
    fun maybeNotify(ctx: Context, punches: List<Int>) {
        val p = AutoPunch.prefs(ctx)
        val today = LocalDate.now()
        if (!shouldNotify(today, punches.size, p.getString("insixWeek", null), p.getString("insixShown", null))) return
        p.edit().putString("insixShown", today.toString()).apply()

        val tuesday = today.dayOfWeek == DayOfWeek.TUESDAY
        val title = if (tuesday) "Amanhã é dia de Insi X" else "Hora do Insi X 🚀"
        val text = if (tuesday) "Quarta tem Insi X. Quer adiantar e responder agora? Leva 2 min."
        else "Bora começar essa quarta respondendo o Insi X. Leva apenas 2 min."

        val nm = ctx.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CHANNEL, "Lembrete Insi X", NotificationManager.IMPORTANCE_LOW)
            .apply { setSound(null, null); enableVibration(false) })
        val open = PendingIntent.getActivity(ctx, 1,
            Intent(Intent.ACTION_VIEW, Uri.parse(URL)), PendingIntent.FLAG_IMMUTABLE)
        val done = PendingIntent.getBroadcast(ctx, 2,
            Intent(ctx, AutoPunch.Receiver::class.java).setAction(ACTION_DONE), PendingIntent.FLAG_IMMUTABLE)
        nm.notify(NOTIF_ID, Notification.Builder(ctx, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(title).setContentText(text)
            .setStyle(Notification.BigTextStyle().bigText(text))
            .setContentIntent(open).setAutoCancel(true)
            .addAction(Notification.Action.Builder(null, "Já respondi", done).build())
            .build())
    }

    fun markResponded(ctx: Context) {
        AutoPunch.prefs(ctx).edit().putString("insixWeek", weekKey(LocalDate.now())).apply()
        ctx.getSystemService(NotificationManager::class.java).cancel(NOTIF_ID)
    }
}
