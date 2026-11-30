# Designbeslut: guiden som ett samtal

Förslag 29 november 2026, version 2 samma dag, och 2.1 efter Astras granskning av #87. Gäller utseendet och texterna i "Skapa med guide", följeslagaren från Write, och hjälpen att skriva med AI i guiden. Guidens frågor, ordning och logik ändras inte.

Version 2.1 ändrar två saker efter Astras granskning: "Ändra förslaget" redigerar förslaget i bubblan utan att röra författarens text, och spelarens perspektiv styr både förhandsvisningen och underlaget till AI.

Version 2 bygger på Astras svar på version 1 och på produktägarens provning av prototypen. Det nya:
- att förhandsvisa är en del av skrivandet, inte en belöning efteråt
- författarens anteckningar hålls isär från det spelaren möter
- Kaamillas repliker följer det författaren gör
- "Utveckla med AI" och "Föreslå en öppning"
- principen att ett knappval aldrig flyttar det som redan finns
- ett användarprov före bygget.

Underlag: den klickbara prototypen *Guiden · klickbar prototyp för användarprov* på canvasen *Explore spelvy – skiss*, version 45. Skisserna *Guiden · ett steg i taget* och *Guiden · nu går det att spela* visar version 1.

## Varför

En ny författare som öppnar guiden möter i dag två lika stora rutor. Den högra är ett långt formulär med rubriker som "Player role", "Existing person as player role" och "Place on an existing map". Alla knappar ser likadana ut, och frågorna klistrar in hela svar ("What does THe fighter who got the neclace encounter …"). Det ser ut som ett arbetsblad, och många blir osäkra på vad de ska göra.

Guiden ska i stället kännas som ett samtal: en fråga i taget, en synlig väg fram till ett spelbart äventyr, och en följeslagare som förklarar. Det roliga uppstår när författaren skriver något, ser vad det gör med scenen och får lust att prova en annan variant. Guiden ska göra den växlingen lätt.

## Grundregler

1. **En fråga i taget.** Frågan är det största på skärmen. Allt annat stödjer den.
2. **Skriv, se, prova igen.** Det författaren skriver syns direkt som spelaren möter det, och går att förhandsvisa när som helst.
3. **Författarens kunskap och spelarens upplevelse hålls isär.** Hemligheter finns i författarens anteckningar och syns aldrig för spelaren.
4. **Ett knappval flyttar aldrig det som redan finns.** Hjälp, förslag och dialoger läggs ovanpå. Inget trycks ner eller krymper.
5. **Enkla ord i hela meningar.** Inga facktermer och inga korthuggna etiketter.
6. **Samma följeslagare som i Write.** Kaamilla, Kaamy eller Kaambot, eller ingen. Det hon säger följer det författaren gör.
7. **Fungerar utan AI.** Följeslagaren säger förskrivna repliker, och exempel finns lokalt. Med AI kan man också få textförslag och prata med henne.

## Skärmens delar

| Del | Var | Innehåll |
| --- | --- | --- |
| Huvud | överst | äventyrets titel, "Allt sparas medan du skriver", och "Stäng guiden" |
| Stegvisare | under huvudet | stegen fram till "Prova spelet" |
| Samtalet | vänster, ungefär 55 % | följeslagaren, frågan, svaret och knapparna |
| Spelarens sida | höger, ungefär 45 % | "Så här möter spelaren det" och, under den, "Mina anteckningar" |

På smal skärm ligger samtalet först och spelarens sida under det. Dagens växling mellan "Guide" och "Spelplan" kan ligga kvar, med de nya namnen "Frågan" och "Spelarens sida".

## Stegvisaren

Stegen följer guidens frågor fram till en spelbar öppning:

| Steg | Fråga i koden | Namn i stegvisaren |
| --- | --- | --- |
| 1 | `idea` | Idén |
| 2 | `role` | Vem spelaren är |
| 3 | `place` | Platsen |
| 4 | `arrival` | Första intrycket |
| 5 | `action` | Något att göra |
| 6 | `outcome` | Vad som händer |
| mål | | Prova spelet |

