-- Demokontor: Svensk Fastighetsförmedling Hultsfred (mötet med Edyta 7 dec 2026)
--
-- Fakta (adress, pris, rum, boyta, byggår) kommer från kontorets egna annonser
-- på svenskfast.se. Beskrivningarna är skrivna av oss, inte kopierade. Bilderna
-- läggs till i appen med fria bilder, aldrig kontorets egna foton.
--
-- Så kör du:
--   0. Kör migrationen 0009_listing_property_type.sql om den inte redan körts.
--   1. Skapa kontoret i /admin med exakt namnet nedan (då får du inloggningskoden).
--   2. Kör den här filen i Supabase → SQL Editor.
--   3. Öppna varje bostad under "Våra bostäder" och tryck Spara en gång,
--      så hämtas kartpositionen. Lägg sedan in fria bilder (t.ex. Unsplash).
--
-- Filen går att köra igen: den tar först bort kontorets gamla demobostäder.

do $$
declare
  office uuid;
begin
  select id into office
  from public.broker_offices
  where name = 'Svensk Fastighetsförmedling Hultsfred'
  limit 1;

  if office is null then
    raise exception 'Skapa kontoret "Svensk Fastighetsförmedling Hultsfred" i /admin först.';
  end if;

  delete from public.broker_listings where office_id = office;

  insert into public.broker_listings
    (office_id, title, address, area, city, price, bedrooms, bathrooms, area_sqm,
     year_built, amenities, lifestyle_tags, description, listing_url, published, photos, property_type)
  values
  (office,
   'Nyare villa med utsikt över Hulingen',
   'Sjövägen 18', 'Hultsfred', 'Hultsfred',
   2595000, 3, 2, 142, 2017,
   array['garden','garage','dishwasher','washing machine','golvvärme','laddbox','fiber','växthus'],
   array['quiet','nature','family-friendly','pet-friendly'],
   'Villa i två plan från 2017 med utsikt över sjön Hulingen. Tillbyggd och med nytt kök 2022. Golvvärme i hela huset, två badrum och garage med laddbox. Lättskött hörntomt med altaner och växthus.',
   'https://www.svenskfast.se/hus/kalmar/hultsfred/hultsfred/sjovagen/470267/',
   true, '{}', 'house'),

  (office,
   'Enplansvilla med stor trädgård, bastu och badtunna',
   'Storgatan 82', 'Hultsfred', 'Hultsfred',
   1595000, 3, 2, 104, 1968,
   array['garden','garage','fireplace','storage unit','bastu','badtunna','solceller','fiber','växthus'],
   array['family-friendly','quiet','pet-friendly'],
   'Enplansvilla med källare från 1968 på en tomt på över 1 100 kvm med fruktträd, bärbuskar och växthus. Bastu, vedeldad badtunna och inglasad uteplats. Nytt kök 2015, nya fönster 2022 och solceller. Garage och förråd.',
   'https://www.svenskfast.se/hus/kalmar/hultsfred/hultsfred/storgatan-82/441845/',
   true, '{}', 'house'),

  (office,
   'Charmig 30-talsvilla nära centrum',
   'Föreningsgatan 25', 'Hultsfred', 'Hultsfred',
   1320000, 2, 3, 90, 1930,
   array['garden','garage','fireplace','washing machine','storage unit','bastu'],
   array['walkable','city-center','pet-friendly'],
   'Villa i ett och ett halvt plan från 1930 med gångavstånd till centrum. Renoverat kök och källare, ny elcentral och nyare fönster. Tre toaletter, braskamin i källaren och garage. Lättskött tomt med trädäck och paviljong.',
   'https://www.svenskfast.se/hus/kalmar/hultsfred/hultsfred/foreningsgatan-25/439745/',
   true, '{}', 'house'),

  (office,
   'Sekelskiftesvilla med kakelugn och lummig trädgård',
   'Reveljstigen 1', 'Hultsfred', 'Hultsfred',
   995000, 2, 1, 84, 1913,
   array['garden','fireplace','balcony','storage unit','jordkällare','egen brunn'],
   array['quiet','nature','pet-friendly'],
   'Villa från 1913 med mycket kvar av sin karaktär: öppna spisar, vedspisar och en kakelugn. Trädgård med syrenberså, inglasad uteplats i söderläge, balkong, odlingslådor och jordkällare. Fasad och fönster åtgärdade 2025.',
   'https://www.svenskfast.se/hus/kalmar/hultsfred/hultsfred/reveljstigen/470074/',
   true, '{}', 'house'),

  (office,
   'Rymlig familjevilla med fyra sovrum',
   'Andersbovägen 49', 'Hultsfred', 'Hultsfred',
   695000, 4, 2, 109, 1959,
   array['garden','garage','fireplace','fiber','lekstuga'],
   array['family-friendly','quiet','pet-friendly'],
   'Enplansvilla med källare från 1959, tillbyggd 1976. Fyra sovrum och dusch på båda planen. Öppen spis i tv-rummet, inglasad terrass i söderläge, lekstuga och garage. Fiber indraget. Tillträde våren 2027.',
   'https://www.svenskfast.se/hus/kalmar/hultsfred/hultsfred/andersbovagen-49/470907/',
   true, '{}', 'house'),

  (office,
   'Bostadsrätt i markplan med egen uteplats och garage',
   'Trollstigen 2', 'Hultsfred', 'Hultsfred',
   350000, 3, 2, 110, 1989,
   array['garage','parking','uteplats','solceller'],
   array['quiet','family-friendly'],
   'Bostadsrätt på 110 kvm i ett plan med tre sovrum, duschrum och badrum med bubbelbadkar. Inglasad uteplats och trädäck med egen mark. Garage ingår i avgiften (5 456 kr/mån). Solceller 2023 och luft/vatten-värmepump 2024.',
   'https://www.svenskfast.se/bostadsratt/kalmar/hultsfred/hultsfred/trollstigen-2/445926/',
   true, '{}', 'apartment');
end $$;
