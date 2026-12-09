package br.dev.ponto

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.random.Random

class ScheduleTest {
    private val cfg = Schedule.Config() // 08:00 / 12:00 / 60 / 8h
    private val off = intArrayOf(3, 2, 5, 4)
    private fun m(s: String) = Schedule.toMin(s)!!

    @Test fun `dia vazio agenda a entrada com variacao`() =
        assertEquals(Schedule.Next(0, m("08:03")), Schedule.next(emptyList(), cfg, off))

    @Test fun `entrada manual cedo nao muda o almoco nominal`() =
        assertEquals(Schedule.Next(1, m("12:02")), Schedule.next(listOf(m("07:40")), cfg, off))

    @Test fun `almoco manual tardio empurra a volta`() =
        assertEquals(Schedule.Next(2, m("13:35")), Schedule.next(listOf(m("08:03"), m("12:30")), cfg, off))

    @Test fun `saida completa a jornada em cima do horario real`() {
        // manhã 08:04-12:23 = 4h19 → faltam 3h41 depois da volta 13:30 → 17:11, +4 = 17:15
        assertEquals(Schedule.Next(3, m("17:15")),
            Schedule.next(listOf(m("08:04"), m("12:23"), m("13:30")), cfg, off))
    }

    @Test fun `almoco curto empurra a saida pela diferenca`() {
        // almoço de 40 min (falta 20): 08:00-12:00 = 4h, volta 12:40 → 16:40 + 20 + 4 = 17:04
        assertEquals(Schedule.Next(3, m("17:04")),
            Schedule.next(listOf(m("08:00"), m("12:00"), m("12:40")), cfg, off))
    }

    @Test fun `quatro batidas encerra o dia`() =
        assertNull(Schedule.next(listOf(1, 2, 3, 4), cfg, off))

    @Test fun `offsets respeitam as regras do plugin`() {
        val rng = Random(42)
        repeat(1000) {
            val o = Schedule.generateOffsets(rng)
            assertTrue(o.all { it in Schedule.OFFSET_MIN..Schedule.OFFSET_MAX })
            assertTrue((o[1] - o[0]) + (o[3] - o[2]) in -Schedule.MAX_WORKED_UNDER..0)
        }
    }

    @Test fun `parse de batidas pega so hoje, ordenado`() {
        val json = """{"result":[
            {"dateEvent":"2026-12-09","timeEvent":"12:23:28.198"},
            {"dateEvent":"2026-12-08","timeEvent":"17:00:00"},
            {"dateEvent":"2026-12-09","timeEvent":"08:04:00.391"}]}"""
        assertEquals(listOf(m("08:04"), m("12:23")), SeniorApi.parsePunches(json, "2026-12-09"))
    }
}