- **Klart steg:** en bock. **Aktuellt steg:** fylld cirkel med numret. **Överhoppat steg** (`deferred`): en ring. **Kommande steg:** en tunn ring.
- Stegets namn står bara i stegvisaren. Frågan på sidan säger samma sak i en hel mening, så inget upprepas fyra gånger.
- Alla klara och överhoppade steg går att klicka på och öppnar den frågan.
- `direction` ("Vad vill du att spelaren ska uppleva?") är en frivillig fråga mellan idén och spelarrollen. Den räknas inte som ett steg, men visas när guiden ställer den, med texten "En fråga till om idén".
- **När guiden väljer nästa fråga** gäller dagens regler (`nextGuideQuestion`). Stegvisaren visar bara var den frågan ligger.
- **När alla sex är klara** visar stegvisaren "Alla steg klara · Öppningen går att spela". Det är dagens kontroll av om öppningen går att spela som avgör det.

## Frågan

Varje fråga har samma uppbyggnad:

1. **Följeslagaren** med en replik (se nedan).
2. **Frågan, i en hel mening:** "Vad ser och hör spelaren när hen kommer in?" Följeslagaren ställer den i sin pratbubbla. Den är fortfarande stegets rubrik (en `h2`) för skärmläsare och fokus, men det finns ingen stor rubrik utöver den.
3. **En kort hjälptext:** "Skriv som om du berättar för spelaren. Prova gärna flera versioner."
4. **Svarsfältet**, med appens fältstil. Fritext i berättande form visas i samma typsnitt som i spelvyn. Fältet har ingen egen synlig etikett när frågan redan säger vad det gäller. Etiketten finns för skärmläsare.
5. **Hjälp under fältet:**
   - **"✦ Utveckla med AI"**, eller **"✦ Föreslå en öppning"** när fältet är tomt. Den syns bara när AI är ansluten. Se nedan.
   - **"Visa ett exempel"** som en länk. Den fyller i ett exempel som går att ändra, och använder dagens lokala uppslag. Den finns alltid, också utan AI.
   - "Använd platsens beskrivning", när den finns.
6. **Knappar:**
   - **"▶ Förhandsvisa öppningen"** är huvudknappen från steg 4, direkt under texten. Se "Förhandsvisa".
   - **"Nästa steg"** är en vanlig knapp, och **"Hoppa över"** en lägre.
   - I steg 1 till 3, där det inte finns något att förhandsvisa än, är "Nästa steg" huvudknappen.

**Avancerade val** ligger bakom länken "Använd något du redan har skapat": befintlig karaktär som spelarroll, befintlig plats, plats på en karta. Den som börjar från noll ser dem inte.

**Att återge svar i en fråga:** guiden återger aldrig ett helt svar. Den använder karaktärens namn, om spelarrollen är en bibliotekskaraktär, och annars "spelaren".

## Förhandsvisa

Att prova ska vara en del av skrivandet, inte en belöning när formuläret är ifyllt.

**"Så här möter spelaren det"** i högerspalten:
- visar platsens bild, platsens namnskylt och **hela** ankomsttexten med spelvyns typsnitt, medan författaren skriver
- klipper aldrig texten. Är den lång rullar rutan.
- visar vilka personer som finns där spelaren kan se dem: "Här finns: Emma, bartender".

**Förhandsvisningen följer samma synlighetsregler som spelvyn,** både i rutan och i hela fönstret:
- Personer och föremål som är dolda när scenen börjar visas inte (`scene-cast-media.sv.md`).
- Handlingar visas bara om spelaren kan välja dem när scenen börjar. En handling som kräver en upptäckt, till exempel "Attackera jättespindeln" efter att spindeln har upptäckts, visas inte. Det gäller också en handling som gäller en dold person.
- Förhandsvisningen visar alltså öppningen exakt som spelaren möter den, och använder samma funktioner för synlighet som spelvyn, inte en egen kopia av reglerna.
- Om författaren själv har nämnt en dold person i texten, visas texten som den är skriven, med varningen från `scene-cast-media.sv.md`. Förhandsvisningen ändrar aldrig författarens text.

**"▶ Förhandsvisa öppningen"** öppnar en förhandsvisning i hela fönstret, ovanpå guiden:
- öppningen som spelvyn visar den: bild, namnskylt, texten i spelvyns storlek, och "I scenen" med personerna
- "Vad gör du?" visas med de handlingar som finns. Saknas de står det "Här visas det spelaren kan göra, när du har skrivit steg 5."
- "← Tillbaka och skriv" stänger den, och fokus hamnar i fältet igen.
- Förhandsvisningen kräver ingen spelbar scen. Den visar texten och platsen, utan spelmotorn.

