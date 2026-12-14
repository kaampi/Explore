# Nypondalen 1B · Måla världskartan

Öppna en världskarta i kartstudion och välj **Grässlätt**. På en äldre karta ligger
platser och rutter kvar ovanpå gräset. Tryck på Grässlätt igen för att dölja
terrängen utan att förlora penseldragen.

1. Välj **Höj marken**. Dra flera gånger över en höjd för att bygga upp den.
2. Måla **Träd**. Placera en **Grotta** i sluttningen med öppningen mot dalen.
   Reglaget för entrébredd gäller nästa grotta.
3. Dra en **Ritad stig** från vagnen till grottan. Vill du att spelaren ska kunna
   färdas där behöver du också ange platser och skapa en rutt med **Path**.
4. Använd **Ta bort penseldrag** på kartan för att ta bort det översta draget
   vid pekaren. **Ångra senaste penseldrag** tar bort det senast tillagda draget.
5. Välj **Klar** för att arbeta med platser igen. Spara med **Save map**.
   Öppna vagnens scen i Storyboard, provspela och gå tillbaka till kartan.

**Spelaren ser hela målningen på världskartan.** En målad grotta är öppen på bilden.
Den skapar ingen plats eller passage. Använd inte målningen för en hemlig ingång.
Upptäckter och restider följer fortfarande spelkartans egna data.

## Vad som sparas

Världskartans valfria fält `landscape` innehåller synlighet och en ordnad lista
med penseldrag. Gränsen är 500 drag med högst 4 096 punkter per drag och
80 000 punkter sammanlagt. En karta utan fältet använder sin tidigare bakgrund.
Terränglabbets separata sparfiler går inte att läsa in här.

Ritkoden i `src/ui/studio/terrain.mjs` kommer från terränglabbet v7, version
`01902ef6cf5e672e68c2248056f19e47502d346b`. Kartstudion använder ett utsnitt på
1 280 × 960 bildpunkter över kartans 800 × 600 enheter. Detaljnivån är fast.
Zoom förstorar den färdiga bilden. Penseldrag uppdaterar berörda rutor i en
bakgrundstråd när webbläsaren stöder det. Annars ritas en ruta i taget i huvudtråden.

## Prova prestandan

Kör `npx vitest run tests/browser/nypondalen.test.ts` med projektets Chromium
installerat. Kontrollera att testet kördes och inte hoppades över. Samma flik
visar kartan utan terräng, med fyra drag och med 101 drag. Den sista kartan
har tätare träd men lika många platser och rutter.

Raderna med Nypondalen i testloggen visar genomsnittliga bildintervall i
millisekunder vid zoomning och panorering. Penseltiden räknas från att musknappen
släpps till att alla berörda rutor är klara. Minnesvärdet är en uppskattning av
JavaScript-heapen i fliken. Bildbuffertar och bakgrundstrådens hela minne ingår
inte. Jämför på samma dator och upprepa för att bedöma skillnader i flyt.
