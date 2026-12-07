# IT Architecture Concept: from capability to asset

A clickable concept that connects Enterprise Architecture, CMDB and Asset Management. It shows the path from a business
capability via IT services (building blocks), locations and virtual CIs down to the single asset, including the
lifecycle (end of life) and automatic population from the tools of IT operations.

**View it** on GitHub Pages, no installation needed. Start with the **Concept** page; the view for your own role is
under **Roles**.

## The idea in five steps

1. **Business capabilities** come from the business. They describe what the company must be able to do.
2. **IT services fulfil capabilities.** An IT service (building block) consists of platforms, applications and
   IT components for software and hardware, which carry the lifecycle.
3. **Services are provided for locations, only hardware sits in locations.** Every service has a scope:
   global, regional or local.
4. **Service hardware at a location is a virtual CI.** A rule decides which CIs belong to it. Operating system,
   software and the asset hang off them.
5. **Automatically from operations.** Sources such as directory services, endpoint management, software distribution,
   endpoint protection, network and virtualization deliver raw data. It is matched to assets, classified and normalized.

## Views by role

| Role | View |
|---|---|
| Executive board, CIO, CFO, business unit heads | Management cockpit: capabilities, risks, initiatives, costs, contracts |
| Heads of IT domains (infrastructure, cloud, data, engineering, manufacturing) | Domain view: services, applications, lifecycle risks, initiatives |
| Enterprise Architecture | Concept, meta model, capabilities per location, lifecycle |
| Service owner | Service catalog and view per IT service |
| Asset management, ITSM, governance, security, software asset management, procurement | Operations and governance |
| Site IT lead | Location page with own responsibility |
| Department head, user | Organization and departments, my workplace |

## Service layer, cost and compliance

- **Service layer and service management:** business and application services are composed of technology services, with checked
  rules, and a table that splits the work between architecture and service management (portfolio, owner, customers, value streams,
  service level).
- **Cost and KPIs per service and CI:** depreciation and contract share per CI, added up per service, with conformance and open changes.
- **Compliance obligations:** NIS2 and GDPR articles as elements, linked to requirements, services and applications, down to CIs,
  assets and locations.
- **Terms across the standards:** TOGAF, ArchiMate, IT4IT, ITIL/CMDB and asset management side by side.

## History and strategy

- **History 2010 to today:** simulation of the environment with growth and shrinkage (±10 % per five years), hardware
  cycles, operating system and version changes. Every change is justified as an architecture decision record, with real
  events since 2010 alongside.
- **Strategic scenarios to 2036:** ten what-if scenarios, for example laptops run until they fail, production clients on
  long-term servicing channels, a virtualization platform change, longer server lifetime, staged update rings, site
  consolidation and NIS2 evidence from the asset inventory. Each with figures per year and a proposed ADR. Prices and
  rates are model assumptions.

## IT Estate Simulator (game)

`docs/game/` is a browser game on top of the concept: you play the CIO from 2010 to 2026, one quarter per round. Real
events from the catalogue arrive as decision cards, every choice becomes an ADR. You set staff, refresh cycles, standards
(SBB) and migrations, change control, patch rollout, central or local governance, discovery and ITSM process training,
then watch the quarter play out on the world map and on animated site floors, with a layer panel from business
capability down to asset. Design: `specs/2026-12-07-simulation-game-design.md`.

- Regenerate the data: `python tools/game/build_game_data.py tools/game/environment-events-2010-2026.csv`
- Balance check (headless, Node): `node tools/game/smoke.js`
- One-file preview: `python tools/game/bundle.py simulator.html`

## Notes

- All data is fictitious and simulated. People appear only as roles.
- Tools are named neutrally: EAM tool, CMDB, Asset Management tool.
- Software lifecycle data comes from [endoflife.date](https://endoflife.date) (snapshot).
- Evaluations are precomputed for three reference dates: 2026-12-05, 2027-02-01 and 2027-12-31. Switch at the top right.
- Static edition: large lists are filtered in the browser. Filters on precomputed pages work one at a time.
- The site only displays data and stores nothing.