**"Prova spelet"** kräver en spelbar öppning, som i dag, och startar ett riktigt provspel.

## Mina anteckningar

Det författaren vet och det spelaren möter hålls isär. Det fanns redan i specifikationen för frågeguiden ("Skilj på spelarens kunskap och författarens hemligheter").

**"Mina anteckningar"** ersätter dagens formulär "Adventure plan":
- Den ligger under "Så här möter spelaren det" och går att fälla ihop. Rubriken säger "syns inte för spelaren".
- **"Bara du vet"** överst, med en låsikon: idéns hemligheter, till exempel att Emma är den utvalda som ska bära halsbandet. Den hemliga delen av idén, och svaret på frågan om hemligheter (`secrets`), hamnar här.
- Därefter en mening per del, byggd av svaren: "Du spelar **{roll}**.", "Det börjar i **{plats}**.", "Spelaren kan **{handling}**." Varje mening har länken "Ändra", som öppnar den frågan i samtalet.
- Delar som inte är besvarade än står nertonade: "Något spelaren kan göra · i steg 5".
- "Översikt" och "Spelflöde" finns kvar som flikar för den som vill se mer.

Att fälla ihop anteckningarna flyttar förhandsvisningen ovanför. Det är det enda undantaget från principen om att inget ska flytta sig, eftersom författaren då uttryckligen ändrar uppdelningen av sin egen skärm.

## Utveckla med AI

Hjälp att skriva just den text författaren håller på med.

**Knappen:** "✦ Föreslå en öppning" när fältet är tomt, "✦ Utveckla med AI" när det finns ett utkast. Ett klick räcker för att få ett förslag.

**Förslaget visas som följeslagarens pratbubbla, ovanpå samtalet,** inte som en panel som trycker ner innehållet:
- "Kaamilla: Vad sägs om så här?"
- förslaget i berättarstil
- författarens utkast i en liten rad under, för jämförelse
- **"Ett annat förslag"** med korta önskningar, till exempel "mer vardagligt" och "låt något kännas fel". Ett klick ger ett nytt förslag med den önskan.
- **"Använd förslaget"**, **"Ändra förslaget"** och **"Behåll min text"**.

**Författarens text byts bara ut vid "Använd förslaget".** Allt sparas medan författaren skriver, så ett klick för att prova en formulering får aldrig ersätta en öppning som författaren tycker om:
- **"Ändra förslaget"** gör förslaget redigerbart i bubblan. Författarens egen text i svarsfältet är orörd. Bubblan visar då "Använd den här texten" och "Avbryt".
- **"Använd förslaget"** (eller "Använd den här texten") är ögonblicket då svarsfältets text byts ut. Den tidigare texten går att få tillbaka med Ångra (Ctrl+Z) i fältet, och med "Ångra" i en kort notis: "Din text ersattes · Ångra".
- **"Behåll min text"** och Esc stänger bubblan utan att något ändras.

**Spelarens perspektiv styr underlaget.** Det säkra sättet att inte avslöja något är att modellen aldrig får veta det, inte att försöka hitta läckor i efterhand. En namnkontroll kan hitta "jättespindeln", men "åtta ben rör sig ovanför dig" avslöjar lika mycket.

För en text som spelaren läser, som första intrycket, en följd eller en replik, får modellen som standard **bara det spelaren får veta just då**:
- platsen och det spelaren kan se där
- personerna som är synliga när scenen börjar, med det spelaren kan veta om dem
- föremålen som är synliga
- författarens egen text i fältet, och önskan.

Modellen får **inte**:
- "Mina anteckningar" och svaret på frågan om hemligheter (`secrets`)
- dolda personer och föremål
- det som händer längre fram: senare scener, följder som spelaren inte har valt än, och hela idén som den är skriven.

Underlaget säger också vilket fält texten ska stå i. I "Första intrycket" får modellen gärna utveckla rummet, ljuden och personernas kroppsspråk, men inte låta något hända som spelaren inte har valt. "Emma ser på hans knutna hand" får inte bli "Emma tar emot halsbandet".

För texter som bara författaren läser, som idén och anteckningarna, får modellen hela underlaget.

**Det som visas om kontrollen.** Guiden lovar inte att ett förslag är fritt från avslöjanden. Raden "Avslöjar inget ur dina anteckningar" finns inte. Det som finns kvar:
- Motorn varnar, som `checkMentions` i Storyboard (`storyboard-ai.sv.md`), när förslaget nämner en person eller ett föremål som inte finns i scenen. Det fångar förslag som hittar på saker, inte hemligheter.
- Om författarens egen text nämner en dold person, gäller varningen från `scene-cast-media.sv.md`. Texten visas som den är skriven.

