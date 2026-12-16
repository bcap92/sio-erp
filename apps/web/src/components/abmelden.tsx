"use client";

import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function Abmelden() {
  const router = useRouter();
  return (
    <button
      type="button"
      className="mt-6 text-sm text-neutral-500 underline"
      onClick={async () => {
        await authClient.signOut();
        router.push("/anmelden");
      }}
    >
      Abmelden
    </button>
  );
}
