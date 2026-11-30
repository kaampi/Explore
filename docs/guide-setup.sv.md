# Designbeslut: Om spelet, guidens första steg

Förslag 30 november 2026. Gäller ett nytt första steg i "Skapa med guide", före frågan om idén. Bygger på `guide-look.sv.md` (version 2.1) och förutsätter att följeslagaren finns i guiden.

## Varför

Några val påverkar allt som kommer efter: vilket regelverk spelet följer, vilket språk texterna skrivs på, hur berättaren låter, hur bilderna ser ut och om innehållet får vara vuxet. Görs valen först, kan guidens exempel, AI-förslag och bildförslag följa dem från början.

## Grundregler

1. **En skärm, inte fem steg.** Alla fem frågor står på samma skärm. Var och en har ett förval, så **Fortsätt** fungerar direkt.
2. **Allt går att ändra senare.** Svaren visas som en rad i guidens huvud, till exempel "Fantasy · Engelska · Berättare: Lägereld · Bildstil: Akvarell". Ett klick på raden öppnar skärmen igen.
3. **Inget av det här kräver AI.**

## Skärmen

Följeslagaren överst: "Innan vi börjar med äventyret sätter vi upp några grundinställningar för spelet. Allt går att ändra senare." Med "None" visas samma text som en lugn textruta. Pose: tänker.

### 1. Typ av spel

- Valen är **regelverken i biblioteket**: de som följer med Explore (Fantasy, Sci-fi, Noir, Horror, Cozy, Romance och Contemporary) och författarens egna. Varje regelverk visas med namn och omslagsbild. Sist finns **Annat …**, med en egen textrad.
- Ett regelverk sätter äventyrets `rulesetId`. Om regelverket hör till en genre med ett tema för spelvyn, föreslås temat, men det sätts inte utan att författaren ser det.
- Typen av spel styr också förvalen för **berättarrösten** och **bildstilen**, se fråga 4 och 5. En noir-deckare får samma berättare och stil som förra noir-spelet, eller Explores noir-röst och noir-stil första gången.
- **Annat …** sparar texten som genre utan regelverk. Regelverket kan väljas senare. Då föreslås ingen bildstil.
- Förval: det regelverk som valdes senast, första gången det första i listan.

### 2. Vuxet innehåll

"Kan spelet innehålla vuxet innehåll?" **Nej** (förval) eller **Ja**.

- **Nej** gäller överallt där Explore använder AI för det här äventyret: guidens förslag, AI-hjälpen i Storyboard, bildförslag och AI-spel. Varje anrop får instruktionen att inte skriva eller föreslå vuxet innehåll, **även om modellen inte är censurerad**. Guidens lokala exempel och mönster är aldrig vuxna.
- Det här kan inte garanteras med en modell som inte följer instruktioner. Därför:
  - I guiden och Storyboard når ingen AI-text äventyret utan **Använd förslaget**. Författaren ser alltid texten först.
  - I ett AI-spel skrivs svaren utan godkännande. Där är instruktionen det enda skyddet, och spelvyn säger inget löfte om motsatsen.
- **Ja** sätter en innehållsvarning på äventyrets startsida och tillåter vuxet innehåll i AI-hjälpen. Hur vuxna bilder och scener märks, och hur spelaren väljer bort dem, beslutas i "Mature content and player-selected alternatives" i `TODO.md`. Det här steget föregriper inte det beslutet.

### 3. Språk

- Engelska, svenska eller norska. Förval första gången: **engelska**. Därefter det språk som valdes senast.
- Spelets språk är skilt från appens språk. Guidens frågor följer appens språk. Exempel, AI-förslag och det skapade äventyrets texter följer spelets språk.
- Guidens utkast har redan `language`. Det sparas nu också på äventyret.

### 4. Berättarröst