**Samma maskineri som i Storyboard.** "Utveckla texten" i `storyboard-ai.sv.md` gör samma sak i Storyboard, med före och efter och samma tre val. Guiden och Storyboard använder samma funktion och samma bubbla, så att det fungerar likadant på båda ställena.

**Fråga Kaamilla** är något annat: ett samtal för den som vill resonera, till exempel "Jag vill att Emma ska verka orolig. Vad skulle spelaren kunna lägga märke till?" Det öppnas från följeslagarens bubbla, inte från en egen knapp, så att två AI-knappar inte konkurrerar. Det ersätter dagens "Bolla med Assistenten".

**Utan AI** visas varken "Föreslå en öppning", "Utveckla med AI" eller samtalet. "Visa ett exempel" finns kvar.

## Följeslagaren

Följeslagaren kommer från Write (`src/ui/mascot.ts`, `src/ui/MascotTip.tsx`, `public/mascots/`).

**Valet:**
- I Explores Inställningar finns samma val som i Write, "Assistent", med fyra kort: None, Kaamilla, Kaamy och Kaambot.
- Kaamilla är förval för den som aldrig har ändrat inställningen. Ett uttryckligt "None" respekteras.
- Valet gäller hela Explore och sparas per app, som i Write. Ett gemensamt val för alla kaampi-appar via Codex kan komma senare.
- Första gången guiden öppnas med förvalet Kaamilla, visas en introduktion en gång: "Det här är Kaamilla, din assistent. Du kan byta eller stänga av mig i Inställningar."

**Följeslagaren ställer stegets fråga i sin pratbubbla,** och frågan är samtidigt stegets rubrik för skärmläsare och fokus. Med "None" eller "Visa mindre hjälp" är frågan en vanlig rubrik som förut. Under frågan kan en kort replik stå.

**Repliken följer det författaren gör,** inte bara vilken fråga som visas. I stegen Handling och Följd är det den handling eller följd som författaren arbetar med just nu som räknas, inte den första som har text. Varje fråga har några repliker, och guiden väljer efter läget:

| Läge | Exempel i steg 4 | Pose (Kaamilla) |
| --- | --- | --- |
| Innan författaren har skrivit något eget ("fresh") | ingen extra replik: frågan räcker | tänker |
| Författaren har skrivit, använt ett förslag eller tagit ett exempel | "Fint! Tryck Förhandsvisa öppningen och läs den som spelaren. Låter den som du vill?" | tänker |
| Författaren har förhandsvisat och gått tillbaka | "Om du är nöjd tar Nästa steg dig vidare till vad spelaren kan göra. Du kan alltid komma tillbaka hit." | skrattar |
| Ett förslag visas | "Vad sägs om så här?" (i förslagsbubblan) | idé |
| Något hoppades över eller misslyckades | en kort, vänlig mening om vad som går att göra | rycker på axlarna |

- Ändrar författaren texten efter förhandsvisningen, går repliken tillbaka till förslaget att förhandsvisa. Följeslagaren tjatar inte om "Nästa" medan författaren arbetar.
- **Repliken är en fråga eller ett konkret nästa steg,** aldrig en upprepning av instruktionen. Den använder författarens egna namn från svaren ("Emma"), också utan AI.
- En replik är högst två meningar. Repliken lägger inte ribban högt. "Det sätter stämningen för hela äventyret" är fel ton för ett första utkast.
- **Medan författaren skriver** tonas följeslagaren och bubblan ner, i samma storlek och på samma plats. Inget flyttar sig.
- Replikerna är lika för alla tre figurer, eftersom de i dag bara skiljer sig till utseendet.

**Poserna för alla tre:**

| Läge | Kaamilla | Kaamy | Kaambot |
| --- | --- | --- | --- |
| En fråga, eller att förhandsvisa | tänker | tänker | grundbild |
| Ett förslag eller exempel | idé | kaffe | böcker |
| Hoppat över, eller något gick fel | rycker på axlarna | rycker på axlarna | grundbild |
| Förhandsvisat, delmål, "Nu går det att spela" | skrattar | tummen upp | tummen upp |

