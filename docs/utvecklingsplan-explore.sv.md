# Utvecklingsplan för kaampi Explore

30 november 2026 · Planförslag till produktägaren · Revision 3 förtydligar återställningskravet och revision 4 AI-frihet och datasuveränitet för RC2. Avstämd mot Explore på `main` vid `ab5ab52` och *kaampi 2.0 – Strategic Direction & Development Plan* från samma datum.

## Vad vi vill att användaren ska kunna göra

**Författaren** öppnar Free play, provar vad som händer om Sam ger Emma halsbandet och sparar en användbar replik. Explore ska ge värde redan här. Med godkänd Codex-anslutning ska författaren senare kunna skicka idén till Brainstorm i sitt befintliga Write-manus.

**Äventyrsskaparen** skriver en spelbar öppning i guiden, provar den och bygger vidare scen för scen i Storyboard. Äventyret ska på sikt gå att överlämna till en annan spelare. Beskriv Free play som ett tillgängligt författarverktyg. Märk fristående spel och itch.io-export som planerad utveckling tills ett exporterat spel faktiskt har provats utanför Explore.

Vi använder två arbetsköer. Lokala förbättringar kan släppas på Explores egen rytm. För Codex gäller **BUILD** för etapp 0–2 och milstolpe A, med separat definition och godkännande av varje etapp före implementation. **ENABLE** bevarar möjligheten till B, C och D. **EXPLORE LATER** samlar längre perspektiv. Mats beslutar om prioritet och ägare. Hela Explore ägs av Claude-spåret sedan 30 november; fördelningen av kodområden och integrationsregeln finns i [ägarbeslutet](ownership.sv.md).

## 1. Nästa leveranser i Explore

