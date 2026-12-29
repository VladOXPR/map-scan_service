/**
 * Location id → the street in its address, so each box can face it (useRoadHeadings).
 * The public map feed has no addresses; stations not listed here, and any added later,
 * fall back to the nearest road. Drop this file once the feed sends `address`.
 */
export const STATION_STREETS: Record<string, string> = {
  '280e1a17-797f-493b-a090-e8742a22b740': 'W Belmont Ave', // Annoyance Theater
  'cd92f2a6-5556-458b-bba7-df36634f2f50': 'N Milwaukee Ave', // Arwa Yemeni Coffee
  '29381df6-81b0-43b1-bd24-5b1efed1cebb': 'S Pulaski Rd', // Bar106 The Neighborhood Tavern
  'afeabab4-71af-4574-96d2-32c181d28f9a': 'S Western Ave', // Barney Callaghan's Pub
  '33256457-d250-46fb-8ba0-29ed06a5dd51': 'W North Ave', // Boulevard Sports Lounge
  '16f8eb37-8314-482c-bd13-71538d5c343b': 'N Wells St', // Burton Place
  '4b866319-e3eb-4f1a-98d0-ecf997fed17f': 'Bellflower Blvd', // CSU Long Beach 1st
  '2d7b3e35-a53a-4fa5-a63a-1e73c9bee6ef': 'Bellflower Blvd', // CSU Long Beach 5th
  '929caa71-4129-4cc7-af13-56c363edfbe1': 'Bellflower Blvd', // CSU Long Beach LL
  '3a6d060f-4fc4-4ca9-a7a5-2cc2f6682a8d': 'W North Ave', // Chop Shop
  '611dc758-34b3-4dfc-98fc-9c3bf8fd9b36': 'W North Ave', // Chris’ Beer Garden
  'fe64c80b-ac64-4235-97ca-e2202d4cd808': 'W Diversey Pkwy', // Clover Lincoln Park
  '67291e8b-4c52-446d-8267-6e646fb4fc2d': 'N Milwaukee Ave', // DSTRKT
  '4879452c-0793-40cd-a26d-e397670b012d': 'N Kenmore Ave', // DePaul - Arts & Letters
  '1c8753fa-0a07-4316-986d-d14e2730ad14': 'N Sheffield Ave', // DePaul - Centennial Hall
  '859c9080-6012-4f12-96ce-3337df04a621': 'W Belden Ave', // DePaul - Corcoran Hall
  '30f1d8e2-47d1-4530-b0b1-b30800d68a3e': 'N Sheffield Ave', // DePaul - LP Student Center
  'f38d231a-552e-487a-bba2-989a9bdac587': 'E Jackson Blvd', // DePaul - Loop Center | 11th floor
  'aafd2e34-416d-4460-8d5c-f26471df012c': 'W Belden Ave', // DePaul - McCabe Hall
  '10bebe4e-5de2-493c-a1e8-8c156eee0708': 'N Clifton Ave', // DePaul - Munroe Hall
  'e795a929-1a16-45db-baa4-2f636efcb793': 'N Clifton Ave', // DePaul - Ozanam Hall
  'bb750a2c-a1d4-4e82-ab7d-d96ce0fa617d': 'N Kenmore Ave', // DePaul - SAC | Elevator Entrance
  'b8081a84-e8ba-465c-b6c4-5d47b243c421': 'N Sheffield Ave', // DePaul - Seton Hall
  'aae4bd13-55ae-4b52-b5b5-c2e51334a20f': 'N Sheffield Ave', // DePaul - The Ray Gym
  '0a221ca6-a0c5-48ef-b87a-dac2ada73d3e': 'N Racine Ave', // DePaul - Theater School
  'ea7cbd3f-b1d5-433e-be34-2951e6bde60e': 'N Clifton Ave', // DePaul - University Hall
  '27fb17ff-0ce6-4737-bf85-0f8bd517699d': 'N Lincoln Ave', // Dog Haus Biergarten - Lincoln Park
  '41e6bbc2-c7d2-4fab-9176-a8b734fae27f': 'W Fulton Market', // Emporium Fulton Market
  'e00ff9f1-b797-46be-b563-0a36c676e3dc': 'N Milwaukee Ave', // Emporium Wicker Park
  '0089dd60-e6c7-43f0-b3d6-27113d5c7959': 'W Division St', // Fatpour Tap Works
  '3daf64e6-b3a7-4da7-bbbb-afc753cdc1d1': 'N Halsted St', // George St Pub
  '9530e0ea-c2ff-4273-bca5-2c7c41b29fd3': 'N Halsted St', // Glascott’s Saloon
  'd9f81afc-4ab2-4f58-b178-7581a89b8877': 'W Randolph St', // Good Night John Boy
  'e16ab823-502e-4087-b54b-6faa8b769838': 'N Lincoln Ave', // Halligan Bar
  '8e06d424-a5c1-4bcf-92a1-6619622270e4': 'N Wells St', // Happy Camper Old Town
  '281b3b41-b7af-49ea-86d9-57276a7a0698': 'N Clark St', // Happy Camper Wrigleyville
  '7626af70-3b12-4e73-91f0-0095000c838f': 'W Webster Ave', // Hello Jasmine
  'a5d8eb91-1efe-4c5a-874f-1687464b2ad2': 'N Clark St', // Home Away From Home
  '979e2719-c1c9-4eac-a0f2-182de2f91c83': 'W Webster Ave', // Homeslice
  'dc631c57-378c-4254-96aa-5a49a2c86c7c': 'N Lincoln Ave', // Hook and Ladder
  '6c359651-b380-4893-a5ed-2d0ee99f1cf9': 'N Wood St', // Ina Mae Tavern
  'fe30229b-8ebc-4bd1-99b2-28532cca1516': 'N Milwaukee Ave', // Innjoy Logan Square
  'e3b9d0c7-2fea-40a6-ad50-4840a9dcfe8a': 'N Lincoln Ave', // Irish Eyes
  '46f013e8-45cc-40cb-8fce-9b352aa66c76': 'W Webster Ave', // Kelly's Pub
  '128b8eb9-bd9c-4214-811c-ce9f35f9eda0': 'N Sheffield Ave', // Kirkwood Bar
  'f733bd4c-8bf7-44b5-b573-381d4d21389e': 'W Cortland St', // Lottie's Pub (2)
  '59333d08-b1d1-4f60-ac32-39afb554ae93': 'W Cortland St', // Lottie’s Pub (1)
  'e256001c-f722-4e86-867f-53d074f6073b': 'S Western Ave', // McNallys For Now
  '58779cfe-8070-478b-988c-1bfbe48a17ac': 'N Lincoln Ave', // Olive Black
  'd3657620-66ee-4af7-acf0-8427186d039f': 'N Clark St', // Output Wriglyville
  '54dc9820-4128-4574-abee-7b5d52c5de95': 'W North Ave', // Paradise Park
  'e39ccfeb-6e26-4269-9917-d79dc9055a34': 'W Wrightwood Ave', // Parlay Lincoln Park
  'b8f791de-6a75-4d37-ba8b-12fcd8bffc36': 'N Milwaukee Ave', // Pilot Project Brewing
  '62408b5c-f5a1-49e3-9166-26f9cb9cdf22': 'N Lincoln Ave', // Pour Decisions | 1st Floor
  'e5550d28-fbde-4f3b-ab2b-f59cdd884575': 'N Lincoln Ave', // Pour Decisions | 2nd Floor
  'f6333e68-15d3-4eed-b3b6-dc9c74c97a98': 'N Clark St', // Rizzo’s Bar & Inn
  '06262ca2-9881-4a88-96ad-b89923d4b0bc': 'N Clark St', // Sluggers World Class Sports Bar - Batting Cage
  '1637040d-9cd5-4778-8bd9-3f93880de72c': 'N Clark St', // Sluggers World Class Sports Bar - Piano Room
  '6d06d8b7-770a-403a-a936-68809c2b45aa': 'N Clybourn Ave', // Tepalcates 2
  'a6a4d5d7-ff68-46cd-b6a1-b2e4d23864d1': 'W Chicago Ave', // The Beetle Bar and Grill
  'e60e5e6d-445c-4569-9394-c91cdbd0ff86': 'N Leavitt St', // The Leavitt St Inn & Tavern
  '01f24d0b-83c6-4a6a-9280-b57d7a46f3fa': 'W Armitage Ave', // The Orgin Chicago
  'd4de5ef8-3d17-4b23-be74-45aa51fb29b1': 'W Belmont Ave', // The Pony Inn
  '0f9a5f63-541c-4c1a-b038-187d8e580ddc': 'N Clark St', // The Tin Lizzie
  'ea340ad1-eb95-46dc-80be-bf783aea7db1': 'N Carpenter St', // The Vig West Loop
  'd61bf738-6619-4573-8f5d-d454548f9089': 'W 95th St', // The Whistle Bar & Grill
  '8e9f542e-22a7-40ef-a6d3-34aad10c106f': 'W North Ave', // Wicker 64 Bar & Grill
};