**Ingen följeslagare ("None"):** samma replik visas som en lugn textruta ovanför frågan. Förslagen visas i en vanlig ruta ovanpå, med samma knappar. Ingen hjälp försvinner.

**"Visa mindre hjälp"** i Inställningar döljer följeslagarens repliker och textrutan. Frågan, hjälptexten och exemplen finns kvar.

## När det går att spela

När öppningen går att spela byter samtalet till ett eget läge:
- Följeslagaren i ett glatt läge: "Snyggt! Nu finns allt som behövs för att spela öppningen. Prova den själv innan du bygger vidare."
- Rubriken "Nu går det att spela!", och en kort text om att man alltid kan komma tillbaka.
- Huvudknappen "Prova spelet". Den lägre knappen "Öppna i Storyboard".
- **"Bygg vidare"** med ämnen som kort, var och ett förklarat i en mening: Fler personer, Något längre fram (`future`), Ett val till, Världen (`world`).
- Anteckningarna avslutas med "Öppningen går att spela från början till slut, utan AI."

"Granska och skapa äventyr" och sparandet fungerar som i dag.

## Ord och texter

| I dag | Nu |
| --- | --- |
| Arrival / Arrival in the plan | Första intrycket (i stegvisaren), och frågan "Vad ser och hör spelaren när hen kommer in?" |
| Player role | Vem spelaren är |
| Existing person as player role | Välj någon du redan har skapat |
| Place name | Platsens namn |
| Existing place / Place on an existing map | under "Använd något du redan har skapat" |
| Adventure plan | Mina anteckningar |
| Player choices | Det spelaren kan göra |
| Decide later | Hoppa över |
| Talk it through with the Assistant | samtalet med följeslagaren, från hennes bubbla |
| The opening needs another answer + en knapp med frågan | tas bort. Stegvisaren visar vad som återstår. |

Regler för alla texter i guiden:
- Hela meningar, du-tilltal, inga facktermer.
- Samma sak sägs en gång. Stegvisaren har stegets namn, och frågan säger det i en mening.
- Texterna går via `LanguageProvider`, på svenska, engelska och norska.

## Tillgänglighet

- Stegvisaren är en ordnad lista med `aria-current="step"`. Varje steg går att nå med tangentbordet.
- Följeslagarens bild har namnet och läget som alternativtext. Repliken läses som vanlig text, inte som en `aria-live`-region, så att skärmläsaren inte avbryter författaren.
- Förslagsbubblan är en dialog: fokus flyttas in i den när den öppnas, Esc stänger den ("Behåll min text"), och fokus går tillbaka till fältet.
- Förhandsvisningen i hela fönstret är en dialog med samma regler.
- Fokus flyttas till frågans rubrik vid "Nästa steg" och vid klick i stegvisaren.
- Rörelse, som när följeslagaren tonas ner, stängs av vid minskad rörelse.
- Bara färger från `tokens.css`, och appens `Button` och fältstil.

## Användarprov före bygget

Innan Sol börjar bygga provas prototypen med en eller två testare:

- **Uppgiften:** "Låt spelaren komma in från regnet och möta Emma. Prova två olika första intryck av henne." Visa inte hur.
- **Det som räknas:** växlar testaren självmant mellan att skriva och att förhandsvisa, och får lust att bygga vidare? Då har förslaget träffat rätt. Letar testaren främst efter vad som krävs för att få trycka "Nästa", känns guiden fortfarande som ett formulär.
- Anteckna var testaren tvekar, och vad testaren säger om Kaamilla.

Resultatet kan ändra beslutet innan något byggs.

## Senare, inte i det här beslutet

**Bild i förhandsvisningen.** En liten knapp på bilden i "Så här möter spelaren det": "Lägg till en bild" eller "Byt bild". Den öppnar en ruta ovanpå med guidens befintliga bildflöde (B2: välj en bild, förhandsvisa, spara) och en bildprompt byggd av texten författaren har skrivit (B1). Bilden sparas på platsen, eller bara på scenen om platsen används på fler ställen (`media.image` i `scene-cast-media.sv.md`). Tas upp efter användarprovet, så att provet handlar om texten.

**Från ett utfall i Storyboard.** Att klicka på ett utfall i Storyboard, välja "Fortsätt härifrån" och mötas av en fråga som "Vad gör Emma med halsbandet?" hör till AI-hjälpen i Storyboard (`storyboard-ai.sv.md`), inte till sexstegsguiden. Det kräver att `AssistTarget` i `assistContract.ts` kan peka på ett utfall, och att den nya scenen kopplas till just det utfallet på ritytan. Det är en ändring av kontraktet mellan spåren och tas som ett eget tillägg.

