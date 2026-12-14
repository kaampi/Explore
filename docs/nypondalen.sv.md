# Nypondalen · Postvagnen

Öppna **Bygg → Äventyr** och välj **Nypondalen · Postvagnen**.
Välj **Test** i Storyboard. Börja vid **Vägskälet**. Klockan är 08.00.
Du kan välja väg direkt i scenen eller under kartbilden i **Visa karta**.

Det svenska exemplet sparas som ett eget redigerbart äventyr med en egen värld.
Om du redan spelat **Två vägar till Stadsporten** finns din gamla kopia kvar.
Du behöver ingen AI-anslutning.

## Spela utan ledtrådar

Ta först landsvägen. Hör vad vakten har att säga. Starta sedan en ny omgång
och välj skogsstigen. Använd **Leta / undersök** på flera platser. Titta på
kartan efter varje fynd och prova att ladda om sidan innan du fortsätter.

## Facit för författaren

| Val | Plats | Klocka |
| --- | --- | --- |
| Ta landsvägen | Stadsporten | 08.12 |
| Följ skogsstigen | Den övergivna vagnen | 08.07 |
| Vänd direkt vid vagnen | Vägskälet | 08.14 |
| Fortsätt direkt från vagnen | Stadsporten | 08.16 |
| Leta vid vagnen och följ spåren | Bergväggen | 08.11 |
| Leta vid bergväggen och pröva ringen | Bergväggen | 08.11 |
| Gå tillbaka till vagnen | Den övergivna vagnen | 08.15 |
| Fortsätt efter avstickaren | Stadsporten | 08.24 |

Fyndet vid vagnen visar stigen och dess mål på kartan. Livs sigill ger dig
ett extra val hos vakten. Vid bergväggen visar nästa fynd en stängd stenlucka.
Du kan pröva ringen. Det finns ingen spelbar passage genom luckan i detta prov.
Undersökningar kostar inga minuter. Varje omgång minns sina egna fynd.

## Bygg ett eget vägval

1. Gör ett stopp till en egen plats med en spelbar scen. Rita en rutt fram
   till stoppet och en därifrån. En målad stig är bara en bild.
2. Ange en restid på varje rutt, till exempel **7 minuter**. Spara kartan.
3. Välj **Kopplingar** i Storyboard. Välj eller skapa en koppling från
   startscenen till stoppet. Ge valet en text som spelaren förstår.
4. Välj **Färdväg**. Välj den direkta rutten mellan platserna i rätt riktning.
   Den behöver en positiv restid.
5. Gör likadant för nästa sträcka. För att spelaren ska kunna vända behöver
   du även ett val tillbaka och en rutt som tillåter den färdriktningen.

Kartans tid gäller för en kopplad resa. Ändringar slår igenom nästa gång du
startar en ny omgång. Den som fortsätter ett sparat spel behåller sina tider.
Om en rutt försvinner, spärras eller får fel riktning behöver du välja en annan
färdväg eller **Ingen kartkoppling**. Då gäller kopplingens egen tid om den har en.

## Skapa en hemlighet i Storyboard

1. Sätt **Player visibility → Hidden until revealed** på målet i kartstudion.
   För en dold färdväg sätter du även själva rutten till **hidden**. Spara.
   Använd en platsmarkör för en dold ingång. Målade grottor syns alltid.
2. Öppna scenen där spelaren ska kunna hitta ledtråden. Lägg till en handling
   eller öppna en befintlig. Skriv vad som händer när den lyckas.
3. Markera **Använd handlingen när spelaren letar**. Välj sedan **Visa på kartan
   vid framgång** och välj den dolda rutten eller den dolda platsen.
   En rutt visar båda ändpunkterna. En platsmarkör ger ingen passage.
4. För en resa väljer du den dolda rutten under **Färdväg** på kopplingen
   till målscenen. Koppla även återvägen om spelaren ska kunna gå tillbaka.
   Resmålet blir tillgängligt när spelaren har hittat rutten och eventuella
   andra villkor är uppfyllda.
5. Provspela från en tidigare scen. Kontrollera namn, rutter och val före
   och efter upptäckten. I kartstudions förhandsvisning kan du även simulera
   upptäckter utan att påverka en sparad omgång.

Finns flera sökhandlingar i en scen utförs den första som uppfyller villkoren
och ännu inte prövats. Varje sådan handling kan prövas en gång, även vid ett
misslyckat färdighetsslag. Spelaren kan alltid leta igen.
