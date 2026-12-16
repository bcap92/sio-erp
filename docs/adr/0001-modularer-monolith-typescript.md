# ADR 0001: Modularer Monolith in TypeScript

Stand: entschieden 16.12.2026 (Phase 3)

## Entscheid
Eine Web-App (Next.js, React, TypeScript strikt) mit klar getrennten Modulen statt Microservices.

## Gründe
- Eine Person entwickelt mit Claude: eine Sprache, ein Repository, wenige bewegliche Teile.
- TypeScript ist weit verbreitet; Claude und externe Prüfer arbeiten damit zuverlässig.
- Gleicher UI-Baukasten (Tailwind, shadcn/ui) wie der Lovable-Konfigurator.

## Folgen
Module sprechen nur über exportierte Funktionen miteinander. Ein Modul kann später herausgelöst werden.