**Övrigt:**
- Olika repliker för de tre figurerna. De har i dag bara olika utseende.
- Ett gemensamt val av följeslagare för alla kaampi-appar via Codex.
- Följeslagaren på andra ställen i Explore, till exempel startsidan och Storyboard. Komponenten byggs så att den kan användas där senare.
- Ändringar i guidens frågeordning eller logik.

## Vem bygger vad

| Del | Spår |
| --- | --- |
| Följeslagaren i Explore: bilderna från Write, `mascot.ts`, `MascotTip` med Explores färger, valet och "Visa mindre hjälp" i Inställningar | Claude (Sonnet bygger), eftersom det är en del av appens ram |
| Funktionen och bubblan för textförslag, gemensam med "Utveckla texten" i Storyboard | Claude bygger funktionen, ChatGPT använder den. Granskas av båda. |
| Guidens nya utseende: stegvisaren, frågan, spelarens sida, förhandsvisningen, anteckningarna, läget "Nu går det att spela", texterna och replikerna | ChatGPT (Sol bygger), Astra granskar |

## Krav på tester

1. Stegvisaren visar rätt steg för `idea`, `role`, `place`, `arrival`, `action` och `outcome`, och ett överhoppat steg som en ring. Ett klick öppnar rätt fråga.
2. "Alla steg klara" visas bara när dagens kontroll säger att öppningen går att spela.
3. Ingen fråga återger ett helt svar.
4. "Så här möter spelaren det" visar hela texten. Förhandsvisningen visar varken en dold person eller en handling som kräver en upptäckt, till exempel "Attackera jättespindeln", och använder spelvyns egna funktioner för synlighet. "Förhandsvisa öppningen" fungerar innan öppningen är spelbar, och "Tillbaka och skriv" ger fokus i fältet.
5. "Mina anteckningar": hemligheten under "Bara du vet" syns aldrig i förhandsvisningen eller i spelet, och "Ändra" öppnar rätt fråga.
6. Inget flyttar sig när ett förslag öppnas eller stängs, eller när följeslagaren tonas ner. Testet mäter elementens lägen före och efter.
7. Förslaget: knappens namn följer om fältet är tomt. "Ändra förslaget" redigerar i bubblan och lämnar svarsfältet orört. Bara "Använd förslaget" byter ut texten, och "Ångra" ger tillbaka den. "Behåll min text" och Esc ändrar ingenting. En önskan ger ett nytt förslag.
8. Underlaget till modellen för en text som spelaren läser innehåller inte anteckningarna, `secrets`, dolda personer eller föremål, eller senare scener. Testet läser själva underlaget. Kontrollen varnar när förslaget nämner en person eller ett föremål som inte finns i scenen.
9. Följeslagarens replik följer läget i tabellen, och går tillbaka till förslaget att förhandsvisa när texten ändras efter en förhandsvisning.
10. "None" visar textrutan, och "Visa mindre hjälp" döljer replikerna.
11. Introduktionen visas en gång, och inte alls för den som har gjort ett val i Inställningar.
12. Guiden fungerar utan AI, med förskrivna repliker och exempel.
13. Alla nya texter finns på tre språk, och inga färger skrivs direkt i koden.

**Provkörning i webbläsaren,** med skärmbilder i ljust och mörkt läge och vid 1280 × 800:
- Användarprovets uppgift, med Kaamilla och med None.
- Gå från idén till "Prova spelet", och provspela.
- Hoppa över ett steg, och gå tillbaka till det via stegvisaren.

## Byggordning

1. Astra granskar förslaget.
2. Användarprovet med prototypen. Beslutet justeras efter resultatet.
3. Sonnet: följeslagaren i Explore (bilderna, `mascot.ts`, `MascotTip` och valen i Inställningar), och funktionen för textförslag.
4. Sol: stegvisaren, frågans uppbyggnad, texterna och följeslagarens repliker.
5. Sol: spelarens sida, förhandsvisningen och "Mina anteckningar".
6. Sol: "Utveckla med AI" i guiden, med bubblan.
7. Sol: läget "Nu går det att spela" och "Bygg vidare".

Stanna för provkörning i webbläsaren efter steg 5 och steg 7.
