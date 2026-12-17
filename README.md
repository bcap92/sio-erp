# SIO ERP

Neues All-in-One-System der SIO AG: Auftragsabwicklung, COVER, Materialwirtschaft, Zeiterfassung und Maschinenanbindung.

- Architektur: [`docs/architektur.md`](docs/architektur.md)
- Entscheide: [`docs/adr/`](docs/adr/)
- Offene Fragen: [`docs/offene-fragen.md`](docs/offene-fragen.md)
- Regeln für die Entwicklung mit Claude: [`CLAUDE.md`](CLAUDE.md)

## App lokal testen

Mit Docker Desktop: siehe [`docs/lokal-testen.md`](docs/lokal-testen.md).

## Entwickeln

```bash
pnpm install
pnpm typecheck
pnpm test
```

Voraussetzungen: Node.js 22, pnpm 10.
