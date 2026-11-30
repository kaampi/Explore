# Vem gör vad i Explore

Beslutat 24 november 2026. **Ändrat 30 november 2026: hela Explore ägs av Claude-spåret.** Claude designar och granskar, Sonnet bygger, och det gäller alla områden nedan, även guiden, AI-hjälpen i Storyboard, cut-scenes och sparandet. ChatGPT-spåret (Sol, Astra) arbetar framöver med Write, Comic och Audiobook. **Claude Opus är i första hand den som granskar och godkänner** Sonnets arbete. Viss korskontroll kan ske via Astra om Opus vill det. Sonnet ser Opus som kontrollant.

Produktägaren bestämmer vad som görs och samordnar mellan apparna. Ingen ändrar i en annan apps kod utan att gå via produktägaren (se "Integrationer mellan apparna").

Dokumentet beskriver fortfarande områdena och gränserna mellan dem. Kolumnen "Tidigare" visar vem som ägde ett område före ändringen, för den som läser äldre PR:er och granskningar.

## Varför

Fram till 30 november arbetade två spår i samma kod. Den 22 november ändrade en PR om AI i världsutforskning (#66) spelvyn, och ett test för mobil i det andra spåret slutade fungera. Ingen märkte det, eftersom webbläsartesterna hoppades över. Guiden skapar redan Storyboard, och nästa steg är att Storyboard ska kunna öppna guiden. Då måste det vara tydligt var gränsen går.

## Områden

| Område | Ägare | Tidigare | Filer |
| --- | --- | --- | --- |
| Guiden "Skapa med guide", med AI-hjälp och bildförslag | Claude | ChatGPT | `src/ui/studio/AdventureGuide.tsx`, `Guide*.tsx`, `adventure-guide.css`, `guidePlaytest.ts`, `src/library/guide*.ts`, `adventureGuidePlan.ts`, `buildGuideAdventure.ts` |
| AI-hjälp i Storyboard: panelen, AI-anropen och sparandet för Fördjupa, Fortsätt och Utveckla texten | Claude | ChatGPT | `src/ui/studio/assist/`, enligt `storyboard-ai.sv.md` |
| Cut-scenes: studion och spelaren | Claude | ChatGPT | `src/ui/cutscenes/`, och filmformatet enligt `cutscenes.sv.md` |
| Sparande med kontroll av samtidiga ändringar | Claude | ChatGPT | kontrollen i `IndexedDBRepository.ts` och `CampaignStudio.tsx` från G3 |
| Storyboard: ritytan, kopplingarna, lägena, Ordna och verktygsraden | Claude | Claude | `StoryboardCanvas.tsx`, `PlayableStoryboard.tsx`, `storyboardRouting.ts`, `storyboardArrange.ts`, `storyboardReadiness.ts` |
| AI-hjälp i Storyboard: ingångarna, de streckade förslagen på ritytan, `AuthoringPatch` och motorns kontroller | Claude | Claude | `authoringPatch.ts`, `authoringChecks.ts`, `placeNewScenes`, enligt `storyboard-ai.sv.md` |
| Spelvyn, med teman och ornament | Claude | Claude | `src/ui/play/`, `PlayWorkspace.tsx`, `EncounterPanel.tsx`, `src/ui/themes/` |
| När en cut-scene spelas: utlösare, platsen i spelvyn och flaggor efteråt | Claude | Claude | enligt `cutscenes.sv.md`. Spelaren själv ägdes tidigare av ChatGPT och hör nu också till Claude. |
| Spelmotorn: tillstånd, handlingar, slag, strid och utfall | Claude | Claude | `src/game/`, `src/state/`, `src/session/` |
| Regelverk, värden och "Utfall som ändrar värden" | Claude | Claude | `RulesetStudio.tsx`, `genreRulesets.ts`, `exampleRulesetTexts.ts` |
| Palett, gemensamma komponenter och appens ram | Claude | Claude | `tokens.css`, `src/ui/components/`, `controls.css`, `menu.css`, `ExploreNavigation.tsx` |
| Uppdateringar och byggflöden | Claude | Claude | `.github/workflows/`, `UpdateProvider.tsx`, `CheckUpdates.tsx` |

Ett område som saknas i tabellen tillhör ingen. Då bestämmer produktägaren innan någon börjar.

## Integrationer mellan apparna

**Explore-sidan äger Claude-spåret:** vad Explore skickar och tar emot, förhandsvisningen, den utgående kön och lagringen i Explore. Det gäller även första Codex-integrationen (Free play till Write) enligt [utvecklingsplanen](utvecklingsplan-explore.sv.md).

Kräver en ändring något av **Write, Comic, Audiobook** eller Codex-transporten, tas det gemensamma beslutet via produktägaren. Sonnet ändrar inte i dessa appar, och skriver i stället ett kort förslag: vad Explore behöver, formatet och vem som skriver respektive läser det. Förslaget går via produktägaren till den berörda appens ägare innan något byggs. Formatreglerna nedan gäller även för det som delas mellan appar.

## Gemensamma filer

Alla områden delar de här filerna. Prefixen och reglerna nedan behålls, så att ändringar i olika områden inte krockar:

- **`LanguageProvider.tsx`:** lägg nya texter i ett eget block med områdets prefix, till exempel `cg…` för guiden, `cs…` för cut-scenes och `rss…` för regelverk. Ändra inte ett annat områdes texter i förbifarten. Lägg nya nycklar sist i ditt block, så att konflikterna blir små.
- **`styles.css`, `App.tsx` och `HomeScreen.tsx`:** lägg till, men skriv inte om någon annans regler eller komponenter. Ny stil för ett område hör hemma i områdets egen CSS-fil.
- **`LibrarySchema.ts` och `EncounterSchema.ts`:** se nästa avsnitt.

## Äventyrsformatet

Både guiden, Storyboard och spelmotorn läser och skriver samma äventyr. Därför gäller samma regel som för filmformatet:

1. **Formatet får bara utökas.** Nya fält är valfria. Ett fält som finns byter aldrig betydelse, namn eller typ.
2. **Okända fält följer med.** Kod som läser ett äventyr och sparar det igen behåller fält den inte känner till. Varje sparväg har ett test som visar det: guiden, Storyboard och import av biblioteket.
3. **Ändringar meddelas innan de byggs.** Den som behöver ett nytt fält skriver ett kort förslag: fältet, typen, vem som skriver det och vem som läser det. För fält som delas med en annan app går förslaget via produktägaren till den appens ägare innan något byggs.
4. **Märk PR:en.** En PR som ändrar formatet har "Format:" först i titeln.

Nästa kända ändring är "Utfall som ändrar värden", där en följd kan ändra ett värde i regelverket. Guiden ska läsa och behålla de nya fälten i samma veva.

## Guiden och Storyboard

### I dag

Guiden skapar ett nytt äventyr med scener, handlingar, följder och scenutkast. Storyboard visar och redigerar det som vilket äventyr som helst.

### Gränsen

| | Storyboard | Guiden |
| --- | --- | --- |
| Scenernas lägen på ritytan | Bestämmer alltid | Sätter aldrig läget för en scen som redan finns |
| Kopplingarnas utseende, sidor och etiketter | Bestämmer | Rör inte |
| Innehållet: scener, handlingar, följder, villkor | Redigerar för hand | Skapar och ändrar efter författarens godkännande |
| Knapparna som öppnar guiden från Storyboard | Var de sitter och hur de ser ut | Vad som händer när de används |
| Guidens panel, frågor, förslag och förhandsvisning | Rör inte | Bestämmer |

**Nya scener:**
- I ett helt nytt äventyr får guiden placera scenerna. Lägena ska ligga på Storyboards rutnät på 20 px. Den rena funktionen `arrangeStoryboard` får användas för det.
- När guiden lägger till scener i ett äventyr som redan finns, lämnar den läget tomt. Storyboard placerar de nya scenerna nära scenen de utgår från och flyttar inga befintliga scener.

### När Storyboard ska kunna öppna guiden

Fördjupa scenen, Fortsätt härifrån och Utveckla texten beskrivs i `storyboard-ai.sv.md`, med gränssnittet:

- `openAssist(...)`: Storyboard öppnar panelen.
- `previewAssist(...)`: panelen visar förslag streckade på ritytan. Storyboard ritar dem men sparar ingenting.
- `onAssistClose(...)`: exakt en gång när panelen stängs. Storyboard läser in äventyret igen och placerar nya scener.

Förslagen beskrivs som en `AuthoringPatch`, som bara lägger till. Formatet och funktionen `applyPatch` ägs av Claude-spåret.

## Innan något slås ihop

1. **Hela testsviten, även webbläsartesterna** i `tests/browser/`. Ett test som hoppas över räknas som ej kört.
2. **Ett prov i webbläsaren** för det man har ändrat, med skärmbilder i PR:en.
3. **Rebase mot `main`** samma dag som sammanslagningen.
4. **Om en ändring rör en annan app** (Write, Comic, Audiobook eller Codex-transporten), även bara en rad, nämner PR:en det, och produktägaren tar det gemensamma beslutet innan sammanslagning.

Om en ändring i Explore går sönder något i en annan app, meddelar den som upptäcker det produktägaren. Appens ägare rättar det.

## Aktuell arbetskö

[Utvecklingsplanen för Explore](utvecklingsplan-explore.sv.md) samlar aktuell ordning, prov och överlämningar för guiden, Storyboard och Codex-integrationen. Områdesägandet ovan gäller fortsatt. För nya områden, däribland idéleveransen till Write, utser produktägaren ansvarig innan bygget startar.
