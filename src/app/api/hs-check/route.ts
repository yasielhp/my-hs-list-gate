import { NextResponse } from "next/server"
export const runtime = "edge"

const HUBSPOT_TOKEN = process.env.HUBSPOT_PRIVATE_APP_TOKEN!
const LIST_ID = process.env.HUBSPOT_LIST_ID! // la lista “llave”

async function hsGet(url: string) {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${HUBSPOT_TOKEN}`,
      Accept: "application/json",
    },
    // Opcional: fuerza a ejecutarse en el servidor (Node runtime)
    cache: "no-store",
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body?.message || `HubSpot GET ${res.status}`)
  return body
}

export async function POST(req: Request) {
  try {
    const { email } = await req.json()
    if (!email || typeof email !== "string") {
      return NextResponse.json(
        { ok: false, message: "Email requerido." },
        { status: 400 }
      )
    }
    if (!HUBSPOT_TOKEN || !LIST_ID) {
      return NextResponse.json(
        { ok: false, message: "Falta configurar variables de entorno." },
        { status: 500 }
      )
    }

    // 1) Buscar el contacto por email
    // GET /crm/v3/objects/contacts/{email}?idProperty=email&properties=email,firstname,lastname
    const contactUrl = `https://api.hubapi.com/crm/v3/objects/contacts/${encodeURIComponent(
      email
    )}?idProperty=email&properties=${encodeURIComponent(
      "email,firstname,lastname"
    )}`

    let contactId: string | null = null
    let contactEmail: string = email
    let contactName: string | undefined
    try {
      const contact = await hsGet(contactUrl)
      contactId = contact?.id ?? null
      const props = (contact?.properties || {}) as {
        email?: string
        firstname?: string
        lastname?: string
      }
      contactEmail = props.email || email
      const fullName = [props.firstname, props.lastname]
        .filter(Boolean)
        .join(" ")
        .trim()
      contactName = fullName || contactEmail
    } catch {
      // Si no existe, devolvemos que no está en la lista (no rompe)
      return NextResponse.json({
        ok: true,
        inList: false,
        message: "No encontramos ese email en HubSpot.",
      })
    }

    // 2) Comprobar membresías del contacto (endpoint de memberships)
    // GET /crm/v3/lists/records/contacts/{contactId}/memberships
    let inList = false
    try {
      const membershipsUrl = `https://api.hubapi.com/crm/v3/lists/records/contacts/${contactId}/memberships`
      const m = await hsGet(membershipsUrl)
      const results: Array<{ listId?: string | number }> = m?.results || []
      inList = results.some((r) => String(r.listId) === String(LIST_ID))
    } catch {
      // 2B) Fallback: iterar miembros de la lista (join-order) y buscar contactId (paginado básico)
      let after: string | undefined = undefined
      for (let i = 0; i < 5; i++) {
        const url =
          `https://api.hubapi.com/crm/v3/lists/${LIST_ID}/memberships/join-order` +
          (after ? `?after=${encodeURIComponent(after)}` : "")
        const page = await hsGet(url)
        const rows: Array<{ recordId?: string }> = page?.results || []
        if (rows.some((r) => String(r.recordId) === String(contactId))) {
          inList = true
          break
        }
        after = page?.paging?.next?.after
        if (!after) break
      }
    }

    // 3) Obtener nombre de la lista (opcional)
    let listName: string | undefined
    try {
      const list = await hsGet(`https://api.hubapi.com/crm/v3/lists/${LIST_ID}`)
      listName = list?.name || list?.list?.name
    } catch {}

    return NextResponse.json({
      ok: true,
      inList,
      contact: { id: contactId, email: contactEmail, name: contactName },
      list: { id: LIST_ID, name: listName },
      message: inList ? "" : "No perteneces a la lista.",
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al verificar."
    return NextResponse.json({ ok: false, message }, { status: 500 })
  }
}