- Valen är **berättarrösterna i biblioteket** (`VoiceTemplate`), med namn och en kort rad ur instruktionen, och **Standard**.
- **Förvalet följer typen av spel,** på samma sätt som bildstilen:
  1. **Rösten du valde senast för samma regelverk.** Explore kommer ihåg det per regelverk, också när du valde Standard. Det gäller egna regelverk också.
  2. Annars **regelverkets egen röst** för de regelverk som följer med Explore. Rösterna finns redan i `genreVoices.ts` (`example-voice-fantasy`, `-scifi`, `-noir`, `-horror`, `-cozy`, `-romance` och `-contemporary`). Regelverket `example-ruleset-<genre>` hör ihop med rösten `example-voice-<genre>`.
  3. Annars, och vid **Annat …**, **Standard**.
- Byter författaren typ av spel innan hen har valt en röst på skärmen, byts förvalet också. En röst som författaren har valt på skärmen ändras aldrig av ett annat regelverk.
- Minnet är en inställning i Explore (`prefs`), som för bildstilen.
- Valet sätter äventyrets `voiceId`, som redan finns.
- En berättarröst styr hur AI:n berättar. Ett spel utan AI använder författarens egna texter och påverkas inte.

### 5. Bildstil

"Vilken stil ska bilderna ha?" Förvalet visas med exempelbild och namn, till exempel "Högkontrast i tusch, som i ditt förra Noir-spel". Bredvid finns **Byt stil …**, som öppnar stilväljaren, och **Ingen särskild**.

**Förvalet följer typen av spel:**

1. **Stilen du valde senast för samma regelverk.** Explore kommer ihåg det per regelverk, också när du valde Ingen särskild. Det gäller egna regelverk också.
2. Annars **Explores förslag** för regelverk som följer med Explore (tabellen nedan).
3. Annars, och vid **Annat …**, **Ingen särskild**.

Byter författaren typ av spel innan hen har valt en stil på skärmen, byts förvalet också. En stil som författaren har valt på skärmen ändras aldrig av ett annat regelverk.

Minnet är en inställning i Explore (`prefs`), inte en del av regelverket eller äventyret. Det följer inte med när ett regelverk delas eller exporteras.

**Explores förslag för regelverken som följer med,** med Comics stilar. Produktägaren bekräftar:

| Regelverk | Föreslagen stil (Comics `id`) |
| --- | --- |
| Fantasy | Gritty dark fantasy (`paint-gritty-dark-fantasy`) |
| Sci-fi | Polished digital comic (`am-1`) |
| Noir | High-contrast graphic ink (`noir-1`) |
| Horror | Scratchboard (`draw-scratchboard`) |
| Cozy | Stylized matte gouache (`paint-gouache`) |
| Romance | Elegant fine-line realism, Manara (`er-1`) |
| Contemporary | Natural photographic rendering (`photo-natural`) |

**Stilväljaren** har samma utformning som Comics väljare för ett nytt album (`NewAlbumStylePicker.tsx` i kaampi Comic). Explore bygger en egen, och Comics kod ändras inte:

- Stilarna i grupper som fälls ut en i taget, med stora exempelbilder och stilens namn.
- Den valda stilen visas överst med bild, namn och grupp, och en bock.
- Varje bild kan förstoras.
- Under väljaren: "Stilen kopieras till äventyret. Du kan ändra den senare."

**Alla Comics stilar följer med** (35 i dag), så att författaren har samma val som i Comic:

- Varje stil kopieras med det Explore använder: Comics `id`, namn, grupp, `promptText` och en exempelbild. Comics serieinställningar (`panelDefaults`, färglägen och de kompletterande promptdelarna) följer inte med.
- Exempelbilden komprimeras till webp i den storlek väljaren visar, cirka 50–100 kB styck. Alla tillsammans blir några MB. Comics originalbilder (cirka 380 MB) kopieras inte. Ett exporterat spel tar bara med den valda stilens text, inga exempelbilder.
- Stilar som anger en konstnär som förebild följer med som i Comic. En stil avgör inte om innehållet får vara vuxet. Det gör bara svaret på fråga 2.
- Kopian är en ögonblicksbild. Att Codex senare håller prompterna för alla appar är en kommande idé och påverkar inte det här bygget.

