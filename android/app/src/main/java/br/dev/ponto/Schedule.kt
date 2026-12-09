package br.dev.ponto

import kotlin.random.Random

/**
 * Decide a próxima batida automática a partir das batidas REAIS do dia (de qualquer
 * origem: app, plugin, web). Slot é a posição: 1ª=entrada, 2ª=almoço, 3ª=volta, 4ª=saída.
 * Assim o modo híbrido sai de graça: bateu manual, a contagem muda e o próximo
 * horário é recalculado em cima do horário real.
 */
object Schedule {
    val SLOTS = listOf("entrada", "almoço", "volta", "saída")

    /** Minutos desde 00:00. Padrões iguais aos do plugin (DEFAULT_SETTINGS). */
    data class Config(
        val entrada: Int = 8 * 60,
        val almoco: Int = 12 * 60,
        val almocoDur: Int = 60,
        val jornada: Int = 8 * 60,
    )

    data class Next(val slot: Int, val fireMin: Int)

    // Mesmas regras do plugin (lib/domain/auto-punch-jitter.ts): offset sempre positivo (1..8 min,
    // nunca no minuto nominal) e desvio do total trabalhado em [-9, 0], dentro da
    // tolerância de 10 min da apuração.
    const val OFFSET_MIN = 1
    const val OFFSET_MAX = 8
    const val MAX_WORKED_UNDER = 9

    /** Depois do horário + esta folga, não bate mais sozinho (celular desligado, etc.). */
    const val LATE_LIMIT_MIN = 20

    fun generateOffsets(rng: Random = Random.Default): IntArray {
        repeat(200) {
            val o = IntArray(4) { rng.nextInt(OFFSET_MIN, OFFSET_MAX + 1) }
            val delta = (o[1] - o[0]) + (o[3] - o[2])
            if (delta in -MAX_WORKED_UNDER..0) return o
        }
        return intArrayOf(4, 2, 4, 2)
    }

    /** null = dia completo (4 batidas ou mais). */
    fun next(punches: List<Int>, cfg: Config, off: IntArray): Next? = when (punches.size) {
        0 -> Next(0, cfg.entrada + off[0])
        1 -> Next(1, cfg.almoco + off[1])
        2 -> Next(2, punches[1] + cfg.almocoDur + off[2])
        // Saída: completa a jornada em cima do que foi trabalhado de fato de manhã e, se o
        // almoço foi mais curto que almocoDur, empurra a diferença (calcWithVolta do plugin).
        3 -> Next(3, punches[2] + (cfg.jornada - (punches[1] - punches[0])) +
            maxOf(0, cfg.almocoDur - (punches[2] - punches[1])) + off[3])
        else -> null
    }

    fun toMin(hhmm: String): Int? {
        val m = Regex("""^(\d{1,2}):(\d{2})""").find(hhmm.trim()) ?: return null
        val h = m.groupValues[1].toInt(); val mi = m.groupValues[2].toInt()
        return if (h in 0..23 && mi in 0..59) h * 60 + mi else null
    }

    fun fmt(min: Int) = "%02d:%02d".format(min / 60, min % 60)
}