| Ordning | Uppdrag och ägare | Klart när |
|---|---|---|
| 1. Få nya guiden till testarna | Sonnet har tagit över [#89](https://github.com/kaampi/Explore/pull/89) efter Sol (senaste revision från Sol: `d010363`, [verify och test-windows](https://github.com/kaampi/Explore/actions/runs/46399846428) gröna) och rättar lång text, återgång till rätt skrivfält och tydlig handling när en följd skrivs. Hela guiden ägs nu av Claude-spåret. | I 1280 × 800 kan man läsa sista stycket och handlingarna, återvända till steg 6 och se om följden gäller ”Ge” eller ”Behåll”. Bara **Använd förslaget** ersätter utkastet. Loggan och återöppning bevarar texten. När revisionen är godkänd läggs den på main för Mats och speltestaren. |
| 2. Prova den riktiga öppningen | Mats och speltestaren provar på det nya bygget från main. Sonnet tar guidens återkoppling och fel i Storyboard eller spelvyn. | Utan instruktion om knappar: skriv två första intryck av Emma, jämför dem, spara ett och provspela. Notera var testaren tvekar. Upprepa skrivning och provspel med AI frånkopplad. |
| 3. Färdigställ personer, bild och ljud per scen | Scenpersoner steg 1–3 finns på main via [#86](https://github.com/kaampi/Explore/pull/86). Efter provet av steg 3 tar Sonnet lokalt scenmedia i spelvyn och därefter i Storyboard, steg 4–5. Efter provet av steg 5 tar Sonnet guidens steg 6 via den gemensamma sparvägen. | Emma står i öppningen, spindeln först i scen två. Ett lyckat val visar spindeln och spelar upptäcktsljudet en gång. Efter återöppning består upptäckten. Ett misslyckat val lämnar henne dold. [Byggordning och återprov](scene-cast-media.sv.md) |
| 4. Bygg vidare från Storyboard | Sonnet bygger nästa avgränsade paneluppgift mot det befintliga kontraktet, med ritytan och ingångarna från [#72](https://github.com/kaampi/Explore/pull/72) och [#78](https://github.com/kaampi/Explore/pull/78). Första föreslagna provet är **Fortsätt härifrån** från en vald scen. | En ny scen kan förhandsvisas, förkastas eller sparas med sin koppling. Övriga scener behåller sina lägen. Författaren kan provspela den godkända ändringen utan AI. [Panel och ägargräns](storyboard-ai.sv.md) |

När ett nytt äventyr får en fråga om regelverk ska den använda de regelverk som faktiskt finns i biblioteket. Sonnet äger både hur frågan ställs i guiden och reglernas betydelse i motorn. Mats prioriterar det arbetet efter guideprovet. Det kan då avgöras om frågan hjälper författaren före första scenen eller passar bättre när öppningen provspelas.

Lokala referenskort och porträtt fortsätter enligt det befintliga beslutet. Fält och versionshantering finns på main via [#83](https://github.com/kaampi/Explore/pull/83), och guidens B2-bildflöde via [#77](https://github.com/kaampi/Explore/pull/77). Den öppna [#80](https://github.com/kaampi/Explore/pull/80) gäller dokumentation. Stäm av texten mot dagens format före eventuell sammanslagning.

### Egen rättning i Explore: importerad författarkunskap i spelarens AI

Prioritera en separat rättning före milstolpe B. En karaktärs importerade Story Bible-fakta blir lore med tom nyckelordslista. Vid sessionsstart kan sådana poster bli aktiva kontextlager för modellen. Författarens beslut att kopiera ett kort behöver därför hållas isär från tillstånd att använda dess innehåll i en spelarsynlig AI-replik. [Import av fakta](../src/integrations/coreBible.ts) · [Sessionsstart](../src/session/createSession.ts) · [Sammanställning av AI-kontext](../src/context/ContextEngine.ts)

Mats utser ägaren för import-/kontextgränsen. Föreslaget uppdrag till Sonnet är att följa det faktiska modellunderlaget i Free play och de övriga spelarvägar som använder importerad kunskap. Behåll uppgifterna på författarens kort. Låt det berörda innehållet bli tillgängligt för spelarens AI först efter ett uttryckligt val för det syftet. Vid import eller uppdatering av ändrad text måste valet avse rätt innehåll. Kontrollera även importerade beskrivningsfält och redan skapade kontextlager i äldre sparningar.

**Återprov:** Ge Emma en särskiljande hemlighet i Story Bible. Importera henne och inspektera meddelandena till en simulerad modell i ett nytt och ett återöppnat samtal. Hemligheten ska saknas i författarunderlaget som förs vidare till spelarsvaret tills författaren tillåter den; efter tillstånd ska det valda faktumet kunna användas. Kortet och tidigare samtalshistorik ska bevaras. Provet använder en hemlighet som aldrig skrivits i samtalet. Att en modell kan få underlaget är belagt i koden; ett faktiskt röjande för en spelare har inte verifierats.

## 2. Första Codex-integrationen: en Free play-idé till Write

| Etapp | Ansvar och leverans | Underlag för godkännande |
|---|---|---|
| 0 · RC2 och inventering | Codex-gruppen konsoliderar RC2. Explore redovisar idé, utdrag, lagring och befintlig export. Write redovisar mottagande manus och kort. Mats utser en ägare för Explores idévy och leveranskö. | Dokumenterad betydelse för befintliga v1-ID:n och nya mottagar-/leverans-ID:n. Omfattning, ägare och prov överenskomna före byggstart. |
| 1 · Dataskydd | Varje app beskriver vad dess backup faktiskt kan återställa. Explore provar berörda data med två gamla samtal, en sparad idé och dess utdrag. Write och Codex ansvarar för sina återställningsvägar. | Ursprungligt arbete går att öppna efter återställning på annan installation. Alla datatyper som milstolpe A använder eller introducerar har en verifierad återställningsväg ([EXP-DP-01](#exp-dp-01--local-creative-recovery)). Synliga begränsningar får bara gälla data utanför A:s beroenden. I dag omfattar Explores biblioteksexport v3 varken samtal eller idéer. |
| 2 · Minsta gemensamma kontrakt | Codex äger godkända mottagare, behörighet, leverans och status. Explore äger exakt förhandsvisning och beständig utgående kö. Write äger import till valt manus, kortets lokala ID och kvittot. | Samma leverans kan skickas igen efter avbrott. Rätt mottagare kan identifieras efter återställning. En avsiktlig kopia av ett manus går att skilja från originalet. Äldre Codex fungerar fortsatt med v1. |
| A · Creative Discovery | Explore skickar bekräftad titel, beskrivning och valda repliker. Write öppnar det mottagna kortet eller visar en tydlig väg till det. | Författaren hittar sin redigerbara idé i rätt befintligt manus. Båda Free play-samtalen kan återupptas. Befintlig filexport finns kvar för fristående användning. |

### Tre beslut som behövs i RC2 före definitionen av A

1. **Mottagarens identitet.** Dokumentera v1-semantiken: katalogens `workspaceId` anger vilken arbetsyta som läses, `recordId` vilken publicerad post som hämtas och `projectId` matchas mot Writes `sourceBookId` (bok-ID). Write och Codex fastställer en beständig referens till mottagarmanuset utan krav på delat manuskript eller gemensamt Creative Project. Beskriv hur en återställd bok känner igen tidigare leveranser och hur en avsiktlig kopia får egen mottagaridentitet. Prova även två manus med samma titel.
2. **Täckning och återställning.** Ange per app och format vilka data som kan återskapas. Explore ansvarar för idé, utdrag, fryst leverans och utgående kö; Write för kortet och beständig koppling mellan leverans-ID och kort-ID; Codex för leveransstatus och mottaget kvitto. Dokumentera särskilt vad som händer om en part återställer en äldre kopia efter att en annan part hunnit importera. För varje datatyp som A använder eller introducerar ska etapp 1 ange en **verifierad återställningsväg**. En synlig begränsning är inte ett alternativ för dessa datatyper, utan får bara användas för data utanför A:s beroenden och bara om befintliga data inte äventyras (se [RC2 – Förtydligande av återställningskrav](#rc2--förtydligande-av-återställningskrav)). En markering ”ingår inte” beskriver täckningen men räknas inte som återställning. Kalla dagens `ai-sandbox-library` **biblioteksexport** i användartexten och bevara formatmarkören för äldre filer. Skilj ljudfiler från röstinstruktioner och mediereferenser i täckningsmatrisen.
3. **Utdragens identitet.** Explore sparar redan en kopia av valda repliker när idén fångas. Utdragen har talare, roll, turnummer och text men saknar eget ID. Föreslaget kontrakt: tilldela även äldre utdrag stabila, opaka ID:n senast när idérevisionen för första gången förbereds för leverans. Spara dessa, revisionen, exakt godkänd titel, beskrivning och de valda textkopiorna tillsammans med köposten före första sändningsförsöket. Ett återförsök använder samma ID:n och innehåll. Turnumret anger ursprung. Ändra eller ta bort källsamtalet efter köläggning och kontrollera att Write ändå får exakt det förhandsvisade urvalet.

### RC2 – Förtydligande av återställningskrav

#### Obligatorisk återställningsbarhet

Samtliga datatyper som milstolpe A använder eller introducerar ska omfattas av en verifierad återställningsväg innan milstolpen godkänns för release.

En dokumenterad eller synlig begränsning är inte ett alternativ till återställningsbarhet för dessa datatyper.

Synliga begränsningar får endast användas för data utanför den aktuella milstolpens beroenden, förutsatt att befintliga data inte äventyras.

#### EXP-DP-01 – Local Creative Recovery

**Klassificering:** BUILD

**Ansvarig:** Explore

**Utvecklingsetapp:** Data Protection Foundation

Explore ska implementera lokal export och återläsning av sparade idéer och tillhörande källutdrag med bevarade identiteter.

Återställning ska verifieras på en annan installation.

När milstolpe A introducerar leveransköer, leveranspaket, operations-ID:n och leveransstatus ska motsvarande datatyper samtidigt omfattas av återställningsmekanismen.

Write ansvarar för återställning av importerade Brainstorm-kort, importkvitton och mottagarmappningar.

Codex ansvarar för återställning av den gemensamma leveransjournalen.

#### Avgränsning

Fullständig backup av Explores samtal, spelomgångar och ljud är en separat produktförbättring, såvida dessa data inte utgör nödvändiga beroenden för aktuell implementation.

Befintliga samtal och spelomgångar ska alltid skyddas och verifieras vid migrationer som påverkar deras lagring.

En redan sparad idé ska kunna återställas och överföras utan tillgång till sitt ursprungliga samtal.

Ingen fullständig ny Codex-backupintegration krävs för milstolpe A.

#### Releasegrind

Milstolpe A får inte godkännas innan återställning av berörda kreativa data, leveranser och importkvitton har verifierats.

Återställning av en äldre backup ska inte orsaka automatiska dubbletter, oavsiktliga omsändningar eller felaktiga besked om att ett tidigare importerat objekt fortfarande finns kvar.

### RC2 – AI Freedom & Data Sovereignty: slutliga förtydliganden

#### 1. Utan AI / Without AI

Läget Utan AI ska förhindra generativa AI-anrop inom appens funktionalitet, inklusive automatiska bakgrundsanrop, sammanfattningar, faktainsamling och genererade förslag.

Varje specialistapp ska definiera ett representativt kreativt arbetsflöde som kan genomföras och verifieras med generativ AI avstängd.

Detta innebär inte att enskilda funktioner vars natur förutsätter AI måste fungera utan AI.

#### 2. Definition av lokal och extern AI-behandling

Klassificeringen av AI-behandling ska baseras på var informationen behandlas, inte enbart på den konfigurerade anslutningens adress.

En lokalt konfigurerad anslutning som enligt tillgänglig information vidarebefordrar material till en extern tjänst ska omfattas av reglerna för extern AI-behandling.

Appen ska tydligt skilja mellan känd lokal behandling, känd extern behandling och behandling vars fortsatta informationsflöde är okänt.

Om materialet kräver lokal behandling och anslutningens lämplighet inte kan fastställas ska materialet inte överföras.

Ingen automatisk övergång till extern AI är tillåten.

Fullständig teknisk övervakning av externa servrars vidarebehandling ingår inte i den aktuella implementationen.

#### 3. Okända eller saknade användningsrestriktioner

Importerat material får användas i ett AI-anrop först när mottagaren kan fastställa att just den behandlingen är tillåten.

Saknad eller okänd AI-policy innebär inte tillåtelse till AI-behandling.

Okända restriktioner ska bevaras vid lokal sparning, återställning och vidare överföring.

En klient som inte kan bevara en okänd restriktion ska inte utföra en operation som förstör eller försvagar den.

Tillåten lokal läsning och redigering ska inte automatiskt blockeras enbart för att AI-policy saknas.

**Explores ställning** (beslutat av produktägaren 30 november): Regeln om saknad policy gäller material som tas emot via de nya kontrakten, med början i milstolpe A. Material som Explore redan har hämtat från Write via v1 (karaktärer, platser, föremål, grupper och scenutkast) behåller dagens beteende med lokal AI. Det skickas aldrig automatiskt till extern AI. Spoilerfrågan för importerad lore hanteras separat i Explores egen rättning.

#### 4. Milstolpe A

Creative Exchange ska kunna genomföras helt utan generativ AI.

Användaren ska före sändning kunna granska exakt vilken titel, beskrivning och vilka källutdrag som överförs.

Mottagaren får endast tillgång till bekräftat material. Bortvalda utdrag får inte oavsiktligt följa med genom sammanställd beskrivning, metadata eller åtkomliga ursprungsreferenser.

Import innebär inget automatiskt godkännande av AI-behandling.

Mottaget material ska hållas utanför otillåtna AI-anrop även när användaren senare aktiverar en AI-motor.

Detta ska verifieras genom konkreta acceptansprov.

#### 5. Avgränsning

Ingen generell AI-policyeditor, central AI Gateway eller avancerad gemensam kontextmotor krävs för milstolpe A.

Nya Cloud AI-integrationer kräver separata produktbeslut inom respektive specialistapp.

Befintlig utvecklingsordning för kaampi 2.0 kvarstår.

**Local First. User Controlled.**

**Gemensamt acceptansprov för A**

1. Prova ”Ge Emma halsbandet” och ”Behåll halsbandet” i två samtal. Spara en idé med två utdrag. Ändra urvalet till ett utdrag inför sändning. Kontrollera också titeln och beskrivningen, eftersom Explore kan ha fyllt dem med text från båda replikerna. Förhandsvisning, skickat material och vad Write får hämta ska stämma överens.
2. Välj ett redan befintligt, godkänt manus. Leveransen fungerar utan projektkoppling, gemensam karaktär eller AI-anrop. Projektets gemensamma fakta förblir oförändrade. Prova en nekad mottagare och verifiera att inget innehåll blir tillgängligt där.
3. Skicka när mottagaren är offline. Starta om Explore. Låt Write importera och avbryt före kvittot. Redigera kortet i Write och återförsök. Ett kort finns kvar med redigeringen bevarad. Om användaren raderat det visas det utfallet utan att kortet återskapas automatiskt. Prova även återställning från en äldre backup: den får inte ge automatiska dubbletter, oavsiktliga omsändningar eller ett felaktigt besked om att ett tidigare importerat objekt fortfarande finns kvar (releasegrind ovan).
4. **AI-frihet och urval** (se [AI Freedom & Data Sovereignty](#rc2--ai-freedom--data-sovereignty-slutliga-förtydliganden)). Genomför hela flödet med generativ AI avstängd, utan automatiska bakgrundsanrop. Välj bort ett utdrag och kontrollera att det inte följer med genom den sammanställda beskrivningen, metadata eller åtkomliga ursprungsreferenser. Importera ett kort, aktivera sedan en AI-motor och kontrollera att det mottagna materialet inte används i något AI-anrop. Ett okänt användningsvillkor ska bevaras vid sparning, återställning och vidare överföring.
5. Mats och speltestaren använder flödet med ett riktigt manus. Anteckna om de hittar kortet, använder idén och väljer flödet igen framför manuell kopiering. Därefter beslutar produktägaren tillsammans med berörda appägare om nästa steg ska fortsätta, förenklas, pausas eller flyttas.

**Arbetsfördelning i Explore.** För A äger Sonnet Explore-sidan: förhandsvisning och sändning från idévyn, den utgående kön och lagringen. Det gäller hela Explore sedan 30 november ([ägarbeslutet](ownership.sv.md)). Kräver något Write, Comic, Audiobook eller Codex-transporten tas det gemensamma beslutet via Mats. Write-teamet äger Brainstorm och Codex-teamet äger transporten. Claude Opus granskar och godkänner återprov och sparvägar; korskontroll via Astra sker om Opus vill det.

## 3. Vad som ändras i tidigare planer

| Tidigare plan | Reviderat beslut |
|---|---|
| Fas 6 i den äldre handlingsplanen tar upp import från manuskript, gruppimport och scenutkast. | Dessa v1-vägar har implementation i Explore och blir regressionsfall. Nästa gemensamma leverans går i andra riktningen, från Explore till Write. |
| Delade bildstilar och referenskort skulle tas upp när guiden var klar. | Lokala kort, val av utseende och bildförslag har fortsatt produktvärde. Vidareutveckling av Codex-kopplingen (inklusive `codexCardRef`), hämtning från Codex, delade stilar och skydd av publicerade filversioner hör till **ENABLE C**, efter utvärdering och nytt beslut. |
| Gemensamma karaktärer och röster ingick i den långsiktiga produktplanen. | **ENABLE B** gäller en gemensam Emma med granskning av lokala och inkommande ändringar. **ENABLE D** börjar med ett godkänt, versionslåst ljudprov. Deras infrastruktur beställs när respektive etapp godkänns. |
| Delade miljöer för Write, Explore och Comic. | Bevara ett prov med en versionsbestämd planritning av Emmas värdshus som möjlig utökning av C. Comic kan använda två kameravinklar och Write samma plan för att bedöma en scen. Avancerad geometri och 3D hör till **EXPLORE LATER**. |
| Explores tidigare 2.0-plan omfattar att dela och publicera äventyr. | Behåll det som en egen produktkö. Föreslagen ordning är **äventyrsfil → spoilerfri spelimport → fristående webbspel för itch.io**. Första provet är att en annan testare kan importera och spela ett exporterat äventyr offline, utan att egna karaktärer eller pågående sparningar skrivs över. Spelpubliceringen kan prioriteras oberoende av A–D. |

Dialogträd, kartmöten, konsekvenser och alternativa regelsystem finns kvar i Explores produktdiskussion. Mats väljer nästa lokala uppgift utifrån spelproven. Förbättringar av guidens öppningsscen och pålitligheten hos sparade samtal kan släppas så snart de är granskade och testade.

## Underlag

- [Tidigare handlingsplan](../Explore_handlingsplan.sv.md) och [Explore 2.0 i produktkön](TODO.md#explore-20).
- [Befintlig idéexport](idea-export.md), [idémodellen](../src/ideas/IdeaSchema.ts) och [bibliotekets backup](../src/library/libraryBackup.ts).
- [V1-läsning av manuskript](../src/integrations/coreManuscriptReader.ts), [granskning av karaktärer](../src/integrations/coreCharacterUpdates.ts) och [lokala referenskort](reference-card.sv.md).