Den valda stilen sparas på äventyret med Comics `id` som ursprung. Då kan den kopplas till en delad stil via Codex när milstolpe C är godkänd. Fram till dess är den en lokal kopia.

Stilen används av guidens bildförslag och av referenskortens bildpromptar. Gäller referenskortet en egen `styleNote`, går den före.

## Formatförslag

Fyra nya, valfria fält på `CampaignTemplate`. Inget befintligt fält ändras. `rulesetId`, `voiceId` och `theme` finns redan.

```ts
/** What the author wrote under "Other …": a genre without a rule-set. */
genre: z.string().trim().max(60).optional(),
/** The language the adventure's texts are written in. Missing: the app's language, as before. */
language: z.enum(["en", "sv", "nb"]).optional(),
/** "mature": the author allows adult content. Missing or "general": AI never suggests it. */
contentRating: z.enum(["general", "mature"]).optional(),
/** Copied from a style library. `origin` says where it came from, so it can be matched later. */
imageStyle: z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  group: z.string(),
  promptText: z.string().min(1),
  origin: z.object({ app: z.literal("comic"), styleId: z.string().min(1) }).optional(),
}).optional(),
```

- Äventyret sparar alltid en egen kopia av stilen i `imageStyle`. Väljer författaren en annan stil i ett senare spel, ändras inga befintliga äventyr.
- Saknas `contentRating` gäller "general". Ett äventyr som skapades före det här steget får alltså aldrig vuxna AI-förslag förrän författaren väljer det.
- Guidens utkast (`GuideInterview`) får samma fält, så att svaren följer med när guiden stängs och öppnas igen.
- PR:en har "Format:" först i titeln.

## Krav på tester

1. Skärmen med förvalen, första gången: **Fortsätt** direkt ger ett utkast med engelska, det första regelverket i listan med Explores röst och stil för det, och "general".
2. Listan över typ av spel visar bibliotekets regelverk, också ett eget, och **Annat …**. Ett valt regelverk hamnar som `rulesetId` på det skapade äventyret.
3. Berättarrösten hamnar som `voiceId`. Första Noir-spelet föreslår `example-voice-noir`. Välj en annan röst och skapa spelet, så föreslår nästa Noir-spel den. Annat … ger Standard.
4. Första Noir-spelet föreslår Explores noir-stil. Välj en annan stil och skapa spelet. Nästa Noir-spel föreslår den valda stilen, ett Horror-spel fortfarande Explores horror-stil. Ingen särskild kommer också ihåg. Byt typ innan en stil valts, så följer förvalet med. En stil vald på skärmen står kvar när typen byts. Annat … ger Ingen särskild.
5. Med "general" innehåller varje AI-anrop från guiden instruktionen mot vuxet innehåll. Med "mature" gör det inte det. Testa med en falsk modell.
6. Stilväljaren visar alla Comics stilar i Comics grupper. Välj en stil, stäng och öppna guiden igen, och stilen är kvar. Bildförslagens prompt innehåller stilens text.
7. Raden i huvudet öppnar skärmen igen, och en ändring sparas utan att något annat i utkastet ändras.
8. Ett äventyr utan de nya fälten öppnas, sparas och spelas oförändrat, och de okända fälten följer med.
9. Layouten flyttar sig inte när en stil väljs eller när **Annat …** öppnar sin textrad.

Provkörning i webbläsaren, med skärmbilder i 1280 × 800 och 390 × 844: skärmen med förval, stilväljaren öppen och en vald stil.

## Byggordning

1. Formatförslaget granskas.
2. Skärmen med de fem frågorna och raden i huvudet.
3. Stilväljaren, med Comics stilar och komprimerade exempelbilder.
4. Instruktionen mot vuxet innehåll i alla AI-anrop för äventyret.

Steg 1–2 kan byggas när följeslagaren finns i guiden.
