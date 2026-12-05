# IT Architecture Concept: von der Capability zum Asset

Ein klickbares Konzept, das Enterprise Architecture, CMDB und Asset Management verbindet. Es zeigt den Weg von einer
Business Capability über IT Services (Building Blocks), Standorte und Virtual CIs bis zum einzelnen Asset, inklusive
Lebenszyklus (End of Life) und automatischer Befüllung aus den Werkzeugen des IT-Betriebs.

**Ansehen:** über GitHub Pages, ohne Installation. Einstieg ist die Seite **Konzept**, die Sicht der eigenen Rolle
findet sich unter **Rollen**.

## Die Idee in fünf Schritten

1. **Business Capabilities** kommen vom Business. Sie beschreiben, was das Unternehmen können muss.
2. **IT Services erfüllen Capabilities.** Ein IT Service (Building Block) besteht aus Plattformen, Anwendungen und
   IT Components für Software und Hardware, die den Lebenszyklus tragen.
3. **Services werden für Standorte erbracht, nur Hardware steht in Standorten.** Jeder Service hat einen Scope:
   global, regional oder lokal.
4. **Service-Hardware im Standort ist ein Virtual CI.** Eine Regel bestimmt, welche CIs dazugehören. An ihnen hängen
   Betriebssystem, Software und das Asset.
5. **Automatisch aus dem Betrieb.** Quellen wie Verzeichnisdienste, Endpoint Management, Softwareverteilung, Endpoint
   Protection, Netzwerk und Virtualisierung liefern Rohdaten. Sie werden den Assets zugeordnet, klassifiziert und
   normalisiert.

## Sichten nach Rolle

| Rolle | Ansicht |
|---|---|
| Unternehmensleitung, CIO, CFO, Bereichsleitung | Management-Cockpit: Capabilities, Risiken, Initiativen, Kosten, Verträge |
| Leitungen der IT-Bereiche (Infrastruktur, Cloud, Daten, Engineering, Manufacturing) | Bereichssicht: Services, Anwendungen, Lebenszyklus-Risiken, Initiativen |
| Enterprise Architecture | Konzept, Metamodell, Capabilities je Standort, Lifecycle |
| Service Owner | Service-Katalog und Sicht je IT Service |
| Asset Management, ITSM, Governance, Security, Software Asset Management, Einkauf | Betrieb und Governance |
| IT-Leitung Standort | Standortseite mit eigener Verantwortung |
| Abteilungsleitung, User | Organisation und Abteilungen, Mein Arbeitsplatz |

## Zeitreise und Strategie

- **Zeitreise 2010 bis heute:** Simulation der Umgebung mit Wachstum und Schrumpfung (±10 % je fünf Jahre), Hardware-Zyklen,
  Betriebssystem- und Versionswechseln. Jeder Wechsel ist als Architecture Decision Record begründet, echte Ereignisse seit 2010 stehen daneben.
- **Strategische Szenarien bis 2036:** Laptops bis zum Ausfall, Produktions-Clients auf Langzeit-Kanälen, Wechsel der
  Virtualisierungsplattform, längere Server-Laufzeit. Jeweils mit Kennzahlen je Jahr und einem vorgeschlagenen ADR.
  Preise und Raten sind Modellannahmen.

## Hinweise

- Alle Daten sind fiktiv und simuliert. Personen erscheinen nur als Rollen.
- Die Werkzeuge werden neutral benannt: EAM-Tool, CMDB, Asset Management Tool.
- Lebenszyklusdaten der Software stammen von [endoflife.date](https://endoflife.date) (Snapshot).
- Die Auswertungen sind für drei Stichtage vorberechnet: 05.12.2026, 01.02.2027 und 31.12.2027. Umschalten oben rechts.
- Statische Fassung: Große Listen werden im Browser gefiltert. Filter auf vorberechneten Seiten funktionieren
  jeweils einzeln.
- Die Seite zeigt nur an und speichert nichts.
