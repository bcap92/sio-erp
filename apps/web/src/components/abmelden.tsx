"use client";

import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function Abmelden() {
  const router = useRouter();
  return (
    <button
      type="button"
      title="Abmelden"
      aria-label="Abmelden"
      className="h-8 w-8 border-0 bg-transparent p-0 text-neutral-500 shadow-none hover:bg-black/5 hover:text-neutral-800"
      onClick={async () => {
        await authClient.signOut();
        router.push("/anmelden");
      }}
    >
      <svg viewBox="0 0 20 20" className="mx-auto h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
        <path d="M8 4H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3M12 6l4 4-4 4M16 10H8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
