"use client"

import { useState } from "react"

export default function Page() {
  const [email, setEmail] = useState("")
  const [status, setStatus] = useState<"idle" | "loading" | "ok" | "error">(
    "idle"
  )
  const [msg, setMsg] = useState("")
  const [allowed, setAllowed] = useState(false)
  const [contactName, setContactName] = useState<string | undefined>()
  const [listName, setListName] = useState<string | undefined>()

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setStatus("loading")
    setMsg("")
    setAllowed(false)
    setContactName(undefined)
    setListName(undefined)
    try {
      const res = await fetch("/api/hs-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      })
      const json = await res.json()
      if (!res.ok || !json?.ok) {
        setStatus("error")
        setMsg(json?.message || "Error al verificar.")
        return
      }
      setStatus("ok")
      setAllowed(Boolean(json.inList))
      setContactName(json?.contact?.name || json?.contact?.email)
      setListName(json?.list?.name)
      setMsg(
        json.message ||
          (json.inList ? "Acceso concedido." : "No perteneces a la lista.")
      )
    } catch {
      setStatus("error")
      setMsg("Error de red.")
    }
  }

  return (
    <main
      style={{
        maxWidth: 520,
        margin: "40px auto",
        fontFamily: "system-ui, sans-serif",
      }}
    >
      <h1>Demo: Gate por Lista de HubSpot</h1>
      <p>
        Introduce tu email. Si estás en la lista, verás el contenido protegido.
      </p>

      <form
        onSubmit={onSubmit}
        style={{ display: "grid", gap: 12, marginTop: 16 }}
      >
        <input
          type="email"
          required
          placeholder="tu@email.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          style={{ padding: 10, fontSize: 16 }}
        />
        <button
          type="submit"
          disabled={status === "loading"}
          style={{ padding: "10px 14px", fontSize: 16, cursor: "pointer" }}
        >
          {status === "loading" ? "Comprobando..." : "Comprobar acceso"}
        </button>
      </form>

      {status !== "idle" && <p style={{ marginTop: 12 }}>{msg}</p>}

      {allowed && (
        <section
          style={{
            marginTop: 24,
            padding: 16,
            border: "1px solid #ddd",
            borderRadius: 8,
          }}
        >
          <h3>🎉 Contenido premium</h3>
          {(contactName || listName) && (
            <p style={{ opacity: 0.8, marginTop: 6 }}>
              {contactName ? `Bienvenido/a, ${contactName}. ` : null}
              {listName ? `Lista: ${listName}.` : null}
            </p>
          )}
          <p>
            Si lees esto es porque tu email está en la lista seleccionada de
            HubSpot.
          </p>
        </section>
      )}
    </main>
  )
}
