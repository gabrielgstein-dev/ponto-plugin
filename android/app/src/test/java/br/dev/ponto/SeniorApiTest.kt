package br.dev.ponto

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SeniorApiTest {
    private val dt = "2026-12-09 08:00:00"

    @Test
    fun `assinatura bate com a do plugin (sha256 hex em base64)`() {
        // Valor gerado pelo mesmo algoritmo do senior-registrar.ts (crypto.subtle + btoa).
        assertEquals(
            "Y2FmNDZlOGMzNzY3ZThmMTNjYjA2YzhhMGM0ODRiNmFkZTZhNmE3MGQ3ZDkzNzQyZDQ0OTlmNjNjNGVjN2JlZg==",
            SeniorApi.signature("12345678901", "11222333000181", dt),
        )
    }

    @Test
    fun `monta clockingInfo como o plugin`() {
        val config = JSONObject("""{
          "timeZone": "America/Sao_Paulo",
          "clockingEventUses": [{"code": "05"}],
          "employee": {"id": "e1", "arpId": "a1", "cpf": "c", "pis": "12345678901",
            "company": {"id": "c1", "arpId": "ca", "cnpj": "11222333000181"}}
        }""")
        val info = SeniorApi.buildClockingInfo(config, dt)!!
        assertEquals("11222333000181", info.getJSONObject("company").getString("identifier"))
        assertEquals("0", info.getJSONObject("company").getString("caepf"))
        assertEquals("12345678901", info.getJSONObject("employee").getString("pis"))
        assertEquals("05", info.getString("use"))
        assertEquals(dt, info.getString("clientDateTimeEvent"))
        assertEquals(SeniorApi.signature("12345678901", "11222333000181", dt),
            info.getJSONObject("signature").getString("signature"))
    }

    @Test
    fun `use cai para 02 e company vem do config quando falta no employee`() {
        val config = JSONObject("""{"employee": {"id": "e1", "pis": "1"}, "company": {"id": "c1", "identifier": "99"}}""")
        val info = SeniorApi.buildClockingInfo(config, dt)!!
        assertEquals("02", info.getString("use"))
        assertEquals("99", info.getJSONObject("company").getString("identifier"))
    }

    @Test
    fun `sem employee nao monta`() {
        assertNull(SeniorApi.buildClockingInfo(JSONObject("{}"), dt))
    }
}
