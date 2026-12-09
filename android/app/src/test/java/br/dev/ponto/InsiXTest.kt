package br.dev.ponto

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class InsiXTest {
    private val tue = LocalDate.of(2026, 12, 8)
    private val wed = LocalDate.of(2026, 12, 9)
    private val thu = LocalDate.of(2026, 12, 10)

    @Test fun `semana no formato do plugin`() = assertEquals("2026-W50", InsiX.weekKey(wed))

    @Test fun `quarta com batida e sem resposta avisa`() =
        assertTrue(InsiX.shouldNotify(wed, 1, null, null))

    @Test fun `terca tambem avisa`() = assertTrue(InsiX.shouldNotify(tue, 1, null, null))

    @Test fun `antes da primeira batida nao avisa`() = assertFalse(InsiX.shouldNotify(wed, 0, null, null))

    @Test fun `quinta nao avisa`() = assertFalse(InsiX.shouldNotify(thu, 1, null, null))

    @Test fun `ja respondeu na semana nao avisa`() =
        assertFalse(InsiX.shouldNotify(wed, 1, "2026-W50", null))

    @Test fun `so uma vez por dia`() =
        assertFalse(InsiX.shouldNotify(wed, 2, null, wed.toString()))

    @Test fun `quarta avisa mesmo tendo avisado na terca`() =
        assertTrue(InsiX.shouldNotify(wed, 1, null, tue.toString()))
}
