"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function AnmeldeFormular({ microsoft }: { microsoft: boolean }) {
  const router = useRouter();
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);

  return (
    <div className="mt-8 flex flex-col gap-8">
      {microsoft && (
        <button
          type="button"
          className="rounded-md bg-neutral-900 px-4 py-2 text-white"
          onClick={() => authClient.signIn.social({ provider: "microsoft", callbackURL: "/" })}
        >
          Mit Microsoft 365 anmelden (Büro)
        </button>
      )}
      <form
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setFehler(null);
          setLaeuft(true);
          const f = new FormData(e.currentTarget);
          const { error } = await authClient.signIn.username({
            username: String(f.get("benutzername") ?? "").trim().toLowerCase(),
            password: String(f.get("passwort") ?? ""),
          });
          setLaeuft(false);
          if (error) setFehler("Benutzername oder Passwort falsch.");
          else router.push("/");
        }}
      >
        <p className="text-sm text-neutral-600">{microsoft ? "Oder mit Benutzername (Montage):" : "Anmeldung mit Benutzername:"}</p>
        <input name="benutzername" autoComplete="username" placeholder="Benutzername" required className="rounded-md border px-3 py-2" />
        <input name="passwort" type="password" autoComplete="current-password" placeholder="Passwort" required className="rounded-md border px-3 py-2" />
        <button type="submit" disabled={laeuft} className="rounded-md border px-4 py-2">
          Anmelden
        </button>
        {fehler && <p className="text-sm text-red-700">{fehler}</p>}
      </form>
    </div>
  );
}
