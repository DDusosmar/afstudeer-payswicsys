<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

<p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>

# BNETS Central Clearing & Settlement System (PaySwiCsys) - Backend

Dit is de repository van de **NestJS Backend API** voor de BNETS Clearing Engine (PaySwiCsys). Het systeem is ontworpen voor het verwerken van interbancaire transacties, het berekenen van netto posities (netting) per bank en het finaliseren van settlements ten behoeve van de Centrale Bank.

---

## 🚀 Het Ontwikkelproces & Architectuur Transitie

Tijdens de realisatie van dit project is de applicatie-architectuur ingrijpend geoptimaliseerd om de stabiliteit en schaalbaarheid te garanderen.

### 1. Probleemanalyse (Monolithische frictie)
In de eerste fase waren de React-frontendcomponenten (`.tsx` schermen) direct binnen de `src/` map van dit NestJS-project geplaatst. Dit leidde tot kritieke build-fouten:
* **TypeScript JSX Compiler Error (TS17004):** De NestJS backend is geconfigureerd voor server-side Node.js code en weigerde HTML-achtige syntax te compileren zonder de juiste compiler-flags.
* **Script Mismatches:** Scripts voor de frontend (`npm run dev`) botsten met de opstartlogica van de backend.

### 2. De Oplossing: Separation of Concerns (SoC)
Om dit op te lossen is het project rigoureus opgesplitst in een ontkoppelde **Full-Stack architectuur**:
* **Backend (`nw` - deze repo):** Een pure NestJS REST API aangedreven door Prisma ORM en aangesloten op de database.
* **Frontend:** Een onafhankelijke React SPA (Single Page Application) aangedreven door Vite en Tailwind CSS.

### 3. CORS & API Integratie
Om communicatie tussen de frontend (`port 5173`) en deze backend (`port 3000`) mogelijk te maken, is **Cross-Origin Resource Sharing (CORS)** geactiveerd in `main.ts`. De API stelt nu de volgende vitale endpoints beschikbaar voor de frontend-operator:
* `GET /api/clearing/transactions` - Haalt de 50 nieuwste transacties op voor de monitor.
* `GET /api/clearing/sessions` - Vraagt de actuele clearing-sessies en netting-kaarten op.
* `POST /api/clearing/run-pipeline` - Triggert de volledige back-end cyclus: *Genereer mock-data ➡️ Voer Clearing uit ➡️ Finaliseer Settlement & Rapporten*.

---

## 🛠️ Project Setup

Zorg ervoor dat je de afhankelijkheden installeert voordat je de server start:

```bash
$ npm install

