const STORAGE_KEY = "poe2-exile-ledger-v1";
const PRICE_CACHE_KEY = "poe2-exile-ledger-prices-v1";
const BOSS_PRICE_CACHE_KEY = "poe2-exile-ledger-boss-prices-v1";
const ICON_CACHE_KEY = "poe2-exile-ledger-icons-v1";
const APP_VERSION = window.sseStartup?.version || "";
let closeWithGame = window.sseStartup?.closeWithGame === true;
const standaloneBeta = window.sseStartup?.standalone === true;

// Cultivated/Vaal unique identities, including copies without a Vaal property line.
// Source: https://poe2db.tw/us/Unique_item#CultivatedUniques (2026-11-12).
const VAAL_HEADER_UNIQUES = new Set([
  "Apep's Supremacy", "Atziri's Acuity", "Atziri's Contempt", "Atziri's Disdain",
  "Atziri's Rule", "Atziri's Splendour", "Atziri's Step", "Belly of the Beast",
  "Constricting Command", "Corona of the Red Sun", "Coward's Legacy", "Demon Stitcher",
  "Doryani's Prototype", "Flesh Crucible", "Glimpse of Chaos", "Greed's Embrace",
  "Idle Hands", "Mahuxotl's Machination", "Mask of the Stitched Demon", "Quatl's Molt",
  "Rathpith Globe", "Redflare Conduit", "Rise of the Phoenix", "Saitha's Spear",
  "Serpent's Egg", "Serpent's Lesson", "Shackles of the Wretched", "Soul Mantle",
  "Soul Tether", "Tetzlapokal's Desire", "The Adorned", "The Covenant", "The Flesh Poppet",
  "Zerphi's Genesis", "Zerphi's Serape",
].map((name) => name.toLowerCase()));

// Local PoE 2 base names for Magic item identity; no trade requests are needed.
// Source: https://repoe-fork.github.io/poe2/base_items.json (2026-11-12).
const MAGIC_ITEM_BASES = {
  "accessory.amulet": ["Runemastered Veridical Chain","Pearlescent Amulet","Bloodstone Amulet","Distorted Amulet","Tenebrous Amulet","Penumbra Amulet","Veridical Chain","Crimson Amulet","Portent Amulet","Stellar Amulet","Twisted Amulet","Absent Amulet","Corona Amulet","Lament Amulet","Amber Amulet","Azure Amulet","Gloam Amulet","Lapis Amulet","Lunar Amulet","Solar Amulet","Dusk Amulet","Gold Amulet","Jade Amulet"],
  "accessory.belt": ["Runemastered Heavy Belt","Invoking Belt","Stalking Belt","Forking Belt","Rawhide Belt","Utility Belt","Double Belt","Ornate Belt","Heavy Belt","Linen Belt","Plate Belt","Sinew Belt","Fine Belt","Long Belt","Mail Belt","Wide Belt"],
  "accessory.ring": ["Refined Breach Ring","Abyssal Signet","Biostatic Ring","Prismatic Ring","Tenebrous Ring","Two-Stone Ring","Amethyst Ring","Grasping Ring","Mnemonic Ring","Penumbra Ring","Sapphire Ring","Emerald Ring","Kinetic Ring","Oneiric Ring","Vitalic Ring","Breach Ring","Lazuli Ring","Gloam Ring","Pearl Ring","Topaz Ring","Unset Ring","Dusk Ring","Gold Ring","Iron Ring","Ruby Ring","Ring"],
  "armour.boots": ["Runeforged Shamanistic Leggings","Runeforged Blacksteel Sabatons","Runemastered Feathered Sandals","Runemastered Lizardscale Boots","Runeforged Dunerunner Sandals","Runeforged Leatherplate Boots","Runeforged Luxurious Slippers","Runeforged Serpentscale Boots","Runemastered Ancient Leggings","Runemastered Covered Sabatons","Runemastered Secured Leggings","Runemastered Stacked Sabatons","Runeforged Dragonscale Boots","Runeforged Elaborate Sandals","Runeforged Embroidered Boots","Runeforged Faithful Leggings","Runeforged Feathered Sandals","Runeforged Fortress Sabatons","Runeforged Lizardscale Boots","Runeforged Reefsteel Greaves","Runeforged Sandsworn Sandals","Runemastered Braced Sabatons","Runemastered Lattice Sandals","Runemastered Trimmed Greaves","Runemastered Wrapped Sandals","Runeforged Apostle Leggings","Runeforged Bastion Sabatons","Runeforged Covered Sabatons","Runeforged Cryptic Leggings","Runeforged Daggerfoot Shoes","Runeforged Elegant Slippers","Runeforged Flexile Sabatons","Runeforged Monument Greaves","Runeforged Secured Leggings","Runeforged Stacked Sabatons","Runeforged Steelpoint Shoes","Runeforged Tasalian Greaves","Runeforged Treerunner Shoes","Runeforged Veteran Sabatons","Runeforged Warlock Leggings","Runemastered Bronze Greaves","Runemastered Embossed Boots","Runemastered Steeltoe Boots","Runemastered Threaded Shoes","Runeforged Braced Sabatons","Runeforged Bulwark Greaves","Runeforged Drakeskin Boots","Runeforged Elegant Greaves","Runeforged Lattice Sandals","Runeforged Padded Leggings","Runeforged Quickslip Shoes","Runeforged Sekhema Sandals","Runeforged Studded Sandals","Runeforged Totemic Greaves","Runeforged Trimmed Greaves","Runeforged Weaver Leggings","Runeforged Wrapped Sandals","Runemastered Cinched Boots","Runemastered Grand Cuisses","Runemastered Hunting Shoes","Runemastered Mail Sabatons","Runemastered Rough Greaves","Runemastered Silk Slippers","Runemastered Stone Greaves","Runemastered Straw Sandals","Runeforged Bronze Greaves","Runeforged Carved Greaves","Runeforged Embossed Boots","Runeforged Noble Sabatons","Runeforged Ornate Greaves","Runeforged Pious Leggings","Runeforged Steeltoe Boots","Runeforged Threaded Shoes","Runeforged Wanderer Shoes","Runemastered Iron Greaves","Runemastered Velour Shoes","Runeforged Bold Sabatons","Runeforged Bound Sandals","Runeforged Cavalry Boots","Runeforged Charmed Shoes","Runeforged Cinched Boots","Runeforged Gilt Leggings","Runeforged Grand Cuisses","Runeforged Hunting Shoes","Runeforged Mail Sabatons","Runeforged Pelt Leggings","Runeforged Rawhide Boots","Runeforged Rough Greaves","Runeforged Silk Slippers","Runeforged Stone Greaves","Runeforged Straw Sandals","Runeforged Studded Boots","Runemastered Laced Boots","Runeforged Bladed Shoes","Runeforged Flared Boots","Runeforged Flax Sandals","Runeforged Frayed Shoes","Runeforged Iron Greaves","Runeforged Vaal Greaves","Runeforged Velour Shoes","Runeforged Laced Boots","Shamanistic Leggings","Blacksteel Sabatons","Silverbuckled Shoes","Soldiering Sabatons","Dunerunner Sandals","Leatherplate Boots","Luxurious Slippers","Serpentscale Boots","Adherent Leggings","Dragonscale Boots","Elaborate Sandals","Embroidered Boots","Faithful Leggings","Feathered Sandals","Fortress Sabatons","Goldwork Sabatons","Lionheart Greaves","Lizardscale Boots","Reefsteel Greaves","Sandsworn Sandals","Ancient Leggings","Apostle Leggings","Bastion Sabatons","Covered Sabatons","Cryptic Leggings","Daggerfoot Shoes","Elegant Slippers","Flexile Sabatons","Monument Greaves","Secured Leggings","Stacked Sabatons","Steelpoint Shoes","Tasalian Greaves","Treerunner Shoes","Veteran Sabatons","Warlock Leggings","Bangled Sandals","Braced Sabatons","Bulwark Greaves","Drakeskin Boots","Elegant Greaves","Lattice Sandals","Padded Leggings","Quickslip Shoes","Sekhema Sandals","Studded Sandals","Totemic Greaves","Trimmed Greaves","Weaver Leggings","Wrapped Sandals","Bound Leggings","Bronze Greaves","Carved Greaves","Embossed Boots","Golden Greaves","Noble Sabatons","Ornate Greaves","Pious Leggings","Plated Greaves","Steeltoe Boots","Threaded Shoes","Wanderer Shoes","Wayfarer Shoes","Bold Sabatons","Bound Sandals","Cavalry Boots","Charmed Shoes","Cinched Boots","Gilt Leggings","Grand Cuisses","Hunting Shoes","Laced Sandals","Mail Sabatons","Pelt Leggings","Rawhide Boots","Rough Greaves","Silk Slippers","Stone Greaves","Straw Sandals","Studded Boots","Bladed Shoes","Flared Boots","Flax Sandals","Frayed Shoes","Iron Greaves","Vaal Greaves","Velour Shoes","Bound Boots","Laced Boots","Sleek Boots"],
  "armour.buckler": ["Runemastered Venerable Defender","Runeforged Bladeguard Buckler","Runeforged Spikeward Buckler","Runemastered Leather Buckler","Runeforged Gutspike Buckler","Runeforged Jingling Buckler","Runeforged Laminate Buckler","Runemastered Ornate Buckler","Runemastered Plated Buckler","Runemastered Ridged Buckler","Runemastered Spiked Buckler","Runemastered Wooden Buckler","Runeforged Ancient Buckler","Runeforged Leather Buckler","Runemastered Array Buckler","Runeforged Desert Buckler","Runeforged Ornate Buckler","Runeforged Plated Buckler","Runeforged Ridged Buckler","Runeforged Ringed Buckler","Runeforged Spiked Buckler","Runeforged Wooden Buckler","Runemastered Iron Buckler","Runeforged Aegis Buckler","Runeforged Array Buckler","Runeforged Edged Buckler","Runeforged Pearl Buckler","Runeforged Iron Buckler","Bladeguard Buckler","Spikeward Buckler","Gutspike Buckler","Jingling Buckler","Laminate Buckler","Ancient Buckler","Leather Buckler","Painted Buckler","Coiled Buckler","Desert Buckler","Ornate Buckler","Plated Buckler","Ridged Buckler","Ringed Buckler","Spiked Buckler","Wooden Buckler","Aegis Buckler","Array Buckler","Edged Buckler","Pearl Buckler","Iron Buckler","Oak Buckler"],
  "armour.chest": ["Runemastered Sacrificial Regalia","Runemastered Ironclad Vestments","Runemastered Sacrificial Mantle","Runeforged Sacrificial Regalia","Runemastered Elementalist Robe","Runemastered Pilgrim Vestments","Runemastered Revered Vestments","Runemastered Serpentscale Coat","Runeforged Adherent's Raiment","Runeforged Clandestine Jacket","Runeforged Heartcarver Mantle","Runeforged Ironclad Vestments","Runeforged Sacrificial Mantle","Runeforged Trailblazer Armour","Runemastered Cleric Vestments","Runemastered Enlightened Robe","Runemastered Gilded Vestments","Runemastered Maraketh Cuirass","Runemastered Scalper's Jacket","Runeforged Chieftain Cuirass","Runeforged Elementalist Robe","Runeforged Falconer's Jacket","Runeforged Feathered Raiment","Runeforged Pilgrim Vestments","Runeforged Revered Vestments","Runeforged Serpentscale Coat","Runeforged Swiftstalker Coat","Runemastered Explorer Armour","Runemastered Ornate Ringmail","Runemastered Pathfinder Coat","Runemastered Primal Markings","Runemastered Tideseer Mantle","Runemastered Vagabond Armour","Runemastered Wayfarer Jacket","Runeforged Champion Cuirass","Runeforged Cleric Vestments","Runeforged Enlightened Robe","Runeforged Gilded Vestments","Runeforged Gladiator Armour","Runeforged Hardleather Coat","Runeforged Itinerant Jacket","Runeforged Juggernaut Plate","Runeforged Lizardscale Coat","Runeforged Maraketh Cuirass","Runeforged Occultist Mantle","Runeforged Plated Vestments","Runeforged Sacramental Robe","Runeforged Scalper's Jacket","Runeforged Scoundrel Jacket","Runeforged Venerated Mantle","Runeforged Zenith Vestments","Runemastered Ancestral Mail","Runemastered Anchorite Garb","Runemastered Exquisite Vest","Runemastered Feathered Robe","Runemastered Mail Vestments","Runemastered Plated Raiment","Runemastered Rusted Cuirass","Runemastered Votive Raiment","Runefather's Grasping Mail","Runeforged Abyssal Cuirass","Runeforged Ceremonial Robe","Runeforged Colosseum Plate","Runeforged Conjurer Mantle","Runeforged Conqueror Plate","Runeforged Explorer Armour","Runeforged Flowing Raiment","Runeforged Hawker's Jacket","Runeforged Pathfinder Coat","Runeforged Primal Markings","Runeforged Seastorm Mantle","Runeforged Slipstrike Vest","Runeforged Soldier Cuirass","Runeforged Tideseer Mantle","Runeforged Tournament Mail","Runeforged Vagabond Armour","Runeforged Warlord Cuirass","Runeforged Wayfarer Jacket","Runeforged Wolfskin Mantle","Runemastered Armoured Vest","Runemastered Assassin Garb","Runemastered Corvus Mantle","Runemastered Grand Regalia","Runemastered Grasping Mail","Runemastered Havoc Raiment","Runemastered Heroic Armour","Runemastered Knight Armour","Runemastered Marabout Garb","Runemastered Rhoahide Coat","Runemastered Shaman Mantle","Runemastered Shrouded Vest","Runemastered Smuggler Coat","Runemastered Tattered Robe","Runeforged Ancestral Mail","Runeforged Anchorite Garb","Runeforged Arcane Raiment","Runeforged Dastard Armour","Runeforged Exquisite Vest","Runeforged Feathered Robe","Runeforged Glorious Plate","Runeforged Mail Vestments","Runeforged Mystic Raiment","Runeforged Plated Raiment","Runeforged Rambler Jacket","Runeforged Rusted Cuirass","Runeforged Torment Jacket","Runeforged Utzaal Cuirass","Runeforged Votive Raiment","Runeforged Wyrmscale Coat","Runemastered Ancient Mail","Runemastered Bone Raiment","Runemastered Cloaked Mail","Runemastered Hexer's Robe","Runemastered Iron Cuirass","Runemastered Keth Raiment","Runemastered Leather Vest","Runemastered Quilted Vest","Runemastered Raider Plate","Runemastered Rogue Armour","Runemastered Scout's Vest","Runemastered Strider Vest","Runemastered Studded Vest","Runemastered Vaal Cuirass","Runemastered Waxed Jacket","Runeforged Armoured Vest","Runeforged Assassin Garb","Runeforged Corvus Mantle","Runeforged Elegant Plate","Runeforged Grand Regalia","Runeforged Grasping Mail","Runeforged Havoc Raiment","Runeforged Heroic Armour","Runeforged Imperial Robe","Runeforged Knight Armour","Runeforged Lamellar Mail","Runeforged Marabout Garb","Runeforged Monastic Garb","Runeforged Rhoahide Coat","Runeforged River Raiment","Runeforged Shaman Mantle","Runeforged Shrouded Mail","Runeforged Shrouded Vest","Runeforged Slayer Armour","Runeforged Smuggler Coat","Runeforged Stone Cuirass","Runeforged Tattered Robe","Runemastered Hermit Garb","Runemastered Steel Plate","Runeforged Ascetic Garb","Runeforged Austere Garb","Runeforged Bone Raiment","Runeforged Cloaked Mail","Runeforged Corsair Coat","Runeforged Corsair Vest","Runeforged Death Mantle","Runeforged Hatungo Garb","Runeforged Hexer's Robe","Runeforged Iron Cuirass","Runeforged Keth Raiment","Runeforged Layered Vest","Runeforged Leather Vest","Runeforged Mantled Mail","Runeforged Ornate Plate","Runeforged Quilted Vest","Runeforged Raider Plate","Runeforged Rogue Armour","Runeforged Scout's Vest","Runeforged Sleek Jacket","Runeforged Strider Vest","Runeforged Studded Vest","Runeforged Vaal Cuirass","Runeforged Waxed Jacket","Runemastered Altar Robe","Runemastered Chain Mail","Runemastered Full Plate","Runemastered Scale Mail","Runeforged Devout Garb","Runeforged Golden Mail","Runeforged Heavy Plate","Runeforged Hermit Garb","Runeforged Pelt Mantle","Runeforged Runner Vest","Runeforged Steel Plate","Runemastered Silk Robe","Runeforged Altar Robe","Runeforged Chain Mail","Runeforged Death Mail","Runeforged Full Plate","Runeforged Scale Mail","Runeforged Thane Mail","Runeforged Fur Plate","Runeforged Mail Coat","Runeforged Silk Robe","Runeforged Vile Robe","Runemastered Garment","Cursespeaker's Robe","Sacrificial Regalia","Adherent's Raiment","Clandestine Jacket","Heartcarver Mantle","Ironclad Vestments","Runeforged Garment","Sacrificial Mantle","Trailblazer Armour","Chieftain Cuirass","Elementalist Robe","Falconer's Jacket","Feathered Raiment","Pilgrim Vestments","Revered Vestments","Sandsworn Cuirass","Serpentscale Coat","Swiftstalker Coat","Templar Vestments","Champion Cuirass","Cleric Vestments","Enlightened Robe","Gilded Vestments","Gladiator Armour","Hardleather Coat","Itinerant Jacket","Juggernaut Plate","Lizardscale Coat","Maraketh Cuirass","Occultist Mantle","Plated Vestments","Sacramental Robe","Scalper's Jacket","Scoundrel Armour","Scoundrel Jacket","Venerated Mantle","Zenith Vestments","Abyssal Cuirass","Barbarian Plate","Bearskin Mantle","Ceremonial Robe","Chain Vestments","Colosseum Plate","Conjurer Mantle","Conqueror Plate","Evangelist Garb","Explorer Armour","Flowing Raiment","Hawker's Jacket","Ornate Ringmail","Pathfinder Coat","Primal Markings","Seastorm Mantle","Slipstrike Vest","Soldier Cuirass","Tideseer Mantle","Tournament Mail","Vagabond Armour","Wanderer Armour","Warlord Cuirass","Wayfarer Jacket","Wolfskin Mantle","Ancestral Mail","Anchorite Garb","Arcane Raiment","Dastard Armour","Exquisite Vest","Feathered Robe","Glorious Plate","Luxurious Robe","Mail Vestments","Mystic Raiment","Patchwork Vest","Plated Raiment","Rambler Jacket","Rugged Cuirass","Rusted Cuirass","Torment Jacket","Utzaal Cuirass","Votive Raiment","Wyrmscale Coat","Armoured Vest","Assassin Garb","Corvus Mantle","Elegant Plate","Grand Regalia","Grasping Mail","Havoc Raiment","Heroic Armour","Imperial Robe","Knight Armour","Lamellar Mail","Marabout Garb","Monastic Garb","Rhoahide Coat","River Raiment","Shaman Mantle","Shrouded Mail","Shrouded Vest","Slayer Armour","Smuggler Coat","Stone Cuirass","Tattered Robe","Ancient Mail","Ascetic Garb","Austere Garb","Bone Raiment","Cloaked Mail","Corsair Coat","Corsair Vest","Death Mantle","Golden Plate","Hatungo Garb","Hexer's Robe","Hunting Coat","Iron Cuirass","Keth Raiment","Layered Vest","Leather Vest","Mantled Mail","Oiled Jacket","Ornate Plate","Quilted Vest","Raider Plate","Rogue Armour","Scout's Vest","Sleek Jacket","Strider Vest","Studded Vest","Vaal Cuirass","Waxed Jacket","Devout Garb","Golden Mail","Heavy Plate","Hermit Garb","Pelt Mantle","Riding Coat","Runner Vest","Steel Plate","Altar Robe","Avian Robe","Chain Mail","Death Mail","Full Plate","Scale Mail","Thane Mail","Fur Plate","Mail Coat","Ring Mail","Silk Robe","Vile Robe","Garment"],
  "armour.focus": ["Runemastered Engraved Focus","Runemastered Crystal Focus","Runeforged Engraved Focus","Runeforged Hallowed Focus","Runeforged Tasalian Focus","Runemastered Antler Focus","Runemastered Plumed Focus","Runemastered Voodoo Focus","Runeforged Arrayed Focus","Runeforged Attuned Focus","Runeforged Crystal Focus","Runeforged Cultist Focus","Runeforged Druidic Focus","Runeforged Elegant Focus","Runeforged Leyline Focus","Runemastered Tonal Focus","Runemastered Woven Focus","Runeforged Antler Focus","Runeforged Plumed Focus","Runeforged Sacred Focus","Runeforged Voodoo Focus","Runemastered Twig Focus","Runeforged Magus Focus","Runeforged Runed Focus","Runeforged Tonal Focus","Runeforged Whorl Focus","Runeforged Woven Focus","Runeforged Twig Focus","Engraved Focus","Hallowed Focus","Jingling Focus","Staghorn Focus","Tasalian Focus","Arrayed Focus","Attuned Focus","Crystal Focus","Cultist Focus","Druidic Focus","Elegant Focus","Leyline Focus","Antler Focus","Plumed Focus","Sacred Focus","Voodoo Focus","Wreath Focus","Magus Focus","Runed Focus","Tonal Focus","Whorl Focus","Woven Focus","Twig Focus"],
  "armour.gloves": ["Runemastered Burnished Gauntlets","Runeforged Blacksteel Gauntlets","Runemastered Embroidered Gloves","Runemastered Ringmail Gauntlets","Runeforged Burnished Gauntlets","Runeforged Commander Gauntlets","Runeforged Steelmail Gauntlets","Runemastered Doubled Gauntlets","Runemastered Layered Gauntlets","Runemastered Sectioned Bracers","Runeforged Embroidered Gloves","Runeforged Ringmail Gauntlets","Runemastered Grand Manchettes","Runemastered Intricate Gloves","Runemastered Pauascale Gloves","Runeforged Cultist Gauntlets","Runeforged Doubled Gauntlets","Runeforged Layered Gauntlets","Runeforged Sectioned Bracers","Runeforged Sirenscale Gloves","Runemastered Bolstered Mitts","Runemastered Jewelled Gloves","Runemastered Plate Gauntlets","Runemastered Stitched Gloves","Runeforged Engraved Bracers","Runeforged Grand Manchettes","Runeforged Hardened Bracers","Runeforged Intricate Gloves","Runeforged Ornate Gauntlets","Runeforged Pauascale Gloves","Runeforged Polished Bracers","Runeforged Stalking Bracers","Runeforged Zealot Gauntlets","Runemastered Goldcast Cuffs","Runemastered Spined Bracers","Runemastered Tempered Mitts","Runemastered Verisium Cuffs","Runeforged Bolstered Mitts","Runeforged Feathered Mitts","Runeforged Jewelled Gloves","Runeforged Kalguuran Cuffs","Runeforged Plate Gauntlets","Runeforged Refined Bracers","Runeforged Righteous Cuffs","Runeforged Stitched Gloves","Runemastered Furtive Wraps","Runemastered Moulded Mitts","Runemastered Riveted Mitts","Runemastered Sombre Gloves","Runemastered Suede Bracers","Runemastered Utility Wraps","Runeforged Adherent Cuffs","Runeforged Adorned Gloves","Runeforged Barbed Bracers","Runeforged Baroque Gloves","Runeforged Detailed Mitts","Runeforged Fists of Stone","Runeforged Gleaming Cuffs","Runeforged Goldcast Cuffs","Runeforged Knightly Mitts","Runeforged Opulent Gloves","Runeforged Spiked Bracers","Runeforged Spined Bracers","Runeforged Tempered Mitts","Runemastered Fine Bracers","Runemastered Firm Bracers","Runemastered Spiral Wraps","Runemastered Stocky Mitts","Runeforged Adorned Wraps","Runeforged Ancient Cuffs","Runeforged Ancient Mitts","Runeforged Bound Bracers","Runeforged Buckled Wraps","Runeforged Elegant Wraps","Runeforged Furtive Wraps","Runeforged Grand Bracers","Runeforged Massive Mitts","Runeforged Moulded Mitts","Runeforged Riveted Mitts","Runeforged Secured Wraps","Runeforged Sombre Gloves","Runeforged Suede Bracers","Runeforged Utility Wraps","Runemastered Gauze Wraps","Runemastered Linen Wraps","Runemastered Titan Mitts","Runemastered Torn Gloves","Runeforged Fine Bracers","Runeforged Firm Bracers","Runeforged Ornate Cuffs","Runeforged Ornate Mitts","Runeforged Signet Cuffs","Runeforged Spiral Wraps","Runeforged Stocky Mitts","Runemastered Aged Cuffs","Runemastered Rope Cuffs","Runeforged Bound Cuffs","Runeforged Gauze Wraps","Runeforged Gold Gloves","Runeforged Grand Mitts","Runeforged Grim Gloves","Runeforged Linen Wraps","Runeforged Titan Mitts","Runeforged Torn Gloves","Runeforged Vaal Gloves","Runeforged Aged Cuffs","Runeforged Rope Cuffs","Runeforged Vaal Mitts","Runeforged Vaal Wraps","Blacksteel Gauntlets","Runeforged War Wraps","Burnished Gauntlets","Commander Gauntlets","Steelmail Gauntlets","Embellished Gloves","Embroidered Gloves","Ironmail Gauntlets","Ringmail Gauntlets","Ancient Gauntlets","Captain Gauntlets","Cultist Gauntlets","Doubled Gauntlets","Layered Gauntlets","Sectioned Bracers","Sirenscale Gloves","Engraved Bracers","Grand Manchettes","Hardened Bracers","Intricate Gloves","Ornate Gauntlets","Pauascale Gloves","Polished Bracers","Stalking Bracers","Zealot Gauntlets","Bolstered Mitts","Feathered Mitts","Hunting Bracers","Jewelled Gloves","Kalguuran Cuffs","Plate Gauntlets","Refined Bracers","Righteous Cuffs","Stitched Gloves","Tethering Bands","Adherent Cuffs","Adorned Gloves","Barbed Bracers","Baroque Gloves","Detailed Mitts","Fists of Stone","Gleaming Cuffs","Goldcast Cuffs","Golden Bracers","Heirloom Cuffs","Knightly Mitts","Ominous Gloves","Opulent Gloves","Spiked Bracers","Spined Bracers","Tempered Mitts","Adorned Wraps","Ancient Cuffs","Ancient Mitts","Bandage Wraps","Bound Bracers","Braided Cuffs","Buckled Wraps","Cambric Wraps","Elegant Mitts","Elegant Wraps","Furtive Wraps","Grand Bracers","Massive Mitts","Moulded Mitts","Riveted Mitts","Secured Wraps","Sombre Gloves","Suede Bracers","Swift Bracers","Utility Wraps","Fine Bracers","Firm Bracers","Ornate Cuffs","Ornate Mitts","Plated Mitts","Signet Cuffs","Spiral Wraps","Stocky Mitts","Bound Cuffs","Gauze Wraps","Gold Gloves","Grand Mitts","Grim Gloves","Linen Wraps","Titan Mitts","Torn Gloves","Vaal Gloves","Aged Cuffs","Rope Cuffs","Vaal Mitts","Vaal Wraps","War Wraps"],
  "armour.helmet": ["Runeforged Commander Greathelm","Runeforged Warmonger Greathelm","Runemastered Leatherbound Hood","Runemastered Soldier Greathelm","Runemastered Warrior Greathelm","Runemastered Wrapped Greathelm","Runeforged Guardian Greathelm","Runeforged Imperial Greathelm","Runeforged Sentinel Greathelm","Runemastered Fierce Greathelm","Runemastered Rusted Greathelm","Runemastered Spired Greathelm","Runemastered Spiritbone Crown","Runeforged Elegant Greathelm","Runeforged Gladiatorial Helm","Runeforged Goliath Greathelm","Runeforged Leatherbound Hood","Runeforged Paragon Greathelm","Runeforged Soldier Greathelm","Runeforged Warrior Greathelm","Runeforged Wrapped Greathelm","Runemastered Elite Greathelm","Runemastered Feathered Tiara","Runemastered Tenebrous Crown","Runemastered Vermeil Circlet","Runeforged Deerstalker Hood","Runeforged Fierce Greathelm","Runeforged Inquisitor Crown","Runeforged Masked Greathelm","Runeforged Rusted Greathelm","Runeforged Spired Greathelm","Runeforged Spiritbone Crown","Runemastered Beaded Circlet","Runemastered Decorated Helm","Runemastered Twilight Tiara","Runeforged Ancestral Tiara","Runeforged Elite Greathelm","Runeforged Feathered Tiara","Runeforged Noble Greathelm","Runeforged Sandsworn Tiara","Runeforged Sorcerous Tiara","Runeforged Vermeil Circlet","Runemastered Ancient Visor","Runemastered Cultist Crown","Runemastered Shielded Helm","Runeforged Beaded Circlet","Runeforged Decorated Helm","Runeforged Freebooter Cap","Runeforged Hallowed Crown","Runeforged Skycrown Tiara","Runeforged Twilight Tiara","Runemastered Armoured Cap","Runemastered Brimmed Helm","Runemastered Gold Circlet","Runemastered Grand Visage","Runemastered Guarded Helm","Runemastered Horned Crown","Runemastered Martyr Crown","Runemastered Twig Circlet","Runemastered Visored Helm","Runemastered Wicker Tiara","Runeforged Cabalist Helm","Runeforged Champion Helm","Runeforged Cryptic Crown","Runeforged Cultist Crown","Runeforged Druidic Crown","Runeforged Grinning Mask","Runeforged Kamasan Tiara","Runeforged Noble Circlet","Runeforged Saintly Crown","Runeforged Shielded Helm","Runemastered Chain Tiara","Runemastered Corsair Cap","Runemastered Covert Hood","Runemastered Cowled Helm","Runemastered Heavy Crown","Runemastered Hooded Mask","Runemastered Hunter Hood","Runemastered Magus Tiara","Runemastered Shabby Hood","Runemastered Tribal Mask","Runemastered Veiled Mask","Runeforged Archon Crown","Runeforged Armoured Cap","Runeforged Brigand Mask","Runeforged Brimmed Helm","Runeforged Cryptic Helm","Runeforged Divine Crown","Runeforged Faridun Mask","Runeforged Gallant Helm","Runeforged Gold Circlet","Runeforged Grand Visage","Runeforged Guarded Helm","Runeforged Horned Crown","Runeforged Jungle Tiara","Runeforged Lavish Crown","Runeforged Martyr Crown","Runeforged Soaring Mask","Runeforged Trapper Hood","Runeforged Twig Circlet","Runeforged Visored Helm","Runeforged Wicker Tiara","Runemastered Death Mask","Runemastered Iron Crown","Runemastered Jade Tiara","Runemastered Solid Mask","Runemastered Velvet Cap","Runeforged Chain Tiara","Runeforged Closed Helm","Runeforged Corsair Cap","Runeforged Covert Hood","Runeforged Cowled Helm","Runeforged Heavy Crown","Runeforged Hooded Mask","Runeforged Hunter Hood","Runeforged Magus Tiara","Runeforged Pariah Mask","Runeforged Shabby Hood","Runeforged Shaded Mask","Runeforged Swathed Cap","Runeforged Tribal Mask","Runeforged Veiled Mask","Runeforged Warded Helm","Runeforged Wrapped Cap","Runemastered Face Mask","Runemastered Hewn Mask","Runemastered Viper Cap","Runeforged Avian Mask","Runeforged Death Mask","Runeforged Desert Cap","Runeforged Iron Crown","Runeforged Jade Tiara","Runeforged Solid Mask","Runeforged Velvet Cap","Runemastered Felt Cap","Runeforged Face Mask","Runeforged Hewn Mask","Runeforged Lace Hood","Runeforged Viper Cap","Runeforged Woven Cap","Commander Greathelm","Homeguard Greathelm","Mercenary Greathelm","Runeforged Felt Cap","Warmonger Greathelm","Corroded Greathelm","Guardian Greathelm","Imperial Greathelm","Sentinel Greathelm","Elegant Greathelm","Gladiatorial Helm","Goliath Greathelm","Leatherbound Hood","Paragon Greathelm","Soldier Greathelm","Warrior Greathelm","Wrapped Greathelm","Deerstalker Hood","Fierce Greathelm","Inquisitor Crown","Masked Greathelm","Rusted Greathelm","Spired Greathelm","Spiritbone Crown","Ancestral Tiara","Druidic Circlet","Elite Greathelm","Feathered Tiara","Noble Greathelm","Sandsworn Tiara","Sorcerous Tiara","Tenebrous Crown","Vermeil Circlet","Beaded Circlet","Decorated Helm","Desert Circlet","Freebooter Cap","Hallowed Crown","Skycrown Tiara","Twilight Tiara","Ancient Visor","Cabalist Helm","Champion Helm","Cryptic Crown","Cultist Crown","Druidic Crown","Engraved Helm","Golden Visage","Grinning Mask","Kamasan Tiara","Noble Circlet","Saintly Crown","Shielded Helm","Skulking Mask","Archon Crown","Armoured Cap","Brigand Mask","Brimmed Helm","Cryptic Helm","Divine Crown","Faridun Mask","Forest Crown","Gallant Helm","Gold Circlet","Grand Visage","Guarded Helm","Horned Crown","Jungle Tiara","Lavish Crown","Mailed Crown","Martyr Crown","Soaring Mask","Soldier Helm","Trapper Hood","Twig Circlet","Visored Helm","Wicker Tiara","Zealot Crown","Avian Tiara","Bandit Mask","Cassis Helm","Chain Tiara","Closed Helm","Corsair Cap","Covert Hood","Cowled Helm","Heavy Crown","Hooded Mask","Hunter Hood","Magus Tiara","Narrow Hood","Pariah Mask","Rotted Hood","Shabby Hood","Shaded Mask","Swathed Cap","Tribal Mask","Veiled Mask","Warded Helm","Wrapped Cap","Avian Mask","Death Mask","Desert Cap","Domed Helm","Iron Crown","Jade Tiara","Solid Mask","Velvet Cap","Face Mask","Hewn Mask","Lace Hood","Viper Cap","Woven Cap","Felt Cap","Oak Mask","Wool Cap"],
  "armour.quiver": ["Penetrating Quiver","Broadhead Quiver","Two-Point Quiver","Serrated Quiver","Visceral Quiver","Primed Quiver","Sacral Quiver","Volant Quiver","Blunt Quiver","Toxic Quiver","Fire Quiver"],
  "armour.shield": ["Runemastered Blacksteel Tower Shield","Runemastered Splintered Tower Shield","Runemastered Barricade Tower Shield","Runemastered Heraldric Tower Shield","Runemastered Intricate Crest Shield","Runeforged Blacksteel Crest Shield","Runeforged Blacksteel Tower Shield","Runeforged Goldworked Tower Shield","Runeforged Splintered Tower Shield","Runemastered Crucible Tower Shield","Runemastered Effigial Tower Shield","Runemastered Jingling Crest Shield","Runeforged Barricade Tower Shield","Runeforged Glowering Crest Shield","Runeforged Heraldric Tower Shield","Runeforged Intricate Crest Shield","Runeforged Quartered Crest Shield","Runeforged Sectarian Crest Shield","Runemastered Painted Tower Shield","Runemastered Rampart Tower Shield","Runeforged Ancestor Tower Shield","Runeforged Crucible Tower Shield","Runeforged Dekharan Crest Shield","Runeforged Effigial Tower Shield","Runeforged Empyreal Crest Shield","Runeforged Fortress Tower Shield","Runeforged Jingling Crest Shield","Runeforged Sekheman Crest Shield","Runemastered Blazon Crest Shield","Runemastered Braced Tower Shield","Runemastered Emblem Crest Shield","Runeforged Bulwark Tower Shield","Runeforged Defiant Tower Shield","Runeforged Deified Crest Shield","Runeforged Painted Tower Shield","Runeforged Phalanx Tower Shield","Runeforged Rampart Tower Shield","Runeforged Tawhoan Tower Shield","Runeforged Wayward Crest Shield","Runemastered Sigil Crest Shield","Runemastered Venerable Defender","Runeforged Blazon Crest Shield","Runeforged Braced Tower Shield","Runeforged Emblem Crest Shield","Runemastered Omen Crest Shield","Runemastered Vaal Tower Shield","Runeforged Noble Tower Shield","Runeforged Royal Tower Shield","Runeforged Sigil Crest Shield","Runeforged Stoic Crest Shield","Runeforged Stone Tower Shield","Runemastered Glacial Fortress","Runeforged Omen Crest Shield","Runeforged Seer Crest Shield","Runeforged Vaal Crest Shield","Runeforged Vaal Tower Shield","Runeforged Stratified Targe","Runemastered Crescent Targe","Runemastered Hardwood Targe","Runeforged Feathered Targe","Runeforged Chiseled Targe","Runeforged Crescent Targe","Runeforged Hardwood Targe","Runeforged Polished Targe","[DNT] Venerable Defender","Metalworked Tower Shield","Runeforged Aureate Targe","Runeforged Baroque Targe","Runeforged Mammoth Targe","Runeforged Soaring Targe","Runeforged Studded Targe","Blacksteel Crest Shield","Blacksteel Tower Shield","Goldworked Tower Shield","Runeforged Carved Targe","Runeforged Golden Targe","Runeforged Mosaic Targe","Runeforged Pelage Targe","Splintered Tower Shield","Barricade Tower Shield","Glowering Crest Shield","Heraldric Tower Shield","Intricate Crest Shield","Quartered Crest Shield","Runeforged Avian Targe","Runeforged Grand Targe","Runeforged Stone Targe","Sectarian Crest Shield","Ancestor Tower Shield","Crucible Tower Shield","Dekharan Crest Shield","Effigial Tower Shield","Empyreal Crest Shield","Engraved Crest Shield","Fortress Tower Shield","Jingling Crest Shield","Sekheman Crest Shield","Bulwark Tower Shield","Cultist Tower Shield","Defiant Tower Shield","Deified Crest Shield","Painted Crest Shield","Painted Tower Shield","Phalanx Tower Shield","Rampart Tower Shield","Tawhoan Tower Shield","Wayward Crest Shield","Blazon Crest Shield","Braced Tower Shield","Descry Crest Shield","Emblem Crest Shield","Noble Tower Shield","Royal Tower Shield","Sigil Crest Shield","Stoic Crest Shield","Stone Tower Shield","Venerable Defender","Aged Tower Shield","Omen Crest Shield","Seer Crest Shield","Vaal Crest Shield","Vaal Tower Shield","Glacial Fortress","Stratified Targe","Feathered Targe","Fur-lined Targe","Mercenary Targe","Chiseled Targe","Crescent Targe","Hardwood Targe","Ironwood Targe","Polished Targe","Aureate Targe","Baroque Targe","Golden Shield","Mammoth Targe","Soaring Targe","Studded Targe","Carved Targe","Golden Targe","Mosaic Targe","Pelage Targe","Avian Targe","Grand Targe","Stone Targe"],
  "weapon.bow": ["Runeforged Dualstring Bow","Runeforged Composite Bow","Runeforged Recurve Bow","Runeforged Warden Bow","Runeforged Zealot Bow","Runeforged Crude Bow","Runeforged Shortbow","Heartwood Shortbow","Snakewood Shortbow","Ironwood Shortbow","Double Limb Bow","Obliterator Bow","Dualstring Bow","Artillery Bow","Composite Bow","Protector Bow","Warmonger Bow","Adherent Bow","Guardian Bow","Militant Bow","Cavalry Bow","Cultist Bow","Fanatic Bow","Recurve Bow","Gemini Bow","Tribal Bow","Warden Bow","Zealot Bow","Crude Bow","Heavy Bow","Rider Bow","Greatbow","Shortbow","Twin Bow"],
  "weapon.claw": ["Razorglass Claw","Sharktooth Claw","Armoured Claw","Piercing Claw","Wolfbone Claw","Forked Claw","Hooked Claw","Plated Claw","Arced Claw","Crude Claw","Edged Claw","Talon Claw","Pict Claw"],
  "weapon.crossbow": ["Runeforged Makeshift Crossbow","Runeforged Bombard Crossbow","Runemastered Tense Crossbow","Runeforged Sturdy Crossbow","Runemastered Dyad Crossbow","Runeforged Tense Crossbow","Runeforged Dyad Crossbow","Blackfire Crossbow","Cannonade Crossbow","Construct Crossbow","Makeshift Crossbow","Varnished Crossbow","Cumbrous Crossbow","Dedalian Crossbow","Desolate Crossbow","Engraved Crossbow","Esoteric Crossbow","Piercing Crossbow","Bombard Crossbow","Elegant Crossbow","Painted Crossbow","Flexed Crossbow","Gemini Crossbow","Robust Crossbow","Sturdy Crossbow","Trarthan Cannon","Alloy Crossbow","Bleak Crossbow","Siege Crossbow","Stout Crossbow","Tense Crossbow","Dyad Crossbow","Taut Crossbow","Twin Crossbow"],
  "weapon.dagger": ["[DNT] Crystalline Dagger","[DNT] Ritualistic Dagger","[DNT] Prominent Dagger","[DNT] Crescent Dagger","[DNT] Intricade Knife","[DNT] Midnight Dagger","[DNT] Carving Knife","Bloodletting Dagger","[DNT] Hag Knife","Obsidian Dagger","Parrying Dagger","Engraved Knife","Skinning Knife","Simple Dagger","Mail Breaker","Arcane Dirk","Crone Knife","Glass Shank","Moon Dagger","Kris Knife","Cinquedea"],
  "weapon.flail": ["[DNT] Righteous Flail","[DNT] Shackled Flail","[DNT] Slivered Flail","[DNT] Boulder Flail","[DNT] Twofold Flail","[DNT] Winding Flail","[DNT] Banded Flail","[DNT] Ferric Flail","Splintered Flail","Abyssal Flail","Guarded Flail","Slender Flail","Tearing Flail","Icicle Flail","Chain Flail","Great Flail","Stone Flail","Holy Flail","Iron Flail","Ring Flail","Twin Flail"],
  "weapon.oneaxe": ["[DNT] Callous Hatchet","[DNT] Hacking Hatchet","[DNT] Ritualistic Axe","[DNT] Moonlight Axe","[DNT] Towering Axe","[DNT] Vagabond Axe","[DNT] Catcher Axe","Boarding Hatchet","Extended Cleaver","Carving Hatchet","Profane Cleaver","Sacrificial Axe","[DNT] Aged Axe","Bandit Hatchet","Dread Hatchet","Crescent Axe","Dull Hatchet","Fury Cleaver","Bearded Axe","Battle Axe","Hook Axe"],
  "weapon.onemace": ["Runeforged Kalguuran Forgehammer","Runemastered Torment Club","Runeforged Marching Mace","Runemastered Wooden Club","Runeforged Morning Star","Runeforged Spiked Club","Runeforged Wooden Club","Kalguuran Forgehammer","Runeforged Slim Mace","Runeforged Warpick","Structured Hammer","Calescent Hammer","Construct Hammer","Execratus Hammer","Fortified Hammer","Smithing Hammer","Marauding Mace","Marching Mace","Molten Hammer","Brigand Mace","Flanged Mace","Morning Star","Torment Club","Akoyan Club","Bandit Mace","Battle Pick","Flared Mace","Plated Mace","Spiked Club","Strife Pick","Wooden Club","Crown Mace","Lumen Mace","Jade Club","Slim Mace","Warpick"],
  "weapon.onesword": ["[DNT] Siphoning Sword","[DNT] Coveted Blade","[DNT] Carved Blade","[DNT] Molten Blade","[DNT] Reaper Sword","Charred Shortsword","[DNT] Rider Blade","[DNT] Flat Blade","Runic Shortsword","[DNT] Halfsword","Commander Sword","Treasured Blade","Vampiric Blade","Energy Blade","Golden Blade","Sickle Sword","Broadsword","Dark Blade","Shortsword","Falchion","Scimitar","Cutlass","Messer"],
  "weapon.sceptre": ["Devotional Sceptre","Devouring Sceptre","Aromatic Sceptre","Hallowed Sceptre","Rattling Sceptre","Clasped Sceptre","Lupine Sceptre","Shrine Sceptre","Ochre Sceptre","Pious Sceptre","Stoic Sceptre","Wrath Sceptre","Omen Sceptre"],
  "weapon.spear": ["Runemastered Ironhead Spear","Runeforged Hardwood Spear","Runeforged Ironhead Spear","Runeforged Hunting Spear","Runeforged Barbed Spear","Runeforged Forked Spear","Runeforged Winged Spear","Runeforged War Spear","Crossblade Spear","Orichalcum Spear","Steelhead Spear","Branched Spear","Coursing Spear","Guardian Spear","Hardwood Spear","Ironhead Spear","Seaglass Spear","Stalking Spear","Striking Spear","Hunting Spear","Massive Spear","Pronged Spear","Soaring Spear","Akoyan Spear","Barbed Spear","Flying Spear","Forked Spear","Jagged Spear","Spiked Spear","Winged Spear","Broad Spear","Grand Spear","Helix Spear","Swift Spear","Sword Spear","War Spear"],
  "weapon.staff": ["[DNT] Cragbreaker Staff","[DNT] Driftwood Oar","Paralysing Staff","Permafrost Staff","Reflecting Staff","Sanctified Staff","Pyrophyte Staff","Perching Staff","Ravenous Staff","Spriggan Staff","Chiming Staff","Reaping Staff","Rending Staff","Roaring Staff","Voltaic Staff","Icicle Staff","Ashen Staff","Gelid Staff","Dark Staff"],
  "weapon.talisman": ["Runeforged Changeling Talisman","Runemastered Familial Talisman","Runeforged Familial Talisman","Runemastered Nettle Talisman","Runeforged Vicious Talisman","Runeforged Nettle Talisman","Changeling Talisman","Cinderbark Talisman","Condemned Talisman","Lumbering Talisman","Familial Talisman","Frenzied Talisman","Voltfang Talisman","Wildwood Talisman","Wingbeat Talisman","Ashbark Talisman","Howling Talisman","Roaring Talisman","Thunder Talisman","Vicious Talisman","Fungal Talisman","Nettle Talisman","Primal Talisman","Alpha Talisman","Cruel Talisman","Rabid Talisman","Spiny Talisman","Fang Talisman","Fury Talisman","Jade Talisman","Maji Talisman"],
  "weapon.twoaxe": ["[DNT] Feathersteel Halberd","[DNT] Intricate Greataxe","[DNT] Dividing Greataxe","[DNT] Notched Greataxe","[DNT] Severing Halberd","[DNT] Violent Greataxe","[DNT] Clawed Greataxe","Executioner Greataxe","[DNT] Grimhold Axe","Ceremonial Halberd","Splitting Greataxe","Monument Greataxe","Arched Greataxe","Jagged Greataxe","Rending Halberd","Savage Greataxe","Elegant Glaive","Ember Greataxe","Light Halberd","Reaver Glaive","Vile Greataxe"],
  "weapon.twomace": ["Runeforged Cultist Greathammer","Runemastered Studded Greatclub","Runeforged Leaden Greathammer","Runemastered Felled Greatclub","Runeforged Studded Greatclub","Runemastered Aberrant Sledge","Runemastered Oak Greathammer","Runeforged Felled Greatclub","Runeforged Oak Greathammer","Runeforged Crumbling Maul","Runeforged Pointed Maul","Runeforged Temple Maul","Runeforged Forge Maul","Snakewood Greathammer","Ironwood Greathammer","Cultist Greathammer","Disintegrating Maul","Fanatic Greathammer","Massive Greathammer","Precise Greathammer","Leaden Greathammer","Zealot Greathammer","Heavy Greathammer","Studded Greatclub","Tawhoan Greatclub","Totemic Greatclub","Felled Greatclub","Aberrant Sledge","Blacksmith Maul","Oak Greathammer","Crumbling Maul","Ruination Maul","Pointed Maul","Sacred Maul","Solemn Maul","Temple Maul","Anvil Maul","Forge Maul","Giant Maul","Greatmace"],
  "weapon.twosword": ["[DNT] Midnight Greatsword","[DNT] Crested Greatsword","[DNT] Ancient Longsword","[DNT] Carved Greatsword","[DNT] Ferric Greatsword","[DNT] Jagged Greatsword","[DNT] Holy Greatblade","[DNT] Wide Greatsword","Obsidian Greatsword","Ancient Greatblade","Corroded Longsword","Flanged Greatblade","Rippled Greatsword","Regalia Longsword","Blessed Claymore","Broad Greatsword","Stone Greatsword","Ultra Greatsword","Arced Longsword","Iron Greatsword","Keen Greatsword","Energy Blade"],
  "weapon.wand": ["Runemastered Runic Fork","Primordial Wand","Siphoning Wand","Critical Wand","Galvanic Wand","Offering Wand","Volatile Wand","Withered Wand","Attuned Wand","Dueling Wand","Torture Wand","Twisted Wand","Frigid Wand","Acrid Wand","Runic Fork","Bone Wand"],
  "weapon.warstaff": ["Runeforged Steelpoint Quarterstaff","Runemastered Warding Quarterstaff","Runeforged Crescent Quarterstaff","Runemastered Gothic Quarterstaff","Runeforged Wrapped Quarterstaff","Runeforged Gothic Quarterstaff","Runemastered Long Quarterstaff","Runeforged Long Quarterstaff","Skullcrusher Quarterstaff","Steelpoint Quarterstaff","Barbarous Quarterstaff","Crackling Quarterstaff","Crescent Quarterstaff","Dreaming Quarterstaff","Graceful Quarterstaff","Guardian Quarterstaff","Reaching Quarterstaff","Sinister Quarterstaff","Striking Quarterstaff","Barrier Quarterstaff","Bolting Quarterstaff","Slicing Quarterstaff","Warding Quarterstaff","Wrapped Quarterstaff","Arcing Quarterstaff","Bladed Quarterstaff","Gothic Quarterstaff","Smooth Quarterstaff","Waxing Quarterstaff","Aegis Quarterstaff","Anima Quarterstaff","Hefty Quarterstaff","Lunar Quarterstaff","Razor Quarterstaff","Long Quarterstaff","Wyrm Quarterstaff"],
};

// PoE 2 1.0 additions from PoE2DB's sword and dagger catalogs. PoE 1 still
// uses the original fallback table. Match specific names before Shortsword etc.
const POE2_NEW_BASES = {
  "weapon.onesword": [
    "Sanctuary Sword", "Slaughter Blade", "Kopis", "Gothic Sword",
    "Mortuary Sword", "Sabre", "Molten Shortsword", "Machete",
    "Kalguuran Shortsword", "Imperial Sword", "Vampiric Sword", "Temporal Blade",
  ],
  "weapon.twosword": [
    "Bastard Sword", "Vampiric Longsword", "Rippled Longsword", "Ritual Sword",
    "Arced Blade", "Flourished Longsword", "Saw Blade", "Arming Longsword",
    "Chieftain Sword", "Claymore", "Twilight Longsword", "Montante",
    "Dread Longsword", "Greatsword", "Khanda", "Flamberge",
    "Hungering Longsword", "Lithe Blade", "Balanced Longsword", "Ancestral Sword",
    "Ornate Longsword", "Holy Longsword", "Tyrant Blade", "Covetous Blade",
    "Cursed Blade", "Primordial Blade", "Runeforged Bastard Sword", "Runemastered Vampiric Longsword",
    "Runeforged Arced Blade",
  ],
  "weapon.dagger": [
    "Ethereal Blade", "Phantom Kris", "Charged Dirk", "Hexed Blade",
    "Honed Dagger", "Crescent Dagger", "Ornate Knife", "Midnight Dirk",
    "Ritual Dagger", "Plate Piercer", "Spectral Kris", "Storm Dagger",
    "Winged Dagger",
  ],
};
const POE2_MAGIC_BASES = { ...MAGIC_ITEM_BASES };
for (const [category, names] of Object.entries(POE2_NEW_BASES)) {
  POE2_MAGIC_BASES[category] = names.concat(MAGIC_ITEM_BASES[category]).sort((a, b) => b.length - a.length);
}

const FILTERS = [
  ["all", "All"],
  ["pinnacle", "Pinnacle"],
  ["citadel", "Citadels"],
];

/** Cumulative tracked boss kills. PoE 1 retains its elemental milestones. */
const BOSS_RANKS = [
  { id: "crystalline", name: "Dormant", kills: 0 },
  { id: "prismatic", name: "Awakened", kills: 20 },
  { id: "refracted", name: "Ascendant", kills: 50 },
  { id: "lucent", name: "Exalted", kills: 100 },
  { id: "spirecrystal", name: "Sovereign", kills: 200 },
];

const POE2_BOSS_RANKS = [
  { id: "transmutation", name: "Orb of Transmutation", kills: 0 },
  { id: "augmentation", name: "Orb of Augmentation", kills: 5 },
  { id: "alchemy", name: "Orb of Alchemy", kills: 10 },
  { id: "regal", name: "Regal Orb", kills: 20 },
  { id: "exalted", name: "Exalted Orb", kills: 35 },
  { id: "vaal", name: "Vaal Orb", kills: 50 },
  { id: "chaos", name: "Chaos Orb", kills: 75 },
  { id: "chance", name: "Orb of Chance", kills: 100 },
  { id: "annulment", name: "Orb of Annulment", kills: 130 },
  { id: "divine", name: "Divine Orb", kills: 165 },
  { id: "mirror", name: "Mirror of Kalandra", kills: 200 },
];

const ui = {
  view: "dash",
  filter: "all",
  search: "",
  selectedId: null,
  logBossId: null,
  editLogId: null,
  dashRollId: null,
  inspect: null,
  hotkeyCapture: "",
  econType: "Currency",
  econTypes: ["Currency"],
  econAll: true,
  econSearch: "",
  econMode: "browse",
  econShowLowConfidence: false,
  econChart: null,
  bossId: "",
  poe1SyncSettingsOpen: false,
};
const COMPANION_VIEWS = new Set(["dash", "econ", "wealth", "cards", "settings"]);

let liveKill = { logId: null, bossId: null };
const dropUndo = [];

const backupInfo = { folder: "", downloads: "" };

const sessionStarted = Date.now();
let toastTimer = 0;
const ninjaWait = new Map();
const tradeRate = { readyAt: 0, waitMs: 0, hits: 0, max: 1, window: 5, limited: false };
let rateBarTimer = 0;
function emptyPoe2Prices(league = "") {
  return {
    status: "idle",
    error: "",
    league,
    retryAt: 0,
    fetchedAt: 0,
    primary: "divine",
    exaltedPerDivine: 0,
    chaosPerDivine: 0,
    byName: new Map(),
    tables: {},
    history: {},
    nextAt: 0,
    cached: false,
    looking: new Set(),
    checkedEmpty: new Set(),
    filling: false,
    gapDone: 0,
    gapTotal: 0,
  };
}
let prices = emptyPoe2Prices();
const poe1EconRowsCache = new Map();
const poe2EconRowsCache = new Map();
const poe1Prices = {
  status: "idle",
  error: "",
  league: "",
  fetchedAt: 0,
  primary: "divine",
  exaltedPerDivine: 0,
  chaosPerDivine: 0,
  tables: {},
  history: {},
  cardChaosPerHour: new Map(),
  cardExchangePairs: new Map(),
};

const NINJA_EXCHANGE = [
  "Currency",
  "Fragments",
  "LineageSupportGems",
  "Ritual",
  "Expedition",
  "Abyss",
  "UncutGems",
  "Essences",
  "SoulCores",
  "Idols",
  "Runes",
  "Delirium",
  "Breach",
  "Verisium",
];
const NINJA_LABELS = {
  Currency: "Currency",
  Fragments: "Fragments",
  LineageSupportGems: "Lineage gems",
  Ritual: "Ritual",
  Expedition: "Expedition",
  Abyss: "Abyss",
  UncutGems: "Uncut gems",
  Essences: "Essences",
  SoulCores: "Soul cores",
  Idols: "Idols",
  Runes: "Runes",
  Delirium: "Delirium",
  Breach: "Breach",
  Verisium: "Verisium",
  UniqueWeapons: "Unique weapons",
  UniqueArmours: "Unique armour",
  UniqueAccessories: "Unique accessories",
  UniqueFlasks: "Unique flasks",
  UniqueCharms: "Unique charms",
  UniqueJewels: "Unique jewels",
  UniqueSanctumRelics: "Sanctum relics",
  UniqueTablets: "Tablets",
  PrecursorTablets: "Precursor tablets",
};
const NINJA_ITEMS = [
  "UniqueWeapons",
  "UniqueArmours",
  "UniqueAccessories",
  "UniqueFlasks",
  "UniqueCharms",
  "UniqueJewels",
  "UniqueSanctumRelics",
  "UniqueTablets",
  "PrecursorTablets",
];
const POE1_EXCHANGE = [
  "Thread",
  "Currency",
  "Fragment",
  "Runegraft",
  "AllflameEmber",
  "Tattoo",
  "Omen",
  "DjinnCoin",
  "Ducat",
  "EnshroudingCrystal",
  "DivinationCard",
  "Artifact",
  "Oil",
  "DeliriumOrb",
  "Scarab",
  "Astrolabe",
  "Fossil",
  "Resonator",
  "Essence",
];
const POE1_GENERAL_PRICES = new Set([...POE1_EXCHANGE, "Wombgift", "Corpse", "Incubator"]);
const POE1_PRICE_REFRESH_MS = 15 * 60 * 1000;
// ForbiddenJewel is indexed by granted passive, while UniqueJewel provides the item names.
const POE1_UNIQUE_TABLES = [
  "UniqueWeapon",
  "UniqueArmour",
  "UniqueAccessory",
  "UniqueFlask",
  "UniqueJewel",
  "ClusterJewel",
  "ShrineBelt",
  "UniqueTincture",
  "UniqueRelic",
  "UniqueMap",
];

const POE1_ITEMS = [
  "InscribedUltimatum",
  "Wombgift",
  "Corpse",
  "Incubator",
  "UniqueWeapon",
  "UniqueArmour",
  "UniqueAccessory",
  "UniqueFlask",
  "UniqueJewel",
  "ForbiddenJewel",
  "ShrineBelt",
  "UniqueTincture",
  "UniqueRelic",
  "SkillGem",
  "ImbuedGem",
  "ClusterJewel",
  "Map",
  "BlightedMap",
  "BlightRavagedMap",
  "UniqueMap",
  "ValdoMap",
  "Invitation",
  "Memory",
  "IncursionTemple",
  "ScryingOrb",
  "BaseType",
  "Flask",
  "Beast",
  "Vial",
];
const POE1_LABELS = {
  Currency: "Currency",
  Fragment: "Fragments",
  Runegraft: "Runegrafts",
  AllflameEmber: "Allflame embers",
  Tattoo: "Tattoos",
  Omen: "Omens",
  DjinnCoin: "Djinn coins",
  Ducat: "Ducats",
  EnshroudingCrystal: "Enshrouding crystals",
  DivinationCard: "Divination cards",
  Artifact: "Artifacts",
  Oil: "Oils",
  DeliriumOrb: "Delirium orbs",
  Scarab: "Scarabs",
  Astrolabe: "Astrolabes",
  Fossil: "Fossils",
  Resonator: "Resonators",
  Essence: "Essences",
  Wombgift: "Wombgifts",
  Corpse: "Corpses",
  Incubator: "Incubators",
  UniqueWeapon: "Unique weapons",
  UniqueArmour: "Unique armour",
  UniqueAccessory: "Unique accessories",
  UniqueFlask: "Unique flasks",
  UniqueJewel: "Unique jewels",
  ForbiddenJewel: "Forbidden jewels",
  ShrineBelt: "Shrine belts",
  UniqueTincture: "Unique tinctures",
  UniqueRelic: "Unique relics",
  SkillGem: "Skill gems",
  ImbuedGem: "Imbued gems",
  ClusterJewel: "Cluster jewels",
  Map: "Maps",
  BlightedMap: "Blighted maps",
  BlightRavagedMap: "Blight-ravaged maps",
  UniqueMap: "Unique maps",
  ValdoMap: "Valdo maps",
  Invitation: "Invitations",
  Memory: "Memories",
  IncursionTemple: "Temples",
  ScryingOrb: "Scrying orbs",
  BaseType: "Base types",
  Flask: "Flasks",
  Beast: "Beasts",
  Vial: "Vials",
};
let poe2LeagueList = [];
let poe1LeagueList = [];
const UNIQUE_BY_BASE = {
  "sanctuary sword": ["Greentusk"],
  "sickle sword": ["Elysium"],
  "commander sword": ["Benevolence"],
  "bastard sword": ["Shiversting"],
  "vampiric longsword": ["Agnar"],
  "arced blade": ["Edge of Confluence", "Hiltless"],
  "twilight longsword": ["Oro's Sacrifice"],
  "crone knife": ["Seske's Spoon"],
  "bloodletting dagger": ["Viper's Pledge"],
  "winged dagger": ["Belmund's Bane"],
  "hardwood targe": ["Arvil's Wheel"],
  "crescent targe": ["Feathered Fortress"],
  "venerable defender": ["Eyes of the Runefather"],
  "blazon crest shield": ["Alkem Eira"],
  "sigil crest shield": ["Oaksworn"],
  "emblem crest shield": ["Saffell's Frame"],
  "jingling crest shield": ["Crest of Ardura"],
  "intricate crest shield": ["Prism Guardian"],
  "leather buckler": ["Dunkelhalt"],
  "wooden buckler": ["Nocturne"],
  "plated buckler": ["Rondel de Ezo"],
  "iron buckler": ["Bloodbarrier"],
  "ridged buckler": ["Kaltenhalt"],
  "spiked buckler": ["Silverthorne"],
  "laminate buckler": ["Stalwart Ode"],
  "ornate buckler": ["Calgyra's Arc"],
  "array buckler": ["Sunsplinter"],
  "amber amulet": ["Carnage Heart", "Revered Resin", "Xoph's Blood"],
  "amethyst ring": ["Blackflame", "Ming's Heart", "Original Sin", "Veilpiercer"],
  "azure amulet": ["The Everlasting Gaze", "Ungil's Harmony"],
  "bloodstone amulet": ["The Anvil", "Yoke of Suffering"],
  "chain tiara": ["Forbidden Gaze", "Sandstorm Visage"],
  "chiming staff": ["Sire of Shards", "The Burden of Shadows"],
  "crimson amulet": ["Idol of Uldurn", "Igniferis"],
  diamond: ["Controlled Metamorphosis", "Flesh Crucible", "From Nothing", "Heart of the Well", "Megalomaniac", "Prism of Belief", "The Adorned"],
  "emerald ring": ["Death Rush", "Thief's Torment", "Vigilant View"],
  "explorer armour": ["Belly of the Beast", "Pragmatism"],
  "fine belt": ["Darkness Enthroned", "Shavronne's Satchel"],
  "furtive wraps": ["Essentia Sanguis", "Hand of Wisdom and Action"],
  garment: ["Skin of the Loyal", "Tabula Rasa"],
  "gold amulet": ["Eye of Chayula", "Serpent's Egg"],
  "gold ring": ["Andvarius", "Perandus Seal", "Ventor's Gamble"],
  "heavy belt": ["Headhunter", "Waistgate", "Zerphi's Genesis"],
  "iron ring": ["Blackheart", "Icefang Orbit", "Prized Pain", "Venopuncture"],
  "irradiated tablet": ["Mastered Domain", "The Grand Project", "Visions of Paradise"],
  "jade amulet": ["Choir of the Storm", "Defiance of Destiny", "Surefooted Sigil"],
  "knight armour": ["Perfidy", "The Sunken Vessel", "Widow's Reign"],
  "lapis amulet": ["Ligurium Talisman", "Stone of Lazhwar", "The Pandemonius"],
  "lazuli ring": ["Doedre's Damning", "Glowswarm", "Seed of Cataclysm"],
  "linen belt": ["Keelhaul", "Umbilicus Immortalis"],
  "linen wraps": ["Blessed Bonds", "Killjoy"],
  "moulded mitts": ["Atziri's Acuity", "Hateforge"],
  "omen crest shield": ["Mahuxotl's Machination", "Rise of the Phoenix"],
  "overseer tablet": ["Cruel Hegemony", "Season of the Hunt"],
  "pearl ring": ["Evergrasping Ring", "Heartbound Loop", "Snakepit"],
  "plate belt": ["Goregirdle", "Infernoclasp"],
  "prismatic ring": ["Gifts from Above", "The Taming"],
  "rawhide belt": ["Meginord's Girdle", "Midnight Braid"],
  "revered vestments": ["Geofri's Sanctuary", "The Unleashed"],
  ruby: ["Grand Spectrum", "Split Personality"],
  "ruby ring": ["Blistering Bond", "Cracklecreep"],
  "runeforged garment": ["Skin of the Loyal", "Tabula Rasa"],
  "runemastered explorer armour": ["Belly of the Beast", "Pragmatism"],
  "runemastered knight armour": ["Perfidy", "The Sunken Vessel", "Widow's Reign"],
  "runemastered moulded mitts": ["Atziri's Acuity", "Hateforge"],
  "runemastered rusted greathelm": ["Horns of Bynden", "Wings of Caelyn"],
  "runemastered silk robe": ["Cloak of Flame", "Temporalis"],
  "runemastered torment club": ["Mjölner", "Olrovasara"],
  "runemastered tribal mask": ["Glimpse of Chaos", "The Vertex"],
  "rusted greathelm": ["Horns of Bynden", "Wings of Caelyn"],
  sapphire: ["Grand Spectrum", "Voices"],
  "sapphire ring": ["Dream Fragments", "Polcirkeln", "Whisper of the Brotherhood"],
  shortsword: ["Bluetongue", "Redbeak"],
  "shrine sceptre": ["Guiding Palm", "Guiding Palm of the Eye", "Guiding Palm of the Heart", "Guiding Palm of the Mind", "Palm of the Dreamer", "Sacred Flame"],
  "silk robe": ["Cloak of Flame", "Temporalis"],
  "solar amulet": ["Beacon of Azis", "Fireflower", "Immaculate Adherence"],
  "spiritbone crown": ["Keeper of the Arc", "The Deepest Tower"],
  "stellar amulet": ["Astramentis", "Fixation of Yix", "Hinekora's Sight", "Strugglescream"],
  "timeless jewel": ["Heroic Tragedy", "Undying Hate"],
  "topaz ring": ["Call of the Brotherhood", "Levinstone", "The Burrower"],
  "torment club": ["Mjölner", "Olrovasara"],
  "tribal mask": ["Glimpse of Chaos", "The Vertex"],
  "two-stone ring": ["Berek's Grip", "Berek's Pass", "Berek's Respite"],
  "ultimate life flask": ["Olroth's Resolve", "Opportunity"],
  "utility belt": ["Cat O' Nine Tails", "Ingenuity", "Mageblood"],
  "wide belt": ["Birthright Buckle", "Brynabas", "The Gnashing Sash"],
};

// Unique mod templates (PoB2 / poe2db). Keys must match foldKey (apostrophes stripped).
// Used when clipboard has no (min–max) so overlay can still slide.
const UNIQUE_ROLL_TEMPLATES = {
  "ventors gamble": [
    "+(0-80) to maximum Life",
    "+(0-20) to Spirit",
    "(-25-25)% increased Rarity of Items found",
    "+(-40-40)% to Fire Resistance",
    "+(-40-40)% to Cold Resistance",
    "+(-40-40)% to Lightning Resistance",
  ],
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    if (standaloneBeta) {
      // Legacy packs live on kill receipts. Only their card data is needed.
      return {...defaultState(),league:parsed.league,poe2Cards:parsed.poe2Cards,
        poe2CardsBetaEnabled:parsed.poe2CardsBetaEnabled,
        poe2SmoothTurns:parsed.poe2SmoothTurns,
        poe2ReducedEffects:parsed.poe2ReducedEffects,
        poe2CardsWindow:parsed.poe2CardsWindow,
        logs:Array.isArray(parsed.logs) ? parsed.logs.map(row=>({id:row?.id,at:row?.at,uniqueBox:row?.uniqueBox})) : []};
    }
    const restored = {
      ...defaultState(),
      ...parsed,
      logs: Array.isArray(parsed.logs) ? parsed.logs : [],
      notes: parsed.notes || {},
      customBosses: parsed.customBosses || [],
      hunted: parsed.hunted || [],
      claimed: parsed.claimed || {},
      farmBossId: parsed.farmBossId || "",
      quickLog: parsed.quickLog !== false,
      convertMain: parsed.convertMain || "divine",
      convertView: parsed.convertView || parsed.convertMain || "divine",
      hotkeyLog: parsed.hotkeyLog || "F8",
      hotkeyNext: parsed.hotkeyNext || "F9",
      poe1HotkeyPrice: parsed.poe1HotkeyPrice || "",
      poe1IgnoredWealth: Array.isArray(parsed.poe1IgnoredWealth) ? parsed.poe1IgnoredWealth : [],
      hotkeyPrice: parsed.hotkeyPrice || "Ctrl+D",
      hotkeyHideout: parsed.hotkeyHideout || "F6",
      hotkeyOpen: parsed.hotkeyOpen || "Shift+Space",
      overlayClickAway: parsed._clickAwaySet ? !!parsed.overlayClickAway : true,
      theme: migrateTheme(parsed.theme),
    };
    restorePoe1WealthState(restored);
    return restored;
  } catch {
    return defaultState();
  }
}

function defaultState() {
  return {
    version: 1,
    league: "",
    logs: [],
    notes: {},
    customBosses: [],
    hunted: [],
    claimed: {},
    farmBossId: "",
    quickLog: true,
    poe2CardsEnabled: false,
    convertMain: "divine",
    convertView: "divine",
    hotkeyLog: "F8",
    hotkeyNext: "F9",
    hotkeyPrice: "Ctrl+D",
    hotkeyHideout: "F6",
    hotkeyOpen: "Shift+Space",
    overlayClickAway: true,
    overlayScale: 1,
    appScale: 1,
    theme: themeDefaults(),
  };
}

const THEME_PRESETS = {
  reliquary: {
    label: "Reliquary",
    gold: "#c5a56b", gold2: "#ead7ac", crimson: "#76352b",
    bg: "#0d1011", panel: "#191b1b", ink: "#ffffff", muted: "#a59e8c",
    unique: "#d39557", danger: "#d87967", ok: "#93aa76", citadel: "#819fa3",
    display: "Inter",
  },
};

function themeDefaults() {
  const exile = THEME_PRESETS.reliquary;
  return {
    preset: "reliquary",
    gold: exile.gold,
    gold2: exile.gold2,
    crimson: exile.crimson,
    bg: exile.bg,
    panel: exile.panel,
    ink: exile.ink,
    muted: exile.muted,
    unique: exile.unique,
    danger: exile.danger,
    ok: exile.ok,
    citadel: exile.citadel,
    display: "Inter",
    readableFont: true,
    whiteText: true,
    ui: "Inter",
  };
}

function migrateTheme(theme) {
  const t = { ...themeDefaults(), ...(theme || {}) };
  if (!theme?.whiteText) t.ink = "#ffffff";
  t.whiteText = true;
  t.display = "Inter";
  t.readableFont = true;
  t.ui = "Inter";
  t.preset = "reliquary";
  return t;
}

function currentTheme() {
  return { ...themeDefaults(), ...(state.theme || {}), ui: "Inter", display: "Inter" };
}

function applyTheme() {
  const t = currentTheme();
  const root = document.documentElement;
  root.dataset.look = "reliquary";
  document.body.classList.toggle("dark-matter", state.mainWindowTheme === "dark-matter");
  root.style.setProperty("--gold", t.gold);
  root.style.setProperty("--crimson", t.crimson);
  root.style.setProperty("--crimson-2", t.danger);
  root.style.setProperty("--bg", t.bg);
  root.style.setProperty("--panel", t.panel);
  root.style.setProperty("--ink", t.ink);
  root.style.setProperty("--unique", t.unique);
  root.style.setProperty("--danger", t.danger);
  root.style.setProperty("--ok", t.ok);
  root.style.setProperty("--citadel", t.citadel);
  root.style.setProperty("--font-display", '"Inter", sans-serif');
  // Body / UI layout font stays shared across looks — presets only change color vars.
  root.style.setProperty("--font-ui", '"Inter", sans-serif');
  const link = document.getElementById("theme-fonts");
  if (link) {
    link.removeAttribute("href");
    link.disabled = true;
  }
}

// Backup validation needs the roll count before loadState runs.
// Each of the six ten-minute slots is equally likely to be the first win.
const CARD_PACK_ODDS = [1/6, 1/5, 1/4, 1/3, 1/2, 1];
const cardRestoreNotice = restoreResetCards(window.sseCardRestore);
delete window.sseCardRestore;
let state = loadState();
if (standaloneBeta) state.poe2CardsEnabled = state.poe2CardsBetaEnabled !== false;
applyTheme();

function save() {
  let data = state;
  if (standaloneBeta) {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    saved.poe2Cards = state.poe2Cards;
    saved.poe2CardsBetaEnabled = state.poe2CardsEnabled;
    saved.poe2SmoothTurns = state.poe2SmoothTurns;
    saved.poe2ReducedEffects = state.poe2ReducedEffects;
    saved.poe2CardsWindow = state.poe2CardsWindow;
    for (const [index, row] of state.logs.entries()) {
      const original = saved.logs?.[index];
      if (row.uniqueBox && original?.uniqueBox && original.id === row.id &&
          original.uniqueBox.seed === row.uniqueBox.seed) original.uniqueBox = row.uniqueBox;
    }
    data = saved;
  }
  const json = JSON.stringify(data);
  try {
    localStorage.setItem(STORAGE_KEY, json);
  } catch (error) {
    if (error?.name !== "QuotaExceededError" || (!standaloneBeta && activeGame() !== "poe2")) throw error;
    // The dashboard caches share space with Cards, even in standalone mode.
    // Reclaim the redundant price copy first. Retry the same snapshot, never
    // the transaction, and let the caller roll back if it still won't fit.
    for (const key of [BOSS_PRICE_CACHE_KEY, PRICE_CACHE_KEY, ICON_CACHE_KEY]) {
      if (localStorage.getItem(key) === null) continue;
      localStorage.removeItem(key);
      try {
        localStorage.setItem(STORAGE_KEY, json);
        return;
      } catch (retry) {
        if (retry?.name !== "QuotaExceededError") throw retry;
      }
    }
    throw error;
  }
}

function restorePoe1WealthState(saved) {
  const series = Array.isArray(saved.wealthSeries) ? saved.wealthSeries : [];
  const poe1 = series.filter(row => row?.poe1Scope != null);
  const existing = Array.isArray(saved.poe1WealthSeries) ? saved.poe1WealthSeries : [];
  if (poe1.length || saved.poe1WealthSeries != null) {
    const readings = Array.isArray(saved.poe1WealthItemReadings) ? saved.poe1WealthItemReadings : [];
    const archived = saved.poe1WealthArchiveMigrated ? null : poe1LegacyPriceErrors([...existing, ...poe1], saved.poe1WealthSpikeDecisions);
    const history = [...existing, ...poe1].filter(Boolean).map(row => {
      const { itemChanges, supportedCardPrices, ...point } = row;
      if (archived?.get(row.league)?.has(Number(row.at))) point.priceArchived = true;
      if (Array.isArray(point.cardValues)) return point;
      const reading = readings.find(item => item?.at === row.at && item.league === row.league &&
        item.scope === poe1WealthScopeId(row.poe1Scope) && Array.isArray(item.items));
      // Old snapshots recorded only totals. Reuse exact item values where they were saved.
      const items = reading ? reading.items : Array.isArray(itemChanges) ? itemChanges : [];
      const values = items.map(item => [item?.name, null, reading ? item?.total : item?.unit * item?.count])
        .filter(([name, , total]) => typeof name === "string" && Number.isFinite(total) && total > 0);
      if (values.length) {
        point.cardValues = values;
        point.partialCardValues = true;
      }
      return point;
    });
    saved.poe1WealthSeries = compactPoe1WealthSeries(history);
    saved.poe1WealthArchiveMigrated = true;
  }
  delete saved.poe1WealthSpikeDecisions;
  delete saved.poe1WealthItemReadings;
  if (poe1.length || (saved.wealthSeries != null && !Array.isArray(saved.wealthSeries))) {
    saved.wealthSeries = series.filter(row => row?.poe1Scope == null);
  }
  if (saved.wealthSnapshots != null && !Array.isArray(saved.wealthSnapshots)) saved.wealthSnapshots = [];
  if (saved.poe1IgnoredWealth != null) {
    saved.poe1IgnoredWealth = Array.isArray(saved.poe1IgnoredWealth)
      ? [...new Set(saved.poe1IgnoredWealth.filter(name => typeof name === "string" && name.trim()))]
      : [];
  }
  if (saved.poe1ImportedCardFilters != null) {
    const imported = saved.poe1ImportedCardFilters;
    saved.poe1ImportedCardFilters = imported && typeof imported === "object" && !Array.isArray(imported)
      ? Object.fromEntries(Object.values(imported).filter(name => typeof name === "string" && priceKey(name))
        .map(name => [priceKey(name), name.trim()]))
      : {};
  }
}

function poe1LegacyPriceErrors(rows, savedDecisions) {
  const byLeague = new Map();
  for (const row of rows) {
    if (!row?.league || !Number.isFinite(row.at) || !Number.isFinite(row.total)) continue;
    if (!byLeague.has(row.league)) byLeague.set(row.league, []);
    byLeague.get(row.league).push(row);
  }
  const archived = new Map();
  for (const [league, points] of byLeague) {
    const decisions = savedDecisions?.[league];
    const rejected = new Set(points.filter(point => decisions?.[point.at] === "false-price").map(point => point.at));
    points.sort((a, b) => a.at - b.at);
    for (let i = 1; i < points.length; i++) {
      const before = points[i - 1];
      if (points[i].total < Math.max(before.total * 10, before.total + 1000)) continue;
      let next = i + 1;
      while (next < points.length && points[next].total > before.total * 2) next++;
      const after = points[next];
      if (!after || after.at - before.at > 12 * 3600000 || after.total < before.total / 2) continue;
      // Carry forward the old graph's treatment of confirmed, pre-item-value price errors once.
      const spike = points.slice(i, next);
      if (spike.some(point => decisions?.[point.at] === "false-price")) {
        for (const point of spike) rejected.add(point.at);
      } else if (!spike.some(point => decisions?.[point.at] === "keep")) {
        for (const point of spike) if (!point.supportedCardPrices && !Array.isArray(point.cardValues)) rejected.add(point.at);
      }
      i = next - 1;
    }
    archived.set(league, rejected);
  }
  return archived;
}

function compactPoe1WealthSeries(rows, now = Date.now()) {
  const day = 86400000;
  const buckets = new Map();
  for (const row of rows) {
    const at = Number(row?.at);
    const total = Number(row?.total);
    const age = now - at;
    if (!row?.league || !Number.isFinite(at) || at <= 0 || age > 180 * day ||
        row.total == null || !Number.isFinite(total)) continue;
    const interval = age < 2 * day ? 900000 : age <= 31 * day ? 3600000 : day;
    const key = JSON.stringify([row.league, interval, Math.floor(at / interval)]);
    const previous = buckets.get(key);
    if (!previous || previous.at < at) {
      buckets.set(key, { ...row, at, total, poe1Scope: poe1WealthScopeId(row.poe1Scope) });
    }
  }
  let cardHistorySize = 0;
  return [...buckets.values()].sort((a, b) => b.at - a.at).map(point => {
    if (!Array.isArray(point.cardValues)) return point;
    cardHistorySize += JSON.stringify(point.cardValues).length;
    // Keep older totals when item details would use too much local storage.
    if (cardHistorySize <= 750000) return point;
    delete point.cardValues;
    delete point.partialCardValues;
    return point;
  });
}

function poe1WealthScopeId(value) {
  const scope = typeof value === "string" && value ? value : "[0,[],[]]";
  if (scope.startsWith("scope:")) return scope;
  let hash = 2166136261;
  for (let i = 0; i < scope.length; i++) hash = Math.imul(hash ^ scope.charCodeAt(i), 16777619);
  return "scope:" + scope.length + ":" + (hash >>> 0).toString(16);
}

function uid() {
  if (window.crypto?.randomUUID) return crypto.randomUUID();
  return "id-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function allBosses() {
  return BOSSES.concat(state.customBosses);
}

function getBoss(id) {
  return allBosses().find((boss) => boss.id === id);
}

function wikiArtUrl(file) {
  const name = String(file || "").trim();
  if (!name) return "";
  if (/^https?:\/\//i.test(name)) return name;
  return "https://www.poe2wiki.net/wiki/Special:FilePath/" + encodeURIComponent(name.replace(/ /g, "_"));
}

function bossArtUrls(boss) {
  const urls = [];
  if (boss?.id) {
    for (const ext of ["png", "jpg", "jpeg", "gif", "webp"]) {
      urls.push("art/" + encodeURIComponent(boss.id) + "." + ext);
    }
  }
  for (const file of boss.art || []) urls.push(wikiArtUrl(file));
  return [...new Set(urls.filter(Boolean))];
}

function bossArtHtml(boss, className) {
  const urls = bossArtUrls(boss);
  const cls = className || "boss-art";
  if (!urls.length) return `<div class="${cls} is-fallback" aria-hidden="true"></div>`;
  return `<img class="${cls}" alt="" src="${esc(urls[0])}" data-art-rest="${esc(urls.slice(1).join("|"))}" onerror="window.__bossArtFail && window.__bossArtFail(this)">`;
}

window.__bossArtFail = function (img) {
  const rest = (img.getAttribute("data-art-rest") || "").split("|").filter(Boolean);
  if (rest.length) {
    img.setAttribute("data-art-rest", rest.slice(1).join("|"));
    img.src = rest[0];
    return;
  }
  img.onerror = null;
  img.removeAttribute("src");
  img.classList.add("is-fallback");
};

let updateCache = { at: 0, newer: false, latest: "" };
let updateCheckPending = null;
let updateInstalling = false;
let affixTried = false;
let affixLoading = null;
let iconsLoading = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const ready = [...document.scripts].some((el) => (el.getAttribute("src") || "").split("?")[0].endsWith(src));
    if (ready) {
      resolve();
      return;
    }
    const el = document.createElement("script");
    el.src = src;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error(src));
    document.head.appendChild(el);
  });
}

function ensureAffixLadders() {
  if (window.AFFIX_LADDERS) return Promise.resolve();
  if (affixLoading) return affixLoading;
  affixLoading = loadScript("affix-ladders.js").catch(() => {
    affixLoading = null;
  });
  return affixLoading;
}

// Optional offline index created by tools/import-poe2-data.cjs. Only visible
// item icons are decoded. The desktop app never scans the game or export.
let poe2Items = null, poe2ItemsWait = null;
function ensurePoe2Items() {
  if (activeGame() !== "poe2" || !window.sseStartup?.hasPoe2Items || !window.chrome?.webview) return;
  if (!poe2ItemsWait) {
    poe2ItemsWait = webviewJson({ type: "poe2-items" }, 5000, "Local item index unavailable").then(data => {
      if (data?.version !== 1 || !data.icons || !Array.isArray(data.fixed) || !Array.isArray(data.aliases)) return;
      poe2Items = { icons: data.icons, fixed: new Set(data.fixed), aliases: data.aliases, classes: data.classes, lore: data.lore || {} };
    }).catch(() => { /* The bundled catalogue still works without the optional index. */ });
  }
  return poe2ItemsWait;
}

function poe2ItemArt(name, variant = "") {
  if (!poe2Items || activeGame() !== "poe2") return "";
  // Older indexes only know the skill gem under the shared name.
  const key = (variant && poe2Items.icons["@" + variant]) || (variant !== "Briarpatch" && poe2Items.icons[priceKey(name)]);
  return typeof key === "string" && /^[a-f0-9]{24}$/.test(key) ? "../poe2-items/" + key + ".webp" : "";
}

function ensureIcons() {
  if (typeof ITEM_ICONS !== "undefined") return Promise.resolve();
  if (iconsLoading) return iconsLoading;
  iconsLoading = loadScript("icons.js")
    .then(() => {
      iconFolds = null;
      paintLivePrices();
      if (ui.view === "dash" || ui.view === "log" || ui.view === "econ") render();
    })
    .catch(() => {
      iconsLoading = null;
    });
  return iconsLoading;
}

function updateVersionLabel() {
  if (!APP_VERSION) return "";
  return updateCache.newer ? `v${APP_VERSION} → v${updateCache.latest}` : `v${APP_VERSION}`;
}

function paintUpdatePanel() {
  const status = document.getElementById("update-status");
  const btn = document.getElementById("settings-update-btn");
  const check = document.getElementById("settings-check-btn");
  const pending = !!updateCheckPending;
  const checkOnly = window.sseStartup?.canInstallUpdate === false;
  if (status) {
    let label = updateVersionLabel();
    if (pending) label = "Checking for updates…";
    else if (updateCache.failed) label = "Couldn’t check for updates.";
    else if (updateCache.at && !updateCache.newer && (standaloneBeta || checkOnly)) label += " · Up to date";
    if (checkOnly) label += " · Check only (local build)";
    status.textContent = updateInstalling ? "Downloading update…" : label;
  }
  if (btn) {
    btn.hidden = checkOnly || !updateCache.newer;
    btn.disabled = updateInstalling || pending;
  }
  if (check) {
    check.hidden = !window.chrome?.webview;
    check.disabled = updateInstalling || pending;
  }
  for (const action of document.querySelectorAll("#settings-reset-data-btn, [data-beta-return], [data-cards-restore]")) {
    action.disabled = updateInstalling;
  }
}

function checkAppUpdate(force) {
  if (!window.chrome?.webview) return Promise.resolve(updateCache);
  paintUpdatePanel();
  // Check-only local builds contact GitHub only when the user clicks Check.
  if (updateInstalling || (!force && window.sseStartup?.canInstallUpdate === false)) return Promise.resolve(updateCache);
  if (!updateCheckPending) {
    if (!force && updateCache.at && Date.now() - updateCache.at < 5 * 60 * 1000) return Promise.resolve(updateCache);
    updateCheckPending = webviewJson({ type: "update-check" }, 15000, "update check timed out")
      .then((data) => {
        if (!data?.latest) throw new Error("No release information received");
        updateCache = { at: Date.now(), newer: !!data.newer, latest: String(data.latest) };
        return updateCache;
      })
      .catch(() => {
        updateCache = { at: Date.now(), newer: false, latest: "", failed: true };
        return null;
      })
      .finally(() => { updateCheckPending = null; paintUpdatePanel(); });
    paintUpdatePanel();
  }
  return updateCheckPending.then(result => {
    if (force) {
      if (!result) showToast("Couldn’t check for updates. Try again.");
      else if (!result.newer) showToast("SSE is up to date.");
    }
    return result || updateCache;
  });
}

async function startAppUpdate() {
  if (!window.chrome?.webview || window.sseStartup?.canInstallUpdate === false ||
      updateInstalling || updateCheckPending || !updateCache.newer) return;
  updateInstalling = true;
  paintUpdatePanel();
  showToast("Downloading update…");
  try {
    await webviewJson({ type: "update-install" }, 21 * 60 * 1000, "The update download timed out.");
  } catch (err) {
    updateInstalling = false;
    if (err.verificationFailed) updateCache = { at: Date.now(), newer: false, latest: "", failed: true };
    paintUpdatePanel();
    showToast(err.message === "update failed" ? "SSE couldn’t start the update." : err.message,
      err.verificationFailed ? [] : [{ id: "update-download", label: "Download installer" }]);
  }
}

// These actions use the same updater and native confirmation in both modes.
function handleAppAction(button) {
  if (!button) return false;
  if (button.id === "settings-check-btn") {
    checkAppUpdate(true);
  } else if (button.id === "settings-update-btn") {
    if (window.sseStartup?.canInstallUpdate !== false && updateCache.newer && !updateCheckPending) startAppUpdate();
  } else if (button.id === "settings-reset-data-btn") {
    if (!updateInstalling) requestLocalReset();
  } else if (button.dataset.toast === "update-download") {
    document.getElementById("toast").hidden = true;
    if (window.sseStartup?.canInstallUpdate !== false) window.chrome?.webview?.postMessage({ type: "update-download" });
  } else return false;
  return true;
}

function quitApp() {
  if (window.chrome?.webview) chrome.webview.postMessage({ type: "quit" });
  else window.close();
}

function logsFor(bossId) {
  return state.logs.filter((log) => log.bossId === bossId);
}

function killCount(bossId) {
  return logsFor(bossId).length;
}

function totalBossKills() {
  return state.logs.length;
}

function bossRankProgress(kills = totalBossKills()) {
  const ranks = activeGame() === "poe2" ? POE2_BOSS_RANKS : BOSS_RANKS;
  let idx = 0;
  for (let i = 0; i < ranks.length; i++) {
    if (kills >= ranks[i].kills) idx = i;
    else break;
  }
  const current = ranks[idx];
  const next = ranks[idx + 1] || null;
  const floor = current.kills;
  const ceil = next ? next.kills : floor;
  const span = Math.max(1, ceil - floor);
  const into = next ? Math.min(span, Math.max(0, kills - floor)) : span;
  const pct = next ? Math.round((into / span) * 100) : 100;
  return { kills, current, next, idx, pct, into, span };
}

/** Elemental living ranks — ice: metal ring → crystallizing ring → crack → Absolute break later. */
const RANK_ELEMENTAL = {
  crystalline: { element: "ice", art: "art/rank-elemental/crystalline-egg.png?v=2", power: 1 },
  prismatic: { element: "ice", art: "art/rank-elemental/prismatic-hatch.png?v=6", power: 1.35 },
  refracted: { element: "ice", art: "art/rank-elemental/refracted-free.png?v=9", power: 1.65 },
  lucent: { element: "ice", art: "art/rank-elemental/lucent-ice.png?v=2", power: 1.7 },
  spirecrystal: { element: "ice", art: "art/rank-elemental/spirecrystal.png?v=6", power: 1.85 },
};

function rankIconHtml(rankId, className = "rank-icon", alt = "", tier = null) {
  const elemental = RANK_ELEMENTAL[rankId];
  const src = elemental
    ? elemental.art
    : "art/rank-" + encodeURIComponent(rankId) + ".png";
  const sm = /\bsm\b/.test(className);
  const w = elemental ? (sm ? 120 : 168) : sm ? 120 : 188;
  const h = elemental ? (sm ? 120 : 168) : sm ? 100 : 158;
  const rankAttr = rankId ? ` data-rank="${esc(rankId)}"` : "";
  const tierAttr =
    tier != null && Number.isFinite(tier) ? ` data-tier="${Math.max(0, Math.floor(tier))}"` : "";
  const elAttr = elemental ? ` data-element="${esc(elemental.element)}"` : "";
  const hideClass = elemental ? ` ${className} is-elemental-base` : className;
  return `<img class="${esc(hideClass.trim())}" src="${esc(src)}" alt="${esc(alt)}" width="${w}" height="${h}"${rankAttr}${tierAttr}${elAttr} decoding="async" />`;
}

let rankLiveRaf = 0;
let rankLiveAlive = false;
let companionVisible = !window.chrome?.webview;
let stopPoe2Coin = null;

/** Auto FX budget for lower-end PCs (rank canvas is the heavy path). */
function fxQuality() {
  try {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return "low";
  } catch (_) {}
  const cores = Number(navigator.hardwareConcurrency) || 8;
  const mem = Number(navigator.deviceMemory) || 8;
  if (cores <= 4 || mem <= 4) return "low";
  if (cores <= 6 || mem <= 8) return "mid";
  return "high";
}

function destroyRankFx() {
  stopPoe2Coin?.();
  stopPoe2Coin = null;
  rankLiveAlive = false;
  if (rankLiveRaf) {
    cancelAnimationFrame(rankLiveRaf);
    rankLiveRaf = 0;
  }
}

function mountRankLiveIce(stage, canvas, baseImg, power = 1, rankId = "") {
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return;
  const pwr = Math.max(1, Math.min(2.2, Number(power) || 1));
  const q = fxQuality();
  const dprCap = q === "low" ? 1.25 : q === "mid" ? 1.75 : 2;
  const smoothQ = q === "high" ? "high" : "medium";
  const moteScale = q === "low" ? 0.35 : q === "mid" ? 0.65 : 1;
  const gemScale = q === "low" ? 0.6 : q === "mid" ? 0.85 : 1;

  const fx = document.createElement("canvas");
  const fxCtx = fx.getContext("2d", { alpha: true });

  let fitW = 0;
  let fitH = 0;
  const fit = () => {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (w < 2 || h < 2) return false;
    if (w === fitW && h === fitH) return true;
    const dpr = Math.min(dprCap, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = smoothQ;
    fx.width = canvas.width;
    fx.height = canvas.height;
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fxCtx.imageSmoothingEnabled = true;
    fxCtx.imageSmoothingQuality = smoothQ;
    fitW = w;
    fitH = h;
    return true;
  };

  const gemN = Math.max(3, Math.round((5 + (pwr - 1) * 4) * gemScale));
  const gemPieces = Array.from({ length: gemN }, (_, i) => {
    const ang = -Math.PI / 2 + (i / gemN) * Math.PI * 2;
    return {
      ang,
      len: 10 + (i % 3) * 2.5,
      wid: 3.5 + (i % 2) * 1.2,
      phase: (i / gemN) * Math.PI * 2,
      speed: 0.7 + i * 0.08,
    };
  });

  const moteN = Math.max(0, Math.round((10 + (pwr - 1) * 8) * moteScale));
  const motes = Array.from({ length: moteN }, () => ({
    ang: Math.random() * Math.PI * 2,
    dist: 0.1 + Math.random() * 0.18,
    size: 0.6 + Math.random() * 1.2,
    phase: Math.random() * Math.PI * 2,
    speed: 0.3 + Math.random() * 0.4,
    drift: (Math.random() - 0.5) * 0.1,
  }));

  // One debris sprite + smooth float (no multi-frame swap — those looked bad)
  const debrisSrc =
    String(rankId) === "prismatic"
      ? "art/rank-elemental/anim/prism-debris.png?v=3"
      : String(rankId) === "refracted"
        ? "art/rank-elemental/anim/refract-debris.png?v=5"
        : null;
  const debrisImg = debrisSrc
    ? (() => {
        const im = new Image();
        im.decoding = "async";
        im.src = debrisSrc;
        return im;
      })()
    : null;

  const fadeWave = (x) => {
    const s = Math.sin(x);
    return s * s;
  };
  const smooth = (x) => {
    const u = Math.max(0, Math.min(1, x));
    return u * u * (3 - 2 * u);
  };

  /** Gem silhouette — shape matches each ice rank’s art language. */
  const clipCrystalForm = (c, cx, cy, gemW, gemH, shape) => {
    // Spirecrystal is a winged dragon, not a narrow gem. Its PNG alpha
    // masks both effect passes below, including the wings and open gaps.
    if (shape === "spire") return;
    c.beginPath();
    if (shape === "diamond") {
      c.moveTo(cx, cy - gemH);
      c.lineTo(cx + gemW * 0.72, cy - gemH * 0.12);
      c.lineTo(cx + gemW * 0.55, cy + gemH * 0.35);
      c.lineTo(cx, cy + gemH);
      c.lineTo(cx - gemW * 0.55, cy + gemH * 0.35);
      c.lineTo(cx - gemW * 0.72, cy - gemH * 0.12);
      c.closePath();
    } else if (shape === "oval") {
      c.ellipse(cx, cy, gemW * 0.95, gemH * 0.95, 0, 0, Math.PI * 2);
    } else {
      // cluster (Crystalline / Prismatic)
      c.moveTo(cx, cy - gemH);
      c.lineTo(cx + gemW * 0.28, cy - gemH * 0.55);
      c.lineTo(cx + gemW * 0.72, cy - gemH * 0.22);
      c.lineTo(cx + gemW * 0.95, cy + gemH * 0.02);
      c.lineTo(cx + gemW * 0.55, cy + gemH * 0.12);
      c.lineTo(cx + gemW * 0.38, cy + gemH * 0.45);
      c.lineTo(cx + gemW * 0.22, cy + gemH * 0.88);
      c.lineTo(cx, cy + gemH);
      c.lineTo(cx - gemW * 0.22, cy + gemH * 0.88);
      c.lineTo(cx - gemW * 0.38, cy + gemH * 0.45);
      c.lineTo(cx - gemW * 0.55, cy + gemH * 0.12);
      c.lineTo(cx - gemW * 0.95, cy + gemH * 0.02);
      c.lineTo(cx - gemW * 0.72, cy - gemH * 0.22);
      c.lineTo(cx - gemW * 0.28, cy - gemH * 0.55);
      c.closePath();
    }
    c.clip();
  };

  const FRAME_MS = q === "low" ? 1000 / 30 : q === "mid" ? 1000 / 45 : 1000 / 60;
  let lastDraw = 0;
  let tAccum = 0;
  rankLiveAlive = true;
  fit();
  const rid = String(rankId || "");

  const tick = (now) => {
    if (!rankLiveAlive) return;
    rankLiveRaf = requestAnimationFrame(tick);
    if (document.hidden) return;
    if (!stage.isConnected) return;
    if (now - lastDraw < FRAME_MS - 0.5) return;
    if (!fit()) return;
    if (!(baseImg && baseImg.complete && baseImg.naturalWidth)) return;
    const prev = lastDraw || now;
    lastDraw = now;
    tAccum += Math.min(0.05, (now - prev) / 1000);
    const t = tAccum;
    const w = fitW;
    const h = fitH;
    const breath = 0.5 + 0.5 * Math.sin(t * 1.05);
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.7);
    const prism = rid === "prismatic";
    const refract = rid === "refracted";
    const lucent = rid === "lucent";
    const spire = rid === "spirecrystal";
    const spectral = prism || refract || lucent || spire;
    const borderless = !!(RANK_ELEMENTAL[rid] && RANK_ELEMENTAL[rid].borderless);
    const detailSoft = lucent || spire || prism || refract; // keep emblem/anim readable
    const glowP = (0.85 + (pwr - 1) * 0.55) * (detailSoft ? 0.52 : 1);
    const waveP = (0.9 + (pwr - 1) * 0.7) * (detailSoft ? 0.55 : 1);
    const riseP = (0.9 + (pwr - 1) * 0.65) * (detailSoft ? 0.6 : 1);
    const gemShape = rid === "crystalline" ? "oval" : spire ? "spire" : "cluster";
    // Spectral RGB per rank language
    const prismRgb = (shift) => {
      const stops = lucent
        ? [
            [200, 230, 255],
            [230, 220, 190],
            [255, 245, 220],
            [180, 220, 255],
            [210, 235, 250],
            [200, 230, 255],
          ]
        : refract
          ? [
              [160, 230, 255],
              [220, 240, 255],
              [190, 200, 255],
              [140, 210, 255],
              [240, 250, 255],
              [160, 230, 255],
            ]
          : spire
            ? [
                [100, 200, 255],
                [160, 230, 255],
                [230, 248, 255],
                [80, 170, 240],
                [140, 220, 255],
                [100, 200, 255],
              ]
            : [
                [120, 220, 255],
                [170, 150, 255],
                [255, 130, 220],
                [255, 210, 140],
                [140, 235, 220],
                [120, 220, 255],
              ];
      const u = ((t * 0.22 + shift) % 1 + 1) % 1;
      const x = u * (stops.length - 1);
      const i = Math.floor(x);
      const f = x - i;
      const a = stops[i];
      const b = stops[Math.min(i + 1, stops.length - 1)];
      return [
        Math.round(a[0] + (b[0] - a[0]) * f),
        Math.round(a[1] + (b[1] - a[1]) * f),
        Math.round(a[2] + (b[2] - a[2]) * f),
      ];
    };
    const tint = (shift, alpha) => {
      if (!spectral) return `rgba(180,225,255,${alpha})`;
      const [r, g, b] = prismRgb(shift);
      return `rgba(${r},${g},${b},${alpha})`;
    };

    ctx.clearRect(0, 0, w, h);
    const cx = w * 0.5;
    const cy = h * 0.5;
    const iw = w * 0.92;
    const ih = h * 0.92;
    const ix = (w - iw) / 2;
    const iy = (h - ih) / 2;
    // Crystal size / aspect matches each art silhouette
    let gemW;
    let gemH;
    if (rid === "crystalline") {
      gemW = Math.min(w, h) * 0.32;
      gemH = Math.min(w, h) * 0.38;
    } else if (spire) {
      gemW = Math.min(w, h) * 0.48;
      gemH = Math.min(w, h) * 0.46;
    } else if (lucent) {
      gemW = Math.min(w, h) * 0.46;
      gemH = Math.min(w, h) * 0.42;
    } else if (refract) {
      gemW = Math.min(w, h) * 0.38;
      gemH = Math.min(w, h) * 0.4;
    } else if (prism) {
      gemW = Math.min(w, h) * 0.36;
      gemH = Math.min(w, h) * 0.38;
    } else {
      gemW = Math.min(w, h) * 0.28;
      gemH = Math.min(w, h) * 0.3;
    }

    // Static sharp emblem + one debris layer floating in/out (no bad frame swaps)
    let liveBase = baseImg;
    if (baseImg && baseImg.complete && baseImg.naturalWidth) {
      ctx.drawImage(baseImg, ix, iy, iw, ih);
    }
    if (debrisImg && debrisImg.complete && debrisImg.naturalWidth) {
      const breathe = Math.sin(t * 0.75);
      const lift = breathe * 2.5;
      const expand = 1 + breathe * 0.018;
      const pivotY = cy - Math.min(w, h) * 0.08;
      ctx.save();
      ctx.translate(cx, pivotY);
      ctx.scale(expand, expand);
      ctx.translate(-cx, -pivotY + lift);
      ctx.globalAlpha = 0.92;
      ctx.drawImage(debrisImg, ix, iy, iw, ih);
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    // Soft self-glow on the crystal art (gem luminosity — not energy FX)
    {
      fxCtx.setTransform(1, 0, 0, 1, 0, 0);
      fxCtx.clearRect(0, 0, fx.width, fx.height);
      const dpr0 = Math.min(dprCap, window.devicePixelRatio || 1);
      fxCtx.setTransform(dpr0, 0, 0, dpr0, 0, 0);
      fxCtx.imageSmoothingEnabled = true;
      fxCtx.imageSmoothingQuality = smoothQ;
      fxCtx.save();
      clipCrystalForm(fxCtx, cx, cy, gemW * 1.08, gemH * 1.06, gemShape);
      fxCtx.globalCompositeOperation = "lighter";
      const gemLit = (0.22 + breath * 0.1 + pulse * 0.05) * glowP * (detailSoft ? 0.55 : 1);
      const selfGlow = fxCtx.createRadialGradient(cx, cy - gemH * 0.05, 0, cx, cy, gemH * 1.05);
      if (spectral) {
        const c0 = prismRgb(0);
        const c1 = prismRgb(0.25);
        const c2 = prismRgb(0.55);
        selfGlow.addColorStop(0, `rgba(${c0[0]},${c0[1]},${c0[2]},${0.5 + pulse * 0.12})`);
        selfGlow.addColorStop(0.35, `rgba(${c1[0]},${c1[1]},${c1[2]},${0.3 + breath * 0.1})`);
        selfGlow.addColorStop(0.7, `rgba(${c2[0]},${c2[1]},${c2[2]},${0.12 + breath * 0.05})`);
        selfGlow.addColorStop(1, lucent ? "rgba(230,220,180,0)" : "rgba(160,120,255,0)");
      } else {
        selfGlow.addColorStop(0, `rgba(230,248,255,${0.45 + pulse * 0.12})`);
        selfGlow.addColorStop(0.35, `rgba(170,220,245,${0.28 + breath * 0.1})`);
        selfGlow.addColorStop(0.7, `rgba(130,195,235,${0.1 + breath * 0.05})`);
        selfGlow.addColorStop(1, "rgba(90,170,220,0)");
      }
      fxCtx.globalAlpha = gemLit;
      fxCtx.fillStyle = selfGlow;
      fxCtx.fillRect(cx - gemW * 1.3, cy - gemH * 1.3, gemW * 2.6, gemH * 2.6);
      // Catch-lights: dense geometric planes on Refracted, soft wash on Lucent
      const catchSides = refract ? [-0.85, -0.4, 0, 0.4, 0.85] : lucent ? [-0.5, 0.5] : [-1, 0, 1];
      for (const side of catchSides) {
        const lx = cx + side * gemW * (refract ? 0.4 : 0.32);
        const ly =
          cy -
          gemH * (spire ? 0.2 : 0.08) +
          Math.abs(side) * gemH * 0.05 +
          (refract ? Math.sin(t * 1.8 + side * 2) * 2 : 0);
        const rad = gemW * (lucent ? 0.45 : refract ? 0.22 : 0.35);
        const catchG = fxCtx.createRadialGradient(lx, ly, 0, lx, ly, rad);
        catchG.addColorStop(0, `rgba(240,250,255,${(refract ? 0.32 : lucent ? 0.18 : 0.2) + breath * 0.08})`);
        catchG.addColorStop(1, "rgba(150,210,240,0)");
        fxCtx.globalAlpha = (refract ? 0.48 : lucent ? 0.28 : 0.35) + breath * 0.1;
        fxCtx.fillStyle = catchG;
        fxCtx.beginPath();
        fxCtx.arc(lx, ly, rad, 0, Math.PI * 2);
        fxCtx.fill();
      }
      // Refracted: sharp angled light rays through the gem
      if (refract) {
        for (let i = 0; i < 5; i++) {
          const ang = -0.9 + i * 0.45 + Math.sin(t * 0.7 + i) * 0.08;
          const len = gemH * (0.55 + (i % 2) * 0.25);
          const x0 = cx - Math.cos(ang) * gemW * 0.15;
          const y0 = cy + gemH * 0.35;
          const x1 = cx + Math.cos(ang) * gemW * 0.85;
          const y1 = cy - Math.sin(ang) * len;
          const ray = fxCtx.createLinearGradient(x0, y0, x1, y1);
          const rc = prismRgb(0.1 * i);
          ray.addColorStop(0, `rgba(${rc[0]},${rc[1]},${rc[2]},0)`);
          ray.addColorStop(0.45, `rgba(240,250,255,${0.35 + pulse * 0.1})`);
          ray.addColorStop(1, `rgba(${rc[0]},${rc[1]},${rc[2]},0)`);
          fxCtx.strokeStyle = ray;
          fxCtx.globalAlpha = 0.55 + breath * 0.15;
          fxCtx.lineWidth = 1.2 + (i % 2);
          fxCtx.lineCap = "round";
          fxCtx.beginPath();
          fxCtx.moveTo(x0, y0);
          fxCtx.lineTo(x1, y1);
          fxCtx.stroke();
        }
      }
      fxCtx.restore();
      if (liveBase && liveBase.complete && liveBase.naturalWidth) {
        fxCtx.globalCompositeOperation = "destination-in";
        fxCtx.globalAlpha = 1;
        fxCtx.drawImage(liveBase, ix, iy, iw, ih);
        fxCtx.globalCompositeOperation = "source-over";
      }
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = detailSoft ? 0.22 + 0.05 * glowP : 0.4 + 0.08 * glowP;
      ctx.save();
    ctx.globalAlpha *= 0.6;
    ctx.drawImage(fx, 0, 0, w, h);
    ctx.restore();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }

    // Build energy on offscreen, then mask to crystal form + PNG alpha
    fxCtx.setTransform(1, 0, 0, 1, 0, 0);
    fxCtx.clearRect(0, 0, fx.width, fx.height);
    const dpr = Math.min(dprCap, window.devicePixelRatio || 1);
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fxCtx.imageSmoothingEnabled = true;
    fxCtx.imageSmoothingQuality = smoothQ;
    fxCtx.save();
    clipCrystalForm(fxCtx, cx, cy, gemW * (1.05 + breath * 0.04), gemH * (1.05 + breath * 0.03), gemShape);
    fxCtx.globalCompositeOperation = "lighter";

    const bloom = fxCtx.createRadialGradient(cx, cy, 0, cx, cy, gemH * (1.05 + breath * 0.12));
    bloom.addColorStop(0, `rgba(200,235,255,${0.22 + pulse * 0.1})`);
    bloom.addColorStop(0.4, `rgba(150,210,245,${0.16 + breath * 0.08})`);
    bloom.addColorStop(0.75, `rgba(110,185,230,${0.06 + pulse * 0.04})`);
    bloom.addColorStop(1, "rgba(70,150,220,0)");
    fxCtx.globalAlpha = 0.28 + breath * 0.1 + pulse * 0.06;
    fxCtx.fillStyle = bloom;
    fxCtx.fillRect(cx - gemW * 1.25, cy - gemH * 1.25, gemW * 2.5, gemH * 2.5);

    const beat = 0.55 + 0.45 * Math.sin(t * 0.65);
    const beatGlow = fxCtx.createRadialGradient(cx, cy - gemH * 0.08, 0, cx, cy, gemH * (0.85 + beat * 0.2));
    beatGlow.addColorStop(0, `rgba(200,235,255,${0.12 + beat * 0.12})`);
    beatGlow.addColorStop(0.55, `rgba(140,200,240,${0.07 + beat * 0.05})`);
    beatGlow.addColorStop(1, "rgba(90,170,235,0)");
    fxCtx.globalAlpha = 0.55;
    fxCtx.fillStyle = beatGlow;
    fxCtx.beginPath();
    fxCtx.ellipse(cx, cy, gemW * 0.85, gemH * (0.7 + beat * 0.1), 0, 0, Math.PI * 2);
    fxCtx.fill();

    const drawRise = (u, strength, widthScale) => {
      const env = fadeWave(u * Math.PI) * strength;
      if (env < 0.02) return;
      // Radiate wider as energy climbs — soft bloom, not a hot needle
      const taper = 0.5 + 0.5 * Math.sin(u * Math.PI);
      const radiate = 0.75 + u * 0.55;
      const sy = cy + gemH * 0.9 - u * gemH * 1.85;
      fxCtx.save();
      fxCtx.translate(cx + Math.sin(u * Math.PI * 2) * gemW * 0.02, sy);
      const halfH = 7 + strength * 4;
      const halfW = gemW * (1.05 + widthScale * 0.4) * taper * radiate;

      // Soft radiating wash (main look)
      fxCtx.globalAlpha = env * (spectral ? 0.55 : 0.4);
      const wash = fxCtx.createRadialGradient(0, 0, 0, 0, 0, halfW);
      if (spectral) {
        const w0 = prismRgb(u * 0.4);
        const w1 = prismRgb(u * 0.4 + 0.3);
        wash.addColorStop(0, `rgba(${w0[0]},${w0[1]},${w0[2]},0.55)`);
        wash.addColorStop(0.35, `rgba(${w1[0]},${w1[1]},${w1[2]},0.3)`);
        wash.addColorStop(0.7, `rgba(${w1[0]},${w1[1]},${w1[2]},0.1)`);
        wash.addColorStop(1, "rgba(160,120,255,0)");
      } else {
        wash.addColorStop(0, "rgba(210,240,255,0.4)");
        wash.addColorStop(0.35, "rgba(160,215,245,0.22)");
        wash.addColorStop(0.7, "rgba(120,190,230,0.08)");
        wash.addColorStop(1, "rgba(100,180,255,0)");
      }
      fxCtx.fillStyle = wash;
      fxCtx.beginPath();
      fxCtx.ellipse(0, 0, halfW, halfH * 2.1, 0, 0, Math.PI * 2);
      fxCtx.fill();

      // Gentle band — muted, not pure white
      fxCtx.globalAlpha = env * (spectral ? 0.55 : 0.45);
      const band = fxCtx.createLinearGradient(0, -halfH, 0, halfH);
      if (spectral) {
        const b0 = prismRgb(u + 0.1);
        const b1 = prismRgb(u + 0.45);
        band.addColorStop(0, `rgba(${b0[0]},${b0[1]},${b0[2]},0)`);
        band.addColorStop(0.35, `rgba(${b0[0]},${b0[1]},${b0[2]},0.35)`);
        band.addColorStop(0.5, `rgba(255,245,255,0.55)`);
        band.addColorStop(0.65, `rgba(${b1[0]},${b1[1]},${b1[2]},0.35)`);
        band.addColorStop(1, `rgba(${b1[0]},${b1[1]},${b1[2]},0)`);
      } else {
        band.addColorStop(0, "rgba(180,225,255,0)");
        band.addColorStop(0.35, "rgba(170,220,245,0.28)");
        band.addColorStop(0.5, "rgba(220,242,255,0.5)");
        band.addColorStop(0.65, "rgba(170,220,245,0.28)");
        band.addColorStop(1, "rgba(180,225,255,0)");
      }
      fxCtx.fillStyle = band;
      fxCtx.beginPath();
      fxCtx.ellipse(0, 0, halfW * 0.92, halfH * 1.15, 0, 0, Math.PI * 2);
      fxCtx.fill();

      // Soft side radiate into arms
      fxCtx.globalAlpha = env * (spectral ? 0.5 : 0.35);
      for (const side of [-1, 1]) {
        const sx = side * halfW * 0.55;
        const wing = fxCtx.createRadialGradient(sx, 0, 0, sx, 0, halfW * 0.5);
        if (spectral) {
          const c = prismRgb(0.2 + side * 0.15 + u * 0.2);
          wing.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},0.55)`);
          wing.addColorStop(0.55, `rgba(${c[0]},${c[1]},${c[2]},0.2)`);
          wing.addColorStop(1, "rgba(160,120,255,0)");
        } else {
          wing.addColorStop(0, "rgba(200,235,255,0.4)");
          wing.addColorStop(0.55, "rgba(150,210,240,0.15)");
          wing.addColorStop(1, "rgba(120,190,255,0)");
        }
        fxCtx.fillStyle = wing;
        fxCtx.beginPath();
        fxCtx.ellipse(sx, 0, halfW * 0.48, halfH * 1.5, 0, 0, Math.PI * 2);
        fxCtx.fill();
      }
      fxCtx.restore();
    };
    const riseT = t * (spire ? 0.34 : 0.28);
    drawRise((riseT % 1 + 1) % 1, (0.75 + pulse * 0.12) * riseP, spire ? 0.75 : 1);
    drawRise(((riseT + 0.5) % 1 + 1) % 1, (0.45 + breath * 0.12) * riseP, spire ? 0.7 : 0.95);
    if (prism) {
      drawRise(((riseT + 0.25) % 1 + 1) % 1, (0.55 + pulse * 0.1) * riseP, 1.1);
      drawRise(((riseT + 0.75) % 1 + 1) % 1, (0.4 + breath * 0.1) * riseP, 1.05);
    }
    if (spire) {
      drawRise(((riseT + 0.2) % 1 + 1) % 1, (0.7 + pulse * 0.12) * riseP, 0.65);
      drawRise(((riseT + 0.4) % 1 + 1) % 1, (0.5 + breath * 0.1) * riseP, 0.55);
      drawRise(((riseT + 0.7) % 1 + 1) % 1, (0.45 + pulse * 0.08) * riseP, 0.6);
    }
    if (lucent) {
      drawRise(((riseT + 0.33) % 1 + 1) % 1, (0.35 + breath * 0.1) * riseP, 1.35);
    }
    if (refract) {
      drawRise(((riseT + 0.18) % 1 + 1) % 1, (0.4 + pulse * 0.08) * riseP, 0.85);
    }

    // Energy branching into left/right crystal arms
    const drawArmEnergy = (side, u, strength) => {
      const env = fadeWave(u * Math.PI) * strength;
      if (env < 0.03) return;
      // Arms sit near mid-height; energy travels center → tip
      const armY = cy - gemH * 0.02 + Math.sin(u * Math.PI) * gemH * 0.06;
      const x0 = cx + side * gemW * 0.08;
      const x1 = cx + side * gemW * (0.35 + u * 0.55);
      const y0 = armY + gemH * 0.08;
      const y1 = armY - gemH * 0.18 * u;
      fxCtx.save();
      fxCtx.globalAlpha = env * (spectral ? 1 : 0.9);
      const grad = fxCtx.createLinearGradient(x0, y0, x1, y1);
      if (spectral) {
        const a0 = prismRgb(0.1 + side * 0.1);
        const a1 = prismRgb(0.4 + side * 0.1);
        grad.addColorStop(0, `rgba(${a0[0]},${a0[1]},${a0[2]},0)`);
        grad.addColorStop(0.35, `rgba(${a0[0]},${a0[1]},${a0[2]},0.55)`);
        grad.addColorStop(0.65, "rgba(255,245,255,0.85)");
        grad.addColorStop(1, `rgba(${a1[0]},${a1[1]},${a1[2]},0)`);
      } else {
        grad.addColorStop(0, "rgba(255,255,255,0)");
        grad.addColorStop(0.35, "rgba(190,230,255,0.55)");
        grad.addColorStop(0.65, "rgba(255,255,255,0.95)");
        grad.addColorStop(1, "rgba(160,215,255,0)");
      }
      fxCtx.strokeStyle = grad;
      fxCtx.lineWidth = (refract ? 2.4 : spectral ? 4.2 : 3.5) + env * (refract ? 2.2 : spectral ? 4 : 3);
      fxCtx.lineCap = "round";
      fxCtx.beginPath();
      fxCtx.moveTo(x0, y0);
      // slight wave along the arm
      const mx = (x0 + x1) * 0.5;
      const my = (y0 + y1) * 0.5 + Math.sin(t * 2.2 + side) * (refract ? 0.8 : 2.2);
      fxCtx.quadraticCurveTo(mx, my, x1, y1);
      fxCtx.stroke();

      // Soft bloom at the traveling tip
      const tipX = x0 + (x1 - x0) * u;
      const tipY = y0 + (y1 - y0) * u;
      const bloom = fxCtx.createRadialGradient(tipX, tipY, 0, tipX, tipY, 8 + env * 6);
      bloom.addColorStop(0, `rgba(230,245,255,${0.28 * env})`);
      bloom.addColorStop(0.4, `rgba(160,215,245,${0.16 * env})`);
      bloom.addColorStop(1, "rgba(100,180,255,0)");
      fxCtx.fillStyle = bloom;
      fxCtx.beginPath();
      fxCtx.arc(tipX, tipY, 10 + env * 7, 0, Math.PI * 2);
      fxCtx.fill();
      fxCtx.restore();
    };
    const armT = (riseT + 0.12) % 1;
    if (!spire) {
      drawArmEnergy(1, armT, (0.7 + pulse * 0.1) * riseP * (lucent ? 0.55 : 1));
      drawArmEnergy(-1, (armT + 0.08) % 1, (0.65 + breath * 0.1) * riseP * (lucent ? 0.55 : 1));
    }
    if (!lucent && !spire) {
      drawArmEnergy(1, (armT + 0.5) % 1, 0.4 * riseP);
      drawArmEnergy(-1, (armT + 0.58) % 1, 0.38 * riseP);
    }
    if (prism) {
      drawArmEnergy(1, (armT + 0.28) % 1, 0.7 * riseP);
      drawArmEnergy(-1, (armT + 0.36) % 1, 0.65 * riseP);
      drawArmEnergy(1, (armT + 0.78) % 1, 0.5 * riseP);
      drawArmEnergy(-1, (armT + 0.86) % 1, 0.48 * riseP);
    }
    if (refract) {
      drawArmEnergy(1, (armT + 0.2) % 1, 0.5 * riseP);
      drawArmEnergy(-1, (armT + 0.55) % 1, 0.45 * riseP);
    }

    // Upper diagonal arm flares
    for (const side of [-1, 1]) {
      const u = ((t * 0.28 + (side > 0 ? 0.2 : 0.45)) % 1 + 1) % 1;
      const env = fadeWave(u * Math.PI) * (0.55 + breath * 0.2);
      if (env < 0.04) continue;
      const x0 = cx + side * gemW * 0.1;
      const y0 = cy - gemH * 0.15;
      const x1 = cx + side * gemW * (0.55 + u * 0.3);
      const y1 = cy - gemH * (0.35 + u * 0.35);
      fxCtx.save();
      fxCtx.globalAlpha = env;
      const g = fxCtx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(0.5, "rgba(200,240,255,0.75)");
      g.addColorStop(1, "rgba(150,210,255,0)");
      fxCtx.strokeStyle = g;
      fxCtx.lineWidth = 2.5 + env * 2;
      fxCtx.lineCap = "round";
      fxCtx.beginPath();
      fxCtx.moveTo(x0, y0);
      fxCtx.lineTo(x1, y1);
      fxCtx.stroke();
      fxCtx.restore();
    }

    // Extra side columns so energy fills left/right, not only center
    for (let i = 0; i < 5; i++) {
      const colU = ((t * (0.2 + i * 0.03) + i * 0.2) % 1 + 1) % 1;
      const env = fadeWave(colU * Math.PI);
      if (env < 0.04) continue;
      const taper = 0.4 + 0.6 * Math.sin(colU * Math.PI);
      const ox = (i - 2) * gemW * 0.28 * taper + Math.sin(t * 0.55 + i) * gemW * 0.03;
      const y0 = cy + gemH * 0.85;
      const y1 = cy - gemH * 0.9;
      const y = y0 + (y1 - y0) * colU;
      const colW = 4 + (i === 2 ? 2 : 0);
      fxCtx.save();
      fxCtx.globalAlpha = env * (0.28 + pulse * 0.18) * (i === 2 ? 1 : 0.85);
      const col = fxCtx.createLinearGradient(ox - colW, y, ox + colW, y);
      col.addColorStop(0, "rgba(160,220,255,0)");
      col.addColorStop(0.5, "rgba(230,248,255,0.9)");
      col.addColorStop(1, "rgba(160,220,255,0)");
      fxCtx.fillStyle = col;
      fxCtx.fillRect(cx + ox - colW, y - gemH * 0.3, colW * 2, gemH * 0.6);
      fxCtx.restore();
    }

    fxCtx.save();
    fxCtx.translate(cx + Math.sin(t * 0.45) * gemW * 0.04, cy);
    fxCtx.globalAlpha = 0.2 + 0.26 * (0.5 + 0.5 * Math.sin(t * 1.05));
    const sheen = fxCtx.createLinearGradient(0, gemH * 0.9, 0, -gemH * 0.9);
    sheen.addColorStop(0, "rgba(255,255,255,0)");
    sheen.addColorStop(0.35, "rgba(180,225,255,0.18)");
    sheen.addColorStop(0.55, "rgba(255,255,255,0.5)");
    sheen.addColorStop(0.75, "rgba(200,235,255,0.22)");
    sheen.addColorStop(1, "rgba(255,255,255,0)");
    fxCtx.fillStyle = sheen;
    // Full crystal width sheen
    fxCtx.fillRect(-gemW * 0.95, -gemH * 0.95, gemW * 1.9, gemH * 1.9);
    fxCtx.restore();

    for (const g of gemPieces) {
      const wobble = Math.sin(t * g.speed + g.phase);
      const dist = gemW * (0.12 + breath * 0.04 + wobble * 0.03);
      const ang = g.ang + wobble * 0.04;
      const x = cx + Math.cos(ang) * dist;
      const y = cy + Math.sin(ang) * dist * 1.15;
      const scale = 0.95 + breath * 0.06 + wobble * 0.03;
      const shine = 0.28 + 0.18 * (0.5 + 0.5 * Math.sin(t * 1.5 + g.phase)) + pulse * 0.08;

      fxCtx.save();
      fxCtx.translate(x, y);
      fxCtx.rotate(ang + Math.PI / 2 + wobble * 0.05);
      fxCtx.scale(scale, scale);
      fxCtx.globalAlpha = shine;
      const grad = fxCtx.createLinearGradient(0, -g.len, 0, g.len * 0.4);
      grad.addColorStop(0, "rgba(230,245,255,0.75)");
      grad.addColorStop(0.35, "rgba(170,220,245,0.45)");
      grad.addColorStop(1, "rgba(90,170,235,0)");
      fxCtx.fillStyle = grad;
      fxCtx.beginPath();
      fxCtx.moveTo(0, -g.len);
      fxCtx.lineTo(g.wid * 0.5, g.len * 0.1);
      fxCtx.lineTo(0, g.len * 0.45);
      fxCtx.lineTo(-g.wid * 0.45, g.len * 0.08);
      fxCtx.closePath();
      fxCtx.fill();
      fxCtx.restore();
    }

    for (let i = 0; i < 3; i++) {
      const gPhase = t * (0.85 + i * 0.18) + i * 2.05;
      const gPulse = smooth(fadeWave(gPhase));
      if (gPulse < 0.03) continue;
      const ga = -0.35 + i * 0.5 + Math.sin(t * 0.35 + i) * 0.12;
      const gr = gemW * (0.08 + i * 0.08);
      const gx = cx + Math.cos(ga) * gr;
      const gy = cy + Math.sin(ga) * gr * 1.1 - gemH * 0.05;
      const arm = (2.8 + i * 0.8) * (0.35 + gPulse * 0.65);
      fxCtx.save();
      fxCtx.translate(gx, gy);
      fxCtx.globalAlpha = gPulse * 0.45;
      fxCtx.strokeStyle = "rgba(220,240,255,0.7)";
      fxCtx.lineWidth = 0.9 + gPulse * 0.3;
      fxCtx.lineCap = "round";
      fxCtx.beginPath();
      fxCtx.moveTo(-arm, 0);
      fxCtx.lineTo(arm, 0);
      fxCtx.moveTo(0, -arm * 0.65);
      fxCtx.lineTo(0, arm * 0.65);
      fxCtx.stroke();
      const spark = fxCtx.createRadialGradient(0, 0, 0, 0, 0, 2.5 + gPulse * 2);
      spark.addColorStop(0, `rgba(240,250,255,${0.45 * gPulse})`);
      spark.addColorStop(0.4, `rgba(180,225,245,${0.22 * gPulse})`);
      spark.addColorStop(1, "rgba(140,200,255,0)");
      fxCtx.fillStyle = spark;
      fxCtx.beginPath();
      fxCtx.arc(0, 0, 2.5 + gPulse * 2, 0, Math.PI * 2);
      fxCtx.fill();
      fxCtx.restore();
    }

    fxCtx.globalAlpha = 0.35 + pulse * 0.12;
    const core = fxCtx.createRadialGradient(cx, cy - 1, 0, cx, cy - 1, 7 + breath * 3);
    core.addColorStop(0, "rgba(230,245,255,0.7)");
    core.addColorStop(0.35, "rgba(180,225,245,0.35)");
    core.addColorStop(0.7, "rgba(140,200,235,0.1)");
    core.addColorStop(1, "rgba(120,190,255,0)");
    fxCtx.fillStyle = core;
    fxCtx.beginPath();
    fxCtx.arc(
      cx + Math.sin(t * 0.7) * 0.4,
      cy - 1 + Math.cos(t * 0.9) * 0.3,
      6 + breath * 2.2,
      0,
      Math.PI * 2
    );
    fxCtx.fill();
    fxCtx.restore(); // end crystal clip

    if (spire) {
      // A full-width, soft wash reaches the outer wings. The alpha mask
      // below removes light between feathers and outside the emblem.
      const sweepY = iy + ih * (1.2 - ((t * 0.22) % 1) * 1.4);
      const band = ih * 0.16;
      const wingLight = fxCtx.createLinearGradient(0, sweepY - band, 0, sweepY + band);
      wingLight.addColorStop(0, "rgba(110,205,255,0)");
      wingLight.addColorStop(0.4, "rgba(110,205,255,0.12)");
      wingLight.addColorStop(0.5, "rgba(210,245,255,0.3)");
      wingLight.addColorStop(0.6, "rgba(150,220,255,0.15)");
      wingLight.addColorStop(1, "rgba(110,205,255,0)");
      fxCtx.save();
      fxCtx.globalCompositeOperation = "lighter";
      fxCtx.globalAlpha = 1;
      fxCtx.fillStyle = wingLight;
      fxCtx.fillRect(ix, iy, iw, ih);
      fxCtx.restore();
    }

    // Keep energy only where the emblem PNG has pixels (exact crystal edges)
    if (baseImg && baseImg.complete && baseImg.naturalWidth) {
      fxCtx.globalCompositeOperation = "destination-in";
      fxCtx.globalAlpha = 1;
      fxCtx.drawImage(liveBase || baseImg, ix, iy, iw, ih);
      fxCtx.globalCompositeOperation = "source-over";
    }

    ctx.save();
    ctx.globalAlpha *= 0.6;
    ctx.drawImage(fx, 0, 0, w, h);
    ctx.restore();

    // Metal border — wavy energy along the ring (skip on borderless crystal-only ranks)
    if (!borderless) {
    fxCtx.setTransform(1, 0, 0, 1, 0, 0);
    fxCtx.clearRect(0, 0, fx.width, fx.height);
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fxCtx.imageSmoothingEnabled = true;
    fxCtx.imageSmoothingQuality = smoothQ;
    fxCtx.globalCompositeOperation = "lighter";
    fxCtx.lineCap = "round";
    fxCtx.lineJoin = "round";

    const ringR = Math.min(w, h) * (spire ? 0.38 : 0.355);
    const crackP = detailSoft ? 0.7 : spire ? 1.15 : refract ? 1.05 : 1;
    const drawWavyEnergy = (phase, amp, strength, width, waves) => {
      const steps = 96;
      const waveT = t * 0.85; // slow undulation
      fxCtx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const a = phase + u * Math.PI * 2;
        // Strong radial wobble — slow, clearly wavy
        const wobble =
          Math.sin(a * waves - waveT) * amp +
          Math.sin(a * (waves * 0.5) + waveT * 0.7) * amp * 0.55 +
          Math.sin(a * (waves * 1.35) - waveT * 0.45) * amp * 0.28;
        const r = ringR + wobble;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) fxCtx.moveTo(x, y);
        else fxCtx.lineTo(x, y);
      }
      fxCtx.strokeStyle = tint(0.05, 0.24 * strength);
      fxCtx.lineWidth = width * 1.9;
      fxCtx.stroke();

      fxCtx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const a = phase + u * Math.PI * 2;
        const wobble =
          Math.sin(a * waves - waveT) * amp +
          Math.sin(a * (waves * 0.5) + waveT * 0.7) * amp * 0.55 +
          Math.sin(a * (waves * 1.35) - waveT * 0.45) * amp * 0.28;
        const r = ringR + wobble * 0.9;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) fxCtx.moveTo(x, y);
        else fxCtx.lineTo(x, y);
      }
      fxCtx.strokeStyle = tint(0.35, 0.4 * strength);
      fxCtx.lineWidth = width * 0.9;
      fxCtx.stroke();
    };

    // Traveling energy packets along the wavy ring (slow)
    const drawWavePackets = (baseAng, count, strength) => {
      const waveT = t * 0.85;
      for (let i = 0; i < count; i++) {
        const a = baseAng + (i / count) * Math.PI * 2;
        const packet = 0.45 + 0.55 * fadeWave(a * 2.2 + t * 0.7);
        const wobble =
          Math.sin(a * 6 - waveT) * 5.5 +
          Math.sin(a * 3 + waveT * 0.7) * 3.2 +
          Math.sin(a * 8 - waveT * 0.45) * 1.8;
        const r = ringR + wobble;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        const s = (2.4 + packet * 3.8) * strength;
        fxCtx.globalAlpha = (0.18 + packet * 0.5) * strength;
        const g = fxCtx.createRadialGradient(x, y, 0, x, y, s * 2.2);
        g.addColorStop(0, "rgba(255,255,255,0.95)");
        g.addColorStop(0.35, tint(0.4, 0.55));
        g.addColorStop(1, "rgba(100,180,255,0)");
        fxCtx.fillStyle = g;
        fxCtx.beginPath();
        fxCtx.arc(x, y, s * 2.2, 0, Math.PI * 2);
        fxCtx.fill();
      }
      fxCtx.globalAlpha = 1;
    };

    // Soft base rim (Prismatic gaps / Refracted lower-only — shards float above)
    fxCtx.globalAlpha = 0.14 + breath * 0.1;
    fxCtx.strokeStyle = tint(0.15, 0.5);
    fxCtx.lineWidth = 2;
    if (prism) {
      for (let seg = 0; seg < 6; seg++) {
        const a0 = (seg / 6) * Math.PI * 2 + t * 0.08;
        const a1 = a0 + Math.PI / 6;
        fxCtx.beginPath();
        fxCtx.arc(cx, cy, ringR, a0, a1);
        fxCtx.stroke();
      }
    } else if (refract) {
      fxCtx.beginPath();
      fxCtx.arc(cx, cy, ringR, Math.PI * 0.05, Math.PI * 0.95);
      fxCtx.stroke();
    } else {
      fxCtx.beginPath();
      fxCtx.arc(cx, cy, ringR, 0, Math.PI * 2);
      fxCtx.stroke();
    }
    fxCtx.globalAlpha = 1;

    if (!prism) {
      drawWavyEnergy(t * 0.22, (6.2 + breath * 1.4) * waveP * crackP, 1.0 * glowP * crackP, 2.9 + (pwr - 1), 6 + Math.round((pwr - 1) * 2));
      drawWavyEnergy(-t * 0.15 + 1.2, (4.8 + pulse * 1.0) * waveP * crackP, 0.72 * glowP * crackP, 2.2 + (pwr - 1) * 0.6, 4.5 + (pwr - 1));
      drawWavePackets(t * 0.22, Math.round(9 + (pwr - 1) * 4), (0.8 + pulse * 0.12) * glowP * crackP);
      drawWavePackets(-t * 0.15 + Math.PI * 0.5, Math.round(6 + (pwr - 1) * 3), (0.5 + breath * 0.18) * glowP * crackP);
    } else {
      drawWavyEnergy(t * 0.4, (4.2 + breath) * waveP, 0.45 * glowP, 2.2, 5);
      drawWavePackets(t * 0.4, 5, 0.4 * glowP);
    }

    if (baseImg && baseImg.complete && baseImg.naturalWidth) {
      fxCtx.globalCompositeOperation = "destination-in";
      fxCtx.globalAlpha = 1;
      fxCtx.drawImage(liveBase || baseImg, ix, iy, iw, ih);
      fxCtx.globalCompositeOperation = "source-over";
    }
    ctx.save();
    ctx.globalAlpha *= 0.6;
    ctx.drawImage(fx, 0, 0, w, h);
    ctx.restore();
    }


    // Sparse frost near crystal only
    ctx.globalCompositeOperation = "source-over";
    for (const m of motes) {
      const ang = m.ang + t * m.drift;
      const lift = ((t * m.speed * 0.15 + m.phase) % 1);
      const dist = gemW * (0.35 + m.dist) * (0.7 + Math.sin(ang) * 0.15);
      const x = cx + Math.cos(ang) * dist * 0.7;
      const y = cy + Math.sin(ang) * dist * 1.05 - lift * 8;
      // stay roughly inside crystal bounds
      if (Math.abs(x - cx) > gemW * 0.7 || Math.abs(y - cy) > gemH * 1.05) continue;
      const a = 0.1 + 0.25 * fadeWave(lift * Math.PI + 0.2);
      const s = m.size * (0.85 + breath * 0.2);
      const g = ctx.createRadialGradient(x, y, 0, x, y, s * 2.2);
      g.addColorStop(0, `rgba(230,245,255,${a})`);
      g.addColorStop(1, "rgba(140,200,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, s * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  rankLiveRaf = requestAnimationFrame(tick);
}

// Share in-flight loads of local PoE 2 scripts, including on file://.
const poe2Scripts = new Map();
function loadPoe2Script(src) {
  if (!poe2Scripts.has(src)) {
    const ready = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.onload = resolve;
      script.onerror = () => { script.remove(); reject(new Error(src)); };
      script.src = src;
      document.head.appendChild(script);
    });
    poe2Scripts.set(src, ready);
    ready.catch(() => poe2Scripts.delete(src));
  }
  return poe2Scripts.get(src);
}

function mountPoe2Coin(stage, canvas) {
  let disposed = false, stop;
  stopPoe2Coin = () => { disposed = true; stop?.(); };
  const id = stage.dataset.rank;
  const art = loadPoe2Script(`rank-coins/${id}.js`).then(() => {
    if (disposed || !stage.isConnected) return;
    const coin = window.SSERankArt[id];
    const still = stage.querySelector(".rank-still");
    still.src = coin.still;
    still.hidden = false;
    stage.closest(".rank-coin").style.setProperty("--coin-light", "#" + coin.gleam);
    return coin;
  });
  Promise.all([art, loadPoe2Script("rank-coins/renderer.js")])
    .then(([coin]) => {
      if (!disposed && stage.isConnected && coin) {
        stop = window.SSERankCoins.mount(stage, canvas, coin, fxQuality(), async () => {
          await loadPoe2Script(`rank-coins/${id}-relief.js`);
          return coin.maps;
        });
      }
    }).catch(error => {
      if (!disposed && stage.isConnected) console.warn("Rank animation unavailable", error);
    });
}

function mountRankFx() {
  destroyRankFx();
  const stage = document.querySelector(".rank-stat .rank-icon-stage");
  const canvas = stage?.querySelector("canvas.rank-live");
  const img = stage?.querySelector("img.rank-icon");
  if (!stage || !canvas) return;
  if (stage.dataset.element === "coin") {
    mountPoe2Coin(stage, canvas);
    return;
  }
  if (!img) return;
  const element = stage.dataset.element || img.dataset.element;
  if (element === "ice") {
    const conf = RANK_ELEMENTAL[stage.dataset.rank] || RANK_ELEMENTAL[img.dataset.rank] || {};
    let started = false;
    const start = () => {
      // An older image may finish loading after a new dashboard replaces it.
      if (started || !img.naturalWidth) return;
      if (!stage.isConnected || document.querySelector(".rank-stat .rank-icon-stage") !== stage) return;
      started = true;
      mountRankLiveIce(stage, canvas, img, conf.power || 1, stage.dataset.rank || img.dataset.rank || "");
    };
    img.addEventListener("load", start, { once: true });
    if (typeof img.decode === "function") img.decode().then(start).catch(() => {});
    start();
    // A lazy image can sit at complete with no pixels and never fire load.
    if (!started && img.complete && !img.naturalWidth) {
      const src = img.getAttribute("src");
      if (src) {
        img.removeAttribute("src");
        img.src = src;
      }
    }
    return;
  }
}

function rankBadgeHtml() {
  const p = bossRankProgress();
  const nextLabel = p.next
    ? `${p.kills} / ${p.next.kills} kills`
    : `${p.kills} kills`;
  const coin = activeGame() === "poe2";
  const elemental = coin ? null : RANK_ELEMENTAL[p.current.id];
  const art = coin ? "" : elemental ? elemental.art : "art/rank-" + encodeURIComponent(p.current.id) + ".png";
  const elAttr = elemental ? ` data-element="${esc(elemental.element)}"` : "";
  const attrs = coin
    ? ` data-element="coin" role="button" tabindex="0" aria-label="Flip ${esc(p.current.name)}" title="Hover to shine · Drag to inspect · Click to flip"`
    : `${elAttr} style="--rank-art:url('${esc(art)}')"`;
  const artHtml = coin
    ? '<img class="rank-still" alt="" width="160" height="160" draggable="false" hidden />'
    : `<span class="rank-haze" aria-hidden="true"></span>
        <span class="rank-rays" aria-hidden="true"></span>
        <span class="rank-sparks" aria-hidden="true"></span>
        ${rankIconHtml(p.current.id, "rank-icon", p.current.name, p.idx)}`;
  return `<article class="stat rank-stat${coin ? " rank-coin" : ""}">
      <div class="rank-icon-stage" data-rank="${esc(p.current.id)}" data-tier="${p.idx}"${attrs}>
        ${artHtml}
        <div class="rank-fx" aria-hidden="true">
          <canvas class="rank-live" width="200" height="168"></canvas>
        </div>
      </div>
      <div class="rank-title" data-rank="${esc(p.current.id)}" data-element="${esc(coin ? "coin" : elemental ? elemental.element : "")}">
        <span>${esc(p.current.name)}</span>
      </div>
      <div class="rank-copy">
        <span>${esc(p.current.name)}</span>
        <em>${esc(nextLabel)}${p.next ? ` → ${esc(p.next.name)}` : ""}</em>
        <div class="progress" aria-hidden="true"><i style="width:${p.pct}%"></i></div>
      </div>
    </article>`;
}

function dropCounts(bossId) {
  const counts = {};
  for (const log of logsFor(bossId)) {
    for (const drop of log.drops || []) {
      const key = drop.uniqueId || drop.name;
      counts[key] = (counts[key] || 0) + (drop.qty || 1);
    }
  }
  return counts;
}

function dropHits(bossId) {
  const hits = {};
  for (const log of logsFor(bossId)) {
    const seen = new Set();
    for (const drop of log.drops || []) {
      const key = drop.uniqueId || drop.name;
      if (seen.has(key)) continue;
      seen.add(key);
      hits[key] = (hits[key] || 0) + 1;
    }
  }
  return hits;
}

function uniqueProgress(boss) {
  if (!boss.uniques?.length) return { have: 0, total: 0 };
  const counts = dropCounts(boss.id);
  const have = boss.uniques.filter((item) => counts[item.id] > 0).length;
  return { have, total: boss.uniques.length };
}

function extraDrops(boss) {
  const catalog = new Set((boss.uniques || []).map((item) => item.id));
  const counts = dropCounts(boss.id);
  const hits = dropHits(boss.id);
  return Object.entries(counts)
    .filter(([key]) => !catalog.has(key))
    .map(([name, qty]) => ({ name, qty, hits: hits[name] || 0 }))
    .sort((a, b) => b.qty - a.qty);
}

function lootHit(bossId) {
  const logs = logsFor(bossId);
  return logs.filter((log) => (log.drops || []).length > 0).length;
}

function formatPct(part, whole) {
  if (!whole) return "—";
  const n = (part / whole) * 100;
  if (n === 0) return "0%";
  if (n > 0 && n < 0.1) return "<0.1%";
  if (Math.abs(n - 100) < 0.05) return "100%";
  const rounded = Math.round(n * 10) / 10;
  return (Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)) + "%";
}

function rateHtml(qty, hits, kills) {
  return `<span class="rate-count" title="Copies logged">${qty}</span><span class="pct" title="Kills that dropped it">${esc(formatPct(hits, kills))}</span>`;
}

function matchesFilter(boss) {
  if (ui.filter === "all") return true;
  if (ui.filter === "pinnacle") return boss.category === "pinnacle";
  if (ui.filter === "citadel") return boss.category === "citadel";
  if (ui.filter === "custom") return boss.category === "custom";
  return true;
}

function matchesSearch(boss) {
  const q = ui.search.trim().toLowerCase();
  if (!q) return true;
  const hay = [
    boss.name,
    boss.area,
    boss.group,
    boss.access,
    ...(boss.uniques || []).map((item) => item.name),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return hay.includes(q);
}

function visibleBosses() {
  return allBosses().filter((boss) => matchesFilter(boss) && matchesSearch(boss));
}

const SLIDE_COUNT = 4;
const SLIDE_WINDOW = 0.92;
const SLIDE_UI_SCALE = 1.08;
const SLIDE_ART = "11em";

function slideVars(shown) {
  return `--slide-count:${shown || SLIDE_COUNT};--slide-window:${SLIDE_WINDOW};--ui-scale:${SLIDE_UI_SCALE};--slide-art:${SLIDE_ART}`;
}

function updateBossScale() {
  const root = document.documentElement;
  if (ui.view !== "bosses") {
    root.style.setProperty("--boss-scale", "1");
    return;
  }
  const slot = document.querySelector(".boss-stage-slot");
  const w = slot?.clientWidth || root.clientWidth || window.innerWidth || 1280;
  const h = slot?.clientHeight || root.clientHeight || window.innerHeight || 800;
  const scale = Math.max(0.78, Math.min(1.12, w / 1180, h / 760));
  root.style.setProperty("--boss-scale", scale.toFixed(3));
}

window.addEventListener("resize", () => {
  clearTimeout(updateBossScale.timer);
  updateBossScale.timer = setTimeout(updateBossScale, 80);
});

function stagedBoss() {
  const list = visibleBosses();
  if (!list.length) return null;
  return list.find((boss) => boss.id === ui.bossId) || list[0];
}

function slideWindow() {
  const list = visibleBosses();
  if (!list.length) return { list, start: 0, shown: 0, slice: [] };
  const shown = Math.min(SLIDE_COUNT, list.length);
  let start = list.findIndex((boss) => boss.id === ui.bossId);
  if (start < 0) start = 0;
  const slice = [];
  for (let i = 0; i < shown; i++) slice.push(list[(start + i) % list.length]);
  return { list, start, shown, slice };
}

function stepBoss(delta) {
  const list = visibleBosses();
  if (list.length < 2) return;
  const current = stagedBoss();
  const i = Math.max(0, list.findIndex((boss) => boss.id === current.id));
  ui.bossId = list[(i + delta + list.length) % list.length].id;
  render();
}

function formatWhen(ts) {
  return new Date(ts).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function hourStamp(ts = Date.now()) {
  const d = new Date(ts);
  d.setMinutes(0, 0, 0);
  d.setMilliseconds(0);
  return d.getTime();
}

function formatHour(ts) {
  return new Date(hourStamp(ts)).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
  });
}

function ninjaNextAt(fetchedAt = prices.fetchedAt) {
  if (!fetchedAt) return Date.now();
  if (hourStamp(fetchedAt) < hourStamp()) return Date.now();
  return hourStamp(fetchedAt) + 60 * 60 * 1000;
}

function rarityLabel(rarity) {
  return (rarity || "common").replace("-", " ");
}

function recordBossKill(log) {
  state.logs.unshift(log);
}

// Track elapsed runtime, never a wall-clock timestamp from a previous session.
// The desktop WebView starts with SSE and stays loaded when parked in the tray.
const CARD_INTERVAL = 10 * 60 * 1000;
function cardPackMisses() {
  const n = state.poe2Cards?.packMisses;
  return Number.isInteger(n) && n >= 0 && n < CARD_PACK_ODDS.length ? n : 0;
}
function validRewardClaim(row) {
  return typeof row?.id === "string" && /^[a-f0-9]{64}$/.test(row.id) &&
    Number.isInteger(row.divines) && row.divines >= 0 && row.divines <= 1000 &&
    Number.isInteger(row.exalts) && row.exalts >= 0 && row.exalts <= 10000;
}
const CARD_SLEEVES = [
  { id:"clear", name:"Clear", minutes:0 },
  { id:"verdigris", name:"Verdigris", minutes:30 },
  { id:"amethyst", name:"Amethyst", minutes:120 },
  { id:"cinder", name:"Cinder", minutes:360 },
  { id:"glacier", name:"Glacier", minutes:720 },
  { id:"sun", name:"Sunforged", minutes:1440 },
  { id:"prism", name:"Prismatic", minutes:3000 },
  { id:"resin", name:"Double Resin", code:"RESIN" }
];
function cardEffectsSetting() {
  return '<label class="settings-check"><input type="checkbox" data-card-effects ' +
    (state.poe2ReducedEffects === true ? "checked" : "") + '><span>Reduced card effects<small class="settings-note">No particle bursts or looping animations. Faster on older PCs. Applies when Cards opens.</small></span></label>';
}
function cardBackupButtons() {
  return '<div class="card-backup-row"><button type="button" class="btn ghost" data-card-backup-export>Back up cards</button>' +
    '<button type="button" class="btn ghost" data-card-backup-import>Restore cards…</button></div>';
}
function cardTurnsSetting() {
  return '<label class="settings-check card-turns-option"><input type="checkbox" data-card-turns ' +
    (state.poe2SmoothTurns === true ? "checked" : "") + '><span>Smooth turns in Cards</span></label>';
}
function cardsEnabled() {
  return state.poe2CardsEnabled === true && activeGame() === "poe2";
}
function cardRuntime() {
  const ms = state.poe2Cards?.elapsed;
  return Number.isSafeInteger(ms) && ms > 0 ? ms : 0;
}
function timedCardPacks() {
  return Array.isArray(state.poe2Cards?.packs) ? state.poe2Cards.packs : [];
}
function collectionReceipts() {
  // Old kill records can still hold sealed packs, cards and their transactions.
  const packs = timedCardPacks();
  return packs.length ? state.logs.concat(packs) : state.logs;
}
function paintPackCount() {
  if (!cardsEnabled()) return;
  const badge = document.querySelector("[data-pack-count]");
  if (!badge) return;
  let n = 0;
  for (const row of collectionReceipts()) {
    const b = row?.uniqueBox;
    if (Number.isInteger(b?.seed) && b.seed >= 0 && b.seed < 4294967296 && !b.item && b.returned!==true) n++;
  }
  badge.hidden = !n;
  badge.textContent = n;
  badge.setAttribute("aria-label", n + (n === 1 ? " sealed pack" : " sealed packs"));
}
function advanceCardTime(delta) {
  if (!cardsEnabled() || !Number.isSafeInteger(delta) || delta <= 0) return;
  const before = cardRuntime(), elapsed = before + delta;
  if (!Number.isSafeInteger(elapsed)) return;
  const first = Math.floor(before / CARD_INTERVAL), last = Math.floor(elapsed / CARD_INTERVAL);
  const packs = timedCardPacks();
  const wins = [];
  let packMisses = cardPackMisses();
  for (let i = first + 1; i <= last; i++) {
    const chance = CARD_PACK_ODDS[packMisses];
    if (chance === 1 || Math.random() < chance) {
      wins.unshift({at:Date.now() - (elapsed - i * CARD_INTERVAL), uniqueBox:{seed:crypto.getRandomValues(new Uint32Array(1))[0]}});
      packMisses = 0;
    } else {
      packMisses++;
    }
  }
  const unlocks = CARD_SLEEVES.filter(s => !s.code && s.minutes * 60000 > before && s.minutes * 60000 <= elapsed);
  // Save the earned packs and time in the same record. A pack is never a kill.
  state.poe2Cards = {...state.poe2Cards, elapsed, packMisses, packs:wins.length ? wins.concat(packs) : packs};
  return {rolls:last-first, won:wins.length, unlocks};
}

let cardOwner, cardMark, cardDirty = 0, cardSaveWarning = false;
function syncCardClock(flush = false) {
  const now = Math.floor(performance.now());
  if (cardOwner !== state || !cardsEnabled()) {
    // Starting up, switching games or restoring a backup resets the timer origin.
    cardOwner = state;
    cardMark = now;
    cardDirty = 0;
    cardSaveWarning = false;
    return;
  }
  const delta = now - cardMark;
  cardMark = now;
  const result = advanceCardTime(delta);
  if (result) cardDirty += delta;
  if (cardDirty && (flush || result?.rolls || cardDirty >= 30000)) {
    // A failed write leaves the original roll in memory for the next save.
    try {
      save();
      cardSaveWarning = false;
    } catch {
      if (!cardSaveWarning) showToast("Couldn’t save card progress. SSE will retry.");
      cardSaveWarning = true;
    }
    cardDirty = 0;
  }
  if (result?.won) paintPackCount();
  if (result?.won || result?.unlocks.length) {
    const notices = result.unlocks.map(s => s.name + " sleeve ready in Rewards");
    if (result.won) notices.unshift(result.won === 1 ? "Card pack earned" : result.won + " packs earned");
    if (!cardSaveWarning) showToast(notices.join(" · ") + " · Cards");
  }
  if (ui.view === "cards") {
    if (result?.won) globalThis.SSEVault?.refresh();
    globalThis.SSEVault?.updateTime(result);
  } else if (Date.now() >= cardPriceWake) {
    cardPriceWake = Date.now()+60000;
    globalThis.SSEVault?.refresh();
  }
}

let cardTimer, cardPriceWake = 0;
function loadCardSystem() {
  // The view reads its pure rules at start-up, so they must run first.
  return Promise.all([loadPoe2Script("unique-vault-logic.js").then(() => loadPoe2Script("unique-vault.js")),
    loadPoe2Script("unique-vault-data.js")]);
}
function manageCardClock() {
  if (!cardsEnabled()) {
    if (cardTimer !== undefined) clearInterval(cardTimer);
    cardTimer = cardOwner = undefined;
    cardTradeQueue.clear();
    return;
  }
  if (cardTimer !== undefined) return;
  syncCardClock();
  cardTimer = setInterval(syncCardClock,1000);
  // No artwork, canvases or binder DOM are needed to keep the prices up to date.
  loadCardSystem().then(()=>{
    if (cardsEnabled()) window.SSEVault.refresh();
  }).catch(error=>console.warn("Card price checks unavailable",error));
}

function setCardsEnabled(enabled) {
  if (activeGame() !== "poe2" || cardsEnabled() === enabled) return;
  if (!enabled) syncCardClock(true);
  const previous = state.poe2CardsEnabled;
  state.poe2CardsEnabled = enabled;
  try { save(); }
  catch {
    state.poe2CardsEnabled = previous;
    showToast("Couldn't save the Cards setting.");
    return;
  }
  manageCardClock();
  syncCardTab();
  if (standaloneBeta) {
    if (enabled) ui.view = "cards";
    renderBeta();
  }
  scheduleBossUnids();
}

function confirmEnableCards() {
  const dialog = document.createElement("dialog");
  dialog.className = "sheet cards-opt-in";
  dialog.setAttribute("aria-labelledby", "cards-opt-in-title");
  dialog.setAttribute("aria-describedby", "cards-opt-in-warning");
  dialog.innerHTML = `<form method="dialog" class="sheet-inner">
    <h2 id="cards-opt-in-title">Enable Cards?</h2>
    <p id="cards-opt-in-warning">This experimental feature is just for fun.</p>
    <div class="row-actions">
      <button class="btn ghost" value="cancel" autofocus>Cancel</button>
      <button class="btn gold" value="enable">Enable Cards</button>
    </div>
  </form>`;
  dialog.addEventListener("close", () => {
    dialog.remove();
    if (dialog.returnValue !== "enable") return;
    setCardsEnabled(true);
    const toggle = document.querySelector("[data-cards-enabled]");
    if (toggle) toggle.checked = cardsEnabled();
  });
  document.body.append(dialog);
  dialog.showModal();
}

function syncCardTab() {
  const enabled = cardsEnabled();
  document.querySelector('[data-view="cards"]')?.toggleAttribute("hidden",!enabled);
  if (enabled) paintPackCount();
}

async function openUniqueVault(main) {
  if (!cardsEnabled() || ui.view !== "cards" || main.querySelector("#unique-vault, [data-cards-loading]")) return;
  main.innerHTML = '<p class="muted" role="status" data-cards-loading>Opening collection…</p>';
  try {
    await Promise.all([ensurePoe2Items(),loadCardSystem()]);
    if (cardsEnabled() && ui.view === "cards") await window.SSEVault.open();
  } catch (error) {
    console.warn("Unique collection unavailable", error);
    if (ui.view !== "cards" || !cardsEnabled()) return;
    main.innerHTML = '<p role="alert">Couldn’t open the collection. Your cards are safe.</p><button type="button" class="btn">Try again</button>';
    main.querySelector("button").onclick = () => openUniqueVault(main);
  }
}

function addKill(bossId, extras = {}) {
  const log = {
    id: uid(),
    bossId,
    at: Date.now(),
    drops: extras.drops || [],
  };
  recordBossKill(log);
  state.farmBossId = bossId;
  save();
  render();
  return log;
}

function collectionTradeWarning(box) {
  const cards=[box,box?.bonus,...(Array.isArray(box?.extraCards) ? box.extraCards : [])];
  const linked=cards.some(card=>card?.trade);
  const sold=cards.some(card=>card?.sale);
  let warning=linked ? " Linked card trades will unwind. SSE will return the remaining inputs." : "";
  if (linked || sold) warning+=" Related sales will be reversed. Cover any currency shortfall before buying packs.";
  return warning;
}

function removeLastKill(bossId) {
  const index = state.logs.findIndex((log) => log.bossId === bossId);
  if (index === -1) return;
  const log = state.logs[index];
  if (activeGame() === "poe2" && log.uniqueBox) {
    if (!confirm("Remove this kill, its loot and its collection reward?" + collectionTradeWarning(log.uniqueBox))) return;
  } else if (log.drops?.length && !confirm("Remove the latest kill? It has loot attached.")) return;
  if (liveKill.logId === log.id) clearLiveKill();
  state.logs.splice(index, 1);
  save();
  render();
}

function deleteLog(id) {
  if (liveKill.logId === id) clearLiveKill();
  state.logs = state.logs.filter((log) => log.id !== id);
  save();
  render();
}

function clearBossLogs(bossId) {
  if (!bossId) return;
  const ids = new Set(logsFor(bossId).map((log) => log.id));
  if (!ids.size) return;
  if (ids.has(liveKill.logId)) clearLiveKill();
  state.logs = state.logs.filter((log) => log.bossId !== bossId);
  for (let i = dropUndo.length - 1; i >= 0; i--) {
    if (ids.has(dropUndo[i].logId)) dropUndo.splice(i, 1);
  }
  closeInspect();
  save();
  render();
}

function ninjaFetch(path, bust = false) {
  if (window.chrome?.webview) {
    return webviewJson({ type: "ninja", path, bust: !!bust }, 35000, "poe.ninja timed out");
  }
  return fetch("https://poe.ninja" + path).then(async (res) => {
    const body = await res.text();
    if (!res.ok) throw new Error("poe.ninja " + res.status);
    return JSON.parse(body);
  });
}

function webviewJson(payload, timeoutMs, timeoutText, onStashWait, onStage) {
  return new Promise((resolve, reject) => {
    const id = uid();
    const timer = setTimeout(() => {
      ninjaWait.delete(id);
      reject(new Error(timeoutText || "timed out"));
    }, timeoutMs);
    ninjaWait.set(id, { resolve, reject, timer, onStashWait, onStage });
    chrome.webview.postMessage({ ...payload, id });
  });
}

function scoutFetch(league) {
  if (!window.chrome?.webview) return Promise.resolve([]);
  return webviewJson({ type: "scout", league }, 35000, "poe2scout timed out");
}

function tradeFetch(name, league, bust = false, thorough = false, extra = {}) {
  if (!window.chrome?.webview) return Promise.reject(new Error("trade needs the desktop app"));
  const filters = Array.isArray(extra.filters) ? extra.filters : [];
  return webviewJson(
    {
      type: "trade",
      name,
      league,
      bust: !!bust,
      thorough: !!thorough,
      rarity: extra.rarity || "",
      rarityFilter: extra.rarityFilter || "",
      typeLine: extra.typeLine || "",
      category: extra.category || "",
      exactBase: extra.exactBase !== false,
      ...(extra.includeOffline === true ? {includeOffline:true} : {}),
      ilvlMin: Number.isFinite(extra.ilvlMin) ? extra.ilvlMin : undefined,
      qualityMin: Number.isFinite(extra.qualityMin) ? extra.qualityMin : undefined,
      rolls: extra.rolls || [],
      rollsJson: JSON.stringify(extra.rolls || []),
      filters,
      filtersJson: JSON.stringify(filters),
      corrupted: extra.corrupted === true ? true : extra.corrupted === false ? false : undefined,
      unidentified: extra.unidentified === true ? true : extra.unidentified === false ? false : undefined,
      unidentifiedTier: Number.isInteger(extra.unidentifiedTier) && extra.unidentifiedTier > 0 ? extra.unidentifiedTier : undefined,
      ravenTouched: extra.ravenTouched === true,
      runeSockets: Number.isInteger(extra.runeSockets) ? extra.runeSockets : undefined,
      links: Number.isInteger(extra.links) ? extra.links : undefined,
      exchange: extra.exchange === true,
      have: extra.have || "",
      game: extra.game === "poe1" ? "poe1" : "poe2",
      ...(extra.game === "poe2" && extra.cardBackground ? {cardBackground:true} : {}),
      ...(extra.game === "poe2" && extra.cardPrice ? {cardPrice:true} : {}),
      ...(extra.game === "poe2" && extra.overlayListings ? {overlayListings:true} : {}),
    },
    extra.game === "poe1" ? 20000 : extra.rolls?.length || filters.length ? 90000 : 45000,
    extra.game === "poe1" ? "PoE 1 trade timed out" : "PoE 2 trade timed out",
    undefined, extra.game === "poe2" && extra.overlayListings ? extra.onStage : undefined
  );
}

function stripItemQualityPrefix(text) {
  return String(text || "").replace(/^(Superior|Exceptional)\s+/i, "").trim();
}

function tradeCategory(className) {
  const t = String(className || "").trim();
  if (/^targes?$/i.test(t) && activeGame() === "poe2") return "armour.shield";
  if (!t || /^(currency|stackable currency|socketable|omen|divination cards?)$/i.test(t)) return "";
  const rows = [
    [/body\s*armours?/i, "armour.chest"],
    [/helmets?/i, "armour.helmet"],
    [/gloves/i, "armour.gloves"],
    [/boots/i, "armour.boots"],
    [/bucklers?/i, "armour.buckler"],
    [/shields?/i, "armour.shield"],
    [/foci|focus/i, "armour.focus"],
    [/quivers?/i, "armour.quiver"],
    [/amulets?/i, "accessory.amulet"],
    [/belts?/i, "accessory.belt"],
    [/rings?/i, "accessory.ring"],
    [/crossbows?/i, "weapon.crossbow"],
    [/quarterstaves|quarterstaff|warstaves|warstaff/i, "weapon.warstaff"],
    [/staves|staff/i, "weapon.staff"],
    [/bows?/i, "weapon.bow"],
    [/wands?/i, "weapon.wand"],
    [/spears?/i, "weapon.spear"],
    [/flails?/i, "weapon.flail"],
    [/two\s*-?\s*hand(?:ed)?\s*maces?/i, "weapon.twomace"],
    [/one\s*-?\s*hand(?:ed)?\s*maces?/i, "weapon.onemace"],
    [/two\s*-?\s*hand(?:ed)?\s*swords?/i, "weapon.twosword"],
    [/one\s*-?\s*hand(?:ed)?\s*swords?/i, "weapon.onesword"],
    [/two\s*-?\s*hand(?:ed)?\s*axes?/i, "weapon.twoaxe"],
    [/one\s*-?\s*hand(?:ed)?\s*axes?/i, "weapon.oneaxe"],
    [/claws?/i, "weapon.claw"],
    [/daggers?/i, "weapon.dagger"],
    [/sceptres?/i, "weapon.sceptre"],
    [/talismans?/i, "weapon.talisman"],
    [/charms?/i, "flask.charm"],
    [/flasks?/i, "flask"],
    [/jewels?/i, "jewel"],
    [/waystones?/i, "map.waystone"],
    [/tablets?|precursor/i, "map.tablet"],
    [/relics?/i, "sanctum.relic"],
    [/map fragments?/i, "map.fragment"],
    [/uncut support/i, "gem.supportgem"],
    [/support gems?/i, "gem.supportgem"],
    [/meta gems?/i, "gem.metagem"],
    [/uncut skill|uncut spirit|skill gems?/i, "gem.activegem"],
  ];
  for (const [re, id] of rows) if (re.test(t)) return id;
  return "";
}

function poe1TradeCategory(className) {
  const t = String(className || "").trim();
  if (!t) return "";
  const rows = [
    [/talismans?/i, "accessory.amulet"],
    [/amulets?/i, "accessory.amulet"],
    [/belts?/i, "accessory.belt"],
    [/rings?/i, "accessory.ring"],
    [/trinkets?/i, "accessory.trinket"],
    [/body\s*armours?/i, "armour.chest"],
    [/helmets?/i, "armour.helmet"],
    [/gloves/i, "armour.gloves"],
    [/boots/i, "armour.boots"],
    [/quivers?/i, "armour.quiver"],
    [/shields?/i, "armour.shield"],
    [/rune daggers?/i, "weapon.runedagger"],
    [/daggers?/i, "weapon.dagger"],
    [/rapiers?|thrusting/i, "weapon.rapier"],
    [/warstaves|warstaff/i, "weapon.warstaff"],
    [/staves|staff/i, "weapon.staff"],
    [/bows?/i, "weapon.bow"],
    [/wands?/i, "weapon.wand"],
    [/sceptres?/i, "weapon.sceptre"],
    [/fishing/i, "weapon.rod"],
    [/two\s*-?\s*hand(?:ed)?\s*maces?/i, "weapon.twomace"],
    [/one\s*-?\s*hand(?:ed)?\s*maces?/i, "weapon.onemace"],
    [/two\s*-?\s*hand(?:ed)?\s*swords?/i, "weapon.twosword"],
    [/one\s*-?\s*hand(?:ed)?\s*swords?/i, "weapon.onesword"],
    [/two\s*-?\s*hand(?:ed)?\s*axes?/i, "weapon.twoaxe"],
    [/one\s*-?\s*hand(?:ed)?\s*axes?/i, "weapon.oneaxe"],
    [/claws?/i, "weapon.claw"],
    [/abyss jewels?/i, "jewel.abyss"],
    [/cluster jewels?/i, "jewel.cluster"],
    [/jewels?/i, "jewel"],
    [/awakened support/i, "gem.supportgemplus"],
    [/support gems?/i, "gem.supportgem"],
    [/skill gems?/i, "gem.activegem"],
    [/gems?/i, "gem"],
    [/flasks?/i, "flask"],
    [/scarabs?/i, "map.scarab"],
    [/map fragments?/i, "map.fragment"],
    [/divination/i, "card"],
    [/maps?/i, "map"],
    [/heist brooches|heist rewards/i, "heistequipment.heistreward"],
    [/heist tools/i, "heistequipment.heisttool"],
    [/heist cloaks|heist utility/i, "heistequipment.heistutility"],
    [/heist gear|heist weapons/i, "heistequipment.heistweapon"],
    [/contracts?/i, "heistmission.contract"],
    [/blueprints?/i, "heistmission.blueprint"],
    [/logbooks?/i, "logbook"],
    [/sanctum relics?|relics?/i, "sanctum.relic"],
    [/tinctures?/i, "tincture"],
    [/corpses?/i, "corpse"],
    [/idols?/i, "idol"],
    [/grafts?/i, "graft"],
    [/wombgifts?/i, "wombgift"],
    [/enshrouded/i, "enshrouded"],
    [/charts?/i, "chart"],
    [/^upper\s*limbs?$/i, "viscera.arm"],
    [/^lower\s*limbs?$/i, "viscera.leg"],
    [/^heads?$/i, "viscera.head"],
    [/^(?:torsos?|bod(?:y|ies))$/i, "viscera.body"],
    [/viscera/i, "viscera"],
    [/currency|omen|resonator|fossil|tattoo/i, "currency"],
  ];
  for (const [re, id] of rows) if (re.test(t)) return id;
  return "";
}

function poe1VisceraCategory(slot) {
  const t = String(slot || "").trim();
  if (/^heads?$/i.test(t)) return "viscera.head";
  if (/^upper\s*limbs?$/i.test(t)) return "viscera.arm";
  if (/^lower\s*limbs?$/i.test(t)) return "viscera.leg";
  if (/^(?:torsos?|bod(?:y|ies))$/i.test(t)) return "viscera.body";
  return "";
}

function poe1SearchCategory(drop) {
  if (drop?.beast) return "monster.beast";
  if (/^Inscribed Ultimatum$/i.test(drop?.name || "")) return "";
  return poe1VisceraCategory(drop?.visceraSlot) || poe1TradeCategory(drop?.className);
}

function poe1VisceraItem(ctx) {
  if (poe1VisceraCategory(ctx?.visceraSlot)) return true;
  const cls = String(ctx?.className || "");
  return /^viscera$/i.test(cls) || !!poe1VisceraCategory(cls);
}

function clipboardHasViscera(blocks, className) {
  if (poe1VisceraItem({ className })) return true;
  for (const block of blocks || []) {
    for (const line of String(block || "").split("\n")) {
      const raw = line.trim();
      if (!raw) continue;
      if (poe1VisceraCategory(raw) || /wickerman/i.test(raw)) return true;
    }
  }
  return false;
}

const POE1_BLUEPRINT_LOCATIONS = [
  "Bunker", "Records Office", "Laboratory", "Prohibited Library", "Mansion",
  "Smuggler's Den", "Repository", "Tunnels", "Underbelly",
];

function poe1BlueprintBase(title) {
  const text = String(title || "").match(/\bBlueprint:\s*(.+)$/i)?.[1].trim().toLowerCase();
  if (!text) return "";
  const location = POE1_BLUEPRINT_LOCATIONS.find(name => {
    const key = name.toLowerCase();
    return text === key || text.startsWith(key + " of ");
  });
  return location ? "Blueprint: " + location : "";
}

function magicItemBase(name, className) {
  const title = " " + stripItemQualityPrefix(name).toLowerCase().replace(/\s+/g, " ") + " ";
  if (activeGame() === "poe1") {
    if (/^blueprints?$/i.test(className || "")) {
      const blueprint = poe1BlueprintBase(name);
      if (blueprint) return blueprint;
    }
    const bases = POE1_MAGIC_BASES[poe1BaseGroup(className)] || [];
    const hit = bases.find((base) => title.includes(" " + base.toLowerCase() + " "));
    if (hit) return hit;
  }
  const catalog = activeGame() === "poe2" ? POE2_MAGIC_BASES : MAGIC_ITEM_BASES;
  const bases = catalog[tradeCategory(className)] || [];
  return bases.find((base) => title.includes(" " + base.toLowerCase() + " ")) || "";
}

function poe1BaseGroup(className) {
  const t = String(className || "");
  if (/amulet|ring|belt|trinket/i.test(t)) return "accessory";
  if (/flask|charm|tincture/i.test(t)) return /tincture/i.test(t) ? "tincture" : "flask";
  if (/jewel/i.test(t)) return "jewel";
  if (/quiver|helmet|glove|boot|shield|buckler|focus|body|armour|robe|chest/i.test(t)) return "armour";
  if (/bow|wand|stave|staff|sword|axe|mace|dagger|claw|sceptre|spear|flail|weapon/i.test(t)) return "weapon";
  if (/^maps?$/i.test(t)) return "map";
  if (/viscera/i.test(t)) return "viscera";
  return "";
}

const POE1_MAGIC_BASES = {"accessory":["Plagued Arachnid Talisman","Hybrid Arachnid Talisman","Carrion Queen Talisman","Flame Hellion Talisman","Frost Hellion Talisman","Undying Flesh Talisman","Micro-Distillery Belt","Monkey Twins Talisman","Primal Skull Talisman","Sand Spitter Talisman","Avian Twins Talisman","Black Widow Talisman","Blood Viper Talisman","Lone Antler Talisman","Magma Hound Talisman","Savage Crab Talisman","Shield Crab Talisman","Spider Crab Talisman","Three Hands Talisman","Gargantuan Talisman","Monkey Paw Talisman","Rotfeather Talisman","Wolf Alpha Talisman","Black Maw Talisman","Bonespire Talisman","Chieftain Talisman","Chrysalis Talisman","Clutching Talisman","Great Maw Talisman","Greatwolf Talisman","Longtooth Talisman","Pearlescent Amulet","Scrabbler Talisman","Spinefuse Talisman","Splitnewt Talisman","Three Rat Talisman","Ashscale Talisman","Blue Pearl Amulet","Breakrib Talisman","Chimeral Talisman","Deadhand Talisman","Deep One Talisman","Devourer Talisman","Mandible Talisman","Rot Head Talisman","Saqawine Talisman","Scorpion Talisman","Wereclaw Talisman","Writhing Talisman","Astrolabe Amulet","Craicic Talisman","Croaker Talisman","Fangjaw Talisman","Fenumal Talisman","Goatman Talisman","Goliath Talisman","Hexclaw Talisman","Octopus Talisman","Pitbull Talisman","Turquoise Amulet","Vulture Talisman","Watcher Talisman","Farric Talisman","Horned Talisman","Mechanical Belt","Ratcheting Ring","Seaglass Amulet","Taurus Talisman","Thief's Trinket","Vermillion Ring","Citrine Amulet","Cobra Talisman","Composite Ring","Enthalpic Ring","Focused Amulet","Mechalarm Belt","Moonstone Ring","Prismatic Ring","Retch Talisman","Simplex Amulet","Squid Talisman","Tenebrous Ring","Tiger Talisman","Two-Stone Ring","Amethyst Ring","Cerulean Ring","Formless Ring","Fugitive Ring","Geodesic Ring","Lynx Talisman","Manifold Ring","Marble Amulet","Nameless Ring","Penumbra Ring","Rhex Talisman","Rhoa Talisman","Sapphire Ring","Shadowed Ring","Synaptic Ring","Ursa Talisman","Vanguard Belt","Agate Amulet","Amber Amulet","Ape Talisman","Cogwork Ring","Coral Amulet","Cryonic Ring","Crystal Belt","Diamond Ring","Helical Ring","Lapis Amulet","Leather Belt","Organic Ring","Studded Belt","Stygian Vise","Unset Amulet","Breach Ring","Gold Amulet","Golden Hoop","Iolite Ring","Jade Amulet","Onyx Amulet","Paua Amulet","Ruby Amulet","Rustic Sash","Chain Belt","Cloth Belt","Coral Ring","Gloam Ring","Golden Obi","Heavy Belt","Jet Amulet","Steel Ring","Topaz Ring","Unset Ring","Bone Ring","Cord Belt","Dusk Ring","Gold Ring","Iron Ring","Opal Ring","Paua Ring","Ruby Ring","Ring"],"armour":["Transfer-attuned Spirit Shield","Heat-attuned Tower Shield","Exhausting Spirit Shield","Fossilised Spirit Shield","Penetrating Arrow Quiver","Spike-Point Arrow Quiver","Burnished Spiked Shield","Driftwood Spiked Shield","Exothermic Tower Shield","Reinforced Tower Shield","Sharktooth Arrow Quiver","Sovereign Spiked Shield","Splintered Tower Shield","Subsuming Spirit Shield","Tarnished Spirit Shield","Broadhead Arrow Quiver","Ceremonial Kite Shield","Chimerascale Gauntlets","Commander's Brigandine","Compound Spiked Shield","Feathered Arrow Quiver","Fingerless Silk Gloves","Harmonic Spirit Shield","Jingling Spirit Shield","Lacewood Spirit Shield","Mirrored Spiked Shield","Polished Spiked Shield","Reinforced Kite Shield","Serpentscale Gauntlets","Titanium Spirit Shield","Two-Point Arrow Quiver","Alloyed Spiked Shield","Ancient Spirit Shield","Bronzescale Gauntlets","Buckskin Tower Shield","Cardinal Round Shield","Chiming Spirit Shield","Colossal Tower Shield","Corroded Tower Shield","Dragonscale Gauntlets","Ezomyte Spiked Shield","Laminated Kite Shield","Magmatic Tower Shield","Mahogany Tower Shield","Marshall's Brigandine","Pinnacle Tower Shield","Redwood Spiked Shield","Serrated Arrow Quiver","Shagreen Tower Shield","Splendid Round Shield","Supreme Spiked Shield","Thorium Spirit Shield","Wyvernscale Gauntlets","Baroque Round Shield","Blazing Arrow Quiver","Champion Kite Shield","Cold-attuned Buckler","Crested Tower Shield","Crimson Round Shield","Elegant Round Shield","Ezomyte Tower Shield","General's Brigandine","Hydrascale Gauntlets","Occultist's Vestment","Ornate Spiked Shield","Painted Tower Shield","Preserving Gauntlets","Rawhide Tower Shield","Scarlet Round Shield","Soldier's Brigandine","Steelscale Gauntlets","Studded Round Shield","Walnut Spirit Shield","Alder Spiked Shield","Angelic Kite Shield","Apothecary's Gloves","Branded Kite Shield","Brass Spirit Shield","Bronze Tower Shield","Conjurer's Vestment","Copper Tower Shield","Dragonscale Doublet","Dreamquest Slippers","Endothermic Buckler","Fishscale Gauntlets","Girded Tower Shield","Infantry Brigandine","Ironscale Gauntlets","Ivory Spirit Shield","Layered Kite Shield","Leviathan Gauntlets","Necromancer Circlet","Precursor Gauntlets","Primal Arrow Quiver","Rotted Round Shield","Spiked Round Shield","Thwarting Gauntlets","Triumphant Lamellar","Wyrmscale Gauntlets","Archon Kite Shield","Blunt Arrow Quiver","Bone Spirit Shield","Cedar Tower Shield","Chimerascale Boots","Cloudwhisper Boots","Conqueror's Helmet","Conquest Chainmail","Corrugated Buckler","Crusader Chainmail","Ebony Tower Shield","Embroidered Gloves","Etched Kite Shield","Giantslayer Helmet","Guarding Gauntlets","Heavy Arrow Quiver","Leatherscale Boots","Linden Kite Shield","Loricated Ringmail","Maple Round Shield","Mosaic Kite Shield","Nightmare Bascinet","Nightwind Slippers","Pig-Faced Bascinet","Reinforced Greaves","Serpentscale Boots","Spiny Round Shield","Twig Spirit Shield","Vaal Spirit Shield","Aetherwind Gloves","Ancient Gauntlets","Antique Gauntlets","Apprentice Gloves","Arcanist Slippers","Bronzescale Boots","Chainmail Doublet","Conductive Quiver","Conquest Lamellar","Desert Brigandine","Destroyer Regalia","Dragonscale Boots","Duskwalk Slippers","Exquisite Leather","Fire Arrow Quiver","Full Scale Armour","Goliath Gauntlets","Hussar Brigandine","Infiltrator Boots","Infiltrator Mitts","Lacquered Buckler","Latticed Ringmail","Leviathan Greaves","Necromancer Silks","Paladin's Hauberk","Plank Kite Shield","Precursor Greaves","Saintly Chainmail","Steel Kite Shield","Teak Round Shield","Trapsetter Gloves","Vile Arrow Quiver","Wyrmscale Doublet","Wyvernscale Boots","Yew Spirit Shield","Artillery Quiver","Assassin's Boots","Assassin's Mitts","Basemetal Treads","Brimstone Treads","Bronze Gauntlets","Cabalist Regalia","Crusader Buckler","Cutthroat's Garb","Darksteel Treads","Devout Chainmail","Elegant Ringmail","Enameled Buckler","Eternal Burgonet","Ezomyte Burgonet","Fir Round Shield","Frontier Leather","Full Dragonscale","Full Wyvernscale","General's Helmet","Gladiator Helmet","Glorious Leather","Goathide Buckler","Hammered Buckler","Harpyskin Gloves","Haunted Bascinet","Hydrascale Boots","Imperial Buckler","Ironwood Buckler","Lacquered Helmet","Light Brigandine","Magistrate Crown","Plated Gauntlets","Sacred Chainmail","Sacrificial Garb","Sanguine Raiment","Sharkskin Gloves","Steelscale Boots","Stormrider Boots","Strapped Leather","Syndicate's Garb","Twilight Regalia","Ancient Greaves","Antique Greaves","Arcane Vestment","Arcanist Gloves","Archdemon Crown","Assassin's Garb","Aventail Helmet","Battle Lamellar","Chainmail Tunic","Colosseum Plate","Conjurer Gloves","Conquest Helmet","Coronal Leather","Crimson Raiment","Crusader Gloves","Crusader Helmet","Deerskin Gloves","Destiny Leather","Faithful Helmet","Fluted Bascinet","Gladiator Plate","Goathide Gloves","Goliath Greaves","Harpyskin Boots","Ironscale Boots","Lunaris Circlet","Mage's Vestment","Moonlit Circlet","Necrotic Armour","Nightweave Robe","Ornate Ringmail","Painted Buckler","Ringmail Gloves","Runic Gauntlets","Runic Sollerets","Saint's Hauberk","Samite Slippers","Scarlet Raiment","Sentinel Jacket","Shagreen Gloves","Sharkskin Boots","Sharkskin Tunic","Sinner Tricorne","Solaris Circlet","Sorcerer Gloves","Spidersilk Robe","Steel Gauntlets","Sunfire Circlet","Supreme Leather","Titan Gauntlets","Torturer's Mask","Two-Toned Boots","Velvet Slippers","Windbreak Boots","Wyrmscale Boots","Astral Leather","Atonement Mask","Barbute Helmet","Battle Buckler","Blizzard Crown","Buckskin Tunic","Chainmail Vest","Conjurer Boots","Crusader Boots","Crusader Plate","Deerskin Boots","Eelskin Gloves","Field Lamellar","Fugitive Boots","Full Chainmail","Full Wyrmscale","Gilded Buckler","Glorious Plate","Goathide Boots","Golden Bracers","Golden Buckler","Golden Caligae","Grand Ringmail","Gripped Gloves","Harlequin Mask","Holy Chainmail","Hubris Circlet","Iron Gauntlets","Lacquered Garb","Leyline Gloves","Lich's Circlet","Majestic Plate","Noble Tricorne","Paladin Gloves","Plated Greaves","Quilted Jacket","Rawhide Gloves","Ringmail Boots","Riveted Gloves","Royal Burgonet","Runic Sabatons","Samnite Helmet","Satin Slippers","Scholar's Robe","Shackled Boots","Shagreen Boots","Soldier Gloves","Soldier Helmet","Sorcerer Boots","Stealth Gloves","Strapped Boots","Strapped Mitts","Tribal Circlet","Vaal Gauntlets","Varnished Coat","Visored Sallet","Warlock Gloves","Widowsilk Robe","Zodiac Leather","Battered Helm","Blood Raiment","Carnal Armour","Chain Hauberk","Clasped Boots","Clasped Mitts","Eelskin Boots","Eelskin Tunic","Festival Mask","Full Ringmail","Gilded Sallet","Golden Mantle","Golden Visage","Golden Wreath","Grasping Mail","Legion Gloves","Majestic Pelt","Martyr Gloves","Nubuck Gloves","Ornate Quiver","Padded Jacket","Paladin Boots","Paladin Crown","Penitent Mask","Phantom Boots","Phantom Mitts","Polar Buckler","Praetor Crown","Prophet Crown","Rawhide Boots","Reaver Helmet","Regicide Mask","Ringmail Coat","Riveted Boots","Rugged Quiver","Runic Greaves","Sage Slippers","Samite Gloves","Savant's Robe","Scale Doublet","Scholar Boots","Shabby Jerkin","Silk Slippers","Soldier Boots","Spiked Bundle","Spiked Gloves","Stealth Boots","Steel Circlet","Steel Greaves","Tinker Gloves","Titan Greaves","Torturer Garb","Trapper Boots","Trapper Mitts","Velour Gloves","Velvet Gloves","Warlock Boots","Wrapped Boots","Wrapped Mitts","Zealot Gloves","Zealot Helmet","Ambush Boots","Ambush Mitts","Ancient Mask","Astral Plate","Battle Plate","Bone Circlet","Bronze Plate","Callous Mask","Carnal Boots","Carnal Mitts","Chain Gloves","Close Helmet","Copper Plate","Crypt Armour","Cured Quiver","Deicide Mask","Divine Crown","Full Leather","Golden Flame","Golden Plate","Great Helmet","Grizzly Pelt","Heavy Quiver","Iron Circlet","Iron Greaves","Leather Hood","Legion Boots","Legion Plate","Light Quiver","Lordly Plate","Martyr Boots","Murder Boots","Murder Mitts","Nexus Gloves","Nubuck Boots","Pine Buckler","Runic Gloves","Satin Gloves","Secutor Helm","Siege Helmet","Slink Gloves","Thief's Garb","Torture Cage","Vaal Buckler","Vaal Greaves","Vaal Regalia","Velour Boots","Vine Circlet","Wild Leather","Winter Crown","Zealot Boots","Arena Plate","Bone Armour","Bone Helmet","Chain Boots","Cone Helmet","Demon Crown","Fencer Helm","Golden Mask","Great Crown","Hunter Hood","Jester Mask","Knight Helm","Leather Cap","Mesh Gloves","Oak Buckler","Padded Vest","Plague Mask","Royal Plate","Runic Crest","Runic Crown","Runic Gages","Rusted Coif","Sadist Garb","Sage Gloves","Sage's Robe","Silk Gloves","Silken Garb","Silken Hood","Silken Vest","Silken Wrap","Simple Robe","Slink Boots","Sorrow Mask","Sun Leather","Titan Plate","Ursine Pelt","War Buckler","Wool Gloves","Chestplate","Full Plate","Gale Crown","Mesh Boots","Oiled Coat","Oiled Vest","Plate Vest","Raven Mask","Runic Helm","Scale Vest","Scare Mask","Sleek Coat","Waxed Garb","Wool Shoes","Dire Pelt","Imp Crown","Iron Mask","Lion Pelt","Mind Cage","Silk Robe","Sun Plate","Vaal Mask","War Plate","Wolf Pelt","Iron Hat","Tricorne","Sallet"],"flask":["Colossal Hybrid Flask","Hallowed Hybrid Flask","Sanctified Life Flask","Sanctified Mana Flask","Colossal Life Flask","Colossal Mana Flask","Hallowed Life Flask","Hallowed Mana Flask","Medium Hybrid Flask","Sacred Hybrid Flask","Eternal Life Flask","Eternal Mana Flask","Greater Life Flask","Greater Mana Flask","Large Hybrid Flask","Small Hybrid Flask","Divine Life Flask","Divine Mana Flask","Medium Life Flask","Medium Mana Flask","Quicksilver Flask","Sacred Life Flask","Sacred Mana Flask","Aquamarine Flask","Giant Life Flask","Giant Mana Flask","Grand Life Flask","Grand Mana Flask","Large Life Flask","Large Mana Flask","Small Life Flask","Small Mana Flask","Amethyst Flask","Corundum Flask","Sapphire Flask","Stibnite Flask","Bismuth Flask","Diamond Flask","Granite Flask","Sulphur Flask","Basalt Flask","Quartz Flask","Silver Flask","Topaz Flask","Gold Flask","Iron Flask","Jade Flask","Ruby Flask"],"jewel":["Medium Cluster Jewel","Assembled Eye Jewel","Large Cluster Jewel","Murderous Eye Jewel","Searching Eye Jewel","Small Cluster Jewel","Hypnotic Eye Jewel","Ghastly Eye Jewel","Prismatic Jewel","Timeless Jewel","Viridian Jewel","Crimson Jewel","Mycelium Core","Cobalt Jewel"],"map":["Trarthan Scarab of Surprising Alliances","MeleeAOEStrikeDuelistRangeStrikesNoble","Ambush Scarab of Hidden Compartments","Bestiary Scarab of the Shadowed Crow","Expedition Scarab of Verisium Powder","Unrelenting Timeless Maraketh Emblem","AurasMinionsTemplarSmiteRuckusNoble","Breach Scarab of the Incensed Swarm","Cartography Scarab of the Multitude","Unrelenting Timeless Eternal Emblem","Unrelenting Timeless Templar Emblem","Influencing Scarab of Interference","Kalguuran Scarab of Guarded Riches","Anarchy Scarab of Gigantification","Anarchy Scarab of the Exceptional","Betrayal Scarab of Reinforcements","Breach Scarab of Resonant Cascade","Cartography Scarab of Singularity","Divination Scarab of The Cloister","Legion Scarab of Eternal Conflict","MeleeAOEStrikeDuelistCycloneNoble","MeleeAOEStrikeDuelistRangeStrikes","Unrelenting Timeless Karui Emblem","AurasMinionsTemplarSpectresNoble","Blight Scarab of the Blightheart","Cartography Scarab of Corruption","Cartography Scarab of Escalation","ChaosMinionWitchInstabilityNoble","Domination Scarab of Apparitions","Expedition Scarab of Archaeology","Expedition Scarab of Runefinding","Influencing Scarab of the Shaper","PhysConvertTemplarLightningNoble","Unrelenting Timeless Vaal Emblem","Uul-Netol's Flawless Breachstone","Betrayal Scarab of the Allflame","Essence Scarab of Calcification","Influencing Scarab of the Elder","Ultimatum Scarab of Inscription","Bestiary Scarab of Duplicating","Chayula's Flawless Breachstone","Divination Scarab of Pilfering","Domination Scarab of Evolution","Kalguuran Scarab of Refinement","Ritual Scarab of Selectiveness","TrapsMinesShadowLightningNoble","Ultimatum Scarab of Catalysing","Zorath's Eye of the Inevitable","Anarchy Scarab of Partnership","AurasMinionsTemplarSmiteNoble","AurasMinionsTemplarStaffNoble","Betrayal Scarab of Unbreaking","Beyond Scarab of the Invasion","Blight Scarab of Invigoration","ChaosMinionWitchChaosHitNoble","Expedition Scarab of Infusion","Harbinger Scarab of Warhoards","Horned Scarab of Preservation","Incursion Scarab of Champions","Incursion Scarab of Timelines","Kalguuran Scarab of Enriching","Maven's Invitation: The Atlas","MeleeAOEMarauderFireSlamNoble","MeleeAOEMarauderPhysSlamNoble","MeleeStrikesMaraduerPhysNoble","Torment Scarab of Peculiarity","Ambush Scarab of Containment","Ambush Scarab of Discernment","Beyond Scarab of Haemophilia","Breach Scarab of Instability","Breach Scarab of the Dreamer","Breach Scarab of the Marshal","Delirium Scarab of Delusions","Domination Scarab of Terrors","ElementalWitchLightningNoble","Essence Scarab of Adaptation","Harbinger Scarab of Obelisks","Harvest Scarab of Cornucopia","Horned Scarab of Pandemonium","Incursion Scarab of Invasion","Influencing Scarab of Hordes","Legion Scarab of The Sekhema","MeleeAOEMarauderNonSlamNoble","MeleeAOEStrikeDuelistCyclone","Torment Scarab of Possession","Abyss Scarab of the Consort","AurasMinionsTemplarSpectres","Bestiary Scarab of the Herd","Beyond Scarab of Corruption","Beyond Scarab of Resurgence","ChaosMinionWitchInstability","Delirium Scarab of Neuroses","Delirium Scarab of Paranoia","Divination Scarab of Plenty","Essence Scarab of Stability","Harbinger Scarab of Regency","Horned Scarab of Bloodlines","Horned Scarab of Glittering","PhysConvertTemplarLightning","PhysicalDuelistShieldsNoble","Polished Cartography Scarab","Scarab of Monstrous Lineage","Titanic Scarab of Treasures","TrapsMinesShadowAttackNoble","Ultimatum Scarab of Bribing","Ultimatum Scarab of Dueling","Xoph's Flawless Breachstone","Zorath's Eye of Malevolence","Zorath's Eye of the Endless","Abyss Scarab of Descending","Abyss Scarab of Multitudes","Cartography Scarab of Risk","Crit1HShadowPhysSpellNoble","Esh's Flawless Breachstone","Harvest Scarab of Doubling","Horned Scarab of Awakening","Horned Scarab of Tradition","Legion Scarab of Treasures","Polished Divination Scarab","Polished Expedition Scarab","Ritual Scarab of Abundance","Tul's Flawless Breachstone","An Audience With The King","Blight Scarab of Blooming","Breach Scarab of the Hive","Dedication to the Goddess","Gilded Cartography Scarab","Legion Scarab of Officers","MiscScionWandAttacksNoble","NonEleBowRangerChaosNoble","PhysicalDuelistBleedNoble","Polished Harbinger Scarab","Polished Reliquary Scarab","Polished Ultimatum Scarab","Rusted Cartography Scarab","Scarab of Hunted Traitors","Torment Scarab of Release","TrapsMinesShadowLightning","Trarthan Scarab of Infamy","Trarthan Scarab of Renown","Winged Cartography Scarab","Zorath's Eye of Authority","Abyss Scarab of Crystals","Ambush Scarab of Potency","AurasMinionsTemplarSmite","AurasMinionsTemplarStaff","ChaosMinionWitchChaosHit","ChaosMinionWitchDotNoble","Delirium Scarab of Mania","Essence Scarab of Ascent","Fragment of Constriction","Fragment of Purification","Fragment of the Minotaur","Gilded Divination Scarab","Gilded Expedition Scarab","Horned Scarab of Nemeses","MeleeAOEMarauderFireSlam","MeleeAOEMarauderPhysSlam","MeleeStrikesMaraduerPhys","MeleeStrikesMarauderFire","NonEleBowRangerPhysNoble","Polished Bestiary Scarab","Polished Sulphite Scarab","Ritual Scarab of Corpses","Rusted Divination Scarab","Rusted Expedition Scarab","Scarab of Radiant Storms","Sulphite Scarab of Fumes","Sulphite Scarab of Greed","Timeless Maraketh Emblem","Titanic Scarab of Legend","Winged Divination Scarab","Winged Expedition Scarab","Blight Scarab of Bounty","Crit1HShadowPoisonNoble","EleBowRangerClonesNoble","ElementalWitchColdNoble","ElementalWitchLightning","Forgotten Reliquary Key","Fragment of Enslavement","Fragment of Eradication","Fragment of the Chimera","Fragment of the Phoenix","Gilded Harbinger Scarab","Gilded Reliquary Scarab","Gilded Ultimatum Scarab","Incandescent Invitation","MeleeAOEMarauderNonSlam","Offering to the Goddess","Oubliette Reliquary Key","Polished Torment Scarab","Rusted Harbinger Scarab","Rusted Reliquary Scarab","Rusted Ultimatum Scarab","Scarab of the Sinistral","Timeless Eternal Emblem","Timeless Templar Emblem","Traumatic Reliquary Key","Uul-Netol's Breachstone","Winged Harbinger Scarab","Winged Reliquary Scarab","Winged Ultimatum Scarab","Decaying Reliquary Key","Gilded Bestiary Scarab","Gilded Sulphite Scarab","PhysConvertTemplarCold","PhysConvertTemplarFire","PhysicalDuelistShields","Polished Ambush Scarab","Polished Blight Scarab","Polished Breach Scarab","Polished Legion Scarab","Polished Shaper Scarab","Reverent Reliquary Key","Ritual Scarab of Wisps","Rusted Bestiary Scarab","Rusted Sulphite Scarab","Timeworn Reliquary Key","TrapsMinesShadowAttack","Tribute to the Goddess","Visceral Reliquary Key","Voidborn Reliquary Key","Winged Bestiary Scarab","Winged Sulphite Scarab","Ancient Reliquary Key","Archive Reliquary Key","Chayula's Breachstone","Crit1HShadowPhysSpell","EleBowRangerFireNoble","EleBowRangerLightning","Fragment of Emptiness","Fragment of Knowledge","Fragment of the Hydra","Gilded Torment Scarab","MiscScionPhysDotNoble","Polished Abyss Scarab","Polished Elder Scarab","Rusted Torment Scarab","Sacrifice at Midnight","Scarab of Adversaries","Scarab of the Dextral","Synthesising Fragment","Timeless Karui Emblem","Winged Torment Scarab","Chronicle of Atzoatl","Cosmic Reliquary Key","Gilded Ambush Scarab","Gilded Blight Scarab","Gilded Breach Scarab","Gilded Legion Scarab","Gilded Shaper Scarab","Lonely Reliquary Key","MiscScionWandAttacks","NonEleBowRangerChaos","PhysicalDuelistBleed","PhysicalDuelistSteel","Rusted Ambush Scarab","Rusted Blight Scarab","Rusted Breach Scarab","Rusted Legion Scarab","Rusted Shaper Scarab","Screaming Invitation","Timeless Vaal Emblem","TrapsMinesShadowCold","Winged Ambush Scarab","Winged Blight Scarab","Winged Breach Scarab","Winged Legion Scarab","Winged Shaper Scarab","Blood-filled Vessel","ChaosMinionWitchDot","Gift to the Goddess","Gilded Abyss Scarab","Gilded Elder Scarab","Inscribed Ultimatum","NonEleBowRangerPhys","Rusted Abyss Scarab","Rusted Elder Scarab","Scarab of Stability","Shaper Guardian Map","Shiny Reliquary Key","Syndicate Medallion","Winged Abyss Scarab","Winged Elder Scarab","Writhing Invitation","Awakening Fragment","Crit1HShadowPoison","Devouring Fragment","DivingDuelistNoble","Echo of Loneliness","EleBowRangerClones","ElementalWitchCold","ElementalWitchFire","Fragment of Terror","Polaric Invitation","Scarab of Divinity","Traumatic Fragment","Vaal Reliquary Key","Xoph's Breachstone","Al-Hezmin's Crest","Decaying Fragment","Domination Scarab","Echo of Reverence","Esh's Breachstone","Expedition Scarab","Expedition Thread","Fragment of Shape","Mercenary Warrant","Reverent Fragment","Sacrifice at Dawn","Sacrifice at Dusk","Sacrifice at Noon","Tul's Breachstone","Veritania's Crest","Blazing Fragment","EleBowRangerFire","Harbinger Scarab","Incursion Scarab","Incursion Thread","Kalguuran Scarab","MiscScionPhysDot","Mortal Ignorance","Reality Fragment","The Maven's Writ","Ultimatum Scarab","Ultimatum Thread","Bestiary Scarab","Bestiary Thread","Betrayal Scarab","Betrayal Thread","Cosmic Fragment","Delirium Scarab","Hivebrain Gland","Lonely Fragment","Mirrored Tablet","Scarab of Wisps","Sulphite Scarab","The Black Barya","Trarthan Scarab","Vaal Temple Map","AbyssalTemplar","Anarchy Scarab","Echo of Trauma","Essence Scarab","Harvest Scarab","Sacred Blossom","Titanic Scarab","Torment Scarab","Ambush Scarab","Baran's Crest","Beyond Scarab","Blight Scarab","Blight Thread","Breach Thread","Cursed Poppet","Divine Vessel","DivingDuelist","Legion Scarab","Legion Thread","Nightmare Map","Ritual Thread","Saqawine Lure","Volkuur's Key","Abyss Scarab","Abyss Thread","Craicic Lure","Drox's Crest","Fenumal Lure","Mortal Grief","Farric Lure","Mortal Hope","Mortal Rage","Yriel's Key","Eber's Key","Inya's Key","Simulacrum","Valdo Map","10021","10211","10687","11215","11490","11533","11724","12635","12937","14879","15108","15595","16355","16982","17533","17684","18545","18547","19420","19776","19828","19999","20216","20343","21257","22278","22593","23253","24414","24497","25202","25302","25370","25747","26156","26468","26732","27716","27782","27821","28018","28402","29382","30639","31349","31509","32613","33025","33220","34425","34447","34760","34832","34997","35076","35162","35484","36207","36357","36556","36866","36946","38080","38855","39459","40753","41363","41751","41763","42115","42556","42558","42968","43016","43308","43432","43561","43927","44170","44259","44313","44762","45792","46524","46612","47088","47614","47634","47897","48831","49159","49687","49777","51403","51878","52736","53075","53116","53637","53902","53973","54239","54446","54575","54757","57536","57690","57831","57839","58250","58981","59084","59460","60607","60634","60732","62685","63065","64256","64414","64812","1215","1371","2144","2279","2336","2545","3182","3421","3756","3775","3883","4003","4592","4651","4755","5132","5647","6074","6755","7088","7465","8544","8823","737","Map"],"weapon":["Crushing Force Magnifier","Impact Force Propagator","Capricious Spiritblade","Blunt Force Condenser","Anarchic Spiritblade","Alternating Sceptre","Engraved Greatsword","Oscillating Sceptre","Reciprocation Staff","Stabilising Sceptre","Disapprobation Axe","Fickle Spiritblade","Flickerflame Blade","Hollowpoint Dagger","Pressurised Dagger","Dragonbone Rapier","Driftwood Sceptre","Etched Greatsword","Transformer Staff","Accumulator Wand","Congregator Wand","Darkwood Sceptre","Engraved Hatchet","Ghostflame Blade","Great White Claw","Maltreatment Axe","Platinum Sceptre","Pneumatic Dagger","Potentiality Rod","Prehistoric Claw","Primordial Staff","Serpentine Staff","Two-Handed Sword","Whalebone Rapier","Abyssal Sceptre","Banishing Blade","Ceremonial Mace","Colossus Mallet","Courtesan Sword","Crystal Sceptre","Eventuality Rod","Exquisite Blade","Flashfire Blade","Grinning Fetish","Headman's Sword","Judgement Staff","Maelström Staff","Primeval Rapier","Primitive Staff","Sharktooth Claw","Slaughter Knife","Tyrant's Sekhem","Vaal Greatsword","Variscite Blade","Wyrmbone Rapier","Ancestral Club","Antique Rapier","Assembler Wand","Blasting Blade","Bronze Sceptre","Burnished Foil","Carnal Sceptre","Ceremonial Axe","Charan's Sword","Chest Splitter","Convening Wand","Convoking Wand","Corroded Blade","Crescent Staff","Decimation Bow","Decorative Axe","Driftwood Club","Driftwood Maul","Driftwood Wand","Etched Hatchet","Ezomyte Dagger","Gemstone Sword","Gnarled Branch","Graceful Sword","Highborn Staff","Highland Blade","Horned Sceptre","Imperial Skean","Imperial Staff","Infernal Blade","Infernal Sword","Jasper Chopper","Midnight Blade","Military Staff","Nightmare Mace","Petrified Club","Quartz Sceptre","Rebuking Blade","Ritual Sceptre","Rusted Hatchet","Sambar Sceptre","Shadow Sceptre","Skinning Knife","Sparkling Claw","Spectral Sword","Throat Stabber","Twilight Blade","Ancient Sword","Basket Rapier","Bastard Sword","Battered Foil","Battery Staff","Battle Hammer","Behemoth Mace","Blasting Wand","Blood Sceptre","Butcher Knife","Butcher Sword","Carving Knife","Composite Bow","Corsair Sword","Dragoon Sword","Eclipse Staff","Elegant Sword","Engraved Wand","Eternal Sword","Ezomyte Blade","Ezomyte Staff","Flaying Knife","Footman Sword","Gutting Knife","Harbinger Bow","Hellion's Paw","Honed Cleaver","Imperial Claw","Imperial Maul","Jewelled Foil","Karui Chopper","Karui Sceptre","Legion Hammer","Ochre Sceptre","Platinum Kris","Prime Cleaver","Prophecy Wand","Psychotic Axe","Royal Sceptre","Runic Hatchet","Serrated Foil","Spiraled Foil","Spiraled Wand","Steelwood Bow","Sundering Axe","Tempered Foil","Thresher Claw","Timeworn Claw","Woodful Staff","Wrist Chopper","Apex Cleaver","Assassin Bow","Battle Sword","Boarding Axe","Calling Wand","Capacity Rod","Coiled Staff","Compound Bow","Copper Sword","Coronal Maul","Crystal Wand","Curved Blade","Demon Dagger","Demon's Horn","Elegant Foil","Energy Blade","Fiend Dagger","Flanged Mace","Golden Blade","Great Mallet","Harpy Rapier","Headsman Axe","Heathen Wand","Highborn Bow","Imperial Bow","Infernal Axe","Iron Sceptre","Jade Chopper","Jade Hatchet","Kinetic Wand","Lead Sceptre","Legion Sword","Malign Fangs","Maraketh Bow","Morning Star","Opal Sceptre","Ornate Sword","Phantom Mace","Profane Wand","Prong Dagger","Quarterstaff","Reaver Sword","Rock Breaker","Rusted Spike","Rusted Sword","Shadow Fangs","Sledgehammer","Solarine Bow","Somatic Wand","Spectral Axe","Stag Sceptre","Stone Hammer","Thorn Rapier","Tornado Wand","Totemic Maul","Vaal Hatchet","Vaal Sceptre","Void Sceptre","Woodsplitter","Wraith Sword","Abyssal Axe","Apex Rapier","Barbed Club","Bladed Mace","Broad Sword","Butcher Axe","Carved Wand","Citadel Bow","Coiled Wand","Copper Kris","Decurve Bow","Double Claw","Dragon Mace","Elder Sword","Ezomyte Axe","Faun's Horn","Fishing Rod","Fleshripper","Foundry Bow","Fright Claw","Fright Maul","Gemini Claw","Glass Shank","Goat's Horn","Golden Kris","Imbued Wand","Jagged Foil","Jagged Maul","Lithe Blade","Meatgrinder","Nailed Fist","Ornate Mace","Plated Maul","Quartz Wand","Recurve Bow","Royal Skean","Royal Staff","Spiked Club","Terror Claw","Terror Maul","Thicket Bow","Tiger Sword","Tiger's Paw","Tribal Club","Tribal Maul","Vaal Rapier","Arming Axe","Auric Mace","Boot Blade","Boot Knife","Brass Maul","Crack Mace","Dagger Axe","Despot Axe","Double Axe","Dread Maul","Dream Mace","Dusk Blade","Eagle Claw","Eye Gouger","Fancy Foil","Flare Mace","Foul Staff","Gilded Axe","Gut Ripper","Hedron Bow","Hook Sword","Imp Dagger","Iron Staff","Jasper Axe","Karui Maul","Lion Sword","Long Staff","Moon Staff","Noble Claw","Pagan Wand","Piledriver","Ranger Bow","Reaver Axe","Reflex Bow","Shadow Axe","Smallsword","Sniper Bow","Solar Maul","Spiny Maul","Tenderizer","Tiger Hook","Timber Axe","Vaal Blade","Vile Staff","Void Fangs","War Hammer","Wraith Axe","Boom Mace","Broad Axe","Cat's Paw","Crude Bow","Death Bow","Grove Bow","Ivory Bow","Karui Axe","Longsword","Noble Axe","Omen Wand","Opal Wand","Royal Axe","Royal Bow","Sage Wand","Short Bow","Siege Axe","Spine Bow","Steelhead","Stone Axe","Talon Axe","Twin Claw","Vaal Claw","War Sword","Wyrm Mace","Ambusher","Baselard","Bone Bow","Grappler","Long Bow","Pecoraro","Poignard","Stiletto","Tomahawk","Vaal Axe","Void Axe","Blinder","Cleaver","Cutlass","Gladius","Pernach","Poleaxe","Trisula","War Axe","Gouger","Labrys","Mallet","Sekhem","Estoc","Gavel","Lathi","Sabre","Skean","Awl","Sai"],"tincture":["Poisonberry Tincture","Borealwood Tincture","Sporebloom Tincture","Blood Sap Tincture","Fulgurite Tincture","Oakbranch Tincture","Prismatic Tincture","Rosethorn Tincture","Ironwood Tincture","Ashbark Tincture"],"viscera":["Nightmarish Core of the Unbreakable","Incarnation of Neglect's Cube","Nightmarish Book of Depravity","Nightmarish Wings of Catarina","Incarnation of Dread's Head","Incarnation of Fear's Head","Nightmarish Head of Uhtred","Nightmarish Wings of Lycia","Sun-bleached Breastplate","Searing Exarch's Descry","Skeletal Warrior's Leg","Bandit Warrior's Head","Bonestalker's Ribcage","Eater of Worlds' Head","Scarecrow's Pitchfork","Skeletal Archer's Arm","Artificial Appendage","Conjoined Hound Head","Desert Queen's Crown","Sea Witch's Tentacle","Bandit Rogue's Head","Bandit Witch's Head","Coven Queen's Crown","Flesh-fused Lantern","Resplendent Sceptre","Spider Queen's Head","Swordmaster's Blade","Venarius' Scripture","Aristocrat's Torso","Chaos Golem's Core","Coagulated Essence","Constrictor's Head","Corrupted Carapace","Devourer's Antenna","Mariner's Tricorne","Necromancer's Mask","Pit Fighter's Helm","Skeletal Beast Leg","Thaumaturge's Head","Champion's Banner","Crustacean's Claw","Distended Stomach","Elemental Essence","Eradicator's Head","Flaming Goat Hoof","Galvanic Tentacle","Gladiator's Heart","Inquisitor's Claw","Inquisitor's Head","Severed Rhoa Head","Voltaic Apparatus","Adherent's Crown","Al-Hezmin's Head","Arachnid Egg Sac","Blackguard's Leg","Construct's Head","Cutthroat's Head","Gargantuan Claws","King Crab's Claw","Scorpion Stinger","Siren's Tentacle","Veritania's Head","Voidbearer's Leg","Ancestor's Club","Blackened Lungs","Carved Haunches","Dessicated Head","Enslaver's Head","Flaming Furnace","Justicar's Helm","Lithic Haunches","Minotaur's Head","Overseer's Whip","Purifier's Head","Severed Stinger","Smouldering Leg","Smuggler's Hand","Arachnid Fangs","Chimera's Head","Crescent Blade","Flaming Ribbon","General's Head","Goatman's Horn","Heretical Tome","Hollowed Skull","Infested Torso","Maven's Orrery","Osseous Scythe","Phoenix's Head","Prosthetic Leg","Ravenous Skull","Skeleton Wheel","Soldier's Head","Templar Banner","Terrifying Maw","Totemic Visage","Vaal Appendage","Blazing Skull","Calcified Leg","Captain's Leg","Chitinous Leg","Despot's Fist","Diseased Wing","Flayed Visage","Gemling Torso","Golemic Stone","Hag's Stomach","Osseous Talon","Poacher's Leg","Scholar's Arm","Scholar's Leg","Shaper's Head","Skeletal Tail","Spectral Hood","Templar Skull","Vendigo Claws","Voltaic Skull","Vulture's Gut","Arachnid Leg","Armoured Leg","Baran's Head","Bloodied Arm","Chimeral Eye","Defaced Bust","Desert Sword","Elder's Head","Engorged Eye","Ghostly Claw","Hydra's Head","Infected Leg","Lion's Claws","Noble's Head","Ornate Torso","Primate Foot","Scorched Arm","Solar Shield","Spined Claws","Ursine Flesh","Warden's Arm","Witch's Head","Wraith Claws","Bat's Wings","Broken Bust","Brute's Arm","Charred Leg","Drox's Head","Gelid Fangs","Golden Ankh","Molten Core","Scout's Bow","Sirus' Head","Cobra Tail","Flayed Arm","Hag's Head","Pocked Arm","Pocked Leg","Statue Leg","Bear Head","Boar Head","Lunar Bow","Stag Head"]};

const POE1_TALISMAN_BASES = [
  "Plagued Arachnid Talisman", "Hybrid Arachnid Talisman", "Lone Antler Talisman", "Undying Flesh Talisman",
  "Primal Skull Talisman", "Avian Twins Talisman", "Monkey Twins Talisman", "Carrion Queen Talisman",
  "Savage Crab Talisman", "Spider Crab Talisman", "Flame Hellion Talisman", "Frost Hellion Talisman",
  "Magma Hound Talisman", "Shield Crab Talisman", "Blood Viper Talisman", "Sand Spitter Talisman",
  "Black Widow Talisman", "Wolf Alpha Talisman", "Black Maw Talisman", "Chrysalis Talisman",
  "Writhing Talisman", "Bonespire Talisman", "Ashscale Talisman", "Deep One Talisman",
  "Breakrib Talisman", "Deadhand Talisman", "Rot Head Talisman", "Hexclaw Talisman",
  "Wereclaw Talisman", "Splitnewt Talisman", "Clutching Talisman", "Fangjaw Talisman",
  "Horned Talisman", "Spinefuse Talisman", "Three Rat Talisman", "Longtooth Talisman",
  "Rotfeather Talisman", "Monkey Paw Talisman", "Three Hands Talisman", "Greatwolf Talisman",
  "Gargantuan Talisman", "Saqawine Talisman", "Craicic Talisman", "Fenumal Talisman",
  "Farric Talisman", "Taurus Talisman", "Chieftain Talisman", "Devourer Talisman",
  "Cobra Talisman", "Great Maw Talisman", "Croaker Talisman", "Goatman Talisman",
  "Chimeral Talisman", "Retch Talisman", "Lynx Talisman", "Ape Talisman", "Octopus Talisman",
  "Pitbull Talisman", "Rhex Talisman", "Rhoa Talisman", "Scrabbler Talisman", "Scorpion Talisman",
  "Squid Talisman", "Goliath Talisman", "Watcher Talisman", "Tiger Talisman", "Ursa Talisman",
  "Vulture Talisman", "Mandible Talisman",
].sort((a, b) => b.length - a.length);

function poe1TalismanBase(text) {
  const title = " " + String(text || "").toLowerCase().replace(/\s+/g, " ").trim() + " ";
  if (title === "  ") return "";
  return POE1_TALISMAN_BASES.find((base) => title.includes(" " + base.toLowerCase() + " ")) || "";
}

function tradeBaseType(drop) {
  const rarity = String(drop?.rarity || "").toLowerCase();
  const name = isUnidentifiedLine(drop?.name) ? "" : stripItemQualityPrefix(drop?.name);
  let base = isUnidentifiedLine(drop?.baseType) ? "" : stripItemQualityPrefix(drop?.baseType);
  const className = drop?.className || "";
  let type = "";
  if (activeGame() === "poe1") {
    if (rarity === "unique" && !unidentifiedUniqueNeedsPick(drop)) base = base.replace(/^synthesi[sz]ed\s+/i, "");
    if (/blueprints?/i.test(className)) {
      return poe1BlueprintBase(base) || poe1BlueprintBase(name) ||
        [base, name].find(title => /^Blueprint:/i.test(title)) || base || name;
    }
    if (rarity === "unique" && /maps?/i.test(className) && !namesMatch(name, base)) return "";
    const eye = poe1AbyssJewelBase(base + "\n" + name);
    if (eye) type = eye;
    const talisman = poe1TalismanBase(base) || poe1TalismanBase(name);
    if (!type && talisman) type = talisman;
    if (!type && drop?.unidentified) type = base || name;
  }
  if (!type && (/currency|gem|divination/i.test(rarity) || /currency|gem|divination/i.test(className))) type = name || base;
  else if (!type && rarity === "magic") {
    if (base && base.toLowerCase() !== String(drop?.name || "").toLowerCase()) type = base;
    else if (activeGame() === "poe1" && drop?.unidentified) type = base || name;
    else type = magicItemBase(name, className);
  } else if (!type && (rarity === "unique" || rarity === "rare")) {
    if (base && base.toLowerCase() !== String(drop?.name || "").toLowerCase()) type = base;
  } else if (!type) type = base || name;
  if (activeGame() === "poe1" && poe1VisceraItem(drop)) type = String(type || "").replace(/^(?:greater|lesser)\s+/i, "");
  return type;
}

// Matcher fold follows Exiled Exchange 2 (MIT): unwrap tags, # placeholders, map to trade ids.
function foldTradeMatcher(text, game = activeGame()) {
  const raw = stripAdvancedRanges(parseAffixStrings(String(text || "")));
  const imbued = game === "poe1" && /^Supported by Level\s/i.test(raw);
  return raw
    .replace(/[\r\n]+/g, " ")
    .toLowerCase()
    .replace(/\((?:augmented|unmet|implicit|enchant|rune)\)/gi, " ")
    .replace(/\((?!local\b)[^)]*\)/g, " ")
    .replace(game === "poe1" ? /\breduced\b(?!\s+effect of curses on you)/g : /\breduced\b/g, "increased")
    .replace(/\bfewer\b/g, "additional")
    .replace(/\bless\b/g, (word) => imbued ? word : "more")
    .replace(/\brequires\b/g, "require")
    .replace(/\bin area\b/g, "in map")
    .replace(/\bleft equipped ring\b/g, "equipped left ring")
    .replace(/\bright equipped ring\b/g, "equipped right ring")
    .replace(/\bslots\b/g, "slot")
    .replace(/[+-]?\d+(?:\.\d+)?/g, "#")
    .replace(/#to /g, "# to ")
    .replace(/#%/g, "#%")
    .replace(/%(\S)/g, "% $1")
    .replace(/\s+/g, " ")
    .replace(game === "poe2" ? /[+-]#/g : /\+#/g, "#")
    .replace(/^\+/, "")
    .trim();
}

function distinctiveTradePhrase(fold) {
  const ring = String(fold || "").match(/bonuses gained from (?:equipped )?(left|right) (?:equipped )?ring/);
  if (ring) return "bonuses gained from equipped " + ring[1] + " ring";
  if (/additional enemies to be surrounded/.test(fold || "")) return "additional enemies to be surrounded";
  if (/magic utility flasks you use apply/.test(fold || "")) return "magic utility flasks you use apply";
  if (/^wind skills which can be boosted by elemental ground surfaces have (?:an average )?#% chance/.test(fold || "")) return "wind skills which can be boosted by elemental ground surfaces have #% chance";
  if (/^wind skills which can be boosted by elemental ground surfaces count as being boosted by/.test(fold || "")) return "wind skills which can be boosted by elemental ground surfaces count as being boosted by";
  if (/utility flasks cannot be used/.test(fold || "")) return "magic utility flasks cannot be used";
  return "";
}

function pickTradeStat(list, kind, statOnly) {
  if (!list?.length) return null;
  const only = statOnly === true || statOnly === "implicit" ? "implicit" : statOnly === "explicit" ? "explicit" : "";
  if (only) return list.find((row) => row.type === only || String(row.id).startsWith(only + ".")) || null;
  // Fractured rolls → fractured.stat_* (same as EE2 ModifierType.Fractured trade ids).
  const order =
    kind === "crafted"
      ? ["crafted", "explicit", "implicit", "enchant", "rune"]
      : kind === "fractured"
      ? ["fractured", "explicit", "implicit", "enchant", "rune"]
      : kind === "rune"
        ? ["rune", "enchant", "implicit", "explicit"]
        : kind === "implicit" || kind === "corrupt" || kind === "skill"
          ? ["implicit", "enchant", "rune", "explicit"]
          : kind === "enchant"
            ? ["enchant", "implicit", "rune", "explicit"]
            : ["explicit", "implicit", "enchant", "rune"];
  for (const want of order) {
    const hit = list.find((row) => row.type === want || String(row.id).startsWith(want + "."));
    if (hit) return hit;
  }
  return list[0];
}

function foldKeyVariants(key) {
  const k = String(key || "");
  return [...new Set([k, k.replace(/#%/g, "# %"), k.replace(/# %/g, "#%"), k.replace(/ to /g, "to "), k.replace(/to /g, " to ")])].filter(Boolean);
}

function propLineTail(raw, label) {
  const base = String(label || "").replace(/:$/, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!base) return "";
  const m = String(raw || "").match(new RegExp("^" + base + "\\s*:\\s*(.+)$", "im"));
  return m ? m[1] : "";
}

function parseDamageRange(text) {
  const clean = String(text || "").replace(/\([^)]*\)/g, " ");
  const pairs = [...clean.matchAll(/(\d+(?:\.\d+)?)\s*(?:[-–—]|to)\s*(\d+(?:\.\d+)?)/gi)];
  if (pairs.length) {
    let lo = 0;
    let hi = 0;
    for (const pair of pairs) {
      const a = Number(pair[1]);
      const b = Number(pair[2]);
      lo += Math.min(a, b);
      hi += Math.max(a, b);
    }
    return { lo, hi, avg: (lo + hi) / 2 };
  }
  const n = clean.replace(/,/g, "").match(/(\d+(?:\.\d+)?)/);
  if (!n) return null;
  const v = Number(n[1]);
  return { lo: v, hi: v, avg: v };
}

function parseAvgDamage(text) {
  const range = parseDamageRange(text);
  return range ? range.avg : NaN;
}

function scaleDamageByQuality(value, fromQ, toQ) {
  const n = Number(value);
  if (!Number.isFinite(n)) return NaN;
  const from = Number.isFinite(Number(fromQ)) ? Number(fromQ) : 0;
  const to = Number.isFinite(Number(toQ)) ? Number(toQ) : from;
  if (from === to) return n;
  // EE2 / PoB tooltip DPS: float more-multiplier on the shown local damage.
  return (n / (1 + from / 100)) * (1 + to / 100);
}

function parsePropNumber(raw, label) {
  const tail = stripAdvancedRanges(propLineTail(raw, label));
  const n = parseFloat(String(tail).replace(/,/g, ""));
  return Number.isFinite(n) ? n : NaN;
}

function parseItemQuality(raw) {
  const t = stripClipboardMarkup(String(raw || ""));
  const line = t.match(/^Quality\s*:\s*(.+)$/im);
  if (line) {
    const n = parseInt(String(line[1]).replace(/^\s*\+/, ""), 10);
    if (Number.isFinite(n)) return n;
  }
  const n = parsePropNumber(t, "Quality:");
  return Number.isFinite(n) ? Math.round(n) : NaN;
}

function parseTooltipDps(text) {
  const m = String(text || "").match(/\(([\d.]+)\s*DPS\)/i);
  if (!m) return NaN;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 ? n : NaN;
}

function parseLocalProps(raw) {
  const t = parseAffixStrings(stripClipboardMarkup(String(raw || "")));
  function num(label) {
    return parsePropNumber(t, label);
  }
  function dmg(label) {
    const v = parseAvgDamage(propLineTail(t, label));
    return Number.isFinite(v) && v > 0 ? v : NaN;
  }
  function dmgRange(label) {
    const range = parseDamageRange(propLineTail(t, label));
    if (!range || !(range.avg > 0)) return null;
    return range;
  }
  const quality = parseItemQuality(t);
  const ilvl = num("Item Level:");
  const ar = num("Armour:");
  const ev = num("Evasion Rating:");
  const es = num("Energy Shield:");
  const wardHit = num("Runic Ward:");
  const ward = Number.isFinite(wardHit) ? wardHit : num("Ward:");
  const blockHit = num("Block chance:");
  const block = Number.isFinite(blockHit) ? blockHit : num("Block Chance:") || num("Chance to Block:");
  const physLine = propLineTail(t, "Physical Damage:");
  const physRange = dmgRange("Physical Damage:");
  const phys = physRange ? physRange.avg : NaN;
  const physDps = parseTooltipDps(physLine);
  const eleCombined = dmg("Elemental Damage:");
  let eleDps = parseTooltipDps(propLineTail(t, "Elemental Damage:"));
  if (!Number.isFinite(eleDps) || eleDps <= 0) eleDps = num("Elemental DPS:");
  const totalDps = num("Total DPS:");
  const fire = dmg("Fire Damage:");
  const cold = dmg("Cold Damage:");
  const lightning = dmg("Lightning Damage:");
  const eleParts = [fire, cold, lightning].filter(Number.isFinite);
  const eleSum = eleParts.length ? eleParts.reduce((a, b) => a + b, 0) : NaN;
  let ele = NaN;
  if (Number.isFinite(eleCombined) && Number.isFinite(eleSum)) ele = Math.max(eleCombined, eleSum);
  else if (Number.isFinite(eleCombined)) ele = eleCombined;
  else if (Number.isFinite(eleSum)) ele = eleSum;
  const chaos = dmg("Chaos Damage:");
  const critHit = num("Critical Hit Chance:");
  const crit = Number.isFinite(critHit) ? critHit : num("Critical Strike Chance:");
  const apsLine = propLineTail(t, "Attacks per Second:");
  let aps = parseFloat(String(apsLine).replace(/,/g, ""));
  if (!Number.isFinite(aps)) aps = num("Attacks per Second:");
  const apsTail = stripAdvancedRanges(apsLine);
  const apsRange = String(apsTail).match(/(\d+(?:\.\d+)?)\s*[-–—]\s*(\d+(?:\.\d+)?)/);
  if (apsRange && Number(apsRange[2]) > Number(apsRange[1]) && Math.abs(aps - Number(apsRange[1])) < 1e-9) {
    aps = (Number(apsRange[1]) + Number(apsRange[2])) / 2;
  }
  if (Number.isFinite(aps) && aps > 0) aps = Math.round(aps * 100) / 100;
  const spirit = num("Spirit:");
  const reload = num("Reload Time:");
  return {
    armour: Number.isFinite(ar),
    evasion: Number.isFinite(ev),
    energyShield: Number.isFinite(es),
    block: Number.isFinite(block),
    physicalDamage: Number.isFinite(phys),
    crit: Number.isFinite(crit),
    aps: Number.isFinite(aps),
    accuracy: /^Accuracy Rating:/im.test(t),
    quality: Number.isFinite(quality) ? quality : undefined,
    ilvl: Number.isFinite(ilvl) && ilvl > 0 ? ilvl : undefined,
    monsterLevel: Number.isFinite(num("Monster Level:")) && num("Monster Level:") > 0 ? num("Monster Level:") : undefined,
    mapTier: (function () {
      const named = num("Map Tier:");
      if (Number.isFinite(named) && named > 0) return named;
      const hit = t.match(/\bMap \(Tier (\d+)\)/i);
      const tier = hit ? Number(hit[1]) : 0;
      return tier > 0 ? tier : undefined;
    })(),
    ar: Number.isFinite(ar) ? ar : undefined,
    ev: Number.isFinite(ev) ? ev : undefined,
    es: Number.isFinite(es) ? es : undefined,
    ward: Number.isFinite(ward) ? ward : undefined,
    blockChance: Number.isFinite(block) ? block : undefined,
    phys: Number.isFinite(phys) ? phys : undefined,
    physLo: physRange && Number.isFinite(physRange.lo) ? physRange.lo : undefined,
    physHi: physRange && Number.isFinite(physRange.hi) ? physRange.hi : undefined,
    physDps: Number.isFinite(physDps) ? physDps : undefined,
    ele: Number.isFinite(ele) ? ele : undefined,
    eleDps: Number.isFinite(eleDps) && eleDps > 0 ? eleDps : undefined,
    totalDps: Number.isFinite(totalDps) && totalDps > 0 ? totalDps : undefined,
    fire: Number.isFinite(fire) ? fire : undefined,
    cold: Number.isFinite(cold) ? cold : undefined,
    lightning: Number.isFinite(lightning) ? lightning : undefined,
    chaos: Number.isFinite(chaos) ? chaos : undefined,
    apsVal: Number.isFinite(aps) ? aps : undefined,
    critVal: Number.isFinite(crit) ? crit : undefined,
    spirit: Number.isFinite(spirit) ? spirit : undefined,
    reload: Number.isFinite(reload) ? reload : undefined,
  };
}

function weaponLocalMod(fold, extra) {
  const f = String(fold || "");
  if (/\b(global|spells?|to attacks|to spells|with attacks|with spells)\b/.test(f)) return false;
  const cat = tradeCategory(extra?.className || "");
  if (!/^weapon\./.test(cat) && !isWeaponItem(extra)) return false;
  return /adds # to # (?:physical|fire|cold|lightning|chaos) damage|increased physical damage|increased attack speed|to accuracy rating|attack damage leeched|critical strike chance|critical strike multiplier/.test(f);
}

function localModApplies(fold, extra) {
  const f = String(fold || "");
  if (!f || /recharge|from equipped|recovery|break|global|spell/.test(f)) return false;
  if (weaponLocalMod(f, extra)) return true;
  const props = extra?.props;
  if (props && (props.armour || props.evasion || props.energyShield || props.block || props.physicalDamage || props.crit || props.aps || props.accuracy)) {
    if (/armour and energy shield|armour, evasion and energy shield|armour and evasion|evasion and energy shield/.test(f)) {
      return !!(props.armour || props.evasion || props.energyShield);
    }
    if (/energy shield/.test(f)) return !!props.energyShield;
    if (/\barmour\b/.test(f)) return !!props.armour;
    if (/evasion/.test(f)) return !!props.evasion;
    if (/block chance/.test(f)) return !!props.block;
    if (/attack speed/.test(f)) return !!props.aps;
    if (/accuracy/.test(f)) return !!props.accuracy;
    if (/culling strike/.test(f)) return !!(props.physicalDamage || props.aps);
    if (/physical damage/.test(f)) return !!props.physicalDamage;
    if (/critical/.test(f)) return !!props.crit;
    if (/adds # to # (?:fire|cold|lightning|chaos) damage|attack damage leeched/.test(f)) return weaponLocalMod(f, extra);
    return false;
  }
  const cat = tradeCategory(extra?.className);
  if (/energy shield/.test(f)) return /^(armour\.(chest|helmet|gloves|boots|shield|focus|buckler))$/.test(cat);
  if (/\barmour\b/.test(f) || /evasion/.test(f)) return /^(armour\.(chest|helmet|gloves|boots|shield|buckler))$/.test(cat);
  if (/block chance/.test(f)) return /^(armour\.(shield|buckler))$/.test(cat);
  if (/attack speed|culling strike|physical damage|critical/.test(f)) return /^weapon\./.test(cat);
  if (/accuracy/.test(f)) return /^weapon\.|^armour\.quiver$/.test(cat);
  return false;
}

function localTradeFold(key) {
  const base = String(key || "")
    .replace(/\s*\(local\)\s*$/i, "")
    .trim();
  return base ? base + " (local)" : "";
}

// Trade lists some PoE 2 wordings under more than one ID. The item type settles
// these. Attack weapons roll their own critical hit chance.
const POE2_STAT_SLOTS = {
  2375316951: /^weapon\./, 587431675: /^(?!weapon\.)|^weapon\.(?:wand|staff|sceptre)$/,
  2886964002: /^weapon\.staff$/, 586295982: /^weapon\.wand$/, 3217704906: /^armour\.focus$/,
};
const POE2_TEXT_SLOTS = {
  weapons: /^weapon\./, armour: /^armour\./, jewellery: /^accessory\./, jewel: /^jewel$/, flask: /^flask$/, charm: /^flask\.charm$/,
};
const POE2_SLOT_LABEL = /\s*\((weapons|armour|jewellery|jewel|flask|charm|gold piles)\)$/i;

// When the item type cannot settle it, keep every match so trade accepts any.
function settlePoe2Stat(list, hit, className) {
  const wording = (row) => String(row.text || "").replace(POE2_SLOT_LABEL, "").replace(/\s+/g, " ").trim().toLowerCase();
  const same = hit ? list.filter((row, i) => row.type === hit.type && wording(row) === wording(hit) &&
    list.findIndex((other) => other.id === row.id) === i) : [];
  if (same.length < 2) return hit;
  const slot = tradeCategory(className);
  const fits = !slot ? same : same.filter((row) => {
    const label = String(row.text || "").match(POE2_SLOT_LABEL)?.[1].toLowerCase();
    const rule = POE2_TEXT_SLOTS[label] || POE2_STAT_SLOTS[String(row.id).split(".stat_")[1]];
    return !rule || rule.test(slot);
  });
  const rows = fits.length ? fits : same;
  const first = rows.includes(hit) ? hit : rows[0];
  const also = rows.filter((row) => row !== first).map((row) => row.id).slice(0, 5);
  return also.length ? { ...first, also } : first;
}

// The game rewords a mod to suit its roll: "an additional Curse", "2 metres",
// "Lose 1% of maximum Life", "Minions Revive 30% slower". Trade keeps one
// wording, so compare both in the same plain form.
function loosePoe2Key(fold) {
  return String(fold || "")
    .replace(/\b(?:in|within) (?:your |affected |this )?(?:maps?|areas?)\b/g, " ")
    .replace(/\b(?:your maps|areas with powerful map bosses|area)\b/g, "map")
    .replace(/\bhave\b/g, "has").replace(/\bare\b/g, "is")
    .replace(/\ban? additional\b/g, "# additional")
    .replace(/\bslower\b/g, "faster").replace(/\b(?:lose|recover)\b/g, "gain")
    .replace(/^# (life|mana|energy shield) gained\b/, "gain # $1")
    .replace(/\bcauses? bleeding\b/g, "inflict bleeding")
    .replace(/\bin the last\b/g, "in the past").replace(/\b(?:always|surpassing)\b/g, " ")
    .replace(/\bunlucky\b/g, "lucky").replace(/\brare or unique enemy\b/g, "rare or unique")
    .replace(/\bevery second\b/g, "every # second").replace(/# additional aftershock\b/g, "an aftershock")
    .replace(/^attacks with this weapon penetrate\b/, "hits with this weapon penetrate")
    // Extra detail the item prints but trade leaves out.
    .replace(/, lowering total [a-z ]+ by #%$/, "").replace(/\. ?#% to this value when used$/, "")
    .replace(/\b([a-z]+)ies\b/g, "$1y").replace(/\b([a-z]+(?:ch|sh|ss|x))es\b/g, "$1")
    .replace(/\b([a-z]{2,}[a-rt-z])s\b/g, (word, stem) => word === "has" ? word : stem)
    .replace(/\s+/g, " ").trim();
}

const loosePoe2Books = new WeakMap();
function loosePoe2Book(index) {
  let book = loosePoe2Books.get(index);
  if (book) return book;
  book = { same: new Map(), sure: new Map() };
  const add = (map, key, row) => { const list = map.get(key); if (list) list.push(row); else map.set(key, [row]); };
  for (const [fold, list] of index) {
    if (/\(local\)$/.test(fold)) continue;
    const key = loosePoe2Key(fold);
    // At 100% the game drops the chance and just says what happens.
    const sure = key.replace(/^#% (?:surpassing )?chance for (.+?) to /, "$1 ")
      .replace(/(?:\bhas )?#% (?:surpassing |global )?chance to /, "").replace(/^#% of /, "");
    for (const row of list) {
      add(book.same, key, row);
      if (sure !== key && sure.length >= 8 && !/^wind skill/.test(key)) add(book.sure, sure, row);
    }
  }
  loosePoe2Books.set(index, book);
  return book;
}

function loosePoe2Stat(index, text, kind, choose) {
  const key = loosePoe2Key(foldTradeMatcher(text));
  const book = loosePoe2Book(index);
  for (const sure of [false, true]) {
    const rows = (sure ? book.sure : book.same).get(key);
    const found = rows && choose(rows);
    const hit = found && { ...found };
    if (!hit) continue;
    // Never guess between two IDs that read the same. Accept either.
    const also = [...new Set(rows.filter((row) => row.type === hit.type && row.id !== hit.id).map((row) => row.id))].slice(0, 5);
    if (sure) { if (also.length) continue; return { ...hit, aliasAmount: 100 }; }
    if (also.length) hit.also = also;
    const lost = (value) => /\b(?:slower|lose)\b/i.test(value);
    const count = String(text).match(/(\d+(?:\.\d+)?) additional\b/i);
    const next = { ...hit, flipped: lost(text) !== lost(hit.text) };
    if (/# additional\b/i.test(hit.text) && !count && /\ban? additional\b/i.test(text) && hit.text.split("#").length === 2) next.aliasAmount = 1;
    else if (!hit.text.includes("#") && count) next.aliasAmount = Number(count[1]);
    return next;
  }
  return null;
}

function findTradeStat(index, text, kind, extra) {
  if (!index?.size) return null;
  const poe1 = activeGame() === "poe1";
  const preferLocal = extra?.preferLocal === true;
  const statOnly = extra?.statOnly || (extra?.implicitOnly === true ? "implicit" : "");
  // Multiple skill IDs can have the very same name. Never guess a skill
  // from a partial match or from the order of the catalogue.
  if (!poe1 && kind === "skill") {
    const rows = index.get(foldTradeMatcher(text)) || [];
    const skills = rows.filter(row => row.type === "skill");
    if (skills.length) return skills.every(row => row.id === skills[0].id) ? skills[0] : null;
    return pickTradeStat(rows, kind, statOnly);
  }
  // For example, more Spell Damage on a wand, staff and focus has
  // the same displayed line but three different trade IDs.
  if (!poe1 && !statOnly && poe2Items?.classes && ["explicit","crafted","fractured","desecrated"].includes(kind)) {
    const rows = index.get(foldTradeMatcher(text))?.filter(row => row.type === kind);
    if (rows?.length > 1 && rows.some(row => row.id !== rows[0].id)) {
      const categories = row => poe2Items.classes[row.id.split(".stat_")[1]];
      if (rows.some(row => Array.isArray(categories(row)))) {
        const category = tradeCategory(extra?.className);
        const hits = rows.filter(row => Array.isArray(categories(row)) && categories(row).some(name =>
          name === extra?.className || (category && tradeCategory(name) === category)));
        if (hits.length && hits.every(row => row.id === hits[0].id)) return hits[0];
      }
    }
  }
  const tagged = !poe1 && (kind === "desecrated" || kind === "crafted");
  const numbers = tradeNumberTokens(text).map(Number);
  const pick = (list) => {
    if (tagged) return settlePoe2Stat(list || [], list?.find(row => row.type === kind) || null, extra?.className);
    if (!list?.length) return null;
    if (!poe1) {
      // Some mods differ only by a fixed number, such as "every 4 seconds".
      const fits = list.length < 2 ? [] : list.map(row => ({ row, tokens: tradeNumberTokens(row.text) }))
        .filter(({ tokens }) => tokens.length !== numbers.length || tokens.every((token, i) => token === "#" || Number(token) === numbers[i]))
        .sort((a, b) => b.tokens.filter(token => token !== "#").length - a.tokens.filter(token => token !== "#").length);
      const rows = fits.length ? fits.map(({ row }) => row) : list;
      return settlePoe2Stat(rows, pickTradeStat(rows, kind, statOnly), extra?.className);
    }
    const scored = [];
    for (const row of list) {
      const tokens = tradeNumberTokens(row.text);
      const fixed = tokens.filter(token => token !== "#").length;
      if (fixed && tokens.length === numbers.length &&
          tokens.some((token, i) => token !== "#" && Number(token) !== numbers[i])) continue;
      scored.push({ row, fixed });
    }
    scored.sort((a, b) => b.fixed - a.fixed);
    return pickTradeStat(scored.map(({ row }) => row), kind, statOnly);
  };
  const keys = foldKeyVariants(foldTradeMatcher(text));
  if (preferLocal) {
    for (const key of keys) {
      const hit = pick(index.get(localTradeFold(key)));
      if (hit) return hit;
    }
  }
  for (const key of keys) {
    const hit = pick(index.get(key));
    if (hit) return hit;
  }
  if (!poe1) {
    const hit = loosePoe2Stat(index, text, kind, pick);
    if (hit) return hit;
  }
  if (tagged) return null;
  if (poe1 && keys[0] === "bathed in the blood of # sacrificed in the name of mazcotl") {
    // Trade still indexes the renamed Mazcotl variant under Ahuana.
    const legacy = index.get("bathed in the blood of # sacrificed in the name of ahuana")
      ?.find(row => row.id === "explicit.pseudo_timeless_jewel_ahuana");
    if (legacy) return legacy;
  }
  const needle = distinctiveTradePhrase(keys[0]);
  let best = null;
  let bestLen = 0;
  let bestLocal = false;
  for (const [fold, list] of index) {
    const local = /\(local\)\s*$/i.test(fold);
    // Never drop the condition from a PoE 2 mod, such as "while Shocked".
    if (!poe1 && keys.some((key) => key.startsWith(fold + " ") &&
      /^(?:if|while|when|during|per|with|against|for|on|from|until|after|of)\b/.test(key.slice(fold.length + 1)))) continue;
    if (keys.some((key) => fold === key || (key.length >= 12 && (fold.startsWith(key + " ") || key.startsWith(fold + " "))))) {
      const hit = pick(list);
      if (hit && (fold.length > bestLen || (fold.length === bestLen && preferLocal && local && !bestLocal))) {
        best = hit;
        bestLen = fold.length;
        bestLocal = local;
      }
    }
    if (needle && fold.includes(needle)) {
      const hit = pick(list);
      if (hit && (fold.length > bestLen || (fold.length === bestLen && preferLocal && local && !bestLocal))) {
        best = hit;
        bestLen = fold.length;
        bestLocal = local;
      }
    }
  }
  return best;
}

function invertedTradeRoll(text) {
  const t = String(text || "");
  if (activeGame() === "poe1" && /reduced effect of curses on you/i.test(t)) return false;
  return /\b(reduced|fewer|less)\b/i.test(t) && !/\blesser\b/i.test(t);
}

function firstClipboardRoll(text, inverted) {
  const raw = stripAdvancedRanges(parseAffixStrings(String(text || "")));
  const pct = raw.match(/([+-]?\d+(?:\.\d+)?)\s*%/);
  const any = pct || raw.match(/([+-]?\d+(?:\.\d+)?)/);
  if (!any) return null;
  let n = Number(any[1]);
  if (!Number.isFinite(n)) return null;
  if (inverted && n > 0) n = -n;
  return n;
}

const tradeStatIndexes = { poe1: null, poe2: null };
const tradeStatWait = {};
let poe1TradeCatalogTask;

function poe1TradeCatalog() {
  poe1TradeCatalogTask ??= webviewJson({ type: "poe1-trade-items" }, 25000, "trade catalog timed out").then(data => {
    const catalog = new Map();
    for (const group of data.result || []) {
      if (group.id === "card") {
        for (const row of group.entries || []) {
          if (row.type) catalog.set("card:" + priceKey(row.type), row);
        }
        continue;
      }
      if (group.id !== "gem" && group.id !== "map" && group.id !== "chart") continue;
      for (const row of group.entries || []) {
        const title = group.id === "map" ? row.name : row.text;
        if (title && row.type && row.disc) catalog.set(group.id + ":" + title.toLowerCase(), row);
      }
    }
    return catalog;
  }).catch(() => {
    poe1TradeCatalogTask = null;
    return null;
  });
  return poe1TradeCatalogTask;
}

async function poe1TradeIdentity(drop) {
  const gem = poe1Gem(drop);
  const map = /^unique$/i.test(drop.rarity || "") && /^maps?$/i.test(drop.className || "");
  if (/^charts?$/i.test(drop.className || "")) {
    const title = String(drop.baseType || drop.name || "").trim().toLowerCase();
    const row = (await poe1TradeCatalog())?.get("chart:" + title);
    return row ? { type: row.type, discriminator: row.disc, name: "" } : null;
  }
  if (!map && (!gem || !/\bof\b/i.test(drop.name || ""))) return null;
  const name = String(map ? poe1TradeName(drop) : drop.name || "").trim().toLowerCase();
  if (map && drop.unidentified && namesMatch(drop.name, drop.baseType)) return null;
  if (map && !/^valdo map$/i.test(drop.baseType || "")) {
    const known = POE1_MAP_TRADE_NAMES.find(title => title.toLowerCase() === name);
    if (known) return { type: "Map", discriminator: "map", name: known };
  }
  const catalog = await poe1TradeCatalog();
  const vaal = gem && drop.props?.vaalSkill ? catalog?.get(`gem:${drop.props.vaalSkill.toLowerCase()} (${name})`) : null;
  const row = vaal || catalog?.get((map ? "map:" : "gem:") + name);
  return row ? { type: row.type, discriminator: row.disc, name: map ? row.name : "" } : null;
}

function isPoe1ClusterExplicit(text) {
  const line = String(text || "").trim();
  if (/^Added Small Passive Skills also grant:/i.test(line)) return true;
  return /^\d+ Added Passive Skills? (?:is|are)\b/i.test(line) && !/\bjewel sockets?\b/i.test(line);
}

function isClusterGrantEnchant(roll) {
  return roll?.kind === "enchant" && /^Added Small Passive Skills Grant:/i.test(roll.text || "");
}

function clusterPassiveCount(text) {
  const hit = String(text || "").trim().match(/^Adds (\d+) Passive Skills?$/i);
  return hit ? Number(hit[1]) : null;
}

function clusterPassiveRange(roll, drop) {
  if (activeGame() !== "poe1" || roll?.kind !== "enchant" || /^unique$/i.test(drop?.rarity || "")) return null;
  const count = clusterPassiveCount(roll.text);
  if (count == null) return null;
  const range = { large: [8, 12], medium: [4, 6], small: [2, 3] }[clusterJewelSize(drop)];
  return range && count >= range[0] && count <= range[1] ? range : null;
}

function clusterGrantTradeKey(text) {
  return text.split(/\r?\n/).map(line => foldTradeMatcher(line)).sort().join("\n");
}

function buildTradeStatIndex(data, game = activeGame()) {
  const map = new Map();
  for (const group of data?.result || []) {
    const kind = group?.id || "";
    if (kind === "pseudo" || (kind === "skill" && game !== "poe2")) continue;
    for (const entry of group.entries || []) {
      const id = entry?.id || "";
      const text = entry?.text || "";
      const key = game === "poe1" && isClusterGrantEnchant({ kind, text })
        ? clusterGrantTradeKey(text) : foldTradeMatcher(text, game);
      if (!id || !key) continue;
      const list = map.get(key) || [];
      list.push({ id, type: entry.type || kind, text });
      map.set(key, list);
    }
  }
  if (game === "poe2" && poe2Items) {
    // Accept exported wording only while the current catalogue still has
    // the same ID and text. Never override a direct match of that type.
    for (const alias of poe2Items.aliases) {
      if (!Array.isArray(alias)) continue;
      const [text, id, original, amount] = alias;
      if (typeof text !== "string" || typeof original !== "string") continue;
      const row = map.get(foldTradeMatcher(original, game))?.find(e => e.id === id && e.text === original);
      if (!row) continue;
      const key = foldTradeMatcher(text, game);
      const list = map.get(key) || [];
      if (!key || list.some(e => e.type === row.type)) continue;
      list.push({ ...row, aliasAmount: amount === 1 ? 1 : null });
      map.set(key, list);
    }
  }
  return map;
}

async function ensureTradeStats() {
  const game = activeGame() === "poe1" ? "poe1" : "poe2";
  if (tradeStatIndexes[game]) return tradeStatIndexes[game];
  if (!tradeStatWait[game]) {
    tradeStatWait[game] = (async () => {
      try {
        const data = await webviewJson({ type: "trade-stats", game }, 25000, "trade stats timed out");
        if (game === "poe2") await ensurePoe2Items();
        const index = buildTradeStatIndex(data, game);
        if (index.size) tradeStatIndexes[game] = index;
        return index;
      } catch {
        return new Map();
      }
    })().finally(() => { delete tradeStatWait[game]; });
  }
  return tradeStatWait[game];
}

// Reading a PoE 2 item needs the catalogue. Load it once at startup, and give
// the first price check a moment to have it.
let poe2StatsWarm = false;
function warmPoe2Stats() {
  if (poe2StatsWarm || standaloneBeta || activeGame() !== "poe2" || !window.chrome?.webview) return;
  poe2StatsWarm = true;
  void ensureTradeStats();
}
let poe2StatsWaitAfter = 0;
function poe2StatsReady() {
  if (activeGame() !== "poe2" || tradeStatIndexes.poe2 || !window.chrome?.webview) return null;
  // If trade is down, do not hold up every price check.
  if (Date.now() < poe2StatsWaitAfter) return null;
  poe2StatsWaitAfter = Date.now() + 60000;
  return Promise.race([ensureTradeStats(), new Promise((resolve) => setTimeout(resolve, 1500))]);
}

function isTradeableRoll(text, kind, extra) {
  const t = stripAdvancedRanges(parseAffixStrings(String(text || ""))).trim();
  if (/^\d+\s+uses? remaining$/i.test(t)) return false;
  if (/^adds .+\s+to a map$/i.test(t)) return false;
  if (/^empowers the map boss/i.test(t)) return false;
  return isUsefulRoll(text, kind, extra);
}

function mergeTabletUseFilter(drop, index, filters) {
  if (!drop?.pickUses) return filters || [];
  const uses = Number(drop?.usesRemaining);
  if (!(uses > 0) || !index) return filters || [];
  const line =
    inspectRolls(drop).find((roll) => /^adds .+\s+to a map$/i.test(roll.text)) ||
    (drop.rolls || []).find((roll) => /^adds .+\s+to a map$/i.test(roll.text));
  if (!line) return filters || [];
  const hit = findTradeStat(index, line.text, "implicit");
  if (!hit?.id) return filters || [];
  const next = (filters || []).filter((row) => row.id !== hit.id);
  next.unshift({ id: hit.id, min: uses });
  return next;
}

function parseRollHit(hit) {
  const value = Number(hit?.[1]);
  let lo = Number(hit?.[2]);
  let hi = Number(hit?.[3]);
  if (!Number.isFinite(value) || !Number.isFinite(lo) || !Number.isFinite(hi)) return null;
  if (lo > hi) {
    const swap = lo;
    lo = hi;
    hi = swap;
  }
  return { value, lo, hi };
}

function parseRollSpan(raw) {
  let t = parseAffixStrings(String(raw || ""));
  // A fixed PoE 2 number changed by corruption is copied as "+50(60)".
  if (activeGame() === "poe2") t = t.replace(/(\d)\(\s*(-?\d+(?:\.\d+)?)\s*\)/g, "$1($2-$2)");
  const hits = [...t.matchAll(/(-?\d+(?:\.\d+)?)\s*\(\s*(-?\d+(?:\.\d+)?)\s*[-–—]\s*(-?\d+(?:\.\d+)?)\s*\)/g)];
  const first = parseRollHit(hits[0]);
  if (!first) return null;
  let spanLo = first.lo;
  let spanHi = first.hi;
  const extras = [];
  for (let i = 1; i < hits.length; i++) {
    const extra = parseRollHit(hits[i]);
    if (extra) extras.push(extra);
  }
  const bracket = t.match(/\[\s*(-?\d+(?:\.\d+)?)\s*[-–—]\s*(-?\d+(?:\.\d+)?)\s*\]/);
  if (bracket) {
    let a = Number(bracket[1]);
    let b = Number(bracket[2]);
    if (Number.isFinite(a) && Number.isFinite(b)) {
      if (a > b) {
        const swap = a;
        a = b;
        b = swap;
      }
      spanLo = Math.min(spanLo, a);
      spanHi = Math.max(spanHi, b);
    }
  }
  return { value: first.value, lo: first.lo, hi: first.hi, spanLo, spanHi, extras };
}

function foldAffixRange(text) {
  return String(text || "")
    .replace(/[\r\n]+/g, " ")
    .toLowerCase()
    .replace(/\((?:augmented|unmet|implicit|enchant|rune)\)/gi, " ")
    .replace(/\(\s*-?\d+(?:\.\d+)?\s*[-–—]\s*-?\d+(?:\.\d+)?\s*\)/g, " # ")
    .replace(/[+-]?\d+(?:\.\d+)?/g, "#")
    .replace(/#to /g, "# to ")
    .replace(/#\s*%/g, "#%")
    .replace(/%(\S)/g, "% $1")
    .replace(/\s+/g, " ")
    .replace(/^\+/, "")
    .trim();
}

function defencePoolKey(drop) {
  const props = drop?.props || {};
  const ar = !!props.armour;
  const ev = !!props.evasion;
  const es = !!props.energyShield;
  if (ar && ev && es) return "str_dex_int";
  if (ar && es) return "str_int";
  if (ar && ev) return "str_dex";
  if (ev && es) return "dex_int";
  if (ar) return "str";
  if (ev) return "dex";
  if (es) return "int";
  return "";
}

function affixBaseTags(drop) {
  const map = typeof window !== "undefined" ? window.AFFIX_BASE_TAGS : null;
  if (!map) return null;
  const names = [drop?.baseType, drop?.name].map((s) => String(s || "").trim()).filter(Boolean);
  for (const name of names) {
    const hit = map[name] || map[name.toLowerCase()];
    if (Array.isArray(hit) && hit.length) return hit.slice();
  }
  const hay = String(drop?.name || drop?.baseType || "")
    .trim()
    .toLowerCase();
  if (!hay) return null;
  let best = "";
  for (const key of Object.keys(map)) {
    if (key !== key.toLowerCase()) continue;
    if (hay === key || hay.endsWith(" " + key)) {
      if (key.length > best.length) best = key;
    }
  }
  return best && Array.isArray(map[best]) ? map[best].slice() : null;
}

function itemPoolTags(drop) {
  const fromBase = affixBaseTags(drop);
  if (fromBase) return fromBase;
  const cls = String(drop?.className || "").toLowerCase();
  const tags = [];
  function add(tag) {
    if (tag && !tags.includes(tag)) tags.push(tag);
  }
  if (/body\s*armours?/.test(cls)) add("body_armour");
  if (/helmets?/.test(cls)) add("helmet");
  if (/gloves/.test(cls)) add("gloves");
  if (/boots/.test(cls)) add("boots");
  if (/bucklers?/.test(cls)) {
    add("buckler");
    add("shield");
  } else if (/^targes?$/.test(cls) && activeGame() === "poe2") {
    add("shield");
    add("str_dex_armour");
    add("str_dex_shield");
  } else if (/shields?/.test(cls)) add("shield");
  if (/\bfoci\b|\bfocus\b/.test(cls)) add("focus");
  if (/quivers?/.test(cls)) add("quiver");
  if (/amulets?/.test(cls)) add("amulet");
  if (/belts?/.test(cls)) add("belt");
  if (/rings?/.test(cls)) add("ring");
  if (/crossbows?/.test(cls)) add("crossbow");
  if (/quarterstaves|quarterstaff|warstaves|warstaff/.test(cls)) add("warstaff");
  else if (/staves|\bstaff\b/.test(cls)) add("staff");
  if (/\bbows?\b/.test(cls)) add("bow");
  if (/wands?/.test(cls)) add("wand");
  if (/spears?/.test(cls)) add("spear");
  if (/flails?/.test(cls)) add("flail");
  if (/maces?/.test(cls)) add("mace");
  if (/swords?/.test(cls)) add("sword");
  if (/axes?/.test(cls)) add("axe");
  if (/claws?/.test(cls)) add("claw");
  if (/daggers?/.test(cls)) add("dagger");
  if (/sceptres?/.test(cls)) add("sceptre");
  if (/talismans?/.test(cls)) add("talisman");
  if (/traps?/.test(cls)) add("trap");
  const weapon = ["bow", "wand", "staff", "warstaff", "mace", "axe", "sword", "spear", "flail", "claw", "dagger", "sceptre", "talisman", "crossbow", "trap"].some((tag) => tags.includes(tag));
  if (weapon) add("weapon");
  if (tags.includes("bow") || tags.includes("crossbow") || tags.includes("wand")) add("ranged");
  const two = /two\s*-?\s*hand/.test(cls) || tags.includes("bow") || tags.includes("crossbow") || tags.includes("staff") || tags.includes("warstaff");
  const one =
    /one\s*-?\s*hand/.test(cls) ||
    tags.includes("wand") ||
    tags.includes("claw") ||
    tags.includes("dagger") ||
    tags.includes("sceptre") ||
    tags.includes("spear") ||
    tags.includes("flail") ||
    tags.includes("talisman");
  if (two) {
    add("two_hand_weapon");
    add("twohand");
  }
  if (one || (weapon && !two)) {
    add("one_hand_weapon");
    add("onehand");
  }
  if (/life\s*flasks?/.test(cls)) add("life_flask");
  if (/mana\s*flasks?/.test(cls)) add("mana_flask");
  if (/charms?/.test(cls)) add("utility_flask");
  if (tags.includes("life_flask") || tags.includes("mana_flask") || tags.includes("utility_flask")) add("flask");
  if (/jewels?/.test(cls)) {
    add("jewel");
    const jewel = String(drop?.baseType || drop?.name || "").toLowerCase();
    if (/time-?lost/.test(jewel)) add("radius_jewel");
    if (/ruby/.test(jewel)) add(/time-?lost/.test(jewel) ? "str_radius_jewel" : "strjewel");
    if (/emerald/.test(jewel)) add(/time-?lost/.test(jewel) ? "dex_radius_jewel" : "dexjewel");
    if (/sapphire/.test(jewel)) add(/time-?lost/.test(jewel) ? "int_radius_jewel" : "intjewel");
    if (/\bdiamond\b/.test(jewel) && !/time-?lost/.test(jewel)) {
      add("strjewel");
      add("dexjewel");
      add("intjewel");
    }
  }
  if (tags.includes("body_armour") || tags.includes("helmet") || tags.includes("gloves") || tags.includes("boots") || tags.includes("shield") || tags.includes("focus")) add("armour");
  const props = drop?.props || {};
  const ar = !!props.armour;
  const ev = !!props.evasion;
  const es = !!props.energyShield;
  if (ar && ev && es) add("str_dex_int_armour");
  else if (ar && es) add("str_int_armour");
  else if (ar && ev) add("str_dex_armour");
  else if (ev && es) add("dex_int_armour");
  else if (ar) add("str_armour");
  else if (ev) add("dex_armour");
  else if (es) add("int_armour");
  if (tags.includes("shield")) {
    if (ar && ev) add("str_dex_shield");
    else if (ar && es) add("str_int_shield");
    else if (ar) add("str_shield");
  }
  add("default");
  return tags;
}

function spawnWeight(keys, vals, tags) {
  const have = new Set(tags || []);
  const k = keys || [];
  const w = vals || [];
  for (let i = 0; i < k.length; i++) {
    if (have.has(k[i])) return Number(w[i]) || 0;
  }
  return 0;
}

function foldListIndex(list, fold) {
  const want = foldKeyVariants(fold);
  for (let i = 0; i < (list || []).length; i++) {
    if (want.includes(list[i]) || foldKeyVariants(list[i]).some((v) => want.includes(v))) return i;
  }
  return -1;
}

function encodeSpanTiers(tiers) {
  return (tiers || [])
    .map((t) => Number(t.lo) + "," + Number(t.hi))
    .filter((s) => /^-?\d/.test(s))
    .join(";");
}

function parseSpanTiers(raw) {
  if (Array.isArray(raw)) {
    return raw
      .map((t) => {
        const lo = Number(t?.lo);
        const hi = Number(t?.hi);
        if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null;
        return { lo: Math.min(lo, hi), hi: Math.max(lo, hi) };
      })
      .filter(Boolean);
  }
  return String(raw || "")
    .split(";")
    .map((part) => {
      const bits = part.split(",");
      const lo = Number(bits[0]);
      const hi = Number(bits[1]);
      if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null;
      return { lo: Math.min(lo, hi), hi: Math.max(lo, hi) };
    })
    .filter(Boolean);
}

function tierPos(tiers, value) {
  const list = parseSpanTiers(tiers);
  if (!list.length || !Number.isFinite(value)) return null;
  for (let i = 0; i < list.length; i++) {
    const lo = list[i].lo;
    const hi = list[i].hi;
    if (value + 0.01 >= lo && value - 0.01 <= hi) return { i, u: hi > lo ? (value - lo) / (hi - lo) : 1 };
  }
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < list.length; i++) {
    const d = value > list[i].hi ? value - list[i].hi : list[i].lo - value;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return { i: best, u: value < list[best].lo ? 0 : 1 };
}

function mapByTier(fromTiers, value, toTiers) {
  const to = parseSpanTiers(toTiers);
  const pos = tierPos(fromTiers, value);
  if (!pos || !to[pos.i]) return NaN;
  const t = to[pos.i];
  return t.lo + pos.u * (t.hi - t.lo);
}

/** Decimal places a PoE 2 roll needs, so 9.8 on an (8-12) mod is not searched as 10. */
function poe2RollDecimals(roll) {
  const nums = [roll?.lo, roll?.hi, roll?.spanLo, roll?.spanHi, roll?.value, ...(roll?.extra || []).map((ex) => ex?.value)];
  for (const t of parseSpanTiers(roll?.spanTiers)) nums.push(t.lo, t.hi);
  return Math.max(0, ...nums.map((n) => Number.isFinite(n) ? [0, 1, 2].find((d) => Math.abs(n * 10 ** d - Math.round(n * 10 ** d)) < 0.001) ?? 2 : 0));
}

function rollStep(roll) {
  if (activeGame() === "poe2") return ["1", "0.1", "0.01"][poe2RollDecimals(roll)];
  return rollUsesDecimals(roll) ? "0.1" : "1";
}

function rollUsesDecimals(roll) {
  if (activeGame() === "poe2") return poe2RollDecimals(roll) > 0;
  const nums = [roll?.lo, roll?.hi, roll?.spanLo, roll?.spanHi];
  for (const t of parseSpanTiers(roll?.spanTiers)) nums.push(t.lo, t.hi);
  return nums.some((n) => Number.isFinite(n) && Math.abs(n - Math.round(n)) > 0.001);
}

function snapRollNum(n, roll) {
  if (!Number.isFinite(n)) return n;
  if (activeGame() === "poe2") return Number(n.toFixed(poe2RollDecimals(roll)));
  return rollUsesDecimals(roll) ? Math.round(n * 10) / 10 : Math.round(n);
}

function rollPairValues(row) {
  const out = [];
  const lo = Number(row?.lo);
  const hi = Number(row?.hi);
  const value = Number(row?.value);
  if (Number.isFinite(lo) && Number.isFinite(hi)) out.push({ lo, hi, value: Number.isFinite(value) ? value : (lo + hi) / 2 });
  else if (Number.isFinite(value)) out.push({ lo: value, hi: value, value });
  for (const ex of row?.extra || []) {
    const elo = Number(ex?.lo);
    const ehi = Number(ex?.hi);
    const ev = Number(ex?.value);
    if (Number.isFinite(elo) && Number.isFinite(ehi)) out.push({ lo: elo, hi: ehi, value: Number.isFinite(ev) ? ev : (elo + ehi) / 2 });
    else if (Number.isFinite(ev)) out.push({ lo: ev, hi: ev, value: ev });
  }
  return out;
}

function pairExactFit(tLo, tHi, cur) {
  if (!cur || !Number.isFinite(tLo) || !Number.isFinite(tHi)) return false;
  const lo = Math.min(tLo, tHi);
  const hi = Math.max(tLo, tHi);
  return Math.abs(Number(cur.lo) - lo) < 0.02 && Math.abs(Number(cur.hi) - hi) < 0.02;
}

function pairValueFit(tLo, tHi, cur) {
  if (!cur || !Number.isFinite(tLo) || !Number.isFinite(tHi)) return false;
  const lo = Math.min(tLo, tHi);
  const hi = Math.max(tLo, tHi);
  if (Number.isFinite(cur.lo) && Number.isFinite(cur.hi) && cur.hi - cur.lo > 0.02) {
    if (cur.lo + 0.01 >= lo && cur.hi - 0.01 <= hi) return true;
  }
  const v = Number.isFinite(cur.value) ? cur.value : cur.lo;
  return Number.isFinite(v) && v + 0.01 >= lo && v - 0.01 <= hi;
}

let indexedAffixLadders;
let affixLaddersByFold;

function affixLadderCandidates(ladders, fold) {
  if (indexedAffixLadders !== ladders) {
    affixLaddersByFold = new Map();
    for (const [index, group] of ladders.entries()) {
      const keys = new Set((group?.f || []).flatMap(foldKeyVariants));
      for (const key of keys) {
        if (!affixLaddersByFold.has(key)) affixLaddersByFold.set(key, []);
        affixLaddersByFold.get(key).push(index);
      }
    }
    indexedAffixLadders = ladders;
  }
  const candidates = new Set();
  for (const key of foldKeyVariants(fold)) {
    for (const index of affixLaddersByFold.get(key) || []) candidates.add(index);
  }
  // Equal scores use the last matching group, so retain the source order.
  return Array.from(candidates).sort((a, b) => a - b).map(index => ladders[index]);
}

function lookupAffixLadder(row, ctx, siblings) {
  const ladders = typeof window !== "undefined" ? window.AFFIX_LADDERS : null;
  if (!Array.isArray(ladders) || !ladders.length) return null;
  const fold = foldAffixRange(row?.text);
  if (!fold) return null;
  const sibs = (siblings && siblings.length ? siblings : [row]).map((line) => foldAffixRange(line?.text)).filter(Boolean);
  const hybrid = sibs.length > 1;
  const tags = itemPoolTags(ctx);
  const currents = rollPairValues(row);
  let best = null;
  let bestScore = -1;
  for (const group of affixLadderCandidates(ladders, fold)) {
    const folds = group?.f || [];
    if (hybrid) {
      if (folds.length !== sibs.length) continue;
      if (!sibs.every((line) => foldListIndex(folds, line) >= 0)) continue;
    } else if (folds.length !== 1 || foldListIndex(folds, fold) < 0) continue;
    const line = foldListIndex(folds, fold);
    if (line < 0) continue;
    const counts = group.n || [];
    let offset = 0;
    for (let i = 0; i < line; i++) offset += 2 * (Number(counts[i]) || 1);
    const pairs = Math.max(Number(counts[line]) || 1, currents.length || 1);
    const eligible = (group.r || []).filter((tier) => spawnWeight(tier.k, tier.w, tags) > 0);
    if (!eligible.length) continue;
    const parsed = [];
    for (const tier of eligible) {
      const a = tier.a || [];
      const slots = [];
      for (let p = 0; p < pairs; p++) {
        const tLo = a[offset + p * 2];
        const tHi = a[offset + p * 2 + 1];
        if (!Number.isFinite(tLo) || !Number.isFinite(tHi)) break;
        slots.push({ lo: Math.min(tLo, tHi), hi: Math.max(tLo, tHi) });
      }
      if (!slots.length) continue;
      parsed.push(slots);
    }
    if (!parsed.length) continue;
    const checkPairs = Math.min(pairs, Math.max(currents.length, 1), parsed.reduce((n, slots) => Math.max(n, slots.length), 0));
    function fitsAll(slots, fn) {
      for (let p = 0; p < checkPairs; p++) {
        const slot = slots[p];
        if (!slot) return false;
        if (!fn(slot.lo, slot.hi, currents[p] || currents[0])) return false;
      }
      return checkPairs > 0;
    }
    const exact = parsed.filter((slots) => fitsAll(slots, pairExactFit));
    const loose = exact.length ? exact : parsed.filter((slots) => fitsAll(slots, pairValueFit));
    if (!loose.length) continue;
    const pairCount = parsed.reduce((n, slots) => Math.max(n, slots.length), 0);
    const span = [];
    for (let p = 0; p < pairCount; p++) {
      let spanLo = Infinity;
      let spanHi = -Infinity;
      for (const slots of parsed) {
        const slot = slots[p];
        if (!slot) continue;
        spanLo = Math.min(spanLo, slot.lo);
        spanHi = Math.max(spanHi, slot.hi);
      }
      span.push({ lo: spanLo, hi: spanHi, tiers: [] });
    }
    const driveAt = span.reduce((bestI, s, i) => (s.hi - s.lo > span[bestI].hi - span[bestI].lo ? i : bestI), 0);
    const ranked = parsed
      .slice()
      .sort((a, b) => {
        const da = a[driveAt] || a[a.length - 1];
        const db = b[driveAt] || b[b.length - 1];
        return da.hi - db.hi || da.lo - db.lo;
      });
    for (let p = 0; p < span.length; p++) {
      span[p].tiers = ranked.map((slots) => slots[p]).filter(Boolean);
    }
    const first = span[0];
    const score = 4 + (folds.length === sibs.length ? 2 : 0) + (checkPairs > 1 ? 1 : 0) + (exact.length ? 1 : 0);
    if (score < bestScore) continue;
    bestScore = score;
    best = {
      spanLo: first.lo,
      spanHi: first.hi,
      extra: span.slice(1).map((s) => ({ lo: s.lo, hi: s.hi, tiers: s.tiers })),
      steps: first.tiers.length,
      tiers: first.tiers,
      extraTiers: span.slice(1).map((s) => s.tiers),
      contained: true,
    };
  }
  return best;
}

function siblingRolls(rows, row) {
  if (!row?.hybrid || !row.affix) return [row];
  return (rows || []).filter((line) => line.affix === row.affix);
}

function parseTemplateRange(text) {
  const t = parseAffixStrings(String(text || ""));
  const hit = t.match(/\(\s*([+-]?\d+(?:\.\d+)?)\s*[-–—]\s*([+-]?\d+(?:\.\d+)?)\s*\)/);
  if (!hit) return null;
  let lo = Number(hit[1]);
  let hi = Number(hit[2]);
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null;
  if (lo > hi) {
    const swap = lo;
    lo = hi;
    hi = swap;
  }
  return { lo, hi };
}

/** Fold unique template lines like +(-40-40)% so they match clipboard ±N% resists. */
function foldUniqueMod(text) {
  const t = parseAffixStrings(String(text || "")).replace(
    /\(\s*[+-]?\d+(?:\.\d+)?\s*[-–—]\s*[+-]?\d+(?:\.\d+)?\s*\)/g,
    "#"
  );
  return foldTradeMatcher(t);
}

function uniqueRollTemplatesFor(drop) {
  const name = foldKey(drop?.name || "");
  const listed = UNIQUE_ROLL_TEMPLATES[name] || UNIQUE_ROLL_TEMPLATES[priceKey(drop?.name || "")] || [];
  const lore = lookupLore(drop?.name);
  const extras = [...(lore?.explicits || []), ...(lore?.implicits || []), ...(lore?.variants || [])].filter((line) =>
    /\(\s*[+-]?\d+(?:\.\d+)?\s*[-–—]\s*[+-]?\d+(?:\.\d+)?\s*\)/.test(String(line || ""))
  );
  return [...listed, ...extras];
}

function applyUniqueTemplateRange(row, tmpl) {
  const range = parseTemplateRange(tmpl);
  if (!range || !(range.hi > range.lo)) return false;
  row.spanLo = range.lo;
  row.spanHi = range.hi;
  if (!(Number(row.hi) > Number(row.lo))) {
    row.lo = range.lo;
    row.hi = range.hi;
  }
  if (!Number.isFinite(row.value)) row.value = firstClipboardRoll(row.text, invertedTradeRoll(row.text));
  if (!Number.isFinite(row.wantMin)) row.wantMin = Number.isFinite(row.value) ? Number(row.value) : range.lo;
  return true;
}

/** Attach unique mod (min–max) when clipboard only has a rolled value (checkbox-only otherwise). */
function attachUniqueRollRange(row, ctx) {
  const unique = row?.unique || /unique/i.test(String(ctx?.rarity || ""));
  if (!unique || !row) return row;
  const spanLo = Number.isFinite(row.spanLo) ? Number(row.spanLo) : Number(row.lo);
  const spanHi = Number.isFinite(row.spanHi) ? Number(row.spanHi) : Number(row.hi);
  if (Number.isFinite(spanLo) && Number.isFinite(spanHi) && spanHi > spanLo) return row;
  const want = foldUniqueMod(row.text || "");
  if (!want) return row;
  const templates = uniqueRollTemplatesFor(ctx);
  for (const tmpl of templates) {
    if (foldUniqueMod(tmpl) !== want) continue;
    if (applyUniqueTemplateRange(row, tmpl)) return row;
  }
  // ±N% to Fire/Cold/Lightning Resistance vs +(-40-40)% templates (sign-folded mismatch).
  const res = want.match(/^#%\s+to\s+(fire|cold|lightning)\s+resistance$/i);
  if (res) {
    const needle = "#% to " + res[1].toLowerCase() + " resistance";
    for (const tmpl of templates) {
      if (foldUniqueMod(tmpl) !== needle) continue;
      if (applyUniqueTemplateRange(row, tmpl)) return row;
    }
  }
  return row;
}

function expandRollSpan(row, ctx, siblings) {
  const passiveRange = clusterPassiveRange(row, ctx);
  if (passiveRange) {
    [row.spanLo, row.spanHi] = passiveRange;
    row.value = clusterPassiveCount(row.text);
    return row;
  }
  attachUniqueRollRange(row, ctx);
  const lo = Number(row.lo);
  const hi = Number(row.hi);
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return row;
  function clipExtra() {
    if (!Array.isArray(row.extra)) return;
    row.extra = row.extra
      .map((ex) => {
        const elo = Number(ex?.lo);
        const ehi = Number(ex?.hi);
        if (!Number.isFinite(elo) || !Number.isFinite(ehi)) return null;
        const next = {
          value: Number.isFinite(ex.value) ? Number(ex.value) : elo,
          lo: elo,
          hi: ehi,
          spanLo: Number.isFinite(ex.spanLo) ? Number(ex.spanLo) : elo,
          spanHi: Number.isFinite(ex.spanHi) ? Number(ex.spanHi) : ehi,
        };
        const extraTiers = parseSpanTiers(ex.spanTiers);
        if (extraTiers.length) next.spanTiers = extraTiers;
        return next;
      })
      .filter(Boolean);
  }
  if (!rollHasAffixTiers(row)) {
    const spanLo = Number.isFinite(row.spanLo) ? Number(row.spanLo) : lo;
    const spanHi = Number.isFinite(row.spanHi) ? Number(row.spanHi) : hi;
    row.spanLo = Math.min(spanLo, lo);
    row.spanHi = Math.max(spanHi, hi);
    delete row.spanSteps;
    delete row.spanTiers;
    clipExtra();
    return flattenFlatDamageRoll(row, ctx);
  }
  const hit = activeGame() === "poe1" && row.poe1Scaled ? null : lookupAffixLadder(row, ctx, siblings);
  if (hit && Number.isFinite(hit.spanLo) && Number.isFinite(hit.spanHi)) {
    row.spanLo = Math.min(hit.spanLo, lo);
    row.spanHi = Math.max(hit.spanHi, hi);
    if (hit.steps > 1) row.spanSteps = hit.steps;
    else delete row.spanSteps;
    if (Array.isArray(hit.tiers) && hit.tiers.length) row.spanTiers = hit.tiers;
    else delete row.spanTiers;
    const prev = Array.isArray(row.extra) ? row.extra : [];
    if (Array.isArray(hit.extra) && hit.extra.length) {
      row.extra = hit.extra
        .map((span, i) => {
          const ex = prev[i] || {};
          const elo = Number(ex.lo);
          const ehi = Number(ex.hi);
          const ev = Number(ex.value);
          if (!Number.isFinite(span.lo) || !Number.isFinite(span.hi)) return null;
          const next = {
            value: Number.isFinite(ev) ? ev : Number.isFinite(elo) ? elo : span.lo,
            lo: Number.isFinite(elo) ? elo : span.lo,
            hi: Number.isFinite(ehi) ? ehi : span.hi,
            spanLo: span.lo,
            spanHi: span.hi,
          };
          if (Array.isArray(span.tiers) && span.tiers.length) next.spanTiers = span.tiers;
          return next;
        })
        .filter(Boolean);
    }
    return flattenFlatDamageRoll(row, ctx);
  }
  row.spanLo = lo;
  row.spanHi = hi;
  delete row.spanSteps;
  delete row.spanTiers;
  clipExtra();
  return flattenFlatDamageRoll(row, ctx);
}

function expandRollSpans(rows, ctx) {
  for (const row of rows || []) reachActualRoll(expandRollSpan(row, ctx, siblingRolls(rows, row)), ctx);
  return rows;
}

/** Corrupting a PoE 2 item can push a roll past its printed range. Stretch the slider to reach it. */
function reachActualRoll(row, ctx) {
  if (activeGame() !== "poe2" || !row || row.flatAvg) return row;
  // Added elemental damage on weapons picks whole tiers, so its ranges stay as they are.
  if (rollUsesTierSnap(row, ctx)) return row;
  // Remember a unique's lowered roll, so its search can leave out copies with a normal one.
  if (ctx?.corrupted === true && (row.unique || /unique/i.test(String(ctx.rarity || ""))) && row.value < row.lo &&
    (row.extra || []).every((ex) => ex.value === row.value && ex.lo === row.lo)) row.belowRange = true;
  for (const part of [row, ...(Array.isArray(row.extra) ? row.extra : [])]) {
    const value = part.value;
    if (!Number.isFinite(value) || !Number.isFinite(part.spanLo) || !Number.isFinite(part.spanHi)) continue;
    const tiers = parseSpanTiers(part.spanTiers);
    const nearest = tiers[tierPos(tiers, value)?.i];
    if (nearest) {
      nearest.lo = Math.min(nearest.lo, value);
      nearest.hi = Math.max(nearest.hi, value);
      part.spanTiers = tiers;
    }
    part.spanLo = Math.min(part.spanLo, value);
    part.spanHi = Math.max(part.spanHi, value);
  }
  return row;
}

function applyRollSpan(row, raw) {
  const span = parseRollSpan(raw);
  if (span) {
    if (!Number.isFinite(row.lo) || !Number.isFinite(row.hi) || row.lo === row.hi) {
      row.value = span.value;
      row.lo = span.lo;
      row.hi = span.hi;
      row.spanLo = span.spanLo;
      row.spanHi = span.spanHi;
    } else {
      if (!Number.isFinite(row.value)) row.value = span.value;
      if (!Number.isFinite(row.spanLo)) row.spanLo = span.spanLo;
      if (!Number.isFinite(row.spanHi)) row.spanHi = span.spanHi;
    }
    if (span.extras?.length) {
      row.extra = span.extras.map((ex) => ({ value: ex.value, lo: ex.lo, hi: ex.hi }));
    }
  }
  const nums = [...stripAdvancedRanges(parseAffixStrings(String(raw || row?.text || ""))).matchAll(/([+-]?\d+(?:\.\d+)?)/g)]
    .map((m) => Number(m[1]))
    .filter((n) => Number.isFinite(n));
  if (nums.length >= 2 && !row.extra) {
    row.extra = [{ value: nums[1], lo: nums[1], hi: nums[1] }];
  }
  if (!Number.isFinite(row.lo) && Number.isFinite(nums[0])) {
    row.value = nums[0];
    row.lo = nums[0];
    row.hi = nums.length > 1 ? nums[0] : nums[0];
  }
  if (!Number.isFinite(row.value)) row.value = firstClipboardRoll(row.text);
  if (!Number.isFinite(row.wantMin)) row.wantMin = Number.isFinite(row.value) ? row.value : row.lo;
  return row;
}

function tradeNumberTokens(text) {
  const cleaned = stripAdvancedRanges(parseAffixStrings(String(text || ""))).replace(/\([^)]*\)/g, "");
  return cleaned.match(/#|[+-]?\d+(?:\.\d+)?/g) || [];
}

function tradeStatVariable(raw, statText) {
  const stat = String(statText || "");
  if (!/#/.test(stat)) return null;
  if (activeGame() === "poe1") {
    const tokens = tradeNumberTokens(stat);
    const variableAt = tokens.indexOf("#");
    const numbers = tradeNumberTokens(raw);
    if (variableAt >= 0 && tokens.lastIndexOf("#") === variableAt && tokens.length > 1 && tokens.length === numbers.length &&
        tokens.every((token, i) => token === "#" || Number(token) === Number(numbers[i]))) {
      const value = Number(numbers[variableAt]);
      if (Number.isFinite(value)) return value;
    }
  }
  if (activeGame() === "poe2") {
    const tokens = tradeNumberTokens(stat);
    const numbers = tradeNumberTokens(raw).map(Number);
    if (tokens.some((token) => token !== "#") && tokens.length === numbers.length &&
        tokens.every((token, i) => token === "#" || Number(token) === numbers[i])) {
      // Trade compares the average when a mod rolls more than one number.
      const rolled = numbers.filter((_, i) => tokens[i] === "#");
      const average = rolled.reduce((sum, n) => sum + n, 0) / rolled.length;
      return rolled.every(Number.isInteger) ? Math.floor(average) : average;
    }
  }
  const literals = new Set([...stat.matchAll(/\d+(?:\.\d+)?/g)].map((m) => m[0]));
  if (!literals.size) return null;
  const nums = [...stripAdvancedRanges(parseAffixStrings(String(raw || ""))).matchAll(/([+-]?\d+(?:\.\d+)?)/g)].map((m) => m[1].replace(/^\+/, ""));
  const variable = nums.filter((n) => !literals.has(n));
  if (variable.length !== 1) return null;
  const n = Number(variable[0]);
  return Number.isFinite(n) ? n : null;
}

function timelessJewelSeedStat(hit) {
  const id = String(hit?.id || "");
  if (id.startsWith("explicit.pseudo_timeless_jewel_")) return true;
  const text = String(hit?.text || "");
  return /#/.test(text) && /passives in radius are conquered by/i.test(text);
}

function poe1ImbuedSupportText(text) {
  // The game can insert a zero-width space before the support name in copied text.
  const clean = text.replace(/\u200B/g, "").trim();
  return /^Supported by Level \d+ \S/i.test(clean) ? clean : "";
}

function knownPoe1ImbuedSupportId(text) {
  // PoE 1 trade catalog ID for Item Rarity, including when a cached catalog omits it.
  return /^Supported by Level 1 Item Rarity(?: Support)?(?: \(imbued\))?$/i.test(poe1ImbuedSupportText(text))
    ? "imbued.pseudo_built_in_support|1787283513" : "";
}

function isPoe1ItemRarityAffix(roll) {
  return canonicalRollKind(roll?.kind) === "explicit" &&
    /^[+-]?\d+(?:\.\d+)?% to item rarity$/i.test(stripAdvancedRanges(parseAffixStrings(rollLineText(roll))));
}

function mapRollsToTradeFilters(rolls, index, exact = false, extra = {}) {
  const grouped = new Map();
  const poe1 = activeGame() === "poe1";
  let rarityAffixCount = 0;
  let rarityAffixTotal = 0;
  const grants = poe1 ? (rolls || []).filter(isClusterGrantEnchant) : [];
  if (grants.length) {
    const text = grants.map(rollLineText).join("\n");
    const enchant = pickTradeStat(index?.get(clusterGrantTradeKey(text)), "enchant");
    if (String(enchant?.id || "").startsWith("enchant.")) {
      grouped.set(enchant.id, { id: enchant.id, text, n: 1 });
      for (const roll of grants) extra.matched?.add(roll);
    }
  }
  for (const roll of rolls || []) {
    if (poe1 && isClusterGrantEnchant(roll)) continue;
    if (roll?.totalResistance === true) {
      grouped.set("pseudo.pseudo_total_resistance", { id: "pseudo.pseudo_total_resistance", min: roll.wantMin, n: 1 });
      extra.matched?.add(roll);
      continue;
    }
    const raw = rollLineText(roll);
    if (isOriginatorMemoryLine(raw)) {
      grouped.set("implicit.stat_2696470877", { id: "implicit.stat_2696470877", text: raw, n: 1 });
      extra.matched?.add(roll);
      continue;
    }
    const kind = canonicalRollKind(roll && typeof roll === "object" ? roll.kind : "");
    const text = stripAdvancedRanges(parseAffixStrings(raw));
    const supportText = poe1 ? poe1ImbuedSupportText(text) : "";
    if (/^Supported by Level 1 /i.test(supportText) && isSkillGem(extra)) {
      const key = foldTradeMatcher(supportText.replace(/ Support(?: \(imbued\))?$/i, ""));
      const support = index?.get(key)?.find(row => row.id.startsWith("imbued.pseudo_built_in_support|"));
      const id = support?.id || knownPoe1ImbuedSupportId(text);
      if (id) {
        grouped.set(id, { id, text, n: 1 });
        extra.matched?.add(roll);
      }
      continue;
    }
    const viscera = poe1VisceraItem(extra);
    const mapRule = isPoe1MapRuleLine(text, extra.className);
    const context = poe1 || mapRule || viscera ? { ...roll, className: extra.className, viscera } : roll;
    if (!isTradeableRoll(text, kind, context)) continue;
    let tradeKind = kind;
    if (viscera) tradeKind = "implicit";
    else if (poe1 && roll?.crafted) tradeKind = "crafted";
    else if (roll?.fractured && extra.fractured !== false) tradeKind = "fractured";
    else if (!poe1 && roll?.desecrated) tradeKind = "desecrated";
    else if (!poe1 && roll?.crafted) tradeKind = "crafted";
    const preferLocal = localModApplies(foldTradeMatcher(text), extra);
    const jewelImplicit = activeGame() === "poe1" && kind === "corrupt" && /\bjewels?\b/i.test(extra.className || "");
    const eldritchImplicit = poe1 && kind === "implicit" && !!roll?.eldritch;
    let hit = findTradeStat(index, text, tradeKind, { preferLocal, className: extra.className, statOnly: viscera || jewelImplicit || eldritchImplicit ? "implicit" : "" });
    if (viscera && !String(hit?.id || "").startsWith("implicit.")) {
      hit = findTradeStat(index, text, "explicit", { preferLocal, statOnly: "explicit" });
    }
    if (!hit?.id || (viscera && !/^(?:implicit|explicit)\./.test(String(hit.id)))) continue;
    extra.matched?.add(roll);
    const inverted = invertedTradeRoll(raw) || hit.flipped === true;
    const row = grouped.get(hit.id) || { id: hit.id, text, n: 0, option: String(hit.id).includes("|") };
    if (hit.also) row.also = hit.also;
    row.n += 1;
    const passiveCount = poe1 && kind === "enchant" ? clusterPassiveCount(text) : null;
    if (passiveCount != null) {
      const range = clusterPassiveRange(roll, extra);
      const selected = range && Number.isFinite(roll?.wantMin)
        ? Math.max(range[0], Math.min(range[1], Math.round(roll.wantMin)))
        : passiveCount;
      row.min = selected;
      row.max = selected;
      grouped.set(hit.id, row);
      continue;
    }
    // A mod with no variable number is either on the item or not.
    if (!hit.text.includes("#") && hit.aliasAmount == null) {
      grouped.set(hit.id, row);
      continue;
    }
    let variable = hit.aliasAmount ?? tradeStatVariable(raw, hit.text);
    // Follow the slider when the mod's only rolled number has moved.
    if (!poe1 && variable != null && variable === Number(roll?.value) && Number.isFinite(roll?.wantMin)) variable = Number(roll.wantMin);
    let amount = variable != null
      ? (inverted && variable > 0 ? -variable : variable)
      : Number.isFinite(roll?.wantMin)
        ? overlayLiveValue(roll)
        : firstClipboardRoll(raw, inverted);
    if (!Number.isFinite(amount) && Number.isFinite(roll?.wantMin)) amount = Number(roll.wantMin);
    if (!Number.isFinite(amount)) amount = firstClipboardRoll(raw, inverted);
    if (inverted && Number.isFinite(amount) && amount > 0) amount = -amount;
    if (Number.isFinite(amount)) amount = !poe1 && variable != null ? Math.floor(amount * 100 + 0.001) / 100 : snapRollNum(amount, roll);
    if (!poe1 && roll?.belowRange && !hit.text.startsWith("-#")) {
      const want = Number.isFinite(roll.wantMin) ? Number(roll.wantMin) : Number(roll.value);
      if (want < roll.lo && Math.abs(amount) === Math.abs(want)) row.below = snapRollNum(roll.lo - Number(rollStep(roll)), roll);
    }
    if (!poe1 && hit.text.startsWith("-#")) amount = Math.abs(amount);
    if (Number.isFinite(amount)) {
      if (poe1 && hit.id.endsWith(".stat_3917489142") && isPoe1ItemRarityAffix(roll)) {
        rarityAffixCount += 1;
        rarityAffixTotal += amount;
      }
      if (poe1 ? timelessJewelSeedStat(hit) : /\.stat_3418580811\|\d+$/.test(hit.id)) {
        row.min = amount;
        row.max = amount;
      } else if (inverted) {
        if (!Number.isFinite(row.max) || amount > row.max) row.max = amount;
      } else if (!Number.isFinite(row.min) || amount < row.min) row.min = amount;
    }
    grouped.set(hit.id, row);
    if (!poe1 && grouped.size >= 12) break;
  }
  if (rarityAffixCount > 1) {
    grouped.delete("explicit.stat_3917489142");
    const min = Number.isFinite(extra.wantTotalRarity) ? extra.wantTotalRarity : rarityAffixTotal;
    grouped.set("pseudo.pseudo_increased_rarity", { id: "pseudo.pseudo_increased_rarity", min });
  }
  let rows = [...grouped.values()];
  if (!exact) {
    const rings = rows.filter((row) => /bonuses gained from .*ring/i.test(row.text || ""));
    if (rings.length) rows = rings;
  }
  return rows.map((row) => {
    const next = { id: row.id };
    if (row.also) next.also = row.also;
    if (activeGame() === "poe1" && /^Added Small Passive Skills Grant:/i.test(row.text || "")) return next;
    if (row.option && row.n > 1) next.min = row.n;
    else {
      if (Number.isFinite(row.min)) next.min = row.min;
      if (Number.isFinite(row.max)) next.max = row.max;
      // Lowered by corruption: stop just short of the normal range.
      if (Number.isFinite(row.below) && row.n === 1) {
        if (Number.isFinite(row.min)) next.max = row.below;
        else next.min = -row.below;
      }
    }
    return next;
  });
}

const iconPending = new Map();

function fetchDbIcon(name) {
  if (!name) return Promise.resolve("");
  const lore = lookupLore(name);
  const haveArt = lookupIcon(name);
  if (haveArt && lore?.complete) {
    return Promise.resolve(haveArt);
  }
  if (iconPending.has(name)) return iconPending.get(name);
  const work = (async () => {
    try {
      if (!window.chrome?.webview) return "";
      const data = await new Promise((resolve, reject) => {
        const id = uid();
        const timer = setTimeout(() => {
          ninjaWait.delete(id);
          reject(new Error("icon timed out"));
        }, 20000);
        ninjaWait.set(id, { resolve, reject, timer });
        chrome.webview.postMessage({ type: "icon", id, name: canonicalName(name) || name, game: activeGame() === "poe1" ? "poe1" : "poe2" });
      });
      if (data?.icon) rememberIcon(name, data.icon);
      if (data && (data.explicits || data.implicits || data.descr || data.flavour || data.icon || data.properties || data.variants)) rememberLore(name, data);
      return ninjaIcon(data?.icon) || lookupIcon(name) || "";
    } catch {
      return "";
    } finally {
      iconPending.delete(name);
    }
  })();
  iconPending.set(name, work);
  return work;
}

async function mapLimit(items, limit, fn) {
  const q = items.slice();
  const n = Math.min(Math.max(1, limit), q.length || 1);
  await Promise.all(
    Array.from({ length: q.length ? n : 0 }, async () => {
      while (q.length) await fn(q.shift());
    })
  );
}

async function prefetchMissingIcons() {
  const names = new Set();
  const farm = getBoss(farmBossId());
  (farm?.uniques || []).forEach((item) => names.add(item.name));
  const first = [...names].filter((name) => name && !lookupIcon(name));
  await mapLimit(first, 3, fetchDbIcon);
  if (first.length) render();
  SEARCH_ITEMS.forEach((item) => names.add(typeof item === "string" ? item : item?.name));
  allBosses().forEach((boss) => (boss.uniques || []).forEach((item) => names.add(item.name)));
  const rest = [...names].filter((name) => name && !lookupIcon(name) && !first.includes(name)).slice(0, 48);
  if (!rest.length) return;
  mapLimit(rest, 2, fetchDbIcon).then(() => {
    if (rest.some((name) => lookupIcon(name))) render();
  });
}

function fillSuggestIcons(matches, redraw) {
  const missing = (matches || []).filter((item) => item?.name && !lookupIcon(item.name)).slice(0, 8);
  if (!missing.length) return;
  Promise.all(missing.map((item) => fetchDbIcon(item.name))).then((urls) => {
    if (urls.some(Boolean)) redraw();
  });
}

function mountTesterBanner() {
  const banner = document.getElementById("tester-title-banner");
  if (!banner) return;
  const root = document.documentElement;
  const image = banner.content.querySelector("img");
  const updateBanner = () => {
    const loaded = image.naturalWidth > 0;
    root.classList.toggle("tester-banner-ready", loaded);
    root.classList.toggle("tester-banner-failed", !loaded);
  };
  image.addEventListener("load", updateBanner);
  image.addEventListener("error", updateBanner);
  banner.replaceWith(banner.content);
}

if (window.chrome?.webview) {
  if (document.documentElement.classList.contains("tester-unlocked")) mountTesterBanner();
  chrome.webview.addEventListener("message", (event) => {
    let msg = event.data;
    if (typeof msg === "string") {
      try {
        msg = JSON.parse(msg);
      } catch {
        return;
      }
    }
    if (standaloneBeta && msg?.type === "cards-window-sized") {
      receiveCardsWindowSize(msg);
      return;
    }
    if (msg?.type === "app-scaled") {
      if (activeGame() !== "poe1") return;
      const next = Math.max(0.7, Math.min(1.65, Math.round(Number(msg.scale) * 100) / 100));
      if (Number.isFinite(next) && next !== appScaleValue()) {
        state.appScale = next;
        try { save(); } catch { /* the size still shows */ }
        syncSizeSettings();
      }
      return;
    }
    if (msg?.type === "hotkey") {
      if (standaloneBeta) signalUiPainted();
      else handleAppHotkey(msg);
      return;
    }
    if (msg?.type === "companion-visibility") {
      companionVisible = !!msg.visible;
      document.dispatchEvent(new Event("sse-companion-visibility"));
      scheduleBossUnids();
      if (!standaloneBeta) renderStats(companionVisible && (ui.view === "dash" || ui.view === "log"));
      return;
    }
    if (msg?.type === "companion-hidden" && activeGame() === "poe1" && ui.hotkeyCapture) {
      ui.hotkeyCapture = "";
      syncHotkeys();
      if (ui.view === "settings") render();
      return;
    }
    if (msg?.type === "founding-tester-unlocked") {
      document.documentElement.classList.add("tester-unlocked");
      mountTesterBanner();
      return;
    }
    if (!standaloneBeta && msg?.type === "active-game" && (msg.game === "poe1" || msg.game === "poe2") && state.activeGame !== msg.game) {
      rememberEconPlace();
      syncCardClock(true);
      state.activeGame = msg.game;
      syncAppScale();
      syncCardClock();
      paintRateBar();
      restoreEconPlace();
      ui.view = lastCompanionView();
      syncHotkeys();
      ui.wealth = null;
      ui.econChart = null;
      try { save(); } catch { /* the switch still applies */ }
      publishWealthLive();
      render();
      if (msg.game === "poe1") {
        loadPoe1Leagues();
        askPoe1Session();
        schedulePoe1StashRetry();
      }
      return;
    }
    if (msg?.type === "overlay-click") {
      handleOverlayClick(msg);
      return;
    }
    if (msg?.type === "wealth-auto-status") {
      if (activeGame() === "poe2" && !msg.active && state.wealthAuto?.[leagueId()]?.enabled) {
        wealthDraft().message = "Automatic capture could not start. Mark the Currency tab again.";
        repaintWealth();
      }
      return;
    }
    if (msg?.type === "wealth-hotkey") {
      ui.wealthHotkey = msg.available;
      repaintWealth();
      return;
    }
    if (msg?.type === "wealth-capture") {
      acceptWealthCapture(msg);
      return;
    }
    if (msg?.type === "trade-preview-closed" || msg?.type === "trade-preview-error") {
      ui.tradePreviewOpen = false;
      const button = document.getElementById("trade-preview-toggle");
      if (button) button.outerHTML = tradePreviewButtonHtml();
      if (msg.type === "trade-preview-error") showToast("Could not open the trade preview. Try again.");
      return;
    }
    if (msg?.type === "overlay-fallback") {
      delete pushNativeOverlay.last;
      paintPriceOverlay(true);
      return;
    }
    if (msg?.type === "hotkey-status" && msg.error) {
      showToast(msg.error);
      return;
    }
    if (msg?.type === "rate-limit" || msg?.rate) applyTradeRate(msg.rate || msg);
    if (!msg?.id || !ninjaWait.has(msg.id)) return;
    const wait = ninjaWait.get(msg.id);
    if (msg.type === "poe2-trade-stage") {
      wait.onStage?.(msg.stage);
      return;
    }
    if (msg.type === "poe1-stash-wait") {
      wait.onStashWait?.(msg);
      return;
    }
    ninjaWait.delete(msg.id);
    clearTimeout(wait.timer);
    if (!msg.ok) {
      let errText = typeof msg.body === "string" ? msg.body : "poe.ninja failed";
      try {
        const parsed = typeof msg.body === "string" ? JSON.parse(msg.body) : msg.body;
        if (parsed?.error) errText = parsed.error;
        if (parsed?.verificationFailed === true) {
          wait.reject(Object.assign(new Error(errText), { verificationFailed: true }));
          return;
        }
      } catch {
        /* keep raw body */
      }
      wait.reject(new Error(errText));
      return;
    }
    try {
      wait.resolve(typeof msg.body === "string" ? JSON.parse(msg.body) : msg.body);
    } catch (err) {
      wait.reject(err);
    }
  });
}

function applyTradeRate(rate) {
  if (!rate || typeof rate !== "object") return;
  if (Number.isFinite(rate.readyAt) && rate.readyAt > 0) tradeRate.readyAt = rate.readyAt;
  else if (Number.isFinite(rate.waitMs) && rate.waitMs > 0) tradeRate.readyAt = Date.now() + rate.waitMs;
  else if (rate.waitMs === 0 && tradeRate.readyAt <= Date.now()) tradeRate.readyAt = Date.now();
  tradeRate.waitMs = Math.max(0, rate.waitMs || 0);
  tradeRate.hits = Number(rate.hits) || 0;
  tradeRate.max = Number(rate.max) > 0 ? Number(rate.max) : tradeRate.max || 1;
  tradeRate.window = Number(rate.window) > 0 ? Number(rate.window) : tradeRate.window || 5;
  tradeRate.limited = !!rate.limited;
  tradeRate.cardReadyAt = Number(rate.cardReadyAt) || 0;
  tradeRate.listingReadyAt = Number.isFinite(rate.listingReadyAt) ? rate.listingReadyAt : undefined;
  tradeRate.route = rate.route;
  tradeRate.unknown = !!rate.route && !rate.max;
  paintRateBar();
}

function formatRateWait(ms) {
  const sec = Math.max(1, Math.ceil(ms / 1000));
  if (sec < 60) return sec + "s";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s ? m + "m " + s + "s" : m + "m";
}

function rateStatus() {
  const left = Math.max(0, tradeRate.readyAt - Date.now());
  const max = tradeRate.max || 1;
  const hits = tradeRate.hits || 0;
  const window = tradeRate.window || 5;
  const counts = tradeRate.unknown ? "Ready" : hits + "/" + max + " · " + window + "s";
  const kind = {fetch:"listing fetches",exchange:"exchange requests",data:"catalog requests"}[tradeRate.route] || "searches";
  const tipBase = tradeRate.unknown ? "Waiting for trade quota information." :
    "PoE 2 trade: " + hits + " of " + max + " " + kind + " used in a " + window + "s window.";
  if (left > 0) {
    const wait = formatRateWait(left);
    const route = {fetch:"Fetch",search:"Search",exchange:"Exchange",data:"Catalog"}[tradeRate.route];
    const reason = tradeRate.limited ? "Server cooldown" : "Local wait for the next request slot";
    return {
      wait: true,
      limited: !!tradeRate.limited,
      label: tradeRate.limited ? "Rate limited" : "Rate limiting",
      chip: (route ? (tradeRate.limited ? "Server " : "") + route + " " : "wait ") + wait,
      line: (tradeRate.limited ? "Rate limited · " : "Rate limiting · ") + wait,
      title: route ? reason + " · " + route + " · " + wait + ". " + tipBase :
        tipBase + " Waiting " + wait + " for a free slot.",
    };
  }
  return {
    wait: false,
    limited: false,
    label: "Rate limiting",
    chip: counts,
    line: "Rate limiting · " + counts,
    title: tipBase + " Searches wait until a slot opens.",
  };
}

function paintRateBar() {
  const clock = document.getElementById("rate-clock");
  const clockText = document.getElementById("rate-clock-time");
  const clockLabel = document.getElementById("rate-clock-label");
  const desktop = !!window.chrome?.webview;
  const status = rateStatus();
  if (clock) {
    if (clock.hidden !== !desktop) clock.hidden = !desktop;
    clock.classList.toggle("is-wait", status.wait);
    clock.classList.toggle("is-limited", status.wait && status.limited);
    if (status.title && clock.title !== status.title) clock.title = status.title;
  }
  if (clockLabel && clockLabel.textContent !== status.label) clockLabel.textContent = status.label;
  if (clockText && clockText.textContent !== status.chip) clockText.textContent = status.chip;
  paintOverlayTradeRate(status);
  // Native messages announce each new wait. The PoE 2 clock needs no idle polling.
  if (activeGame() === "poe2" && !status.wait) {
    if (rateBarTimer) clearInterval(rateBarTimer);
    rateBarTimer = 0;
  } else if (!rateBarTimer) {
    rateBarTimer = setInterval(paintRateBar, fxQuality() === "low" ? 500 : 250);
  }
}

let overlayRateSent = "";

function overlayTradeRateHtml() {
  if (!window.chrome?.webview) return "";
  const status = rateStatus();
  const cls =
    "price-overlay-trade-rate" +
    (status.wait ? " is-wait" : "") +
    (status.wait && status.limited ? " is-limited" : "");
  return `<span class="${cls}" data-overlay-trade-rate title="${esc(status.title)}">${esc(status.chip)}</span>`;
}

function paintOverlayTradeRate(status) {
  status = status || rateStatus();
  const cls =
    "price-overlay-trade-rate" +
    (status.wait ? " is-wait" : "") +
    (status.wait && status.limited ? " is-limited" : "");
  document.querySelectorAll("[data-overlay-trade-rate]").forEach((el) => {
    if (el.className !== cls) el.className = cls;
    if (el.title !== status.title) el.title = status.title;
    if (el.textContent !== status.chip) el.textContent = status.chip;
  });
  if (!window.chrome?.webview) return;
  const key = [status.chip, status.wait ? 1 : 0, status.limited ? 1 : 0].join("|");
  if (key === overlayRateSent) return;
  overlayRateSent = key;
  try {
    chrome.webview.postMessage({
      type: "overlay-rate",
      chip: status.chip || "",
      title: status.title || "",
      wait: !!status.wait,
      limited: !!(status.wait && status.limited),
    });
  } catch (_) {}
}

function startRateBar() {
  paintRateBar();
  if (window.chrome?.webview) {
    try { window.chrome.webview.postMessage({ type: "rate-status" }); } catch { /* native host not ready */ }
  }
}

function priceKey(name) {
  return String(name || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const ITEM_CANON = {
  "arbiter reliquary key": "The Arbiter's Reliquary Key",
  "the arbiter reliquary key": "The Arbiter's Reliquary Key",
  "arbiters reliquary key": "The Arbiter's Reliquary Key",
  "the arbiters reliquary key": "The Arbiter's Reliquary Key",
  "olroth reliquary key": "Olroth's Reliquary Key",
  "olroths reliquary key": "Olroth's Reliquary Key",
  "xesht reliquary key": "Xesht's Reliquary Key",
  "xeshts reliquary key": "Xesht's Reliquary Key",
  "tangmazu reliquary key": "Tangmazu's Reliquary Key",
  "tangmazus reliquary key": "Tangmazu's Reliquary Key",
  "ritualistic reliquary key": "Ritualistic Reliquary Key",
  "trialmaster reliquary key": "The Trialmaster's Reliquary Key",
  "the trialmaster reliquary key": "The Trialmaster's Reliquary Key",
  "trialmasters reliquary key": "The Trialmaster's Reliquary Key",
  "the trialmasters reliquary key": "The Trialmaster's Reliquary Key",
  "zarokh reliquary key": "Zarokh's Reliquary Key",
  "zarokhs reliquary key": "Zarokh's Reliquary Key",
  "sekhemas resolve": "Safrin's Resolve",
  "safrins resolve": "Safrin's Resolve",
  "morrigans insight": "Mórrigan's Insight",
};

function canonicalName(name) {
  if (!name) return "";
  return ITEM_CANON[priceKey(name)] || ITEM_CANON[foldKey(name)] || name;
}

function lookupKeys(name) {
  const keys = new Set();
  function add(n) {
    if (!n) return;
    keys.add(String(n).toLowerCase());
    keys.add(priceKey(n));
    keys.add(foldKey(n));
    if (typeof slug === "function") keys.add(slug(n));
  }
  add(name);
  const canon = ITEM_CANON[priceKey(name)] || ITEM_CANON[foldKey(name)];
  if (canon && canon !== name) add(canon);
  const pk = priceKey(name);
  if (pk.startsWith("the ")) add(pk.slice(4));
  else add("the " + pk);
  if (pk.endsWith(" support")) add(pk.replace(/ support$/, ""));
  else add(pk + " support");
  if (typeof slug === "function") {
    const s = slug(name);
    if (s) add(s.replace(/-/g, " "));
  }
  if (/\b([a-z]+)s reliquary key$/.test(pk)) add(pk.replace(/\b([a-z]+)s reliquary key$/, "$1 reliquary key"));
  if (/\b([a-z]+) reliquary key$/.test(pk) && !/\b([a-z]+)s reliquary key$/.test(pk)) {
    add(pk.replace(/\b([a-z]+) reliquary key$/, "$1s reliquary key"));
  }
  return [...keys].filter(Boolean);
}

function ninjaIcon(src) {
  if (!src || typeof src !== "string") return "";
  let url = src.trim().replace(/\\/g, "");
  if (url.startsWith("//")) url = "https:" + url;
  const gen = url.match(/\/gen\/image\/[^\s"'\\]+/);
  if (gen) return "https://web.poecdn.com" + gen[0];
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("/")) return "https://web.poecdn.com" + url;
  return "";
}

function poe2ArtFile(url) {
  const text = String(url || "");
  const db = text.match(/poe2db\.tw\/image\/(Art\/.+?)\.webp/i);
  if (db) return db[1];
  if (!/poe2|cG9lMi/i.test(text)) return "";
  const gen = text.match(/\/gen\/image\/([^/?#]+)/);
  if (!gen) return "";
  try {
    const b64 = gen[1].replace(/-/g, "+").replace(/_/g, "/");
    const raw = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
    const parsed = JSON.parse(raw);
    const bag = Array.isArray(parsed) ? parsed.find((part) => part && part.f) : parsed;
    if (!bag?.f) return "";
    return "Art/" + String(bag.f).replace(/^\/+/, "");
  } catch {
    return "";
  }
}

function gameIcon(url) {
  if (!url || activeGame() !== "poe1") return url || "";
  const file = poe2ArtFile(url);
  if (file) return "https://web.poecdn.com/image/" + file + ".png";
  if (/poe2|cG9lMi|poe2db\.tw/i.test(url)) return "";
  return url;
}

function foldKey(name) {
  return priceKey(name)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[0-9]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const iconCache = new Map();
try {
  const saved = JSON.parse(localStorage.getItem(ICON_CACHE_KEY) || "{}");
  Object.entries(saved).forEach(([key, url]) => {
    if (key && url) iconCache.set(key, url);
  });
} catch {
  /* ignore */
}

function rememberIcon(name, icon) {
  const resolved = ninjaIcon(icon);
  if (!name || !resolved) return;
  for (const key of [name.toLowerCase(), priceKey(name), foldKey(name)]) {
    if (key) iconCache.set(key, resolved);
  }
  try {
    const dump = {};
    iconCache.forEach((url, key) => {
      dump[key] = url;
    });
    localStorage.setItem(ICON_CACHE_KEY, JSON.stringify(dump));
  } catch {
    /* quota */
  }
}

function cleanMod(text) {
  return String(text || "")
    .replace(/\[([^\]|]+)\|([^\]]+)\]/g, "$2")
    .replace(/\[([^\]]+)\]/g, "$1")
    .replace(/\r/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function hasModRange(text) {
  return /\d+\s*[—–-]\s*\d+/.test(text || "");
}

function modFamily(text) {
  return cleanMod(text)
    .toLowerCase()
    .replace(/[—–]/g, "-")
    .replace(/\d+(\.\d+)?/g, "#")
    .replace(/\(#(?:\s*-\s*#)?\)/g, "#")
    .replace(/#\s*-\s*#/g, "#")
    .replace(/\s+/g, " ")
    .trim();
}

function uniqMods(list) {
  const byFamily = new Map();
  for (const raw of list || []) {
    const text = cleanMod(raw);
    if (!text) continue;
    const fam = modFamily(text);
    if (!fam) continue;
    const prev = byFamily.get(fam);
    if (!prev || (hasModRange(text) && !hasModRange(prev))) byFamily.set(fam, text);
  }
  return [...byFamily.values()];
}

function cleanFlavour(text) {
  const lines = String(text || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const seen = new Set();
  const out = [];
  for (const line of lines) {
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(line);
  }
  let joined = out.join(" ").replace(/\s+/g, " ").trim();
  const words = joined.split(" ");
  if (words.length >= 6 && words.length % 2 === 0) {
    const half = words.length / 2;
    const left = words.slice(0, half).join(" ");
    const right = words.slice(half).join(" ");
    if (left.toLowerCase() === right.toLowerCase()) joined = left;
  }
  return joined;
}

function partitionLoreMods(explicits, variants, note) {
  const fixed = [];
  const extra = [...(variants || [])];
  let variantNote = note || "";
  for (const mod of explicits || []) {
    const random = String(mod).match(/\[(\d+)\s+Random\s+([^\]]+)\]/i);
    if (random) {
      variantNote = variantNote || `${random[1]} random ${random[2].trim()}`;
      continue;
    }
    fixed.push(mod);
  }
  return { fixed: uniqMods(fixed), variants: uniqMods(extra), variantNote };
}

const loreCache = new Map();

function rememberLore(name, lore) {
  if (!name || !lore) return;
  const cached = lookupLore(name) || {};
  // A complete item card replaces partial price-feed data, including old ranges.
  // Later price refreshes must not reintroduce stale or alternate-form modifiers.
  if (cached.complete && !lore.complete) return;
  const prev = lore.complete ? {} : cached;
  const split = partitionLoreMods(
    [...(prev.explicits || []), ...(lore.explicits || [])],
    [...(prev.variants || []), ...(lore.variants || [])],
    lore.variantNote || prev.variantNote || ""
  );
  const flavour = cleanFlavour(lore.flavour) || prev.flavour || "";
  const descr = cleanFlavour(lore.descr) || prev.descr || "";
  const next = {
    name: lore.name || prev.name || name,
    icon: ninjaIcon(lore.icon) || prev.icon || "",
    baseType: cleanMod(lore.baseType) || prev.baseType || "",
    rarity: lore.rarity || prev.rarity || "",
    complete: lore.complete === true,
    implicits: uniqMods([...(prev.implicits || []), ...(lore.implicits || [])]),
    explicits: split.fixed,
    variants: split.variants,
    variantNote: split.variantNote,
    flavour,
    descr: descr && flavour && descr.toLowerCase() === flavour.toLowerCase() ? "" : descr,
    properties: uniqMods([...(prev.properties || []), ...(lore.properties || [])]),
  };
  for (const key of lookupKeys(name).concat(next.name ? lookupKeys(next.name) : [])) {
    if (key) loreCache.set(key, next);
  }
  if (next.icon) rememberIcon(name, next.icon);
}

function lookupLore(name) {
  if (!name) return null;
  for (const key of lookupKeys(name)) {
    if (loreCache.has(key)) return loreCache.get(key);
  }
  return null;
}

function loreIsRich(lore) {
  return !!(lore && (lore.explicits?.length || lore.implicits?.length || lore.variants?.length || lore.descr || lore.flavour || lore.properties?.length));
}

function catalogUnique(name) {
  if (!name) return null;
  const id = slug(name);
  const canon = canonicalName(name);
  const canonId = slug(canon);
  for (const boss of allBosses()) {
    const hit = (boss.uniques || []).find(
      (item) => item.id === id || item.id === canonId || item.name === name || item.name === canon || priceKey(item.name) === priceKey(canon)
    );
    if (hit) return hit;
  }
  return null;
}

function catalogNoteFor(name) {
  return catalogUnique(name)?.notes || "";
}

function hoverVariants(name, lore) {
  const item = catalogUnique(name);
  if (item?.rolls?.freeform) return { note: item.notes || "Rolls vary", lines: [] };
  const catalogPool = item?.rolls?.pool ? ROLL_POOLS[item.rolls.pool] || [] : [];
  const lines = catalogPool.length ? catalogPool : lore?.variants || [];
  const slots = item?.rolls?.slots;
  let note = lore?.variantNote || "";
  if (slots && lines.length) note = `${slots} random mods from this pool`;
  else if (!note && lines.length) note = "Possible rolls";
  if (lines.length > 14) {
    return { note: slots ? `${slots} random mods · ${lines.length} possible` : `${lines.length} possible rolls`, lines: [] };
  }
  return { note, lines };
}

let iconFolds = null;

function iconFoldMap() {
  if (iconFolds) return iconFolds;
  iconFolds = new Map();
  if (typeof ITEM_ICONS !== "undefined") {
    for (const [key, url] of Object.entries(ITEM_ICONS)) {
      const folded = foldKey(key);
      if (folded && !iconFolds.has(folded)) iconFolds.set(folded, url);
    }
  }
  return iconFolds;
}

function listedNinjaIcon(name) {
  const bag = activeGame() === "poe1" ? poe1Prices : prices;
  const want = foldKey(name);
  if (!want || !bag?.tables) return "";
  for (const rows of Object.values(bag.tables)) {
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      if (row?.icon && foldKey(row.name) === want) return row.icon;
    }
  }
  return "";
}

function lookupIcon(name) {
  if (!name) return "";
  const poe1 = activeGame() === "poe1";
  const localArt = !poe1 && poe2ItemArt(name);
  if (localArt) return localArt;
  if (poe1 && priceKey(name) === "divine orb") {
    return "https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ3VycmVuY3lNb2RWYWx1ZXMiLCJzY2FsZSI6MX1d/ec48896769/CurrencyModValues.png";
  }
  const listed = listedNinjaIcon(name);
  if (listed) return listed;
  if (!poe1) {
    const priced = lookupPrice(name);
    if (priced?.icon) return priced.icon;
  }
  for (const key of lookupKeys(name)) {
    if (iconCache.get(key)) return gameIcon(iconCache.get(key));
    if (typeof ITEM_ICONS !== "undefined" && ITEM_ICONS[key]) return gameIcon(ITEM_ICONS[key]);
  }
  const folded = foldKey(canonicalName(name) || name);
  const byFold = iconFoldMap().get(folded);
  if (byFold) return gameIcon(byFold);
  if (!poe1) {
    for (const hit of prices.byName.values()) {
      if (hit?.icon && foldKey(hit.name) === folded) return hit.icon;
    }
  }
  const bare = String(name).replace(/^(Superior|Exceptional|Advanced|Expert)\s+/i, "").trim();
  if (bare && bare !== name) return lookupIcon(bare);
  return "";
}

function rememberPrice(name, divine, listings, icon, amount, unit, source, replace = false) {
  if (!name) return;
  bustPriceLookup();
  const valid = Number.isFinite(divine) && divine >= 0;
  const resolvedIcon = ninjaIcon(icon);
  if (!valid && !resolvedIcon && !Number.isFinite(amount)) return;
    if (resolvedIcon) rememberIcon(name, resolvedIcon);
    const keys = new Set(lookupKeys(name));
    for (const key of keys) {
      if (!key) continue;
      const prev = prices.byName.get(key);
      if (!prev) {
        prices.byName.set(key, {
          name,
          divine: valid ? divine : undefined,
          maxDivine: valid ? divine : undefined,
          amount: Number.isFinite(amount) ? amount : undefined,
          maxAmount: Number.isFinite(amount) ? amount : undefined,
          unit: unit || undefined,
          listings: listings || 0,
          icon: resolvedIcon || "",
          source: source || "ninja",
          at: Date.now(),
          cached: false,
        });
        continue;
      }
      if (replace && valid) {
        prev.divine = divine;
        prev.maxDivine = divine;
        prev.amount = Number.isFinite(amount) ? amount : undefined;
        prev.maxAmount = Number.isFinite(amount) ? amount : undefined;
        prev.unit = unit || prev.unit;
        prev.listings = listings || 0;
        prev.name = name;
        prev.source = source || prev.source;
        prev.cached = false;
        prev.at = Date.now();
        if (resolvedIcon) prev.icon = resolvedIcon;
        continue;
      }
      if (prev.source === "trade" && (source || "ninja") === "ninja" && valid) {
        prev.divine = divine;
        prev.maxDivine = divine;
        prev.amount = Number.isFinite(amount) ? amount : undefined;
        prev.maxAmount = Number.isFinite(amount) ? amount : undefined;
        prev.unit = unit || prev.unit;
        prev.listings = listings || 0;
        prev.name = name;
        prev.source = "ninja";
        prev.cached = false;
        prev.at = Date.now();
        if (resolvedIcon) prev.icon = resolvedIcon;
        continue;
      }
    if (prev.cached && valid) {
      prev.divine = divine;
      prev.maxDivine = divine;
      prev.amount = Number.isFinite(amount) ? amount : undefined;
      prev.maxAmount = Number.isFinite(amount) ? amount : undefined;
      prev.unit = unit || prev.unit;
      prev.listings = listings || 0;
      prev.name = name;
      prev.source = source || prev.source;
      prev.cached = false;
      prev.at = Date.now();
      if (resolvedIcon) prev.icon = resolvedIcon;
      continue;
    }
    if (valid) {
      if (!Number.isFinite(prev.divine) || divine < prev.divine) {
        prev.divine = divine;
        prev.name = name;
        prev.at = Date.now();
        prev.cached = false;
        if (resolvedIcon) prev.icon = resolvedIcon;
        if (source) prev.source = source;
      }
      prev.maxDivine = Number.isFinite(prev.maxDivine) ? Math.max(prev.maxDivine, divine) : divine;
    }
    if (Number.isFinite(amount) && (!unit || !prev.unit || unit === prev.unit)) {
      prev.unit = unit || prev.unit;
      prev.amount = Number.isFinite(prev.amount) ? Math.min(prev.amount, amount) : amount;
      prev.maxAmount = Number.isFinite(prev.maxAmount) ? Math.max(prev.maxAmount, amount) : amount;
    }
    prev.listings = Math.max(prev.listings || 0, listings || 0);
    if (resolvedIcon && !prev.icon) prev.icon = resolvedIcon;
    if (source && !prev.source) prev.source = source;
  }
}

function toDivine(value, primary) {
  if (!Number.isFinite(value)) return NaN;
  const unit = tradeUnit(primary);
  if (!unit || unit === "divine") return value;
  if (unit === "exalted") return prices.exaltedPerDivine ? value / prices.exaltedPerDivine : NaN;
  if (unit === "chaos") return prices.chaosPerDivine ? value / prices.chaosPerDivine : NaN;
  return NaN;
}

function sparkFromLine(line, missingChange = 0) {
  const s = line?.sparkLine || line?.sparkline || {};
  let raw = s.data;
  if (typeof raw === "string") {
    raw = raw
      .trim()
      .split(/\s+/)
      .map((v) => (v === "" || v == null ? null : Number(v)));
  }
  const data = Array.isArray(raw) ? raw.map((v) => (v == null || v === "" ? null : Number(v))) : [];
  const change = Number(s.totalChange);
  return { data, change: s.totalChange != null && String(s.totalChange).trim() && Number.isFinite(change) ? change : missingChange };
}

function poe2QuoteInfo(line, item = false) {
  const count = value => {
    if (typeof value !== "number" && !(typeof value === "string" && value.trim())) return undefined;
    return Number.isSafeInteger(+value) && +value >= 0 ? +value : undefined;
  };
  const listings = count(line.listingCount);
  return {
    listings,
    sampleCount: count(line.sampleCount ?? line.count),
    lowConfidence: line.lowConfidence === true || (item && listings < 5),
    spark: sparkFromLine(line, null),
  };
}

function sparkPoints(data) {
  return (data || [])
    .map((v, i) => (v == null || !Number.isFinite(Number(v)) ? null : { i, v: Number(v) }))
    .filter(Boolean);
}

function sparkSvg(data, change, wide = false) {
  const pts = sparkPoints(data);
  const w = wide ? 420 : 120;
  const h = wide ? 120 : 36;
  if (pts.length < 2) {
    return wide ? `<p class="muted">Not enough history yet this league.</p>` : `<span class="spark empty">—</span>`;
  }
  const min = Math.min(...pts.map((p) => p.v), 0);
  const max = Math.max(...pts.map((p) => p.v), 0);
  const span = max - min || 1;
  const last = (data || []).length - 1 || 1;
  const d = pts
    .map((p, idx) => {
      const x = (p.i / last) * w;
      const y = h - ((p.v - min) / span) * (h - 6) - 3;
      return `${idx ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
  const cls = change > 0.4 ? "up" : change < -0.4 ? "down" : "flat";
  return `<svg class="spark ${cls}${wide ? " lg" : ""}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" /></svg>`;
}

function historyPoints(data) {
  if (!data) return [];
  const list = Array.isArray(data) ? data : data.value != null || data.daysAgo != null ? [data] : [];
  return list
    .map((p) => ({ x: Number(p.daysAgo), y: Number(p.value), time: Number(p.time) }))
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
}

function historyDate(point) {
  if (Number.isFinite(point.time)) return new Date(point.time);
  if (!Number.isFinite(point.x)) return null;
  if (point.x < -10000) return new Date(-point.x * 86400000);
  const day = new Date();
  day.setHours(12, 0, 0, 0);
  day.setDate(day.getDate() - Math.round(point.x));
  return day;
}

function historyDayLabel(date) {
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function historyWorthLabel(value, unit) {
  const divine = amountInDivine(value, unit);
  if (Number.isFinite(divine) && divine >= 1) return formatAmount(divine, "divine");
  return formatAmount(value, unit);
}

function historyTip(date, value, unit, worth = false) {
  const when = date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  const price = worth ? historyWorthLabel(value, unit) : formatAmount(value, unit);
  return `${when} · ${price}`;
}

function historyLabelIndexes(count) {
  if (count <= 6) return [...Array(count).keys()];
  const indexes = [];
  for (let i = 0; i < 6; i++) indexes.push(Math.round((i * (count - 1)) / 5));
  return [...new Set(indexes)];
}

function historyValueIndexes(placed) {
  if (placed.length > 12) return [placed.length - 1];
  if (placed.length <= 2) return placed.map((_, index) => index);
  const indexes = [0];
  for (let i = 1; i < placed.length - 1; i++) {
    const prev = placed[indexes[indexes.length - 1]].price;
    const base = Math.abs(prev) || 1;
    if (Math.abs(placed[i].price - prev) / base > 0.08) indexes.push(i);
  }
  indexes.push(placed.length - 1);
  return indexes;
}

function historySvg(points, unit, worth = false) {
  const poe2 = activeGame() === "poe2";
  const series = poe2 && Array.isArray(points)
    ? points.filter(p => p && p.daysAgo != null && p.value != null && String(p.value).trim() && String(p.daysAgo).trim())
      .map(p => p.time == null ? { ...p, time: undefined } : p)
    : points;
  const pts = historyPoints(series).sort((a, b) => b.x - a.x);
  if (pts.length < 2) return "";
  const w = 420;
  const h = 120;
  const pad = 14;
  const min = Math.min(...pts.map((p) => p.y));
  const max = Math.max(...pts.map((p) => p.y));
  const span = max - min || 1;
  const yOf = (value) => pad + (1 - (value - min) / span) * (h - pad * 2);
  const oldest = pts[0].x;
  const newest = pts[pts.length - 1].x;
  const xspan = oldest - newest || 1;
  const placed = pts.map((p) => {
    const date = historyDate(p);
    const y = yOf(p.y);
    return { ...p, price: p.y, pct: ((oldest - p.x) / xspan) * 100, top: (y / h) * 100, y, date };
  });
  const d = placed
    .map((p, idx) => `${idx ? "L" : "M"}${((p.pct / 100) * w).toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const firstPrice = placed[0].price;
  const lastPrice = placed[placed.length - 1].price;
  const cls = lastPrice > firstPrice * 1.004 ? "up" : lastPrice < firstPrice * 0.996 ? "down" : "flat";
  const axisUnit = unit || "divine";
  const ticks = max === min ? [max] : [max, min + span / 2, min];
  const grid = ticks.map((value) => {
    const y = yOf(value).toFixed(1);
    return `<path class="econ-chart-grid" d="M0 ${y} L${w} ${y}" />`;
  }).join("");
  const shown = new Set(historyValueIndexes(placed));
  const priceLabel = (value) => worth ? historyWorthLabel(value, axisUnit) : formatAmount(value, axisUnit);
  const marks = placed.map((p, index) => {
    const price = priceLabel(p.price);
    const tip = p.date ? historyTip(p.date, p.price, axisUnit, worth) : price;
    const below = p.top < 28 ? " is-below" : "";
    const quiet = shown.has(index) ? "" : " is-quiet";
    return `<span class="econ-chart-point${below}${quiet}" style="left:${p.pct.toFixed(2)}%;top:${p.top.toFixed(2)}%" title="${esc(tip)}"><i></i><b>${esc(price)}</b></span>`;
  }).join("");
  const labels = historyLabelIndexes(placed.length).map((index) => placed[index]).filter((p) => p?.date);
  const times = labels.map((p) => `<span style="left:${p.pct.toFixed(2)}%">${esc(historyDayLabel(p.date))}</span>`).join("");
  const scale = ticks.map((value) => `<span>${esc(priceLabel(value))}</span>`).join("");
  let caption = "";
  if (poe2) {
    const date = p => Number.isFinite(p.time) ? p.date.toLocaleString() : historyDayLabel(p.date);
    const change = firstPrice > 0 ? (lastPrice / firstPrice - 1) * 100 : NaN;
    caption = `<p class="poe2-chart-range">Chart · ${esc(date(placed[0]))} – ${esc(date(placed.at(-1)))} · ${pts.length} points${Number.isFinite(change) ? " · " + changeHtml(change) : ""}</p>`;
  }
  return `${caption}<div class="econ-chart-plot">
    <div class="econ-chart-y">${scale}</div>
    <div class="econ-chart-main">
      <div class="econ-chart-frame">
        <svg class="spark ${cls} lg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="none" aria-hidden="true">${grid}<path d="${d}" /></svg>
        <div class="econ-chart-hits">${marks}</div>
      </div>
      <div class="econ-chart-time">${times}</div>
    </div>
  </div>`;
}

function changeHtml(change) {
  if (!Number.isFinite(change) || Math.abs(change) < 0.05) return `<span class="chg flat">0%</span>`;
  const n = Math.abs(change) >= 10 ? change.toFixed(0) : change.toFixed(1);
  const cls = change > 0 ? "up" : "down";
  return `<span class="chg ${cls}">${change > 0 ? "+" : ""}${n}%</span>`;
}

// Explicit fallback values are denominated in their own currency.
function poe2LinePrice(line, primary) {
  for (const [value, unit] of [[line?.primaryValue, primary], [line?.divineValue, "divine"],
    [line?.exaltedValue, "exalted"], [line?.chaosValue, "chaos"]]) {
    const amount = Number(value);
    if (Number.isFinite(amount) && amount > 0) return { amount, unit, divine: toDivine(amount, unit) };
  }
  return { amount: NaN, unit: primary, divine: NaN };
}

function ingestExchange(data, type) {
  if (!data) return;
  const rates = data.core?.rates || {};
  if (type === "Currency" || !prices.primary) {
    if (data.core?.primary) prices.primary = data.core.primary;
  }
  if (rates.exalted && (type === "Currency" || !prices.exaltedPerDivine)) prices.exaltedPerDivine = rates.exalted;
  if (rates.chaos && (type === "Currency" || !prices.chaosPerDivine)) prices.chaosPerDivine = rates.chaos;
  const names = new Map();
  for (const item of [...(data.core?.items || []), ...(data.items || [])]) {
    if (!item) continue;
    const meta = { name: item.name, icon: ninjaIcon(item.image || item.icon), detailsId: item.detailsId || "" };
    if (item.id && item.name) names.set(String(item.id), meta);
    if (item.detailsId && item.name) names.set(String(item.detailsId), meta);
    if (item?.name) rememberIcon(item.name, item.image || item.icon);
  }
  const rows = [];
  for (const line of data.lines || []) {
    if (!line) continue;
    const meta = names.get(String(line.id)) || names.get(String(line.detailsId || ""));
    const name = meta?.name || line.name || line.currencyTypeName || "";
    const { amount, unit, divine } = poe2LinePrice(line, data.core?.primary || "divine");
    const icon = ninjaIcon(line.icon || line.image) || meta?.icon || "";
    rememberPrice(name, divine, line.listingCount, icon, amount, unit);
    if (name) {
      rows.push({
        name,
        divine,
        amount,
        unit,
        ...poe2QuoteInfo(line),
        marketAt: Date.now(),
        icon,
        baseType: "",
        ninjaId: line.id,
        detailsId: meta?.detailsId || line.detailsId || "",
        kind: "exchange",
        type,
      });
    }
  }
  if (type) prices.tables[type] = rows;
}

function isRuneforgedBaseType(baseType) {
  // Ninja uses both "Runeforged …" and "Runemastered …" (and rare "Runemasted") for the upgrade base.
  return /^(?:runeforged|runemastered|runemasted)\b/i.test(String(baseType || "").trim());
}

function isRuneforgedUniqueName(name) {
  const n = String(name || "");
  return /,\s*(?:runeforged|runemastered|runemasted)\b/i.test(n) || /\(\s*(?:runeforged|runemastered|runemasted)\s*\)/i.test(n);
}

/** Skip Runeforged upgrade lines when a plain base exists for the same unique name. */
function runeforgedPriceSkipSet(lines) {
  const byName = new Map();
  for (const line of lines || []) {
    if (!line?.name) continue;
    let group = byName.get(line.name);
    if (!group) {
      group = [];
      byName.set(line.name, group);
    }
    group.push(line);
  }
  const skip = new Set();
  for (const group of byName.values()) {
    const hasPlain = group.some((line) => !isRuneforgedBaseType(line.baseType) && !isRuneforgedUniqueName(line.name));
    if (!hasPlain) continue;
    for (const line of group) {
      if (isRuneforgedBaseType(line.baseType) || isRuneforgedUniqueName(line.name)) skip.add(line);
    }
  }
  for (const line of lines || []) {
    if (line && isRuneforgedUniqueName(line.name)) skip.add(line);
  }
  return skip;
}

function shouldSkipRuneforgedPriceRow(row, siblingRows) {
  if (!row?.name) return false;
  if (isRuneforgedUniqueName(row.name)) return true;
  if (!isRuneforgedBaseType(row.baseType)) return false;
  const peers = Array.isArray(siblingRows) ? siblingRows : null;
  if (peers) {
    return peers.some(
      (other) =>
        other &&
        other !== row &&
        other.name === row.name &&
        !isRuneforgedBaseType(other.baseType) &&
        !isRuneforgedUniqueName(other.name)
    );
  }
  return !UNIQUE_BY_BASE[uniqueBaseKey(row.baseType)]?.length;
}

function ingestItems(data, type) {
  const rows = [];
  // Merged league tables can retain an old listing after other items refresh.
  const marketAt = Date.now();
  const lines = data?.lines || [];
  const skipRuneforged = runeforgedPriceSkipSet(lines);
  const replacedNames = new Set();
  for (const line of lines) {
    if (!line?.name) continue;
    const { amount, unit, divine } = poe2LinePrice(line, data?.core?.primary || "exalted");
    if (!skipRuneforged.has(line)) {
      // First plain line for a name replaces so old Runemastered blends (maxDivine) are cleared.
      const replace = !replacedNames.has(line.name);
      if (line.name) replacedNames.add(line.name);
      rememberPrice(line.name, divine, line.listingCount, line.icon || line.image, amount, unit, "ninja", replace);
      rememberNinjaLore(line);
    }
    if (line?.name) {
      rows.push({
        name: line.name,
        divine,
        amount,
        unit,
        ...poe2QuoteInfo(line, true),
        marketAt,
        icon: ninjaIcon(line.icon || line.image),
        baseType: line.baseType || "",
        variant: line.variant || "",
        corrupted: !!line.corrupted,
        ninjaId: line.id,
        kind: "item",
        type,
      });
    }
  }
  if (type) prices.tables[type] = rows;
  collapseRuneforgedBlendedPrices();
}

/** After tables load: if plain + Runemastered share a name, force byName to the plain price only. */
function collapseRuneforgedBlendedPrices() {
  for (const rows of Object.values(prices.tables || {})) {
    if (!Array.isArray(rows) || !rows.length) continue;
    const byName = new Map();
    for (const row of rows) {
      if (!row?.name || !pricedHit(row)) continue;
      let group = byName.get(row.name);
      if (!group) {
        group = { plain: null, rune: false };
        byName.set(row.name, group);
      }
      if (isRuneforgedBaseType(row.baseType) || isRuneforgedUniqueName(row.name)) {
        group.rune = true;
        continue;
      }
      if (!group.plain || (row.listings || 0) > (group.plain.listings || 0)) group.plain = row;
    }
    for (const { plain, rune } of byName.values()) {
      if (!plain || !rune) continue;
      const hit = lookupPrice(plain.name);
      if (!pricedHit(hit)) continue;
      if (!(Number(hit.maxDivine) > Number(hit.divine) * 1.05)) continue;
      rememberPrice(plain.name, plain.divine, plain.listings, plain.icon, plain.amount, plain.unit, "ninja", true);
    }
  }
}

function rememberNinjaLore(line) {
  if (!line?.name) return;
  const explicits = [];
  const variants = [];
  for (const mod of line.explicitModifiers || []) {
    const text = cleanMod(mod.text);
    if (!text) continue;
    if (mod.optional) variants.push(text);
    else explicits.push(text);
  }
  rememberLore(line.name, {
    icon: line.icon || line.image,
    baseType: line.baseType || line.category || "",
    rarity: "Unique",
    flavour: Array.isArray(line.flavourText) ? line.flavourText.join("\n") : line.flavourText,
    explicits,
    variants,
  });
}

function pricedHit(hit) {
  return hit && (Number.isFinite(hit.divine) || Number.isFinite(hit.amount));
}

const priceLookupMemo = new Map();
let priceFoldIndex = null;

function bustPriceLookup() {
  priceLookupMemo.clear();
  priceFoldIndex = null;
}

function priceFoldMap() {
  if (priceFoldIndex) return priceFoldIndex;
  priceFoldIndex = new Map();
  for (const hit of prices.byName.values()) {
    if (!pricedHit(hit) || !hit.name) continue;
    const got = foldKey(hit.name).replace(/ support$/, "");
    if (!priceFoldIndex.has(got)) priceFoldIndex.set(got, hit);
    if (typeof slug === "function") {
      const s = slug(hit.name);
      if (s && !priceFoldIndex.has("slug:" + s)) priceFoldIndex.set("slug:" + s, hit);
    }
  }
  return priceFoldIndex;
}

function lookupPrice(name) {
  if (!name) return null;
  if (priceLookupMemo.has(name)) return priceLookupMemo.get(name);
  let found = null;
  for (const key of lookupKeys(name)) {
    const hit = prices.byName.get(key);
    if (pricedHit(hit)) {
      found = hit;
      break;
    }
  }
  if (!found) {
    const want = foldKey(name).replace(/ support$/, "");
    const index = priceFoldMap();
    found = index.get(want) || (typeof slug === "function" ? index.get("slug:" + slug(name)) : null) || null;
  }
  priceLookupMemo.set(name, found);
  return found;
}

function formatNum(n) {
  const abs = Math.abs(n);
  if (abs >= 100) return n.toFixed(0);
  if (abs >= 10) return String(Number(n.toFixed(1)));
  if (abs >= 1) return n.toFixed(1);
  if (abs >= 0.1) return String(Number(n.toFixed(2)));
  return String(Number(n.toFixed(3)));
}

function formatAmount(value, unit) {
  if (!Number.isFinite(value)) return "—";
  return formatNum(value) + unitShort(unit);
}

function unitShort(unit) {
  const hit = tradeCurrency(unit);
  if (hit?.short === "d" || hit?.short === "ex" || hit?.short === "c") return hit.short;
  if (hit?.short) return " " + hit.short;
  if (!unit) return "d";
  return " " + String(unit).replace(/-/g, " ");
}

function allConvertUnits() {
  return activeGame() === "poe1" ? ["divine", "chaos", "exalted"] : ["divine", "exalted", "chaos"];
}

function activeRates() {
  return activeGame() === "poe1" ? poe1Prices : prices;
}

function convertUnits() {
  return allConvertUnits().filter((unit) => unit !== "chaos" || activeRates().chaosPerDivine);
}

function nextConvertUnit(unit, step = 1) {
  const units = allConvertUnits();
  const i = Math.max(0, units.indexOf(unit));
  return units[(i + step + units.length * 8) % units.length];
}

function convertMain() {
  const units = allConvertUnits();
  const unit = state.convertMain || "divine";
  return units.includes(unit) ? unit : "divine";
}

function convertQuote() {
  return nextConvertUnit(convertMain(), 1);
}

function setConvertMain(unit) {
  if (!allConvertUnits().includes(unit)) return;
  state.convertMain = unit;
  save();
  render();
  paintLivePrices();
}

function amountInDivine(amount, unit) {
  if (!Number.isFinite(amount)) return NaN;
  const rates = activeRates();
  if (!unit || unit === "divine" || unit === "d") return amount;
  if (unit === "exalted" || unit === "ex") return rates.exaltedPerDivine ? amount / rates.exaltedPerDivine : NaN;
  if (unit === "chaos" || unit === "c") return rates.chaosPerDivine ? amount / rates.chaosPerDivine : NaN;
  return amount;
}

function amountFromDivine(divine, unit) {
  if (!Number.isFinite(divine)) return NaN;
  const rates = activeRates();
  if (!unit || unit === "divine" || unit === "d") return divine;
  if (unit === "exalted" || unit === "ex") return rates.exaltedPerDivine ? divine * rates.exaltedPerDivine : NaN;
  if (unit === "chaos" || unit === "c") return rates.chaosPerDivine ? divine * rates.chaosPerDivine : NaN;
  return divine;
}

function unitLabel(unit) {
  if (unit === "exalted") return "Exalt";
  if (unit === "chaos") return "Chaos";
  return "Divine";
}

function convertSteps(unit) {
  if (unit === "divine") return [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];
  if (unit === "exalted") return [1, 5, 10, 20, 50, 100, 200, 500];
  return [1, 10, 20, 50, 100, 200, 500, 1000];
}

function priceDisplay(divine) {
  if (!Number.isFinite(divine)) return { label: "—", unit: "divine", amount: NaN };
  const main = convertMain();
  let unit = main;
  let amount = amountFromDivine(divine, unit);
  if (unit === "divine" && divine > 0 && divine < 1) {
    const chaos = amountFromDivine(divine, "chaos");
    const ex = amountFromDivine(divine, "exalted");
    if (activeGame() === "poe1" && Number.isFinite(chaos)) {
      unit = "chaos";
      amount = chaos;
    } else if (Number.isFinite(ex) && ex >= 1) {
      unit = "exalted";
      amount = ex;
    } else if (Number.isFinite(chaos) && chaos >= 1) {
      unit = "chaos";
      amount = chaos;
    } else if (Number.isFinite(ex)) {
      unit = "exalted";
      amount = ex;
    } else if (Number.isFinite(chaos)) {
      unit = "chaos";
      amount = chaos;
    }
  }
  if (!Number.isFinite(amount)) {
    const rates = activeRates();
    if (activeGame() === "poe1" && unit !== "chaos" && rates.chaosPerDivine) {
      unit = "chaos";
      amount = amountFromDivine(divine, "chaos");
    } else if (unit !== "exalted" && rates.exaltedPerDivine) {
      unit = "exalted";
      amount = amountFromDivine(divine, "exalted");
    } else if (unit !== "chaos" && rates.chaosPerDivine) {
      unit = "chaos";
      amount = amountFromDivine(divine, "chaos");
    } else {
      unit = "divine";
      amount = divine;
    }
  }
  return { label: formatAmount(amount, unit), unit, amount };
}

function formatDivine(divine) {
  return priceDisplay(divine).label;
}

function currencyNameForUnit(unit) {
  return tradeCurrency(unit).name;
}

function valueFromAmount(amount, unit) {
  const name = currencyNameForUnit(unit);
  return `<span class="value-with-icon" ${itemHoverAttr(name)}>${itemIconHtml(name)}${esc(formatAmount(amount, unit))}</span>`;
}

function rowValueHtml(row) {
  const divine = Number.isFinite(row?.divine) ? row.divine : toDivine(row?.amount, row?.unit);
  return valueHtml(divine);
}

function itemHoverAttr(name) {
  return isBasicCurrency(name) ? "" : `data-tip="${esc(name)}"`;
}

function isBasicCurrency(name) {
  return /^(?:divine|chaos|exalted) orb$/i.test(String(name || "").trim());
}

function itemIconHtml(name, size = "", slot = false) {
  const src = lookupIcon(name) || (activeGame() === "poe1" && name === "Leather Belt" ? "https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvQmVsdHMvQmVsdDMiLCJ3IjoyLCJoIjoxLCJzY2FsZSI6MX1d/93af17affd/Belt3.png" : "");
  const cls = "item-icon" + (size ? " " + size : "");
  if (!src) return size === "lg" || slot ? `<span class="${cls} missing" aria-hidden="true"></span>` : "";
  const fail = slot ? "this.classList.add('missing')" : "this.remove()";
  const lazy = size === "lg" ? "" : ` loading="lazy" decoding="async"`;
  return `<img class="${cls}" src="${esc(src)}" alt="" draggable="false"${lazy} onerror="${fail}" />`;
}

function itemNameHtml(name, size) {
  return `<span class="tip-source" ${itemHoverAttr(name)}>${itemIconHtml(name, size)}<span>${esc(name)}</span></span>`;
}

function dropIconNames(drop) {
  const unique = /^unique$/i.test(String(drop?.rarity || ""));
  const name = isUnidentifiedLine(drop?.name) ? "" : stripItemQualityPrefix(drop?.name);
  const base = isUnidentifiedLine(drop?.baseType) ? "" : stripItemQualityPrefix(drop?.baseType) || tradeBaseType(drop);
  return [...new Set((unique ? [name, base] : [base, name]).filter(Boolean))];
}

function dropIcon(drop) {
  for (const name of dropIconNames(drop)) {
    const src = lookupIcon(name);
    if (src) return src;
  }
  return "";
}

function dropIconHtml(drop, size = "") {
  const names = dropIconNames(drop);
  return itemIconHtml(names.find((name) => lookupIcon(name)) || names[0] || "", size, true);
}

const dropIconTried = new Set();

function ensureDropIcon(drop) {
  const names = dropIconNames(drop);
  if (!names.length || dropIcon(drop)) return;
  const key = names.join("|");
  if (dropIconTried.has(key)) return;
  dropIconTried.add(key);
  Promise.all(names.map((name) => fetchDbIcon(name))).then((urls) => {
    if (urls.some(Boolean)) paintPriceOverlay();
  });
}

function currencyForAmount(divine) {
  return currencyNameForUnit(priceDisplay(divine).unit);
}

function hitDivine(hit) {
  if (Number.isFinite(hit?.divine)) return hit.divine;
  if (hit?.unit && Number.isFinite(hit.amount)) return toDivine(hit.amount, hit.unit);
  return NaN;
}

function formatChipAmount(divine) {
  const shown = priceDisplay(divine);
  if (!Number.isFinite(shown.amount)) return "—";
  return formatNum(shown.amount);
}

function priceChip(name) {
  const hit = lookupPrice(name);
  const mark = `data-price-for="${esc(name)}"`;
  if (pricedHit(hit)) {
    const low = hitDivine(hit);
    const high = Number.isFinite(hit.maxDivine) ? hit.maxDivine : low;
    const spread = Number.isFinite(low) && Number.isFinite(high) && high > low * 1.2;
    const currency = currencyForAmount(spread ? high : low);
    const icon = itemIconHtml(currency);
    const label = icon
      ? spread
        ? `${formatChipAmount(low)}–${formatChipAmount(high)}`
        : formatChipAmount(low)
      : spread
        ? `${formatDivine(low)}–${formatDivine(high)}`
        : formatDivine(low);
    return `<span class="price-chip${hit.cached ? " is-cached" : ""}" ${mark} title="${spread ? srcLabel(hit) + " floor–high" : srcLabel(hit)}" ${itemHoverAttr(currency)}>${icon}${esc(label)}</span>`;
  }
  if (prices.looking.has(name)) {
    return `<span class="price-chip is-empty" ${mark}>checking…</span>`;
  }
  const checked = prices.checkedEmpty.has(name);
  return `<span class="price-chip is-empty is-lookup" ${mark} data-price-lookup="${esc(name)}" title="${
    checked ? "Not on poe.ninja — click to try a single PoE 2 trade lookup" : "No poe.ninja price — click to try PoE 2 trade for this item"
  }">${checked ? "no listing" : "no listing"}</span>`;
}

function paintLivePrices() {
  for (const el of [...document.querySelectorAll("[data-price-for]")]) {
    const html = priceChip(el.dataset.priceFor);
    if (el.outerHTML !== html) el.outerHTML = html;
  }
  paintPriceClock();
  const rate = activeGame() === "poe1" ? activeRates().chaosPerDivine : activeRates().exaltedPerDivine;
  const n = Math.round(Number(rate) || 0);
  if (ui.inspect && n !== overlayRateShown) paintPriceOverlay();
}

function valueHtml(divine) {
  const shown = priceDisplay(divine);
  const name = currencyNameForUnit(shown.unit);
  return `<span class="value-with-icon" ${itemHoverAttr(name)}>${itemIconHtml(name)}${esc(shown.label)}</span>`;
}

function srcLabel(hit) {
  const when = hit?.at ? " · " + formatWhen(hit.at) : "";
  if (hit?.cached) {
    if (hit.source === "trade") return "Last recorded from PoE 2 trade" + when;
    if (hit.source === "scout") return "Last recorded from poe2scout" + when;
    return "Last recorded from poe.ninja" + when;
  }
  if (hit?.source === "trade") return "PoE 2 trade lowest listing";
  if (hit?.source === "scout") return "poe2scout (from PoE 2 trade)";
  if (hit?.source) return hit.source;
  return "poe.ninja floor";
}

function dropValue(drop) {
  const divine = hitDivine(lookupPrice(drop.name));
  if (!Number.isFinite(divine)) return 0;
  return divine * (drop.qty || 1);
}

function logValue(log) {
  return (log.drops || []).reduce((sum, drop) => sum + dropValue(drop), 0);
}

function totalLootValue(logs = state.logs) {
  return logs.reduce((sum, log) => sum + logValue(log), 0);
}

function leagueId() {
  if (state.league) return String(state.league).trim();
  const select = document.getElementById("league-input");
  if (select && !String(select.dataset.leagueSig || "").startsWith("1:")) {
    const fromSelect = select.value?.trim();
    if (fromSelect) return fromSelect;
  }
  return "Conquerors of Wraeclast";
}

function leagueName() {
  const select = document.getElementById("league-input");
  const text = String(select?.selectedOptions?.[0]?.textContent || "").trim();
  if (text) return text;
  return leagueId();
}

function econPrices() {
  return activeGame() === "poe1" ? poe1Prices : prices;
}

function econLeagueName() {
  if (activeGame() === "poe1") {
    const named = String(state.poe1League || "").trim();
    return named || "Standard";
  }
  return leagueId();
}

function econItemTypes() {
  return activeGame() === "poe1" ? POE1_ITEMS : NINJA_ITEMS;
}

function econTypeLabel(type) {
  if (activeGame() === "poe1" && type === "InscribedUltimatum") return "Inscribed Ultimatums";
  if (activeGame() === "poe1" && type === "Logbook") return "Logbooks";
  if (activeGame() === "poe1" && type === "Tome") return "Forbidden Tomes";
  if (activeGame() === "poe1" && POE1_LABELS[type]) return POE1_LABELS[type];
  return NINJA_LABELS[type] || type;
}

function divineWithRates(value, primary, exaltedPerDivine, chaosPerDivine) {
  if (!Number.isFinite(value)) return NaN;
  const unit = tradeUnit(primary);
  if (!unit || unit === "divine") return value;
  if (unit === "exalted") return exaltedPerDivine ? value / exaltedPerDivine : NaN;
  if (unit === "chaos") return chaosPerDivine ? value / chaosPerDivine : NaN;
  return NaN;
}

function poe1LeagueChoices() {
  const current = econLeagueName();
  const choices = poe1LeagueList.length ? poe1LeagueList : [{ id: "Standard", name: "Standard" }];
  return choices.some(league => league.id === current) ? choices : [{ id: current, name: current }, ...choices];
}

function leagueOptionsHtml(choices, current) {
  return choices.map(league => `<option value="${esc(league.id)}"${league.id === current ? " selected" : ""}>${esc(league.name || league.id)}</option>`).join("");
}

function syncLeagueChooser() {
  if (ui.view !== "dash" && activeGame() === "poe1") {
    const choices = poe1LeagueChoices();
    const current = econLeagueName();
    const signature = "1:" + JSON.stringify(choices);
    for (const id of ["league-input", "wealth-poe1-league"]) {
      const select = document.getElementById(id);
      if (!select) continue;
      if (select.dataset.leagueSig !== signature) {
        select.dataset.leagueSig = signature;
        select.innerHTML = leagueOptionsHtml(choices, current);
      }
      select.value = current;
    }
    return;
  }
  const select = document.getElementById("league-input");
  if (!select) return;
  const list = poe2LeagueList;
  const current = leagueId();
  if (list.length) {
    const sig = "2:" + list.map((league) => league.id).join("|");
    if (select.dataset.leagueSig !== sig) {
      select.dataset.leagueSig = sig;
      select.innerHTML = list
        .map((league) => `<option value="${esc(league.id)}">${esc(league.name || league.id)}</option>`)
        .join("");
    }
  } else if (String(select.dataset.leagueSig || "").startsWith("1:") ||
      ![...select.options].some((opt) => opt.value === current)) {
    const id = leagueId();
    select.dataset.leagueSig = "2:" + id;
    select.innerHTML = `<option value="${esc(id)}">${esc(id)}</option>`;
  }
  if ([...select.options].some((opt) => opt.value === current)) select.value = current;
}

function selectPoe1League(next) {
  if (!next || state.poe1League === next) return;
  state.poe1League = next;
  ui.econChart = null;
  ui.wealth = null;
  try { save(); } catch { /* keep the selection for this session */ }
  if (activeGame() !== "poe1") return;
  poe1Prices.league = "";
  poe1Prices.fetchedAt = 0;
  poe1Prices.attemptLeague = "";
  poe1Prices.status = "idle";
  publishWealthLive();
  render();
  schedulePoe1StashRetry();
}

let overlayRateShown = 0;
let overlayRateOpen = false;

function overlayRateCardHtml() {
  const rates = activeRates();
  if (!(rates.exaltedPerDivine > 0) && !(rates.chaosPerDivine > 0)) {
    return `<div class="price-overlay-rate-card"><p class="muted">${
      rates.status === "loading" ? "Checking prices…" : "Check prices in the header to fill conversions."
    }</p></div>`;
  }
  const cols = convertUnits();
  const rows = convertSteps("divine")
    .map(
      (amount) =>
        `<tr>${cols.map((unit) => `<td>${esc(formatAmount(amountFromDivine(amount, unit), unit))}</td>`).join("")}</tr>`
    )
    .join("");
  return `<div class="price-overlay-rate-card"><table class="rate-table"><thead><tr>${cols
    .map((unit) => `<th>${esc(unitLabel(unit))}</th>`)
    .join("")}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

function overlayBarHtml(showTradeRate = false, preview = false) {
  const poe1 = activeGame() === "poe1";
  const n = Math.round(Number(poe1 ? activeRates().chaosPerDivine : activeRates().exaltedPerDivine) || 0);
  overlayRateShown = n;
  const quote = poe1 ? "chaos" : "exalted";
  const title = n > 0 ? "1 divine → " + n + " " + quote : "Conversions";
  const rate = `<span class="price-overlay-rate-wrap"><button type="button" class="price-overlay-rate${n > 0 ? "" : " is-empty"}" data-overlay-rate title="${esc(title)}" aria-label="${esc(title)}">${itemIconHtml("Divine Orb", "xs")}<span>1</span><svg class="price-overlay-swap" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M2 5h9.6L9.8 3.2 11 2l4 4-4 4-1.2-1.2L11.6 7H2V5zm12 6H4.4l1.8 1.8L5 14l-4-4 4-4 1.2 1.2L4.4 9H14v2z"/></svg><span>${n > 0 ? n : "—"}</span>${itemIconHtml(poe1 ? "Chaos Orb" : "Exalted Orb", "xs")}</button>${overlayRateCardHtml()}</span>`;
  const close = preview || overlayClickAway() ? "" : '<button type="button" class="price-overlay-x" data-close-inspect aria-label="Close">×</button>';
  const league = leagueName();
  return `<div class="price-overlay-bar"><div class="price-overlay-bar-left">${rate}<span class="price-overlay-league" title="${esc(league)}" aria-label="${esc(league)}">${esc(league)}</span>${showTradeRate ? overlayTradeRateHtml() : ""}</div><div class="price-overlay-bar-actions">${close}</div></div>`;
}

function catalogNames() {
  const names = new Set();
  if (typeof SEARCH_ITEMS !== "undefined") {
    SEARCH_ITEMS.forEach((item) => names.add(typeof item === "string" ? item : item?.name));
  }
  allBosses().forEach((boss) => (boss.uniques || []).forEach((item) => names.add(item.name)));
  return [...names].filter(Boolean);
}

function linkCatalogPrices() {
  const priced = [];
  const seen = new Set();
  for (const hit of prices.byName.values()) {
    if (!pricedHit(hit) || !hit.name || seen.has(hit.name) || isRuneforgedUniqueName(hit.name)) continue;
    seen.add(hit.name);
    priced.push(hit);
  }
  for (const name of catalogNames()) {
    if (pricedHit(lookupPrice(name))) continue;
    const want = foldKey(name).replace(/ support$/, "");
    const wantSlug = typeof slug === "function" ? slug(name) : "";
    const hit = priced.find((row) => {
      if (isRuneforgedUniqueName(row.name)) return false;
      const got = foldKey(row.name).replace(/ support$/, "");
      return got === want || (wantSlug && typeof slug === "function" && slug(row.name) === wantSlug);
    });
    if (hit) rememberPrice(name, hit.divine, hit.listings, hit.icon, hit.amount, hit.unit);
  }
}

const PRICE_REFRESH_MS = 60 * 60 * 1000;
const PRICE_RETRY_MS = 3 * 60 * 1000;
let catalogDiskStore = { version: 3, leagues: {} };

function uniquePricedHits(map = prices.byName) {
  const rows = [];
  const seen = new Set();
  for (const hit of map.values()) {
    if (!hit?.name || seen.has(hit.name) || !pricedHit(hit)) continue;
    seen.add(hit.name);
    rows.push({
      name: hit.name,
      divine: hit.divine,
      maxDivine: hit.maxDivine,
      amount: hit.amount,
      maxAmount: hit.maxAmount,
      unit: hit.unit,
      listings: hit.listings || 0,
      icon: hit.icon || "",
      source: hit.source || "ninja",
      at: hit.at || 0,
      cached: !!hit.cached,
    });
  }
  return rows;
}

function sparkLen(spark) {
  return sparkPoints(spark?.data).length;
}

function mergeSpark(a, b) {
  if (!a) return b;
  if (!b) return a;
  if (b.change === null) return b;
  const pick = sparkLen(b) > sparkLen(a) ? b : a;
  const change = Number.isFinite(Number(b?.change)) ? Number(b.change) : Number(a?.change);
  return {
    change: Number.isFinite(change) ? change : 0,
    data: Array.isArray(pick?.data) ? pick.data : [],
  };
}

function mergeTableRows(oldRows, newRows) {
  const map = new Map();
  const keyOf = row => JSON.stringify([row.type || "", row.ninjaId ?? "", priceKey(row.name),
    row.baseType || "", !!row.corrupted, row.variant || ""]);
  for (const row of oldRows || []) {
    if (!row?.name) continue;
    map.set(keyOf(row), row);
  }
  for (const row of newRows || []) {
    if (!row?.name) continue;
    const key = keyOf(row);
    const prev = map.get(key);
    if (!prev) {
      map.set(key, row);
      continue;
    }
    map.set(key, { ...prev, ...row, spark: mergeSpark(prev.spark, row.spark) });
  }
  return [...map.values()];
}

function mergeTables(prev, next) {
  if (!next || !Object.keys(next).length) return prev && typeof prev === "object" ? prev : {};
  if (!prev || !Object.keys(prev).length) return next;
  const out = { ...prev };
  for (const [type, rows] of Object.entries(next)) {
    out[type] = mergeTableRows(prev[type], rows);
  }
  return out;
}

function compactSpark(spark, mode = "short") {
  const change = Number(spark?.change);
  const compactChange = spark?.change != null && Number.isFinite(change) ? Number(change.toFixed(4)) : null;
  if (mode === "bare" || mode === "change") return { change: compactChange, data: [] };
  const data = Array.isArray(spark?.data) ? spark.data.slice(-14) : [];
  return {
    change: compactChange,
    data: data.map((v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(Number(v).toFixed(3)))),
  };
}

function compactPriceTables(tables = prices.tables, sparkMode = "short") {
  const out = {};
  for (const [type, rows] of Object.entries(tables || {})) {
    if (!Array.isArray(rows) || !rows.length) continue;
    out[type] = rows.map((row) => {
      const next = {
        name: row.name,
        divine: row.divine,
        amount: row.amount,
        unit: row.unit,
        listings: row.listings,
        sampleCount: row.sampleCount,
        baseType: row.baseType || "",
        variant: row.variant,
        marketAt: row.marketAt,
        lowConfidence: row.lowConfidence,
        detailsId: row.detailsId,
        ninjaId: row.ninjaId,
        kind: row.kind,
        type: row.type || type,
        spark: compactSpark(row.spark, sparkMode),
        corrupted: row.corrupted,
      };
      if (sparkMode !== "bare") next.icon = row.icon || "";
      return next;
    });
  }
  return out;
}

function priceStoreHasData(entry) {
  if (!entry) return false;
  if (Array.isArray(entry.items) && entry.items.length) return true;
  return Object.values(entry.tables || {}).some((rows) => Array.isArray(rows) && rows.length);
}

function prunePriceLeagues(leagues, keep = 6) {
  const entries = Object.entries(leagues || {});
  if (entries.length <= keep) return Object.fromEntries(entries);
  const weight = (entry) => {
    const items = entry[1]?.items?.length || 0;
    const tables = Object.values(entry[1]?.tables || {}).reduce((n, rows) => n + (rows?.length || 0), 0);
    return items + tables;
  };
  const current = leagueId();
  entries.sort((a, b) => Number(b[0] === current) - Number(a[0] === current) ||
    (b[1]?.fetchedAt || 0) - (a[1]?.fetchedAt || 0) || weight(b) - weight(a));
  return Object.fromEntries(entries.slice(0, keep));
}

function compactPriceHit(hit) {
  return {
    name: hit.name,
    divine: hit.divine,
    maxDivine: hit.maxDivine,
    amount: hit.amount,
    maxAmount: hit.maxAmount,
    unit: hit.unit,
    listings: hit.listings || 0,
    icon: hit.icon || "",
    source: hit.source || "ninja",
    at: hit.at || 0,
    cached: true,
  };
}

function catalogNameSet() {
  const names = new Set();
  for (const name of catalogNames()) names.add(priceKey(name));
  for (const name of dashboardPriceNames()) names.add(priceKey(name));
  return names;
}

function catalogPriceRows() {
  const names = new Set([...catalogNames(), ...dashboardPriceNames()]);
  const rows = [];
  const seen = new Set();
  for (const name of names) {
    const hit = lookupPrice(name);
    if (!pricedHit(hit) || !hit.name || seen.has(hit.name)) continue;
    seen.add(hit.name);
    rows.push(compactPriceHit(hit));
  }
  return rows;
}

function mergePriceRows(oldRows, newRows) {
  const map = new Map();
  const put = (row) => {
    if (!row?.name) return;
    const key = priceKey(row.name);
    const prev = map.get(key);
    if (!prev) {
      map.set(key, { ...row });
      return;
    }
    if (row.source === "ninja" && pricedHit(row)) {
      map.set(key, { ...prev, ...row });
      return;
    }
    if (prev.source === "ninja" && pricedHit(prev) && row.source !== "ninja") {
      if (row.icon && !prev.icon) prev.icon = row.icon;
      return;
    }
    map.set(key, { ...prev, ...row });
  };
  (oldRows || []).forEach(put);
  (newRows || []).forEach(put);
  return [...map.values()];
}

function mergeLeagueEntry(prev, next) {
  if (prev?.league && next?.league && prev.league !== next.league) return next;
  if (!prev || !priceStoreHasData(prev)) return next;
  if (!next || !priceStoreHasData(next)) return prev;
  return {
    ...prev,
    ...next,
    items: mergePriceRows(prev.items, next.items),
    tables: mergeTables(prev.tables, next.tables),
    empty: [...new Set([...(prev.empty || []), ...(next.empty || [])])],
    fetchedAt: Math.max(Number(prev.fetchedAt) || 0, Number(next.fetchedAt) || 0),
    exaltedPerDivine: Number(next.exaltedPerDivine) || Number(prev.exaltedPerDivine) || 0,
    chaosPerDivine: Number(next.chaosPerDivine) || Number(prev.chaosPerDivine) || 0,
  };
}

function catalogCacheEntry() {
  const league = prices.league || leagueId();
  const items = uniquePricedHits();
  return {
    league,
    fetchedAt: prices.fetchedAt || 0,
    nextAt: prices.nextAt || 0,
    primary: prices.primary,
    exaltedPerDivine: prices.exaltedPerDivine,
    chaosPerDivine: prices.chaosPerDivine,
    items: items.length ? items : catalogPriceRows(),
    empty: [...prices.checkedEmpty],
  };
}

function selectedLeagueDump(leagues) {
  const league = leagueId();
  const entry = leagues?.[league];
  return entry && (!entry.league || entry.league === league) ? entry : null;
}

// Replace the bag on a switch. Its identity also rejects late A → B → A responses.
function selectPoe2Prices() {
  const league = leagueId();
  if (prices.league === league) return;
  const previous = prices.league;
  clearTimeout(persistPricesSoon.timer);
  prices = emptyPoe2Prices(league);
  poe2EconRowsCache.clear();
  bustPriceLookup();
  if (previous && activeGame() === "poe2") {
    const drop = inspectTarget()?.drop;
    if (drop) {
      delete drop.quote;
      delete drop.quoting;
      drop.quoteTried = false;
    }
  }
}

function applyCatalogRows(rows, extra = {}) {
  const list = rows || [];
  for (const row of list) {
    if (!row?.name || !pricedHit(row) || shouldSkipRuneforgedPriceRow(row, list)) continue;
    const prev = lookupPrice(row.name);
    if (pricedHit(prev) && !prev.cached && extra.cached) continue;
    if (pricedHit(prev) && prev.source === "ninja" && row.source !== "ninja" && extra.cached) continue;
    const replace = !pricedHit(prev) || row.source === "ninja";
    rememberPrice(row.name, row.divine, row.listings, row.icon, row.amount, row.unit, row.source, replace);
    stampPriceHit(row.name, {
      at: row.at || extra.at || 0,
      cached: extra.cached != null ? extra.cached : true,
      // Never restore a blended maxDivine from cache (plain + Runemastered).
      maxDivine: replace ? row.divine : row.maxDivine,
      maxAmount: replace ? row.amount : row.maxAmount,
      source: row.source,
    });
  }
}

function restoreCatalogPrices(oldMap) {
  if (!oldMap?.size) return;
  const catalog = catalogNameSet();
  const seen = new Set();
  for (const hit of oldMap.values()) {
    if (!hit?.name || !pricedHit(hit) || seen.has(hit.name)) continue;
    seen.add(hit.name);
    const inCatalog = lookupKeys(hit.name).some((key) => catalog.has(key) || catalog.has(priceKey(key)));
    if (!inCatalog && hit.source !== "trade") continue;
    if (pricedHit(lookupPrice(hit.name))) continue;
    applyCatalogRows([hit], { cached: true, at: hit.at });
  }
}

function readBossPriceStore() {
  try {
    const dump = JSON.parse(localStorage.getItem(BOSS_PRICE_CACHE_KEY) || "null");
    if (dump?.leagues && typeof dump.leagues === "object") return { version: 3, leagues: dump.leagues };
  } catch {
    /* ignore */
  }
  return { version: 3, leagues: {} };
}

// Match the desktop price-cache-set limit. Trim only serialized copies.
function priceDiskJson(store) {
  const limit = 2_000_000;
  const json = JSON.stringify(store);
  if (json.length <= limit) return json;
  const current = leagueId();
  const entry = selectedLeagueDump(store.leagues);
  if (!entry) return null;
  const pack = data => JSON.stringify({ version: store.version, leagues: { [current]: data } });
  const single = pack(entry);
  if (single.length <= limit) return single;
  const items = (entry.items || []).map(({ icon, ...row }) => row);
  const bare = pack({ ...entry, items, tables: compactPriceTables(entry.tables || {}, "bare") });
  if (bare.length <= limit) return bare;
  // A partial catalog may be displayed offline but must not suppress a refresh.
  const minimal = pack({ ...entry, fetchedAt: 0, nextAt: 0, items, tables: {}, empty: [] });
  return minimal.length <= limit ? minimal : null;
}

function writePriceDisk(store) {
  catalogDiskStore = store;
  // Keep the browser's backup within the same limit as the native copy.
  let json;
  try {
    json = priceDiskJson(store);
    if (!json) return;
    localStorage.setItem(BOSS_PRICE_CACHE_KEY, json);
  } catch {
    /* quota — disk still gets a copy */
  }
  if (json && window.chrome?.webview) {
    try {
      chrome.webview.postMessage({ type: "price-cache-set", id: uid(), json });
    } catch {
      /* native host not ready */
    }
  }
}

function persistCatalogCache() {
  const entry = catalogCacheEntry();
  const local = readBossPriceStore();
  const diskLeagues = catalogDiskStore?.leagues && typeof catalogDiskStore.leagues === "object" ? catalogDiskStore.leagues : {};
  const prev = local.leagues?.[entry.league] || diskLeagues[entry.league];
  if (!entry.items.length && !entry.exaltedPerDivine && !prices.fetchedAt) {
    if (priceStoreHasData(prev)) return;
    return;
  }
  const merged = mergeLeagueEntry(prev, entry);
  if (!priceStoreHasData(merged)) return;
  const leagues = prunePriceLeagues({ ...local.leagues, ...diskLeagues, [entry.league]: merged });
  writePriceDisk({ version: 3, leagues });
}

function persistEconomyDisk(entry) {
  if (!entry?.tables || !Object.keys(entry.tables).length) return;
  const local = readBossPriceStore();
  const diskLeagues = catalogDiskStore?.leagues && typeof catalogDiskStore.leagues === "object" ? catalogDiskStore.leagues : {};
  const prev = local.leagues?.[entry.league] || diskLeagues[entry.league];
  const merged = mergeLeagueEntry(prev, entry);
  if (!priceStoreHasData(merged)) return;
  writePriceDisk({ version: 3, leagues: prunePriceLeagues({ ...local.leagues, ...diskLeagues, [entry.league]: merged }) });
}

function hydrateFromDump(dump, cached = true) {
  if (!dump || (dump.league && dump.league !== leagueId())) return false;
  if (prices.fetchedAt && !(Number(dump.fetchedAt) >= prices.fetchedAt)) return false;
  const items = Array.isArray(dump.items) ? dump.items : [];
  const tables = dump.tables && typeof dump.tables === "object" ? dump.tables : {};
  const tableRows = Object.values(tables).flatMap((rows) => (Array.isArray(rows) ? rows : []));
  const hasItems = items.length > 0 || tableRows.some((row) => pricedHit(row));
  if (!hasItems && !(Number(dump.exaltedPerDivine) > 0) && !Object.keys(tables).length) return false;
  if (Object.keys(tables).length) prices.tables = mergeTables(prices.tables, tables);
  if (dump.primary) prices.primary = dump.primary;
  if (Number(dump.exaltedPerDivine) > 0) prices.exaltedPerDivine = Number(dump.exaltedPerDivine);
  if (Number(dump.chaosPerDivine) > 0) prices.chaosPerDivine = Number(dump.chaosPerDivine);
  if (dump.league) prices.league = dump.league;
  if (Number(dump.fetchedAt) > (prices.fetchedAt || 0)) prices.fetchedAt = Number(dump.fetchedAt);
  prices.nextAt = ninjaNextAt(prices.fetchedAt);
  prices.cached = true;
  if (prices.status !== "loading") prices.status = "ready";
  prices.error = "";
  if (Array.isArray(dump.empty)) dump.empty.forEach((name) => prices.checkedEmpty.add(name));
  applyCatalogRows(items.length ? items : tableRows, { cached });
  collapseRuneforgedBlendedPrices();
  return true;
}

function stampPriceHit(name, extra) {
  if (!name) return;
  for (const key of lookupKeys(name)) {
    const hit = prices.byName.get(key);
    if (!hit) continue;
    if (extra.at != null) hit.at = extra.at;
    if (extra.cached != null) hit.cached = extra.cached;
    if (Number.isFinite(extra.maxDivine)) hit.maxDivine = extra.maxDivine;
    if (Number.isFinite(extra.maxAmount)) hit.maxAmount = extra.maxAmount;
    if (extra.source) hit.source = extra.source;
  }
}

function applyPriceRow(row, extra = {}) {
  if (!row?.name || shouldSkipRuneforgedPriceRow(row, extra.siblings)) return;
  rememberPrice(row.name, row.divine, row.listings, row.icon, row.amount, row.unit, row.source, true);
  stampPriceHit(row.name, {
    at: row.at || extra.at || 0,
    cached: extra.cached != null ? extra.cached : !!row.cached,
    maxDivine: row.divine,
    maxAmount: row.amount,
    source: row.source,
  });
}

function readPriceStore() {
  try {
    const dump = JSON.parse(localStorage.getItem(PRICE_CACHE_KEY) || "null");
    if (!dump) return { version: 2, leagues: {} };
    if (Array.isArray(dump.items)) {
      const league = dump.league;
      if (!league) return { version: 2, leagues: {} };
      return { version: 2, leagues: { [league]: dump } };
    }
    return { version: 2, leagues: dump.leagues && typeof dump.leagues === "object" ? dump.leagues : {} };
  } catch {
    return { version: 2, leagues: {} };
  }
}

function persistPrices() {
  const league = prices.league || leagueId();
  const items = uniquePricedHits();
  const catalogItems = catalogPriceRows();
  const store = readPriceStore();
  const liveHasTables = Object.values(prices.tables || {}).some((rows) => Array.isArray(rows) && rows.length);
  if (!items.length && !catalogItems.length && !liveHasTables && priceStoreHasData(store.leagues[league])) {
    persistCatalogCache();
    return;
  }
  const base = {
    league,
    fetchedAt: prices.fetchedAt || 0,
    nextAt: prices.nextAt || 0,
    primary: prices.primary,
    exaltedPerDivine: prices.exaltedPerDivine,
    chaosPerDivine: prices.chaosPerDivine,
    empty: [...prices.checkedEmpty],
  };
  const attempts = [
    { items, sparkMode: "short" },
    { items, sparkMode: "change" },
    { items, sparkMode: "bare" },
    { items, sparkMode: "none" },
    { items: catalogItems, sparkMode: "none" },
  ];
  let sparkEntry = null;
  for (const attempt of attempts) {
    const entry = {
      ...base,
      items: attempt.items,
      tables: attempt.sparkMode === "none" ? {} : compactPriceTables(prices.tables, attempt.sparkMode),
    };
    if (attempt.sparkMode === "short") sparkEntry = entry;
    // Merging a compact retry with the original would reintroduce oversized charts.
    const leagues = attempt.sparkMode === "short"
      ? prunePriceLeagues({ ...store.leagues, [league]: mergeLeagueEntry(store.leagues[league], entry) })
      : { [league]: attempt.sparkMode === "none" ? { ...entry, fetchedAt: 0, nextAt: 0 } : entry };
    try {
      localStorage.setItem(PRICE_CACHE_KEY, JSON.stringify({ version: 2, leagues }));
      break;
    } catch {
      /* quota — try a smaller payload */
    }
  }
  if (sparkEntry && liveHasTables) persistEconomyDisk(sparkEntry);
  else persistCatalogCache();
}

function persistPricesSoon() {
  clearTimeout(persistPricesSoon.timer);
  persistPricesSoon.timer = setTimeout(persistPrices, 400);
}

function hydrateBossPriceCache() {
  const store = readBossPriceStore();
  const dump = selectedLeagueDump(store.leagues);
  return hydrateFromDump(dump, true);
}

function hydratePriceCache() {
  selectPoe2Prices();
  try {
    const store = readPriceStore();
    const dump = selectedLeagueDump(store.leagues);
    if (priceStoreHasData(dump)) {
      const items = Array.isArray(dump.items) ? dump.items : [];
      const tables = dump.tables && typeof dump.tables === "object" ? dump.tables : {};
      const tableRows = Object.values(tables).flatMap((rows) => (Array.isArray(rows) ? rows : []));
      if (!prices.byName.size) {
        prices.tables = mergeTables(prices.tables, tables);
        bustPriceLookup();
        prices.primary = dump.primary || "divine";
        prices.exaltedPerDivine = Number(dump.exaltedPerDivine) || 0;
        prices.chaosPerDivine = Number(dump.chaosPerDivine) || 0;
        prices.league = dump.league || leagueId();
        prices.fetchedAt = Number(dump.fetchedAt) || 0;
        prices.nextAt = ninjaNextAt(prices.fetchedAt);
        prices.cached = true;
        if (prices.status !== "loading") prices.status = "ready";
        prices.error = "";
        prices.checkedEmpty = new Set(Array.isArray(dump.empty) ? dump.empty : []);
        const sourceRows = items.length ? items : tableRows;
        for (const row of sourceRows) applyPriceRow(row, { cached: true, siblings: sourceRows });
      } else {
        hydrateFromDump(dump, true);
      }
    }
    hydrateBossPriceCache();
    linkCatalogPrices();
    collapseRuneforgedBlendedPrices();
    return prices.byName.size > 0;
  } catch {
    return hydrateBossPriceCache() || prices.byName.size > 0;
  }
}

async function hydratePriceDisk() {
  if (!window.chrome?.webview) return prices.byName.size > 0;
  const target = prices;
  const priorStore = catalogDiskStore;
  try {
    const dump = await webviewJson({ type: "price-cache-get" }, 8000, "price cache timed out");
    if (prices !== target || priorStore !== catalogDiskStore) return prices.byName.size > 0;
    if (dump?.leagues && typeof dump.leagues === "object") catalogDiskStore = { version: 3, leagues: dump.leagues };
    const entry = selectedLeagueDump(dump?.leagues);
    if (hydrateFromDump(entry, true)) {
      linkCatalogPrices();
      paintLivePrices();
      return true;
    }
  } catch {
    /* local cache still stands */
  }
  return prices.byName.size > 0;
}

function restoreCachedMisses(oldMap) {
  if (!oldMap?.size) return;
  const fresh = new Set();
  for (const hit of prices.byName.values()) {
    if (hit?.name) fresh.add(priceKey(hit.name));
  }
  const seen = new Set();
  for (const hit of oldMap.values()) {
    if (!hit?.name || seen.has(hit.name) || !pricedHit(hit)) continue;
    seen.add(hit.name);
    if (fresh.has(priceKey(hit.name)) || pricedHit(lookupPrice(hit.name))) continue;
    applyPriceRow(hit, { cached: true, at: hit.at || prices.fetchedAt });
  }
}

function restoreCachedTables(oldTables) {
  if (!oldTables) return;
  prices.tables = mergeTables(oldTables, prices.tables);
}

function formatCountdown(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m + ":" + String(s).padStart(2, "0");
}

function ninjaLiveLabel() {
  if (prices.status === "loading") return "live check";
  const due = prices.nextAt || ninjaNextAt();
  if (!due) return "live on the hour";
  const ms = due - Date.now();
  if (ms <= 0) return "live · next soon";
  return "live · next " + formatCountdown(ms);
}

function paintPriceClock() {
  const el = document.getElementById("price-clock-time");
  const clock = document.getElementById("price-clock");
  if (clock) {
    clock.title = "poe.ninja updates on the hour. Click to refresh now. Currency overlays use poe.ninja; equipment checks use PoE 2 trade.";
  }
  const live = document.getElementById("econ-live");
  if (live) {
    const liveBag = ui.view === "econ" && activeGame() === "poe1" ? poe1Prices : prices;
    const label = liveBag.status === "loading" ? "Updating prices" : liveBag.error ? "Price update failed. Click to retry."
      : liveBag === poe1Prices ? "Prices checked every 15 minutes. Click to refresh." : "Prices update hourly. Click to refresh.";
    live.classList.toggle("is-error", !!liveBag.error && liveBag.status !== "loading");
    live.parentElement.title = label;
    live.parentElement.setAttribute("aria-label", label);
  }
  maybeRefreshNinja();
  maybeRefreshPoe1();
  if (!el) return;
  let text = ninjaLiveLabel();
  if (prices.status === "loading") text = "live check";
  else if (prices.filling) {
    const total = prices.gapTotal || 0;
    const done = Math.min(prices.gapDone || 0, total);
    text = total ? `Boss prices ${done}/${total}` : "Checking listings…";
    if (tradeWaiting()) text += " · waiting";
  } else if (prices.looking.size) text = `Listings ${prices.looking.size}…`;
  if (el.textContent !== text) el.textContent = text;
}

function startPriceClock() {
  if (startPriceClock.started) return;
  startPriceClock.started = true;
  paintPriceClock();
  setInterval(paintPriceClock, 1000);
}

async function refreshPrices(force = false, cardsOnly = false) {
  selectPoe2Prices();
  const target = prices;
  if (prices.status === "loading" || prices.filling) {
    if (force) showToast("Already checking poe.ninja prices.");
    return;
  }
  const league = leagueId();
  if (cardsEnabled()) cardPriceStart();
  let snapshot;
  prices.status = "loading";
  prices.error = "";
  paintPriceClock();
  try {
    const q = encodeURIComponent(league);
    const currency = await ninjaFetch(`/poe2/api/economy/exchange/current/overview?league=${q}&type=Currency`, true);
    if (cardsOnly && !cardsEnabled()) { target.status = "idle"; return; }
    if (target !== prices || league !== leagueId()) return;
    if (!Array.isArray(currency?.lines) || !currency.lines.length) throw new Error("No currency prices returned");
    const exchangeTypes = cardsOnly ? [] : NINJA_EXCHANGE.filter((type) => type !== "Currency");
    const rest = await Promise.all([
      ...exchangeTypes.map((type) =>
        ninjaFetch(`/poe2/api/economy/exchange/current/overview?league=${q}&type=${type}`, true)
          .then((data) => ({ type, data }))
          .catch(() => null)
      ),
      ...(cardsOnly ? cardFeedTypes : NINJA_ITEMS).map((type) =>
        ninjaFetch(`/poe2/api/economy/stash/current/item/overview?league=${q}&type=${type}`, true)
          .then((data) => ({ type, data, items: true }))
          .catch(() => null)
      ),
    ]);
    if (target !== prices || league !== leagueId()) return;
    // Take the snapshot after I/O so a concurrent disk load survives a bad response.
    // Ingestion below is synchronous and writes to fresh maps.
    snapshot = { ...prices };
    prices.byName = new Map();
    prices.tables = {};
    prices.history = {};
    poe2EconRowsCache.clear();
    bustPriceLookup();
    prices.primary = "divine";
    prices.exaltedPerDivine = 0;
    prices.chaosPerDivine = 0;
    ingestExchange(currency, "Currency");
    if (!prices.tables.Currency.some(row => row.divine > 0)) throw new Error("No usable currency prices returned");
    rest.filter(Boolean).forEach((pack) => {
      if (!Array.isArray(pack.data?.lines)) return;
      if (pack.items) ingestItems(pack.data, pack.type);
      else ingestExchange(pack.data, pack.type);
    });
    if (!prices.byName.size) throw new Error("No poe.ninja prices returned");
    // Check the new response before merging old rows. An offline category
    // must not acquire today's timestamp or create hundreds of trade gaps.
    if (cardsEnabled() && !completeCardFeed(prices)) throw new Error("Incomplete card prices");
    if (!cardsOnly) {
      restoreCachedMisses(snapshot.byName);
      restoreCachedTables(snapshot.tables);
      restoreCatalogPrices(snapshot.byName);
      linkCatalogPrices();
    }
    prices.league = league;
    prices.retryAt = 0;
    prices.fetchedAt = Date.now();
    prices.nextAt = ninjaNextAt(prices.fetchedAt);
    prices.cached = false;
    prices.status = "ready";
    prices.checkedEmpty = new Set();
    snapshot = null;
    if (cardsOnly) persistCardFeed();
    if (!cardsOnly) {
      persistPrices();
      prefetchMissingIcons();
    }
  } catch (err) {
    if (target !== prices || league !== leagueId()) return;
    if (snapshot) {
      Object.assign(prices, snapshot);
      bustPriceLookup();
    }
    prices.error = err.message || "Could not reach poe.ninja";
    prices.retryAt = Date.now() + PRICE_RETRY_MS;
    prices.nextAt = prices.retryAt;
    prices.cached = prices.byName.size > 0;
    prices.status = prices.cached ? "ready" : "error";
  }
  paintPriceClock();
  render();
}

const poe1WatchCache = new Map();
const POE1_WATCH_TYPES = { card: "DivinationCard", divination: "DivinationCard", currency: "Currency",
  fragment: "Fragment", essence: "Essence", oils: "Oil", delirium: "DeliriumOrb", threads: "Thread",
  gem: "SkillGem", logbook: "Logbook", sanctum: "Tome" };

function watchType(row) {
  if (row.category === "delve") return /resonator/i.test(row.name) ? "Resonator" : "Fossil";
  return POE1_WATCH_TYPES[row.category] || "";
}

function marketSpark(values) {
  const first = values.find(value => Number.isFinite(value) && value > 0);
  const data = values.map(value => first && Number.isFinite(value) && value > 0 ? 100 * (value / first - 1) : null);
  const points = sparkPoints(data);
  return { data, change: points.at(-1)?.v ?? 0 };
}

function poe1WatchExchangeSpark(item) {
  const pair = item[item.price?.source];
  const history = Array.isArray(pair?.history7D) ? pair.history7D : [];
  const points = history.map(point => [Date.parse(point?.date) / 86400000, Number(point?.meanPrice)])
    .filter(([day, price]) => Number.isInteger(day) && Number.isFinite(price) && price > 0);
  if (!points.length) return marketSpark([]);
  const newest = Math.max(...points.map(([day]) => day));
  const byDay = new Map(points);
  return marketSpark(Array.from({ length: 7 }, (_, i) => byDay.get(newest - 6 + i)));
}

function poe1WatchImbuedGem(item) {
  return item?.category === "gem" && /\([^)]+\)/.test(item.name || "");
}

function poe1MarketKey(row) {
  if (row.type === "InscribedUltimatum" && row.ultimatum) return poe1UltimatumKey(row.ultimatum);
  const key = [row.type, priceKey(row.name)];
  if (row.type === "SkillGem") key.push(Number(row.gemLevel) || null, Number(row.gemQuality) || 0, !!row.corrupted);
  if (row.type === "ImbuedGem") key.push(priceKey(row.variant));
  return JSON.stringify(key);
}

function watchPriceRows(compact, exchange, inscribed, rate) {
  const rows = new Map();
  const add = row => { if (row.type && row.amount > 0 && Number.isFinite(row.amount)) rows.set(poe1MarketKey(row), row); };
  for (const item of compact?.items || []) {
    if (item.lowConfidence || !item.name) continue;
    const type = watchType(item);
    if (type === "SkillGem" && (poe1WatchImbuedGem(item) || !(Number(item.gemLevel) > 0))) continue;
    const history = Array.isArray(item.sevenDaysHistory) ? item.sevenDaysHistory : item.history;
    add({ name: item.name, type, amount: Number(item.mean), unit: "chaos", source: "poe.watch",
      divine: rate > 0 ? Number(item.mean) / rate : NaN, icon: ninjaIcon(item.icon), listings: item.daily || 0,
      gemLevel: type === "SkillGem" ? item.gemLevel : undefined,
      gemQuality: type === "SkillGem" ? item.gemQuality : undefined, corrupted: !!item.gemIsCorrupted,
      kind: "watch", ninjaId: "watch-" + item.id,
      spark: marketSpark(Array.isArray(history) ? history.slice(-7).map(Number) : []) });
  }
  // Prefer recent exchange activity to stash listings for fungible items.
  for (const item of exchange?.items || []) {
    const price = item.price;
    if (!price || price.lowConfidence || !item.name) continue;
    const type = watchType(item);
    if (type === "SkillGem") continue;
    add({ name: item.name, type, amount: Number(price.chaos), unit: "chaos", source: "poe.watch",
      divine: rate > 0 ? Number(price.chaos) / rate : NaN, icon: ninjaIcon(item.icon),
      kind: "watch", ninjaId: "watch-" + item.id, listings: 0,
      spark: poe1WatchExchangeSpark(item) });
  }
  for (const item of Array.isArray(inscribed) ? inscribed : []) {
    if (item.low_confidence || !item.sacrifice || !item.reward) continue;
    const ultimatum = { challenge: item.challenge, sacrifice: item.sacrifice, sacrificeAmount: item.sacrifice_amount,
      reward: item.reward, rewardAmount: item.reward_amount };
    const key = poe1UltimatumKey(ultimatum);
    if (!key) continue;
    add({ name: `${item.sacrifice} ${item.sacrifice_amount} → ${item.reward} ${item.reward_amount} (${item.challenge})`,
      type: "InscribedUltimatum", amount: Number(item.mean), unit: "chaos", source: "poe.watch",
      divine: rate > 0 ? Number(item.mean) / rate : NaN, kind: "watch", listings: item.active_listing_count || 0,
      lowConfidence: !(item.active_listing_count >= 5),
      ultimatum, ninjaId: "watch-inscribed-" + key,
      spark: { data: [], change: 0 } });
  }
  return [...rows.values()];
}

async function loadPoe1Watch(league, force = false) {
  const cached = poe1WatchCache.get(league);
  if (!force && cached && Date.now() - cached.at < (cached.failed ? 300000 : POE1_PRICE_REFRESH_MS)) return cached.promise;
  const entry = { at: Date.now(), failed: false };
  entry.promise = Promise.allSettled(["compact", "exchange", "inscribed"].map(kind => {
    if (window.chrome?.webview) return webviewJson({ type: "poe1-watch", league, kind, bust: force }, 60000, "poe.watch timed out");
    const path = kind === "exchange" ? "exchange/ratios" : kind;
    return fetch(`https://api.poe.watch/${path}?league=${encodeURIComponent(league)}${kind === "exchange" ? "&game=poe1" : ""}`)
      .then(r => { if (!r.ok) throw Error("poe.watch " + r.status); return r.json(); });
  })).then(results => {
    entry.failed = results.some(r => r.status === "rejected");
    return { data: results.map(r => r.status === "fulfilled" ? r.value : null), partial: entry.failed };
  });
  poe1WatchCache.set(league, entry);
  return entry.promise;
}

function mergePoe1Watch(data) {
  poe1Prices.wealthIndex = null;
  poe1Prices.beastNames = null;
  poe1EconRowsCache.clear();
  if (Array.isArray(data[1]?.items)) {
    const cards = data[1].items.filter(item => item?.category === "card" && item.name);
    poe1Prices.cardExchangePairs = new Map(cards.map(({ name, chaos, divine }) => [priceKey(name), { chaos, divine }]));
  }
  const primary = new Map();
  const exchangeNames = new Map();
  const primaryRows = Object.values(poe1Prices.tables).flat();
  for (const row of primaryRows) {
    if (!Number.isFinite(row.divine)) row.divine = divineWithRates(row.amount, row.unit, poe1Prices.exaltedPerDivine, poe1Prices.chaosPerDivine);
    if (!(row.amount > 0)) continue;
    primary.set(poe1MarketKey(row), row);
    if (row.kind === "exchange") exchangeNames.set(priceKey(row.name), row);
    if (POE1_EXCHANGE.includes(row.type) && row.divine > 0) poe1Prices.exchangeValues.set(priceKey(row.name), row.divine);
  }
  for (const row of watchPriceRows(...data, poe1Prices.chaosPerDivine)) {
    const key = poe1MarketKey(row);
    const previous = primary.get(key) || (POE1_EXCHANGE.includes(row.type) ? exchangeNames.get(priceKey(row.name)) : null);
    if (previous) {
      if (sparkPoints(previous.spark?.data).length < 2 && sparkPoints(row.spark?.data).length >= 2) previous.spark = row.spark;
      continue;
    }
    (poe1Prices.tables[row.type] ??= []).push(row);
    primary.set(key, row);
    if (POE1_EXCHANGE.includes(row.type)) exchangeNames.set(priceKey(row.name), row);
    if (POE1_EXCHANGE.includes(row.type) && row.divine > 0) poe1Prices.exchangeValues.set(priceKey(row.name), row.divine);
  }
}

function takePoe1Lines(data, type, items, bag = poe1Prices) {
  bag.wealthIndex = null;
  bag.beastNames = null;
  const rates = data?.core?.rates || {};
  if (type === "Currency" && data?.core?.primary) {
    bag.primary = data.core.primary;
    if (bag.primary === "chaos" && rates.divine > 0 && rates.divine < 1) bag.chaosPerDivine = 1 / rates.divine;
    else if (rates.chaos > 0) bag.chaosPerDivine = rates.chaos;
    if (rates.exalted > 0) bag.exaltedPerDivine = rates.exalted;
  }
  const names = new Map();
  for (const item of [...(data?.core?.items || []), ...(data?.items || [])]) {
    if (!item?.name) continue;
    const meta = { name: item.name, icon: ninjaIcon(item.image || item.icon), detailsId: item.detailsId };
    if (item.id != null) names.set(String(item.id), meta);
    if (item.detailsId) names.set(String(item.detailsId), meta);
  }
  const rows = [];
  const cardVolumes = type === "DivinationCard" && !items && Array.isArray(data?.lines) ? new Map() : null;
  const primaryUnit = data?.core?.primary;
  const chaosPerPrimary = primaryUnit === "chaos" ? 1 : primaryUnit === "divine" ? Number(rates.chaos) || bag.chaosPerDivine : 0;
  for (const line of data?.lines || []) {
    const named = names.get(String(line?.id)) || names.get(String(line?.detailsId || ""));
    const name = line?.name || line?.currencyTypeName || named?.name || "";
    if (!name) continue;
    const volume = line.volumePrimaryValue;
    if (cardVolumes && Number.isFinite(volume) && volume >= 0 && chaosPerPrimary > 0) {
      cardVolumes.set(priceKey(name), volume * chaosPerPrimary);
    }
    const chaosValue = Number(line.chaosValue);
    const divineValue = Number(line.divineValue);
    let amount = Number(line.primaryValue);
    let unit = data?.core?.primary || "chaos";
    if (items || !(amount > 0)) {
      if (chaosValue > 0) {
        amount = chaosValue;
        unit = "chaos";
      } else if (divineValue > 0) {
        amount = divineValue;
        unit = "divine";
      } else {
        amount = Number(line.exaltedValue) || NaN;
        unit = "exalted";
      }
    }
    let divine = divineWithRates(amount, unit, bag.exaltedPerDivine, bag.chaosPerDivine);
    if (items && divineValue > 0) divine = divineValue;
    else if (!Number.isFinite(divine) && divineValue > 0) divine = divineValue;
    const icon = ninjaIcon(line.icon || line.image) || named?.icon || "";
    rows.push({
      name,
      source: "poe.ninja",
      divine,
      amount,
      unit,
      listings: Number(line.listingCount ?? line.count) || 0,
      sampleCount: Number.isFinite(Number(line.count)) ? Number(line.count) : undefined,
      lowConfidence: items && (line.lowConfidence === true || (Number.isFinite(Number(line.count)) ? Number(line.count) : Number(line.listingCount) || 0) < 5),
      links: Number(line.links) > 0 ? Number(line.links) : 0,
      icon,
      baseType: line.baseType || "",
      gemLevel: line.gemLevel,
      gemQuality: type === "SkillGem" && line.gemQuality != null && line.gemQuality !== "" ? Number(line.gemQuality) : undefined,
      levelRequired: Number(line.levelRequired) > 0 ? Number(line.levelRequired) : undefined,
      variant: String(line.variant || ""),
      corrupted: !!line.corrupted,
      spark: sparkFromLine(line),
      ninjaId: line.id,
      detailsId: items ? undefined : line.detailsId || named?.detailsId,
      kind: items ? "item" : "exchange",
      type,
    });
  }
  if (cardVolumes) bag.cardChaosPerHour = cardVolumes;
  if (type === "Currency" && !(bag.exaltedPerDivine > 0) && bag.chaosPerDivine > 0) {
    const exalt = rows.find((row) => /^exalted orb$/i.test(row.name));
    if (exalt && exalt.unit === "chaos" && exalt.amount > 0) bag.exaltedPerDivine = bag.chaosPerDivine / exalt.amount;
  }
  bag.tables[type] = rows;
  if (POE1_EXCHANGE.includes(type)) {
    bag.exchangeValues ??= new Map();
    for (const row of rows) if (row.divine > 0) bag.exchangeValues.set(priceKey(row.name), row.divine);
  }
}

let poe1RefreshTask = null;
async function refreshPoe1Prices(force = false) {
  if (poe1RefreshTask) { await poe1RefreshTask; return; }
  poe1RefreshTask = refreshPoe1PricesNow(force);
  try { await poe1RefreshTask; } finally { poe1RefreshTask = null; }
  if (activeGame() === "poe1" && poe1Prices.league !== econLeagueName()) await refreshPoe1Prices(false);
}

async function refreshPoe1PricesNow(force = false) {
  if (poe1Prices.status === "loading") {
    if (force) showToast("Already checking poe.ninja prices.");
    return;
  }
  const league = econLeagueName();
  if (poe1Prices.league !== league) {
    poe1Prices.tables = {};
    poe1Prices.wealthIndex = null;
    poe1Prices.beastNames = null;
    poe1Prices.exchangeValues = new Map();
    poe1Prices.cardChaosPerHour.clear();
    poe1Prices.cardExchangePairs.clear();
    poe1Prices.chaosPerDivine = 0;
    poe1Prices.fetchedAt = 0;
    poe1Prices.league = league;
  }
  poe1Prices.attemptLeague = league;
  poe1Prices.attemptedAt = Date.now();
  const watch = loadPoe1Watch(league, force);
  poe1Prices.status = "loading";
  poe1Prices.error = "";
  paintPriceClock();
  let market = null;
  let error = "";
  try {
    const q = encodeURIComponent(league);
    const currency = await ninjaFetch(`/poe1/api/economy/exchange/current/overview?league=${q}&type=Currency`, force);
    const next = {
      tables: {}, history: {}, primary: "divine", exaltedPerDivine: 0, chaosPerDivine: 0,
      exchangeValues: new Map(), cardChaosPerHour: new Map(),
    };
    takePoe1Lines(currency, "Currency", false, next);
    if (!next.tables.Currency?.length) throw new Error("No poe.ninja prices returned");
    if (league === econLeagueName() && !poe1Prices.fetchedAt) {
      poe1Prices.tables.Currency = next.tables.Currency;
      poe1Prices.chaosPerDivine = next.chaosPerDivine;
      poe1Prices.exaltedPerDivine = next.exaltedPerDivine;
      poe1Prices.wealthIndex = null;
      paintPriceClock();
    }
    const rest = await Promise.all([
      ...POE1_EXCHANGE.filter((type) => type !== "Currency").map((type) =>
        ninjaFetch(`/poe1/api/economy/exchange/current/overview?league=${q}&type=${type}`, force)
          .then((data) => ({ type, data }))
          .catch(() => ({ type, data: null }))
      ),
      ...POE1_ITEMS.filter(type => type !== "InscribedUltimatum").map((type) =>
        ninjaFetch(`/poe1/api/economy/stash/current/item/overview?league=${q}&type=${type}`, force)
          .then((data) => ({ type, data, items: true }))
          .catch(() => ({ type, data: null }))
      ),
    ]);
    for (const { type, data, items } of rest) {
      if (Array.isArray(data?.lines)) {
        takePoe1Lines(data, type, !!items, next);
        continue;
      }
      error = "Some price categories could not be refreshed.";
      const previous = poe1Prices.league === league ? poe1Prices.tables[type] : null;
      if (!previous?.length) continue;
      next.tables[type] = previous.map(row => {
        const price = divineWithRates(row.amount, row.unit, next.exaltedPerDivine, next.chaosPerDivine);
        return { ...row, divine: Number.isFinite(price) ? price : row.divine };
      });
      if (type === "DivinationCard") next.cardChaosPerHour = new Map(poe1Prices.cardChaosPerHour);
    }
    market = next;
  } catch (err) {
    error = err.message || "Could not reach poe.ninja";
  }
  if (league !== econLeagueName()) return;
  if (market) {
    Object.assign(poe1Prices, market);
    poe1Prices.wealthIndex = null;
    poe1Prices.beastNames = null;
    poe1EconRowsCache.clear();
    poe1Prices.status = "ready";
    poe1Prices.fetchedAt = Date.now();
    paintPriceClock();
    recordPoe1WealthWhenPriced();
    render();
  }
  const fallback = await watch;
  if (league !== econLeagueName()) return;
  poe1Prices.error = error;
  if (!(poe1Prices.chaosPerDivine > 0)) {
    const divine = fallback.data[1]?.items?.find(r => r.name === "Divine Orb" && !r.price?.lowConfidence);
    const listed = fallback.data[0]?.items?.find(r => r.name === "Divine Orb" && !r.lowConfidence);
    poe1Prices.chaosPerDivine = Number(divine?.price?.chaos || listed?.mean) || 0;
  }
  poe1Prices.exchangeValues ??= new Map();
  mergePoe1Watch(fallback.data);
  poe1Prices.watchError = fallback.partial ? "Some poe.watch data is unavailable." : "";
  if (Object.values(poe1Prices.tables).some(rows => rows.length)) {
    poe1Prices.status = "ready";
    if (market || fallback.data.some(pack => pack?.items?.length || Array.isArray(pack) && pack.length)) {
      poe1Prices.fetchedAt = Date.now();
    }
  } else poe1Prices.status = "error";
  paintPriceClock();
  recordPoe1WealthWhenPriced();
  render();
}

function maybeRefreshPoe1() {
  if (activeGame() !== "poe1" || poe1RefreshTask || poe1Prices.status === "loading") return;
  if (!poe1PricesDue(econLeagueName())) return;
  refreshPoe1Prices(false);
}

function poe1PricesDue(league, now = Date.now()) {
  const interval = poe1Prices.status === "error" ? 2 * 60000 : POE1_PRICE_REFRESH_MS;
  return poe1Prices.attemptLeague !== league || now - poe1Prices.attemptedAt >= interval;
}

function pricesHaveBeenSeeded() {
  if (prices.fetchedAt || prices.byName.size) return true;
  try {
    if (Object.values(readPriceStore().leagues || {}).some(priceStoreHasData)) return true;
    if (Object.values(readBossPriceStore().leagues || {}).some(priceStoreHasData)) return true;
    if (Object.values(catalogDiskStore.leagues || {}).some(priceStoreHasData)) return true;
  } catch {
    return false;
  }
  return false;
}

function ninjaPricesDue() {
  if (prices.league && leagueId() && prices.league !== leagueId()) return true;
  if (!prices.fetchedAt || !prices.byName.size) return true;
  if (cardsEnabled() && (prices.fetchedAt < cardPriceStart() || !completeCardFeed(prices))) return true;
  return hourStamp(prices.fetchedAt) < hourStamp();
}

function maybeRefreshNinja() {
  if (!maybeRefreshNinja.enabled) return;
  if (!window.chrome?.webview) return;
  if (prices.status === "loading" || prices.filling) return;
  if (prices.retryAt > Date.now()) return;
  if (!ninjaPricesDue()) return;
  refreshPrices(false);
}

function kickFirstPriceCheck() {
  maybeRefreshNinja.enabled = true;
  if (!window.chrome?.webview) return;
  if (prices.status === "loading" || prices.filling) return;
  if (!ninjaPricesDue()) {
    prices.nextAt = ninjaNextAt();
    paintPriceClock();
    return;
  }
  refreshPrices(false);
}

function dashboardPriceNames() {
  const names = [];
  const seen = new Set();
  const add = (name) => {
    if (!name || seen.has(name)) return;
    seen.add(name);
    names.push(name);
  };
  const farm = getBoss(farmBossId());
  (farm?.uniques || []).forEach((item) => add(item.name));
  for (const log of state.logs.slice(0, 50)) {
    for (const drop of log.drops || []) add(drop.name);
  }
  return names;
}

function tradeCurrency(unit) {
  const c = String(unit || "")
    .toLowerCase()
    .replace(/_/g, "-")
    .trim();
  const rows = {
    divine: { name: "Divine Orb", short: "d" },
    exalted: { name: "Exalted Orb", short: "ex" },
    chaos: { name: "Chaos Orb", short: "c" },
    regal: { name: "Regal Orb", short: "regal" },
    alchemy: { name: "Orb of Alchemy", short: "alch" },
    transmutation: { name: "Orb of Transmutation", short: "transmute" },
    augmentation: { name: "Orb of Augmentation", short: "aug" },
    chance: { name: "Orb of Chance", short: "chance" },
    vaal: { name: "Vaal Orb", short: "vaal" },
    annul: { name: "Annulment Orb", short: "annul" },
    annulment: { name: "Annulment Orb", short: "annul" },
    mirror: { name: "Mirror of Kalandra", short: "mirror" },
    blessed: { name: "Blessed Orb", short: "blessed" },
    jewellers: { name: "Jeweller's Orb", short: "jeweller" },
    gcp: { name: "Gemcutter's Prism", short: "gcp" },
    gemcutter: { name: "Gemcutter's Prism", short: "gcp" },
    "gemcutters-prism": { name: "Gemcutter's Prism", short: "gcp" },
    bauble: { name: "Glassblower's Bauble", short: "bauble" },
    "glassblowers-bauble": { name: "Glassblower's Bauble", short: "bauble" },
    artificers: { name: "Artificer's Orb", short: "artificer" },
    "artificers-orb": { name: "Artificer's Orb", short: "artificer" },
    whetstone: { name: "Blacksmith's Whetstone", short: "whetstone" },
    "blacksmiths-whetstone": { name: "Blacksmith's Whetstone", short: "whetstone" },
    armourers: { name: "Armourer's Scrap", short: "scrap" },
    "armourers-scrap": { name: "Armourer's Scrap", short: "scrap" },
    etcher: { name: "Arcanist's Etcher", short: "etcher" },
    "arcanists-etcher": { name: "Arcanist's Etcher", short: "etcher" },
    wisdom: { name: "Scroll of Wisdom", short: "wisdom" },
    "scroll-of-wisdom": { name: "Scroll of Wisdom", short: "wisdom" },
  };
  if (rows[c]) return rows[c];
  if (c.startsWith("divine")) return rows.divine;
  if (c.startsWith("exalt")) return rows.exalted;
  if (c.startsWith("chaos")) return rows.chaos;
  if (c.includes("regal")) return rows.regal;
  if (c.includes("alch")) return rows.alchemy;
  if (c.includes("transmute") || c.includes("transmutation")) return rows.transmutation;
  if (c.includes("augment")) return rows.augmentation;
  if (c.includes("annul")) return rows.annul;
  if (c.includes("vaal")) return rows.vaal;
  if (c.includes("mirror")) return rows.mirror;
  if (c.includes("jeweller")) return rows.jewellers;
  if (!c) return rows.divine;
  const label = c
    .replace(/-orb$/, "")
    .replace(/-/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
  const name = /orb|mirror|omen|prism|scrap|bauble|etcher|whetstone|wisdom/i.test(label) ? label : label + " Orb";
  return { name, short: c.replace(/-orb$/, "").replace(/-/g, " ") };
}

function tradeUnit(currency) {
  const c = String(currency || "").toLowerCase();
  if (!c) return "";
  if (c === "divine" || c.startsWith("divine")) return "divine";
  if (c.startsWith("exalt")) return "exalted";
  if (c.startsWith("chaos")) return "chaos";
  return c;
}

function quoteCurrencyName(quote) {
  if (quote?.unit) return tradeCurrency(quote.unit).name;
  return currencyForAmount(quote?.divine);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function tradeRateError(err) {
  const text = String(err?.message || err || "");
  return /rate|429|too many/i.test(text);
}

function tradeBlockedError(err) {
  return /blocked|403|401/i.test(String(err?.message || err || ""));
}

async function applyTradeRow(name, row) {
  const unit = tradeUnit(row?.currency);
  const amount = Number(row?.amount);
  if (!Number.isFinite(amount) || amount <= 0) return false;
  const divine = toDivine(amount, unit);
  rememberPrice(name, divine, row.listings || 0, "", amount, unit, "trade", true);
  if (row.name && row.name !== name) rememberPrice(row.name, divine, row.listings || 0, "", amount, unit, "trade", true);
  prices.checkedEmpty.delete(name);
  return true;
}

async function probeTradePrice(name, force = false) {
  const target = prices;
  linkCatalogPrices();
  if (!force && pricedHit(lookupPrice(name))) {
    prices.checkedEmpty.delete(name);
    return true;
  }
  if (!force) {
    const tableHit = hitFromTables(name);
    if (tableHit) {
      rememberPrice(name, tableHit.divine, tableHit.listings, tableHit.icon, tableHit.amount, tableHit.unit, tableHit.source || "ninja");
      prices.checkedEmpty.delete(name);
      persistPrices();
      return true;
    }
  }
  if (!window.chrome?.webview) return false;
  const aliases = force ? [name, canonicalName(name)].filter((alias, i, all) => alias && all.indexOf(alias) === i) : tradeAliases(name);
  for (const alias of aliases) {
    try {
      if (target !== prices) return false;
      const row = await tradeFetch(alias, leagueId(), true, !force);
      if (target !== prices) return false;
      if (await applyTradeRow(name, row)) {
        persistPrices();
        return true;
      }
    } catch (err) {
      if (err?.message === "Trade cooldown" || tradeRateError(err) || tradeBlockedError(err)) throw err;
      await sleep(350);
    }
  }
  if (target === prices) prices.checkedEmpty.add(name);
  return false;
}

function tradeAliases(name) {
  const aliases = [];
  const add = (n) => {
    if (!n || aliases.some((x) => x.toLowerCase() === n.toLowerCase())) return;
    aliases.push(n);
  };
  add(name);
  const canon = canonicalName(name);
  add(canon);
  if (!/support$/i.test(name)) add(name + " Support");
  if (/^the /i.test(name)) add(name.replace(/^the /i, ""));
  else add("The " + name);
  return aliases;
}

function hitFromTables(name) {
  const want = foldKey(name).replace(/ support$/, "");
  let fallback = null;
  for (const rows of Object.values(prices.tables || {})) {
    for (const row of rows || []) {
      if (!row?.name || !pricedHit(row)) continue;
      if (foldKey(row.name).replace(/ support$/, "") !== want) continue;
      if (isRuneforgedBaseType(row.baseType) || isRuneforgedUniqueName(row.name)) {
        if (!fallback) fallback = row;
        continue;
      }
      return row;
    }
  }
  return fallback;
}

async function lookupOnePrice(name) {
  const target = prices;
  if (!name || prices.looking.has(name)) return;
  prices.looking.add(name);
  paintLivePrices();
  try {
    if (!window.chrome?.webview) {
      showToast("Price checks need the desktop app.");
      return;
    }
    const found = await probeTradePrice(name);
    if (!found && target === prices) showToast("No listing for " + name);
  } catch (err) {
    if (err?.message === "Trade cooldown") showToast("Trade is cooling down. Check the trade timer before trying again.");
    else if (tradeRateError(err)) showToast("PoE 2 trade hit a rate limit. Check the trade timer before trying again.");
    else if (tradeBlockedError(err)) showToast("PoE 2 trade blocked this request. Wait a bit and try again.");
  } finally {
    target.looking.delete(name);
    if (target === prices) {
      persistPricesSoon();
      paintLivePrices();
    }
  }
}

async function loadLeagues() {
  try {
    const leagues = await ninjaFetch("/poe2/api/economy/leagues");
    if (!Array.isArray(leagues) || !leagues.length) return;
    const choices = leagues.filter(row => typeof row?.id === "string" && row.id.trim())
      .map(row => ({ id: row.id.trim(), name: row.name || row.id }));
    if (!choices.length) return;
    poe2LeagueList = choices;
    const ids = poe2LeagueList.map((league) => league.id);
    if (!state.league || !ids.includes(state.league)) {
      state.league = ids[0];
      hydratePriceCache();
      save();
      syncWealthAuto();
      if (activeGame() === "poe2") publishWealthLive();
      if (!prices.byName.size) await hydratePriceDisk();
    }
    syncLeagueChooser();
  } catch {
    /* keep the hardcoded option */
  }
}

async function loadPoe1Leagues() {
  try {
    const leagues = await ninjaFetch("/poe1/api/economy/leagues");
    if (!Array.isArray(leagues) || !leagues.length) return;
    poe1LeagueList = leagues.map((league) => ({ id: league.id || league.name, name: league.name || league.id }));
    const ids = poe1LeagueList.map((league) => league.id);
    if (!state.poe1League || !ids.includes(state.poe1League)) {
      selectPoe1League(ids.find((id) => !/hardcore/i.test(id)) || ids[0]);
    }
    syncLeagueChooser();
  } catch {
    /* keep Standard */
  }
}

function showToast(text, actions = []) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.hidden = false;
  el.innerHTML = `<span>${esc(text)}</span>${actions
    .map(
      (action) =>
        `<button type="button" class="btn ghost" data-toast="${esc(action.id)}" data-boss="${esc(action.bossId || "")}" data-log="${esc(action.logId || "")}">${esc(action.label)}</button>`
    )
    .join("")}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, actions.some((action) => action.id === "update" || action.id === "update-download") ? 15000 : 6000);
}

function clearLiveKill() {
  liveKill = { logId: null, bossId: null };
}

function liveLog() {
  if (!liveKill.logId) return null;
  const log = state.logs.find((item) => item.id === liveKill.logId);
  if (!log || log.bossId !== liveKill.bossId) {
    clearLiveKill();
    return null;
  }
  return log;
}

function mergeDrop(log, drop) {
  log.drops = log.drops || [];
  if (drop.rolls?.length) {
    log.drops.push(drop);
    return drop;
  }
  const existing = log.drops.find((item) => (item.uniqueId || item.name) === (drop.uniqueId || drop.name) && !item.rolls?.length);
  if (existing) {
    existing.qty = (existing.qty || 1) + (drop.qty || 1);
    return existing;
  }
  log.drops.push(drop);
  return drop;
}

function pushDropUndo(log, drop) {
  if (!log?.id || !drop) return;
  dropUndo.push({
    logId: log.id,
    key: drop.uniqueId || drop.name,
    qty: drop.qty || 1,
    rolls: (drop.rolls || []).length,
    name: drop.name,
  });
  if (dropUndo.length > 40) dropUndo.shift();
}

function takeDropUndo(bossId) {
  if (!dropUndo.length) return null;
  if (!bossId) return dropUndo.pop();
  for (let i = dropUndo.length - 1; i >= 0; i--) {
    const log = state.logs.find((item) => item.id === dropUndo[i].logId);
    if (log?.bossId === bossId) return dropUndo.splice(i, 1)[0];
  }
  return null;
}

function inferDropUndo(bossId) {
  const live = liveLog();
  const log =
    (live && (!bossId || live.bossId === bossId) && live.drops?.length && live) ||
    state.logs.find((item) => (!bossId || item.bossId === bossId) && item.drops?.length);
  if (!log?.drops?.length) return null;
  const last = log.drops[log.drops.length - 1];
  return { logId: log.id, key: last.uniqueId || last.name, qty: 1, rolls: 0, name: last.name };
}

function undoLastDrop(bossId) {
  const step = takeDropUndo(bossId) || inferDropUndo(bossId);
  if (!step) {
    showToast("Nothing to undo.");
    return;
  }
  const log = state.logs.find((item) => item.id === step.logId);
  if (!log) {
    showToast("Nothing to undo.");
    return;
  }
  const drop = [...(log.drops || [])].reverse().find((item) => (item.uniqueId || item.name) === step.key);
  if (!drop) {
    if (!(log.drops || []).length) {
      if (activeGame() === "poe2" && log.uniqueBox && !confirm("Remove this kill and its collection reward?" + collectionTradeWarning(log.uniqueBox))) return;
      deleteLog(log.id);
    }
    else {
      save();
      render();
    }
    showToast("Nothing to undo.");
    return;
  }
  if (activeGame() === "poe2" && log.uniqueBox?.item && log.drops.length === 1 &&
      (drop.qty || 1) <= (step.qty || 1) && !confirm("Undoing the last drop removes this kill and its collection cards. Continue?" + collectionTradeWarning(log.uniqueBox))) {
    dropUndo.push(step);
    return;
  }
  const name = drop.name || "last drop";
  drop.qty = (drop.qty || 1) - (step.qty || 1);
  if (step.rolls && drop.rolls?.length) drop.rolls = drop.rolls.slice(0, Math.max(0, drop.rolls.length - step.rolls));
  if (drop.qty <= 0) log.drops = log.drops.filter((item) => item !== drop);
  if (!(log.drops || []).length) {
    deleteLog(log.id);
    showToast("Removed " + name + ".");
    return;
  }
  save();
  render();
  showToast("Removed " + name + ".");
}

function toastKill(boss, log) {
  const names = (log.drops || []).map((drop) => drop.name + (drop.qty > 1 ? " ×" + drop.qty : "")).join(", ") || "nothing dropped";
  showToast(boss.name + " · " + names + " · " + hotkeys().next + " for Next kill", [
    { id: "undo", label: "Undo", logId: log.id },
  ]);
}

function farmLogDrop(bossId, drop) {
  const boss = getBoss(bossId);
  if (!boss || !drop) return;
  if (!drop.id) drop.id = uid();
  state.farmBossId = bossId;
  const open = liveLog();
  let log;
  let logged;
  if (open && open.bossId === bossId) {
    logged = mergeDrop(open, drop);
    log = open;
    pushDropUndo(open, drop);
  } else {
    log = {
      id: uid(),
      bossId,
      at: Date.now(),
      drops: [drop],
    };
    logged = drop;
    recordBossKill(log);
    liveKill = { logId: log.id, bossId };
    pushDropUndo(log, drop);
  }
  save();
  render();
  toastKill(boss, log);
  return log;
}

function finishFarmKill(fromHotkey) {
  if (!liveLog()) {
    if (fromHotkey) showToast("No open kill. Log a drop first.");
    return;
  }
  clearLiveKill();
  render();
  if (fromHotkey) showToast("Next kill.");
}

function farmPickItem(bossId, item) {
  if (!item?.name) return;
  farmLogDrop(bossId, { uniqueId: item.id || slug(item.name), name: item.name, qty: 1 });
}

function hotkeyMainKey(spec) {
  const parts = String(normalizeHotkey(spec) || "").split("+").filter(Boolean);
  return parts.find((part) => part !== "Ctrl" && part !== "Alt" && part !== "Shift" && part !== "Win") || "";
}

function lockedPriceHotkey(spec) {
  const key = hotkeyMainKey(spec || "D");
  return "Ctrl+" + (key && key !== "C" ? key : "D");
}

function priceHotkeyModifier(spec) {
  return normalizeHotkey(spec).startsWith("Alt+") ? "Alt" : "Ctrl";
}

const GAME_HOTKEY_FIELDS = {
  poe1: { price: "poe1HotkeyPrice", open: "poe1HotkeyOpen", hideout: "poe1HotkeyHideout" },
  poe2: { log: "hotkeyLog", next: "hotkeyNext", price: "hotkeyPrice", open: "hotkeyOpen", hideout: "hotkeyHideout" },
};

function hotkeys() {
  const keys = {
    log: state.hotkeyLog || "F8",
    next: state.hotkeyNext || "F9",
    price: activeGame() === "poe1"
      ? (state.poe1HotkeyPrice || lockedPriceHotkey(state.hotkeyPrice))
      : (normalizeHotkey(state.hotkeyPrice) || "Ctrl+D"),
    hideout: state.hotkeyHideout || "F6",
    open: normalizeHotkey(state.hotkeyOpen) || "Shift+Space",
  };
  if (activeGame() === "poe1") {
    const used = new Set(["Ctrl+Shift+F9"]);
    for (const [slot, saved, fallbacks] of [
      ["price", keys.price, ["Ctrl+D", "Ctrl+F7"]],
      ["open", state.poe1HotkeyOpen ?? keys.open, ["Shift+Space", "F10", "F11"]],
      ["hideout", state.poe1HotkeyHideout ?? keys.hideout, ["F6", "F7", "F8"]],
    ]) {
      keys[slot] = [saved, ...fallbacks].map(normalizeHotkey)
        .find(spec => validGameHotkey(slot, spec) && !used.has(spec));
      used.add(keys[slot]);
    }
  }
  return keys;
}

function overlayScaleValue() {
  const value = Number(state.overlayScale);
  return Number.isFinite(value) ? Math.max(0.75, Math.min(1.25, Math.round(value * 20) / 20)) : 1;
}

function setOverlayScale(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return;
  const next = Math.max(0.75, Math.min(1.25, Math.round(n * 20) / 20));
  if (next === overlayScaleValue()) return;
  state.overlayScale = next;
  save();
  syncSizeSettings();
  if (ui.tradePreviewOpen) syncTradePreview();
  paintPriceOverlay();
}

function appScaleValue() {
  // Keep the existing PoE 2 window at 100% and scale its frame with the contents.
  if (activeGame() === "poe2") return Number((1.1 * poe2UiScale()).toFixed(3));
  const value = Number(state.appScale);
  return Number.isFinite(value) ? Math.max(0.7, Math.min(1.65, Math.round(value * 100) / 100)) : 1;
}

function syncAppScale() {
  if (standaloneBeta) return;
  const scale = appScaleValue();
  const poe2 = activeGame() === "poe2";
  document.body.classList.toggle("poe2-companion", poe2);
  if (window.chrome?.webview) chrome.webview.postMessage({ type: "app-scale", scale, ...(poe2 ? { poe2Zoom: poe2UiScale() } : {}) });
  else document.body.style.zoom = poe2 ? String(poe2UiScale()) : "1";
}

function poe2UiScale(value = state.poe2UiScale) {
  return Number.isFinite(value) ? Math.max(0.9, Math.min(1.25, Math.round(value * 20) / 20)) : 1;
}

function setPoe2UiScale(value) {
  if (standaloneBeta || activeGame() !== "poe2" || !Number.isFinite(Number(value))) return;
  const next = poe2UiScale(Number(value));
  if (next === poe2UiScale()) return;
  state.poe2UiScale = next;
  save();
  syncAppScale();
  syncSizeSettings();
}

function setAppScale(value) {
  if (activeGame() !== "poe1") return;
  const n = Number(value);
  if (!Number.isFinite(n)) return;
  const next = Math.max(0.7, Math.min(1.65, Math.round(n * 100) / 100));
  if (next === appScaleValue()) return;
  state.appScale = next;
  save();
  syncAppScale();
  syncSizeSettings();
}

function uiSizeSettingHtml(kind, label, scale) {
  const min = kind === "app" ? 0.7 : kind === "poe2" ? 0.9 : 0.75;
  const max = kind === "app" ? 1.65 : 1.25;
  return `<div class="ui-size-row" data-ui-size-row="${kind}"><span>${label}</span><div class="ui-size-actions" role="group" aria-label="${label} size"><button type="button" class="btn ghost" data-ui-size="${kind}" data-size-value="${(scale - 0.05).toFixed(2)}" aria-label="Make ${label.toLowerCase()} smaller" ${scale <= min ? "disabled" : ""}>−</button><output aria-live="polite">${Math.round(scale * 100)}%</output><button type="button" class="btn ghost" data-ui-size="${kind}" data-size-value="${(scale + 0.05).toFixed(2)}" aria-label="Make ${label.toLowerCase()} bigger" ${scale >= max ? "disabled" : ""}>+</button><button type="button" class="btn ghost" data-ui-size="${kind}" data-size-value="1" ${scale === 1 ? "disabled" : ""}>Reset</button></div></div>`;
}

function syncSizeSettings() {
  document.querySelectorAll("[data-ui-size-row]").forEach((row) => {
    if (row.dataset.uiSizeRow === "poe2") {
      row.outerHTML = uiSizeSettingHtml("poe2", "Window and text", poe2UiScale());
      return;
    }
    const app = row.dataset.uiSizeRow === "app";
    row.outerHTML = uiSizeSettingHtml(app ? "app" : "overlay", app ? "Main window" : "Trade popup", app ? appScaleValue() : overlayScaleValue());
  });
}

function tradePreviewDrop() {
  return {
    id: "settings-coral-ring-preview", uiPreview: true, name: "Coral Ring", baseType: "Coral Ring",
    className: "Rings", rarity: "Rare", corrupted: false,
    props: { ilvl: 9 },
    rolls: [
      { text: "+29 to maximum Life", kind: "implicit", value: 29 },
      { text: "+5 to maximum Life", kind: "explicit", affix: 1, tier: 8, slot: "prefix", value: 5, lo: 3, hi: 5 },
      { text: "Adds 2 to 2 Fire Damage to Attacks", kind: "explicit", affix: 2, tier: 9, slot: "prefix", value: 2, lo: 1, hi: 2 },
      { text: "+1 to maximum Energy Shield", kind: "explicit", affix: 3, tier: 11, slot: "prefix", value: 1, lo: 1, hi: 3 },
      { text: "Gain 2 Life per Enemy Hit with Attacks", kind: "explicit", affix: 4, tier: 1, slot: "suffix", value: 2, lo: 1, hi: 2 },
      { text: "9% increased Global Accuracy Rating", kind: "explicit", affix: 5, tier: 3, slot: "suffix", hybrid: true, value: 9, lo: 5, hi: 9 },
      { text: "15% increased Light Radius", kind: "explicit", affix: 5, tier: 3, slot: "suffix", hybrid: true, value: 15, lo: 5, hi: 15 },
    ],
  };
}

function tradePreviewButtonHtml() {
  const enabled = !!ui.tradePreviewOpen;
  return `<button type="button" class="btn ${enabled ? "gold" : "ghost"}" id="trade-preview-toggle" data-preview-enabled="${!enabled}" aria-pressed="${enabled}"${window.chrome?.webview ? "" : " disabled"}>${enabled ? "Hide trade preview" : "Show trade preview"}</button>`;
}

function syncTradePreview() {
  if (!window.chrome?.webview) return;
  const enabled = !!ui.tradePreviewOpen;
  const drop = enabled ? tradePreviewDrop() : null;
  chrome.webview.postMessage({ type: "trade-preview", enabled,
    html: drop ? priceOverlayHtml({ id: "", drops: [drop] }, drop) : "",
    vars: overlayThemeVars(), overlayScale: overlayScaleValue() });
}

function setTradePreviewEnabled(enabled) {
  if (!window.chrome?.webview) return;
  ui.tradePreviewOpen = !!enabled;
  const button = document.getElementById("trade-preview-toggle");
  if (button) button.outerHTML = tradePreviewButtonHtml();
  syncTradePreview();
}

function overlayClickAway() {
  return !!state.overlayClickAway;
}

function normalizeHotkey(spec) {
  const parts = String(spec || "")
    .split("+")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      if (/^(ctrl|control)$/i.test(part)) return "Ctrl";
      if (/^f([1-9]|1[0-2])$/i.test(part)) return part.toUpperCase();
      if (part.length === 1) return part.toUpperCase();
      if (/^space$/i.test(part)) return "Space";
      if (/^shift$/i.test(part)) return "Shift";
      if (/^alt$/i.test(part)) return "Alt";
      if (/^(win|meta)$/i.test(part)) return "Win";
      return part;
    });
  const mods = ["Ctrl", "Alt", "Shift", "Win"].filter((mod) => parts.includes(mod));
  const key = parts.find((part) => !["Ctrl", "Alt", "Shift", "Win"].includes(part));
  return key ? mods.concat(key).join("+") : "";
}

function validGameHotkey(slot, spec) {
  if (spec === "Ctrl+C" || spec === "Ctrl+Shift+F9" || /(?:^|\+)Win\+/.test(spec)) return false;
  const key = hotkeyMainKey(spec);
  if (slot === "price" && !/^(?:Ctrl|Alt)\+[^+]+$/.test(spec)) return false;
  return /^(?:[A-Z0-9]|F(?:[1-9]|1[0-2])|Space|[;\/'])$/.test(key) || (slot === "price" && key === ",");
}

function pauseHotkeys() {
  if (!window.chrome?.webview) return;
  chrome.webview.postMessage({ type: "hotkeys-pause" });
}

function syncHotkeys() {
  if (!window.chrome?.webview) return;
  chrome.webview.postMessage({ type: "hotkeys", game: activeGame(), ...hotkeys() });
}

function finishHotkeyEdit() {
  ui.hotkeyCapture = "";
  try { save(); } catch { showToast("This shortcut works until SSE closes. It could not be saved."); }
  syncHotkeys();
  render();
}

function assignHotkey(slot, spec) {
  if (slot === "price") {
    const key = hotkeyMainKey(spec);
    if (!key || key === "C") return false;
    const modifier = priceHotkeyModifier(spec);
    spec = modifier + "+" + key;
  }
  const next = normalizeHotkey(spec);
  if (!next) return false;
  if (next === "Ctrl+C") return false;
  const keys = hotkeys();
  const fields = GAME_HOTKEY_FIELDS[activeGame()];
  if (!Object.hasOwn(fields, slot) || !validGameHotkey(slot, next)) {
    showToast("Choose a letter, number, function key or Space.");
    return false;
  }
  if (Object.keys(fields).some(other => other !== slot && normalizeHotkey(keys[other]) === next)) {
    showToast(next + " is already assigned in SSE.");
    return false;
  }
  state[fields[slot]] = next;
  return true;
}

function formatHotkey(event) {
  if (["Control", "Shift", "Alt", "Meta"].includes(event.key)) return "";
  if (event.repeat) return "";
  const parts = [];
  if (event.ctrlKey) parts.push("Ctrl");
  if (event.altKey) parts.push("Alt");
  if (event.shiftKey) parts.push("Shift");
  let name = event.key;
  if (/^F\d{1,2}$/i.test(name)) name = name.toUpperCase();
  else if (name === " ") name = "Space";
  else if (name.length === 1) name = name.toUpperCase();
  parts.push(name);
  return normalizeHotkey(parts.join("+"));
}

function namesMatch(a, b) {
  if (!a || !b) return false;
  return foldKey(a) === foldKey(b) || priceKey(a) === priceKey(b) || slug(a) === slug(b);
}

function stripClipboardMarkup(text) {
  return String(text || "")
    .replace(/<<set:.+?>>/g, "")
    .replace(/<(if:.+?|elif:.+?|else)>{(.+?)}/g, (_, type, body) => (String(type).startsWith("if:") ? body : ""));
}

function cleanItemTitleLine(line) {
  return stripItemQualityPrefix(stripClipboardMarkup(parseAffixStrings(String(line || ""))))
    .replace(/\s+/g, " ")
    .trim();
}

function looksLikeModifierLine(line) {
  const t = cleanItemTitleLine(line);
  if (!t) return false;
  if (/^[+\-\d]/.test(t)) return true;
  if (/\((?:enchant|implicit|fractured|crafted|(?:added )?(?:rune|augment))\)/i.test(t)) return true;
  if (/^(?:allocates|grants skill)\b/i.test(t)) return true;
  return false;
}

function isFlaskChromeLine(line) {
  const t = String(line || "").replace(/\s+/g, " ").trim();
  if (/^consumes\b.+\bcharges?\b/i.test(t)) return true;
  if (/^currently has\b.+\bcharges?\b/i.test(t)) return true;
  if (/^lasts\s+[\d.]+\s+seconds?$/i.test(t)) return true;
  if (/^\d+(?:\.\d+)?\s+uses? remaining$/i.test(t)) return true;
  return false;
}

function isFlaskBaseEffectLine(line) {
  const t = String(line || "").replace(/\s+/g, " ").trim();
  if (isFlaskChromeLine(t)) return true;
  if (/^[\d.]+%\s+more\s+(?:armour|armor|evasion(?:\s+rating)?|energy\s+shield)$/i.test(t)) return true;
  if (/^[\d.]+%\s+increased\s+movement\s+speed$/i.test(t)) return true;
  return false;
}

function stripReminderText(text) {
  let t = String(text || "").trim();
  let prev = "";
  while (t && t !== prev) {
    prev = t;
    t = t.replace(/\s*\([^()]{8,}\)\s*$/, "").trim();
  }
  return t;
}

function isItemTitleLine(line) {
  const t = cleanItemTitleLine(line);
  if (!t) return false;
  if (activeGame() === "poe1" && /^Blueprint: \S/i.test(t)) return true;
  if (isFlaskChromeLine(t)) return false;
  if (isItemJunkLine(t) || isUnidentifiedLine(t) || isCorruptedLine(t) || isRavenTouchedLine(t) || isSanctifiedLine(t)) return false;
  if (/^(mirrored|split|synthesised item|foil unique)$/i.test(t)) return false;
  if (isFracturedItemLine(t)) return false;
  if (/^abyss$/i.test(t)) return false;
  if (looksLikeModifierLine(t)) return false;
  if (/:/.test(t) && !/^[+\-\d({]/.test(t)) return false;
  return true;
}

function isItemJunkLine(line) {
  const t = String(line || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!t) return true;
  if (isUnidentifiedLine(t)) return true;
  if (/^you cannot use this item/i.test(t)) return true;
  if (/stats will be ignored/i.test(t)) return true;
  if (/^right click to/i.test(t)) return true;
  if (/^shift-?click/i.test(t)) return true;
  if (/^place into an item socket/i.test(t)) return true;
  return false;
}

function isOriginatorMemoryLine(line) {
  return /area is influenced by the originator.?s memories/i.test(String(line || "").replace(/[\u2018\u2019]/g, "'"));
}

function isPoe1Map(className) {
  return activeGame() === "poe1" && /^maps?$/i.test(className || "");
}

function isPoe1MapRuleLine(text, className) {
  return isPoe1Map(className) && /^(?:area (?:contains|has|is)|monsters|players)\b/i.test(text);
}

// The current trade catalogue has a filter for exactly this wording.
function poe2KnownMod(text) {
  const index = activeGame() === "poe2" ? tradeStatIndexes.poe2 : null;
  if (!index) return false;
  const fold = foldTradeMatcher(text);
  if (foldKeyVariants(fold).some((key) => index.has(key))) return true;
  const loose = loosePoe2Key(fold), book = loosePoe2Book(index);
  return loose.length >= 8 && (book.same.has(loose) || book.sure.has(loose));
}

// PoE 2 copies long mods over several lines, but trade has one filter for the
// whole mod. Put those lines back together before reading them.
function joinPoe2ModLines(block) {
  if (activeGame() !== "poe2") return block;
  // Named rolls carry their range too, such as Vorana(Vorana-Olroth).
  const lines = String(block || "").split("\n").map((line) => line.trim()
    .replace(/([a-z])\([A-Z][A-Za-z' ]*[-–—][A-Z][A-Za-z' ]*\)/g, "$1"));
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (/^\[?.*wind skills\]? which can be boosted by .*have:$/i.test(lines[i])) {
      const grounds = [];
      while (/\bchance to count as being boosted by\b/i.test(lines[i + 1] || "")) grounds.push(lines[++i]);
      const line = poe2WindGroundLine(grounds);
      if (line) out.push(line);
      continue;
    }
    let size = 1;
    for (let n = Math.min(4, lines.length - i); n > 1 && size === 1; n--) {
      const part = lines.slice(i, i + n);
      if (part.every((line) => line && !/^\{|\buses? remaining$/i.test(line)) && poe2KnownMod(part.join(" "))) size = n;
    }
    out.push(lines.slice(i, i + size).join(" "));
    i += size - 1;
  }
  return out.join("\n");
}

// The Taming rolls a chance for each ground, but trade filters their average.
// Round down so the item always matches its own search.
function poe2WindGroundLine(lines) {
  const rolls = lines.map((line) => parseAffixStrings(line)
    .match(/^(\d+(?:\.\d+)?)(?:\((\d+(?:\.\d+)?)\s*[-–—]\s*(\d+(?:\.\d+)?)\))?% chance to count as being boosted by (\w+) Ground/i)).filter(Boolean);
  if (!rolls.length) return "";
  const average = (at) => Math.floor(rolls.reduce((sum, roll) => sum + Number(roll[at]), 0) / rolls.length);
  const range = rolls.every((roll) => roll[2]) ? "(" + average(2) + "-" + average(3) + ")" : "";
  const names = rolls.map((roll) => roll[4]);
  const list = names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names.at(-1) : names[0];
  return "Wind Skills which can be boosted by Elemental Ground Surfaces have " + (names.length > 1 ? "an average " : "") +
    average(1) + range + "% chance to count as being boosted by " + list + " Ground";
}

function poe2FixedRoll(text) {
  if (activeGame() !== "poe2" || /[\d%+]/.test(text)) return false;
  const key = text.toLowerCase().replace(/\s*\((?:implicit|enchant|crafted|fractured|desecrated|rune)\)\s*$/, "");
  return key === "bleeding you inflict is aggravated" || !!poe2Items?.fixed.has(key) || poe2KnownMod(text);
}

function isFlavourLine(raw, extra) {
  const t = stripAdvancedRanges(parseAffixStrings(String(raw || ""))).trim();
  if (!t) return false;
  if (poe2FixedRoll(t)) return false;
  if (poe1LogbookFactionName(t)) return false;
  if (/logbooks?/i.test(extra?.className || "") && /^area contains\b/i.test(t)) return false;
  if (isOriginatorMemoryLine(t)) return false;
  if (isPoe1MapRuleLine(t, extra?.className)) return false;
  if (activeGame() === "poe1" && /^Corrupted Blood cannot be inflicted on you(?: \(implicit\))?$/i.test(t)) return false;
  if (/[.!?]/.test(t) && !/[\d%]/.test(t)) return true;
  if (/[\d%+]/.test(t) || /^allocates /i.test(t) || /^grants skill/i.test(t)) return false;
  if (/^(you|your|gain|grants|adds|cannot|always|enemies|allies|magic utility|socketed|hits against|culling|has|while|during|skills?|attacks?)\b/i.test(t)) {
    return false;
  }
  if (/\b(damage|resistance|attack|spell|life|mana|energy shield|armour|armor|evasion|projectile|chance|critical|speed|socket|gem|flask|charge|curse|aura|minion|totem|trap|mine|brand|skill|level|radius|duration|cooldown|leech|regeneration|block|accuracy|strength|dexterity|intelligence|fire|cold|lightning|chaos|physical|elemental)\b/i.test(t)) {
    return false;
  }
  if (extra?.viscera) return false;
  return t.split(/\s+/).length >= 5;
}

function foldItemFlagLine(line) {
  return stripAdvancedRanges(parseAffixStrings(String(line || "")))
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

function isRavenTouchedLine(line) {
  return /^raven-?touched$/i.test(foldItemFlagLine(line));
}

function isCorruptedLine(line) {
  return /^(corrupted|twice corrupted|double corrupted|unmodifiable)$/i.test(foldItemFlagLine(line));
}

function isMirroredLine(line) {
  return /^mirrored$/i.test(foldItemFlagLine(line));
}

function isSanctifiedLine(line) {
  return /^sanctified$/i.test(foldItemFlagLine(line));
}

function isFracturedItemLine(line) {
  return /^fractured item$/i.test(foldItemFlagLine(line));
}

function lineHasFracturedTag(rawLine) {
  return /\(fractured\)/i.test(String(rawLine || ""));
}

function isAllocatesRoll(text) {
  return /^allocates /i.test(stripAdvancedRanges(parseAffixStrings(String(text || ""))).trim());
}

function isGrantedSkillRoll(text) {
  return /^grants skill/i.test(stripAdvancedRanges(parseAffixStrings(String(text || ""))).trim());
}

function wantsRavenTouched(drop) {
  return !!(drop?.ravenTouched && drop.pickRaven !== false);
}

function isFracturedDrop(drop) {
  return !!(drop && !Array.isArray(drop) && (drop.fractured || (drop.rolls || []).some((roll) => roll?.fractured)));
}

function searchFractured(drop) {
  if (!isFracturedDrop(drop)) return undefined;
  return drop.pickFractured !== false;
}

function searchCorrupted(drop) {
  if (typeof drop?.corrupted !== "boolean") return undefined;
  if (typeof drop.pickCorrupt === "boolean") return drop.pickCorrupt;
  return drop.corrupted;
}

function parseUnidentifiedFlag(raw) {
  const m = String(raw || "").match(/^Unidentified(?:\s*\(Tier\s*(\d+)\))?\s*$/im);
  if (!m) return { unidentified: false, unidentifiedTier: 0 };
  return { unidentified: true, unidentifiedTier: m[1] ? Math.max(0, Number(m[1]) || 0) : 0 };
}

function isUnidentifiedLine(line) {
  return /^unidentified(?:\s*\(tier\s*\d+\))?\s*$/i.test(String(line || "").trim());
}

function searchUnidentified(drop) {
  if (!drop?.unidentified) return undefined;
  if (typeof drop.pickUnid === "boolean") return drop.pickUnid;
  return true;
}

function uniqueBaseKey(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function ninjaUniqueType(className) {
  const t = String(className || "");
  if (/^targes?$/i.test(t) && activeGame() === "poe2") return "UniqueArmours";
  if (/jewels?/i.test(t)) return "UniqueJewels";
  if (/flasks?/i.test(t)) return "UniqueFlasks";
  if (/charms?/i.test(t)) return "UniqueCharms";
  if (/relics?/i.test(t)) return "UniqueSanctumRelics";
  if (/tablets?|precursor/i.test(t)) return "UniqueTablets";
  if (/body|helmet|glove|boot|shield|buckler|foci|focus|quiver/i.test(t)) return "UniqueArmours";
  if (/amulet|belt|ring/i.test(t)) return "UniqueAccessories";
  if (/wand|mace|sword|axe|bow|staff|spear|claw|dagger|crossbow|flail|sceptre|quarter/i.test(t)) return "UniqueWeapons";
  return "";
}

function poe1UniqueTablesFor(className) {
  const t = String(className || "");
  if (/jewel/i.test(t)) return ["UniqueJewel", "ClusterJewel"];
  if (/flask/i.test(t)) return ["UniqueFlask"];
  if (/tincture/i.test(t)) return ["UniqueTincture"];
  if (/map/i.test(t)) return ["UniqueMap"];
  if (/relic/i.test(t)) return ["UniqueRelic"];
  if (/belt/i.test(t)) return ["UniqueAccessory", "ShrineBelt"];
  if (/amulet|ring|talisman|trinket/i.test(t)) return ["UniqueAccessory"];
  if (/body|helmet|glove|boot|shield|buckler|quiver|armour|armor/i.test(t)) return ["UniqueArmour"];
  if (/wand|mace|sword|axe|bow|staff|stave|spear|claw|dagger|sceptre|scepter|rod|flail/i.test(t)) return ["UniqueWeapon"];
  return POE1_UNIQUE_TABLES;
}

const POE1_UNIDENTIFIED_CHOICES = {
  "crude bow": [
    "Silverbranch",
    "Widowhail"
  ],
  "fright claw": [
    "Mortem Morsu"
  ],
  "grinning fetish": [
    "Earendel's Embrace",
    "Replica Earendel's Embrace"
  ],
  "map": [
    "Acton's Nightmare",
    "Altered Distant Memory",
    "Augmented Distant Memory",
    "Caer Blaidd, Wolfpack's Den",
    "Cortex",
    "Death and Taxes",
    "Doryani's Machinarium",
    "Hall of Grandmasters",
    "Hallowed Ground",
    "Maelstr\u00f6m of Chaos",
    "Mao Kun",
    "Oba's Cursed Trove",
    "Olmec's Sanctum",
    "Pillars of Arun",
    "Poorjoy's Asylum",
    "Replica Cortex",
    "Replica Pillars of Arun",
    "Replica Poorjoy's Asylum",
    "Rewritten Distant Memory",
    "The Coward's Trial",
    "The Putrid Cloister",
    "The Twilight Temple",
    "The Vinktar Square",
    "Twisted Distant Memory",
    "Vaults of Atziri",
    "Whakawairua Tuahu"
  ],
  "sage wand": [
    "Relic of the Pact",
    "Shade of Solaris",
    "Unlight Extant"
  ],
  "throat stabber": [
    "The Wasp Nest"
  ],
  "timeworn claw": [
    "Al Dhih"
  ]
};

const POE1_MAP_TRADE_NAMES = [...POE1_UNIDENTIFIED_CHOICES.map,
  "Infused Beachhead", "The Beachhead", "The Perandus Manor", "The Tower of Ordeals", "Untainted Paradise"];

function uniqueVariantsForBase(base, className) {
  const want = uniqueBaseKey(stripItemQualityPrefix(base));
  if (!want) return [];
  const seen = new Set();
  const out = [];
  function add(name, icon) {
    const n = String(name || "").trim();
    if (!n || /^incomplete$/i.test(n) || namesMatch(n, base)) return;
    const id = uniqueBaseKey(n);
    if (seen.has(id)) return;
    seen.add(id);
    out.push({ name: n, icon: icon || lookupIcon(n) || "" });
  }
  const poe1 = activeGame() === "poe1";
  const baseKey = poe1 && /maps?/i.test(className) ? want.replace(/\s*\(tier \d+\)$/i, "") : want;
  if (poe1 && /^maps?$/i.test(className) && baseKey === "map") {
    const leagueMaps = poe1Prices.league === econLeagueName() ? poe1Prices.tables.UniqueMap || [] : [];
    for (const row of leagueMaps) {
      if (/^map(?: \(tier \d+\))?$/i.test(row.baseType || "")) add(row.name, row.icon);
    }
    if (!out.length) for (const name of POE1_UNIDENTIFIED_CHOICES.map) add(name);
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }
  if (poe1) for (const name of POE1_UNIDENTIFIED_CHOICES[baseKey] || []) add(name);
  if (!poe1) for (const name of UNIQUE_BY_BASE[want] || []) add(name);
  const type = ninjaUniqueType(className);
  const bag = poe1 ? poe1Prices : prices;
  const tableNames = poe1 ? POE1_UNIQUE_TABLES : type ? [type] : [];
  const tables = tableNames.length ? tableNames.map((name) => bag.tables?.[name] || []) : Object.values(bag.tables || {});
  for (const rows of tables) {
    for (const row of rows || []) {
      const key = uniqueBaseKey(row.baseType || "");
      if (key === want || (poe1 && /maps?/i.test(className) && key.replace(/\s*\(tier \d+\)$/i, "") === baseKey)) add(row.name, row.icon);
    }
  }
  if (!poe1) for (const lore of loreCache.values()) {
    if (uniqueBaseKey(lore.baseType || "") === want) add(lore.name, lore.icon);
  }
  out.sort((a, b) => a.name.localeCompare(b.name));
  return out;
}

function unidentifiedUniqueNeedsPick(drop) {
  if (!drop?.unidentified || !/^unique$/i.test(drop.rarity || "") || drop.uniquePicked) return false;
  const name = drop.name || "";
  const base = drop.baseType || name;
  return !name || namesMatch(name, base);
}

function applyUniquePick(log, drop, name) {
  if (!drop || !name) return;
  if (activeGame() === "poe2") {
    if (drop.uniquePicked && name === drop.name) return;
    delete drop.quoting;
  }
  drop.name = name;
  drop.uniqueId = slug(name);
  drop.uniquePicked = true;
  drop.quoteTried = false;
  delete drop.quote;
  if (log?.id) save();
  paintPriceOverlay();
  if (inspectTarget()?.drop === drop) void quoteRolledDrop(log, drop, false, true);
}

async function loadPoe1UniqueTables(tables) {
  const start = Date.now();
  while (poe1Prices.status === "loading" && Date.now() - start < 20000) {
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  const missing = (tables || []).filter((table) => !(poe1Prices.tables?.[table] || []).length);
  await Promise.all(missing.map(async (table) => {
    try {
      const q = encodeURIComponent(econLeagueName());
      const data = await ninjaFetch(`/poe1/api/economy/stash/current/item/overview?league=${q}&type=${table}`, true);
      takePoe1Lines(data, table, true);
    } catch {
      /* keep the local unique list */
    }
  }));
}

async function ensureUniqueVariants(log, drop) {
  if (!unidentifiedUniqueNeedsPick(drop)) return;
  if (activeGame() === "poe1") {
    const preferred = poe1UniqueTablesFor(drop.className);
    await loadPoe1UniqueTables(preferred);
    if (uniqueVariantsForBase(drop.baseType || drop.name, drop.className).length) return;
    await loadPoe1UniqueTables(POE1_UNIQUE_TABLES);
    return;
  }
  const type = ninjaUniqueType(drop.className);
  if (!type || (prices.tables[type] || []).length) return;
  const target = prices;
  try {
    const q = encodeURIComponent(leagueId());
    const data = await ninjaFetch(`/poe2/api/economy/stash/current/item/overview?league=${q}&type=${type}`);
    if (prices === target && !(prices.tables[type] || []).length) ingestItems(data, type);
  } catch {
    /* keep the local unique list */
  }
}

function isFlavourBlock(block, extra) {
  const lines = String(block || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) return false;
  if (lines.some((line) => /^\{/.test(line) || kindFromLineTag(line))) return false;
  const body = lines.filter(
    (line) =>
      !isItemJunkLine(line) &&
      !isRavenTouchedLine(line) &&
      !isCorruptedLine(line) &&
      !isUnidentifiedLine(line) &&
      !isSanctifiedLine(line) &&
      !isFracturedItemLine(line) &&
      !/^(mirrored|split|synthesised item)$/i.test(line)
  );
  if (!body.length) return false;
  if (body.some((line) => /[\d%+]/.test(line) || /^allocates /i.test(line) ||
    isPoe1MapRuleLine(stripAdvancedRanges(parseAffixStrings(line)), extra?.className))) return false;
  return body.some((line) => isFlavourLine(line, extra));
}

function identityFromBlocks(blocks, rarity) {
  for (const block of blocks || []) {
    const lines = String(block || "")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    if (!lines.length) continue;
    if (lines.some((line) => /^\{/.test(line) || /^(requirements|sockets|item level|quality)\b/i.test(line))) continue;
    if (isFlavourBlock(lines.join("\n"))) continue;
    const clean = lines.map((line) => cleanItemTitleLine(line)).filter((line) => isItemTitleLine(line) && !looksLikeModifierLine(line) && !/^\{/.test(line));
    if (!clean.length) continue;
    if (/^(normal|magic|currency|gem|divination card)$/i.test(rarity)) return { name: clean[0], baseType: clean[0] };
    if (clean.length >= 2) return { name: clean[0], baseType: clean[1] };
    return { name: clean[0], baseType: clean[0] };
  }
  return { name: "", baseType: "" };
}

function poe1AbyssJewelBase(raw) {
  const bases = ["Hypnotic Eye Jewel", "Murderous Eye Jewel", "Searching Eye Jewel", "Ghastly Eye Jewel", "Assembled Eye Jewel"];
  for (const line of String(raw || "").split("\n")) {
    const t = cleanItemTitleLine(line).toLowerCase();
    if (!t) continue;
    for (const base of bases) {
      const key = base.toLowerCase();
      if (t === key || t.endsWith(" " + key)) return base;
    }
  }
  return "";
}

function parsePoeItem(text) {
  const raw = String(text || "")
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .trim();
  if (!raw || (!/^Item Class:/im.test(raw) && !/^Rarity:/im.test(raw))) return null;
  const blocks = raw.split(/\n-{3,}\n/);
  const head = (blocks[0] || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  let rarity = "";
  let className = "";
  const rest = [];
  for (const line of head) {
    const itemClass = line.match(/^Item Class:\s*(.+)$/i);
    if (itemClass) {
      className = itemClass[1].trim();
      continue;
    }
    const rarityLine = line.match(/^Rarity:\s*(.+)$/i);
    if (rarityLine) {
      rarity = rarityLine[1].trim();
      continue;
    }
    rest.push(line);
  }
  const blueprint = activeGame() === "poe1" && /^blueprints?$/i.test(className);
  const looksLikeMod = (line) => looksLikeModifierLine(line) || isPoe1MapRuleLine(parseAffixStrings(line), className);
  const titleLines = rest.filter((line) => (isItemTitleLine(line) || (blueprint && poe1BlueprintBase(line))) &&
    !looksLikeMod(line)).map((line) => cleanItemTitleLine(line));
  const headerMods = rest.filter(looksLikeMod);
  let name = titleLines[0] || "";
  let baseType = titleLines[1] || "";
  const { unidentified, unidentifiedTier } = parseUnidentifiedFlag(raw);
  if (!name || (!baseType && /^(rare|unique)$/i.test(rarity))) {
    const extra = identityFromBlocks(blocks.slice(1), rarity);
    if (!name) name = cleanItemTitleLine(extra.name);
    if (!baseType) baseType = cleanItemTitleLine(extra.baseType);
  }
  if (isUnidentifiedLine(name)) name = "";
  if (isUnidentifiedLine(baseType)) baseType = "";
  if (activeGame() === "poe1" && unidentified && name) {
    baseType = titleLines[1] || name;
    if (/^rare$/i.test(rarity)) baseType = baseType.replace(/^Fated\s+/i, "");
  }
  else if (/^(currency|gem|divination card)$/i.test(rarity)) baseType = name || baseType;
  else if (/^normal$/i.test(rarity)) baseType = name || baseType;
  else if (activeGame() === "poe1" && /^magic$/i.test(rarity) && unidentified && !baseType) baseType = name;
  else if (/^magic$/i.test(rarity) && (!baseType || namesMatch(baseType, name))) baseType = magicItemBase(name, className);
  if (!baseType && /^(rare|unique|normal)$/i.test(rarity)) baseType = name;
  if (/abyss\s*jewels?/i.test(className)) {
    const eye = poe1AbyssJewelBase(raw);
    if (eye) {
      baseType = eye;
      if (/^abyss$/i.test(name)) name = eye;
    }
  }
  if (!name) return null;
  let qty = 1;
  let stackMax = 0;
  const stack = raw.match(/Stack Size:\s*([\d,]+)(?:\s*\/\s*([\d,]+))?/i);
  if (stack) {
    qty = Math.max(1, Number(stack[1].replace(/,/g, "")) || 1);
    stackMax = Math.max(0, Number(String(stack[2] || "").replace(/,/g, "")) || 0);
  }
  const corrupted =
    /^\s*(Corrupted|Twice Corrupted|Double Corrupted|Unmodifiable)\s*$/im.test(raw) ||
    /\{[^}]*Corruption Enhancement/i.test(raw);
  const flagLines = String(raw).split("\n");
  const mirrored = flagLines.some((line) => isMirroredLine(line));
  const sanctified = flagLines.some((line) => isSanctifiedLine(line));
  const foil = /^unique$/i.test(rarity) && flagLines.some((line) => /^foil unique$/i.test(foldItemFlagLine(line)));
  const vaalUnique = /^unique$/i.test(rarity) && (
    /^\s*(?:Item Class:\s*)?Vaal\s+(?:Body Armours?|Helmets?|Gloves|Boots|Shields?|Foc(?:us|i)|Weapons?|Quarterstaves|Staves|Bows|Quivers|Sceptres?|Wands?|Rings?|Amulets?|Belts)\s*$/im.test(raw) ||
    /^\{[^}\n]*\bVaal Unique\b/im.test(raw)
  );
  const props = parseLocalProps(raw);
  if (activeGame() === "poe1") {
    const sources = [...new Set(flagLines.map(poe1EldritchItemMarker).filter(Boolean))];
    if (sources.length) props.eldritchSources = sources;
  }
  const beast = /right-click to add this to your bestiary/i.test(raw) || /^Genus:/im.test(raw);
  if (activeGame() === "poe1" && /^Inscribed Ultimatum$/i.test(name)) {
    const challenge = raw.match(/^[\t ]*Challenge:[\t ]*([^\n]+)/im)?.[1]?.trim();
    const sacrificeLine = raw.match(/^[\t ]*Requires Sacrifice:[\t ]*([^\n]+)/im)?.[1]?.trim();
    const reward = raw.match(/^[\t ]*Reward:[\t ]*([^\n]+)/im)?.[1]?.trim();
    if (sacrificeLine || reward) {
      const amount = sacrificeLine?.match(/\s+[x×]\s*([\d,]+)$/i);
      const sacrifice = amount ? sacrificeLine.slice(0, amount.index) : sacrificeLine;
      props.ultimatum = { challenge, sacrifice, sacrificeAmount: amount?.[1].replace(/,/g, "") || "1", reward };
    }
  }
  if (activeGame() === "poe1" && /blueprints?/i.test(className)) {
    const wings = raw.match(/^Wings Revealed:\s*(\d+)\s*\/\s*(\d+)/im);
    if (wings) props.heistWings = [Number(wings[1]), Number(wings[2])];
  }
  if (activeGame() === "poe1" && /logbooks?/i.test(className)) {
    props.factions = Object.keys(POE1_LOGBOOK_FACTIONS).filter(name => raw.toLowerCase().includes(name.toLowerCase()));
  }
  if (isSkillGem({ rarity, className })) {
    const level = Number(raw.match(/^Level:\s*(\d+)/im)?.[1]);
    if (level > 0) props.gemLevel = level;
    if (activeGame() === "poe1") {
      const vaalName = /^Vaal\s/i.test(name) ? name : "Vaal " + name;
      const vaalHeading = blocks.slice(1).map(block => cleanItemTitleLine(block.trim().split("\n")[0]))
        .find(line => namesMatch(line, vaalName));
      const vaalSkill = vaalHeading || blocks.slice(1).map(block => block.trim())
        .filter(block => !block.includes("\n")).map(cleanItemTitleLine).find(line => /^Vaal [^:]+$/i.test(line));
      if (vaalSkill) {
        props.vaalSkill = vaalSkill;
        if (namesMatch(vaalSkill, vaalName)) name = baseType = vaalSkill;
      }
    }
  }
  const modBlocks = headerMods.length ? [headerMods.join("\n"), ...blocks.slice(1)] : blocks.slice(1);
  const parsedMods = parseClipboardMods(modBlocks, rarity, corrupted, name, baseType, className, props);
  const mods = parsedMods.mods;
  if (activeGame() === "poe1" && props.eldritchSources?.length) {
    const implicits = mods.filter((roll) => roll.kind === "implicit");
    if (/^gloves$/i.test(className)) {
      for (const roll of implicits) {
        if (roll.eldritch) continue;
        const source = /^Gain \d+ Rage on Attack Hit$/i.test(roll.text) ? "exarch"
          : /^\d+% of Physical Damage Converted to Cold Damage$/i.test(roll.text) ? "eater" : "";
        if (props.eldritchSources.includes(source)) roll.eldritch = source;
      }
    }
    const unlabelled = implicits.filter((roll) => !roll.eldritch);
    const remaining = props.eldritchSources.filter((source) => !implicits.some((roll) => roll.eldritch === source));
    if (unlabelled.length === 1 && remaining.length === 1) unlabelled[0].eldritch = remaining[0];
  }
  const ravenTouched =
    parsedMods.ravenTouched || /raven-?touched/i.test(parseAffixStrings(raw).replace(/[\u2010-\u2015]/g, "-"));
  const fractured =
    !!parsedMods.fractured ||
    flagLines.some((line) => isFracturedItemLine(line)) ||
    /\(fractured\)/i.test(raw) ||
    /\{[^}]*\bfractured\b/i.test(raw) ||
    (mods || []).some((mod) => !!mod.fractured);
  const useHit = raw.match(/(\d+)\s+uses? remaining/i);
  const usesRemaining = useHit ? Math.max(0, Number(String(useHit[1]).replace(/,/g, "")) || 0) : 0;
  const runeMods = mods.filter((mod) => canonicalRollKind(mod.kind) === "rune").length;
  const sockets = readSocketLine(raw);
  const runeSockets = Math.max(sockets.count, runeMods);
  const charmHit = raw.match(/^Charm Slots:\s*(\d+)/im);
  const charmSlots = charmHit ? Math.max(0, Number(charmHit[1]) || 0) : 0;
  const isCorrupted = corrupted || mods.some((mod) => canonicalRollKind(mod.kind) === "corrupt");
  const desecrated = mods.some((mod) => mod.desecrated) || /^\s*(?:Unrevealed )?Desecrated (?:Modifier|Item)\s*$/im.test(raw);
  let visceraSlot = poe1VisceraCategory(className) ? className : "";
  if (!visceraSlot && clipboardHasViscera(blocks, className)) {
    for (const block of blocks.slice(1)) {
      const lines = String(block || "").split("\n").map((line) => line.trim()).filter(Boolean);
      if (lines.length === 1 && poe1VisceraCategory(lines[0])) { visceraSlot = lines[0]; break; }
    }
  }
  return { name, baseType, rarity, className, qty, stackMax, corrupted: isCorrupted, mirrored, sanctified, foil, vaalUnique, desecrated, unidentified, unidentifiedTier, ravenTouched, fractured, mods, influences: parsedMods.influences || [], usesRemaining, runeSockets, links: sockets.links, socketColors: sockets.colors, charmSlots, props, visceraSlot, beast };
}

function readSocketLine(raw) {
  const sock = String(raw || "").match(/^Sockets:\s*(.+)$/im);
  if (!sock) return { count: 0, links: 0, colors: [] };
  const groups = sock[1].trim().split(/\s+/).filter(Boolean);
  const colors = [];
  let links = 0;
  for (const group of groups) {
    const parts = group.split("-").map((part) => part.trim()).filter(Boolean);
    if (parts.length > links) links = parts.length;
    for (const part of parts) {
      const letters = part.toUpperCase().match(/[RGBWAS]/g);
      colors.push(...(letters?.length ? letters : [String(part[0] || "S").toUpperCase()]));
    }
  }
  if (!colors.length) return { count: 0, links: 0, colors: [] };
  return { count: Math.min(6, colors.length), links: Math.min(6, links), colors: colors.slice(0, 6) };
}

function socketColorClass(color) {
  const c = String(color || "S").toUpperCase();
  return "RGBWAS".includes(c) ? c : "S";
}

function canonicalRollKind(kind) {
  const k = String(kind || "").toLowerCase();
  if (k === "implicit" || k === "enchant" || k === "rune" || k === "corrupt" || k === "skill") return k;
  return "explicit";
}

function isBaseModKind(kind) {
  return canonicalRollKind(kind) !== "explicit";
}

function rollSlot(roll) {
  const s = String(roll && typeof roll === "object" ? roll.slot : "").toLowerCase();
  return s === "prefix" || s === "suffix" ? s : "";
}

function rollHasAffixTiers(roll) {
  if (roll?.unique || roll?.ghost) return false;
  const kind = canonicalRollKind(roll?.kind);
  if (kind === "corrupt" || kind === "implicit" || kind === "enchant" || kind === "rune" || kind === "skill") return false;
  return !!rollSlot(roll);
}

function poe1InfluenceName(line) {
  const hit = String(line || "").trim().match(/^(shaper|elder|crusader|hunter|redeemer|warlord)\s+item$/i);
  return hit ? hit[1].toLowerCase() : "";
}

function poe1EldritchItemMarker(line) {
  const flag = foldItemFlagLine(line).toLowerCase();
  if (flag === "searing exarch item") return "exarch";
  if (flag === "eater of worlds item") return "eater";
  return "";
}

function eldritchFromHeader(line) {
  const text = String(line || "");
  const named = activeGame() === "poe1" &&
    text.match(/\b(eater of worlds|searing exarch)\s+implicit modifier\s*\((lesser|greater|grand|exceptional|exquisite|perfect)\)/i);
  if (named) return { eldritch: /eater/i.test(named[1]) ? "eater" : "exarch", eldritchRank: named[2].toLowerCase() };
  const hit = text.match(/\b(lesser|greater|grand|exceptional|exquisite|perfect)\s+(eater of worlds|searing exarch)\b/i);
  if (!hit) return null;
  return { eldritch: /eater/i.test(hit[2]) ? "eater" : "exarch", eldritchRank: hit[1].toLowerCase() };
}

function parseModInfoLine(rawLine) {
  const inner = String(rawLine || "")
    .replace(/^\{|\}$/g, "")
    .trim();
  const tierHit = inner.match(/\(tier:\s*(\d+)\)/i);
  const tier = tierHit ? Number(tierHit[1]) || 0 : 0;
  const fractured = /\bfractured\b/i.test(inner);
  const crafted = /\bcrafted\b/i.test(inner);
  if (/corruption enhancement/i.test(inner) || /corrupted implicit/i.test(inner)) return { kind: "corrupt", slot: "", tier, unique: false, fractured, crafted };
  if (/\bprefix modifier\b/i.test(inner) || /^prefix\b/i.test(inner)) return { kind: "explicit", slot: "prefix", tier, unique: false, fractured, crafted };
  if (/\bsuffix modifier\b/i.test(inner) || /^suffix\b/i.test(inner)) return { kind: "explicit", slot: "suffix", tier, unique: false, fractured, crafted };
  if (
    /\benchant modifier\b/i.test(inner) ||
    /^enchant\b/i.test(inner) ||
    /^enhancement\b/i.test(inner)
  ) {
    return { kind: "enchant", slot: "", tier, unique: false, fractured, crafted };
  }
  if (/\bimplicit modifier\b/i.test(inner) || /^implicit\b/i.test(inner)) return { kind: "implicit", slot: "", tier, unique: false, fractured, crafted };
  if (/\b(?:added )?augment modifier\b/i.test(inner) || /\brune modifier\b/i.test(inner) || /^(?:rune|augment|added augment)\b/i.test(inner)) {
    return { kind: "rune", slot: "", tier, unique: false, fractured, crafted };
  }
  if (/\b(?:vaal )?unique modifier\b/i.test(inner)) return { kind: "explicit", slot: "", tier: 0, unique: true, fractured, crafted };
  if (/\bexplicit modifier\b/i.test(inner) || /^explicit\b/i.test(inner)) return { kind: "explicit", slot: "", tier, unique: false, fractured, crafted };
  return { kind: "explicit", slot: "", tier, unique: false, fractured, crafted };
}

function kindFromLineTag(rawLine) {
  const t = String(rawLine || "");
  if (/\((?:added )?(?:rune|augment)\)\s*$/i.test(t) || /\((?:added )?(?:rune|augment)\)/i.test(t)) return "rune";
  if (/\(enchant\)\s*$/i.test(t) || /\(enchant\)/i.test(t)) return "enchant";
  if (/\(implicit\)\s*$/i.test(t) || /\(implicit\)/i.test(t)) return "implicit";
  return "";
}

function parseClipboardMods(blocks, rarity, corrupted, itemName = "", itemBase = "", className = "", props = null) {
  if (/^(currency|gem|divination card)$/i.test(rarity)) {
    const mods = activeGame() === "poe1" && /^gem$/i.test(rarity)
      ? normalizeRolls(blocks.flatMap(block => block.split("\n"))
        .map(poe1ImbuedSupportText).filter(Boolean)
        .map(text => ({ text, pick: true })))
      : [];
    return { mods, ravenTouched: false, fractured: false };
  }
  const charm = /charm/i.test(className);
  const uniqueItem = /unique/i.test(String(rarity || ""));
  const corruptedJewel = activeGame() === "poe1" && corrupted && /\bjewels?\b/i.test(className);
  const viscera = clipboardHasViscera(blocks, className);
  const poe1Map = isPoe1Map(className);
  const context = { className, viscera };
  const groups = [];
  const influences = new Set();
  let affix = 0;
  let afterFooter = false;
  let ravenTouched = false;
  let itemFractured = false;
  for (const part of blocks || []) {
    if (afterFooter) break;
    const block = joinPoe2ModLines(part);
    if (isFlavourBlock(block, context)) continue;
    let sectionKind = "explicit";
    let sectionSlot = "";
    let sectionTier = 0;
    let sectionUnique = false;
    let sectionFractured = false;
    let sectionDesecrated = false;
    let sectionCrafted = false;
    let sectionEldritch = null;
    let headerAffix = 0;
    let sawHeader = false;
    const collected = [];
    function takeMod(row) {
      if (sectionEldritch) {
        row.kind = "implicit";
        row.slot = "";
        row.eldritch = sectionEldritch.eldritch;
        row.eldritchRank = sectionEldritch.eldritchRank;
      }
      collected.push(row);
    }
    for (const line of String(block || "").split("\n")) {
      const rawLine = line.trim();
      if (!rawLine) continue;
      if (isItemJunkLine(rawLine)) continue;
      if (activeGame() === "poe1" && poe1EldritchItemMarker(rawLine)) continue;
      if (itemName && namesMatch(rawLine, itemName) && !looksLikeModifierLine(rawLine)) continue;
      if (itemBase && namesMatch(rawLine, itemBase) && !looksLikeModifierLine(rawLine)) continue;
      if (/^\{/.test(rawLine)) {
        if (isRavenTouchedLine(rawLine) || /raven-?touched/i.test(rawLine)) ravenTouched = true;
        const header = /\bmodifier\b/i.test(rawLine);
        const taggedBody = rawLine.replace(/\{[^}]*\}/g, " ").replace(/\s+/g, " ").trim();
        if (!header && taggedBody && /[\d%]/.test(taggedBody)) {
          const crafted = /\{crafted\}/i.test(rawLine) || /\(crafted\)/i.test(rawLine) || sectionCrafted;
          takeMod({
            text: parseAffixStrings(taggedBody).replace(/\s*\(desecrated\)/gi, "").replace(/\s*\(crafted\)/gi, ""),
            kind: sectionKind,
            slot: sectionSlot,
            affix: sawHeader ? headerAffix : 0,
            tier: sawHeader ? sectionTier : 0,
            unique: sawHeader ? sectionUnique : false,
            fractured: lineHasFracturedTag(rawLine) || (sawHeader && sectionFractured),
            desecrated: /\(desecrated\)/i.test(rawLine) || (sawHeader && sectionDesecrated),
            crafted,
            charm,
          });
          if (crafted) sectionCrafted = true;
          continue;
        }
        const info = parseModInfoLine(rawLine);
        sectionEldritch = eldritchFromHeader(rawLine);
        sectionKind = info.kind;
        sectionSlot = info.slot;
        sectionTier = info.tier || 0;
        sectionUnique = !!info.unique;
        sectionFractured = !!info.fractured;
        sectionDesecrated = /\bdesecrated\b/i.test(rawLine);
        sectionCrafted = !!info.crafted;
        if (sectionFractured) itemFractured = true;
        affix += 1;
        headerAffix = affix;
        sawHeader = true;
        continue;
      }
      if (/^(requirements|sockets|item level|quality|armour|evasion rating|energy shield|ward|stack size|level:|str:|dex:|int:|note:|requires:)/i.test(rawLine) &&
          !(activeGame() === "poe2" && (poe2KnownMod(rawLine) || /^(?:armour|evasion rating|energy shield|ward)\b[^:]*$/i.test(rawLine)))) continue;
      if (isRavenTouchedLine(rawLine)) {
        ravenTouched = true;
        continue;
      }
      if (
        isCorruptedLine(rawLine) ||
        isUnidentifiedLine(rawLine) ||
        isSanctifiedLine(rawLine) ||
        isFracturedItemLine(rawLine) ||
        /^(mirrored|split|synthesised item|foil unique)$/i.test(rawLine) ||
        /^Vaal\s+(?:Body Armours?|Helmets?|Gloves|Boots|Shields?|Foc(?:us|i)|Weapons?)$/i.test(rawLine)
      ) {
        if (isFracturedItemLine(rawLine)) itemFractured = true;
        if (isCorruptedLine(rawLine) || isMirroredLine(rawLine)) afterFooter = true;
        continue;
      }
      const logbookFaction = activeGame() === "poe1" && /logbooks?/i.test(className) ? poe1LogbookFactionName(rawLine) : "";
      if (logbookFaction) {
        takeMod({
          text: logbookFaction,
          kind: "implicit",
          slot: "",
          affix: 0,
          tier: 0,
          unique: false,
          fractured: false,
          desecrated: false,
          crafted: false,
          charm,
        });
        continue;
      }
      if (isFlavourLine(rawLine, context)) continue;
      const influence = poe1InfluenceName(rawLine);
      if (influence) { influences.add(influence); continue; }
      if (poe1VisceraCategory(rawLine)) continue;
      const tagged = kindFromLineTag(rawLine);
      if (!(activeGame() === "poe1" && (sawHeader || /^Added Small Passive Skills (?:also )?Grant:/i.test(rawLine))) &&
          !tagged && /:\s/.test(rawLine) && !/^[+\-\d({]/.test(rawLine) && !isGrantedSkillRoll(rawLine) && !poe2FixedRoll(parseAffixStrings(rawLine)) && !poe2KnownMod(rawLine)) continue;
      if (rawLine.length > 160 && !poe2KnownMod(rawLine)) continue;
      const lineKind = tagged || sectionKind;
      const kind = corruptedJewel && lineKind === "implicit" ? "corrupt" : lineKind;
      const fractured = lineHasFracturedTag(rawLine) || (sawHeader && sectionFractured);
      if (fractured) itemFractured = true;
      takeMod({
        text: parseAffixStrings(rawLine).replace(/\s*\(desecrated\)/gi, "").replace(/\s*\(crafted\)/gi, ""),
        kind,
        slot: tagged ? "" : sectionSlot,
        affix: sawHeader ? headerAffix : 0,
        tier: sawHeader ? sectionTier : 0,
        unique: sawHeader ? sectionUnique : false,
        fractured,
        desecrated: /\(desecrated\)/i.test(rawLine) || (sawHeader && sectionDesecrated),
        crafted: /\(crafted\)/i.test(rawLine) || /\{crafted\}/i.test(rawLine) || (sawHeader && sectionCrafted),
        charm,
      });
    }
    let seenSlot = false;
    for (const mod of collected) {
      if (rollSlot(mod)) seenSlot = true;
      else if (
        !poe1Map && !corruptedJewel &&
        !seenSlot &&
        !mod.unique &&
        !mod.crafted &&
        !(activeGame() === "poe2" && (mod.desecrated || mod.fractured)) &&
        !uniqueItem &&
        canonicalRollKind(mod.kind) === "explicit" &&
        !rollSlot(mod) &&
        !isAllocatesRoll(mod.text) &&
        !isGrantedSkillRoll(mod.text) &&
        !isPoe1ClusterExplicit(mod.text)
      ) {
        mod.kind = corrupted ? "corrupt" : "implicit";
      }
    }
    if (collected.some((mod) => canonicalRollKind(mod.kind) === "rune")) {
      for (const mod of collected) {
        if (canonicalRollKind(mod.kind) !== "explicit" || rollSlot(mod) || mod.unique) continue;
        if (isAllocatesRoll(mod.text) || isGrantedSkillRoll(mod.text)) continue;
        mod.kind = "rune";
      }
    }
    if (collected.length) groups.push(collected);
  }
  const runeAt = groups.findIndex((group) => group.some((mod) => canonicalRollKind(mod.kind) === "rune"));
  const affixAt = groups.findIndex((group) => group.some((mod) => rollSlot(mod)));
  const cut = [runeAt, affixAt].filter((n) => n > 0).sort((a, b) => a - b)[0];
  if (!poe1Map && !corruptedJewel && cut > 0) {
    for (let i = 0; i < cut; i++) {
      for (const mod of groups[i]) {
        if (uniqueItem || mod.unique || canonicalRollKind(mod.kind) !== "explicit" || rollSlot(mod)) continue;
        if (isAllocatesRoll(mod.text) || isGrantedSkillRoll(mod.text)) continue;
        mod.kind = corrupted ? "corrupt" : "implicit";
      }
    }
  }
  if (corruptedJewel) {
    // Plain Ctrl+C lists untitled jewel implicits in their own block before the affixes.
    // A normal jewel has no explicit affix block.
    const affixStart = /^normal$/i.test(rarity) ? groups.length :
      Math.max(0, groups.findLastIndex(group => group.some(mod => mod.kind === "explicit")));
    for (const group of groups.slice(0, affixStart)) {
      for (const mod of group) {
        if (mod.kind === "explicit" && !mod.affix && !rollSlot(mod)) mod.kind = "corrupt";
      }
    }
  } else if (!poe1Map && !groups.some(group => group.some(mod => isBaseModKind(mod.kind) || rollSlot(mod)))) {
    const modGroups = groups.filter(group => group.some(mod => isUsefulRoll(mod.text, mod.kind, mod) || /[\d%+]/.test(mod.text)));
    const last = modGroups[modGroups.length - 1];
    for (const group of modGroups) {
      if (group === last) continue;
      if (!corrupted && group !== modGroups[0]) continue;
      for (const mod of group) {
        if (uniqueItem || mod.unique || isAllocatesRoll(mod.text) || isGrantedSkillRoll(mod.text) || isPoe1ClusterExplicit(mod.text)) continue;
        mod.kind = "implicit";
      }
    }
  }
  const flat = groups.flat();
  for (const mod of flat) {
    if (viscera) {
      mod.kind = "implicit";
      mod.unique = false;
      mod.slot = "";
      mod.tier = 0;
      continue;
    }
    if (isGrantedSkillRoll(mod.text)) mod.kind = "skill";
    if (isAllocatesRoll(mod.text) && !rollSlot(mod)) mod.kind = "enchant";
    if (uniqueItem && canonicalRollKind(mod.kind) === "explicit" && !rollSlot(mod)) {
      mod.unique = true;
      mod.tier = 0;
    }
  }
  return { mods: cleanClipboardRolls(flat, { className, props, name: itemName, rarity, baseType: itemBase, viscera }), ravenTouched, fractured: itemFractured || flat.some((mod) => !!mod.fractured), influences: [...influences] };
}

function parseAffixStrings(text) {
  return String(text || "").replace(/\[([^\]|]+)\|?([^\]]*)\]/g, (_, a, b) => b || a);
}

function stripAdvancedRanges(text) {
  return String(text || "")
    .replace(/\s*[—–]\s*Unscalable Value/gi, "")
    .replace(/\s*\((?:augmented|unmet|implicit|enchant|fractured|crafted|(?:added )?(?:rune|augment)|unscalable(?: value)?)\)/gi, "")
    .replace(/([+-]?)(-?\d+(?:\.\d+)?)\((?:[^)]*)\)/g, (_, sign, n) => (sign || "") + n)
    .replace(/\(([-+]?\d[\d.\s,|/~—–-]*[-+]?\d)\)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isUsefulRoll(text, kind, extra) {
  const t = stripReminderText(stripAdvancedRanges(parseAffixStrings(String(text || ""))).trim());
  if (!t || t.length > 160 && !poe2KnownMod(t)) return false;
  if (activeGame() === "poe1" && poe1EldritchItemMarker(t)) return false;
  if (/^(shaper|elder|crusader|hunter|redeemer|warlord)\s+item$/i.test(t)) return false;
  if (/^\([^()]{8,}\)$/.test(t)) return false;
  if (isFlavourLine(t, extra)) return false;
  if (/logbooks?/i.test(extra?.className || "") && /^area contains\b/i.test(t)) return true;
  if (isOriginatorMemoryLine(t)) return true;
  if (isPoe1MapRuleLine(t, extra?.className)) return true;
  if (extra?.viscera && !/[\d%+]/.test(t)) return false;
  if (isRavenTouchedLine(t)) return false;
  if (/^you cannot use this item/i.test(t)) return false;
  if (/stats will be ignored/i.test(t)) return false;
  if (/^place into an item socket/i.test(t)) return false;
  if (/^used when you/i.test(t) && !extra?.charm) return false;
  if (/^right click/i.test(t)) return false;
  if (/^this item can be anointed/i.test(t)) return false;
  if (/^can have up to/i.test(t)) return false;
  if ((kind === "implicit" || canonicalRollKind(kind) === "implicit") && /\bflasks?\b/i.test(String(extra?.className || "")) && !/\bcharms?\b/i.test(String(extra?.className || ""))) return false;
  if (/^\d+\s+uses? remaining$/i.test(t)) return false;
  if (/flask/i.test(String(extra?.className || "")) && isFlaskBaseEffectLine(t)) return false;
  // Charge state is not a trade filter
  if (/^consumes\b.+\bcharges?\b/i.test(t) && !poe2KnownMod(t)) return false;
  if (/^currently has\b.+\bcharges?\b/i.test(t)) return false;
  if (/^\{/.test(t)) return false;
  if (!isBaseModKind(kind)) {
    if (/^has\b.*\b(charm slot|socketable)/i.test(t)) return !/belt/i.test(String(extra?.className || "")) && poe2KnownMod(t);
    if (/socketable/i.test(t) && !/per socket/i.test(t)) return false;
    if (/flask recovery applied instantly/i.test(t)) return false;
    if (/^grants skill/i.test(t)) return false;
  }
  if (/[\d%+]/.test(t) || /^allocates /i.test(t) || /^grants skill/i.test(t)) return true;
  if (/^has\b.*\b(charm slot|socketable)/i.test(t)) return true;
  if (isBaseModKind(kind) && t.length >= 8 && !/[.!?]$/.test(t)) return true;
  if (poe2FixedRoll(t)) return true;
  if (extra?.unique && t.length >= 8 && !/[.!?]$/.test(t)) return true;
  if (activeGame() === "poe1" && extra?.affix > 0 && t.length >= 8 && !/[.!?]$/.test(t)) return true;
  if (/\bflasks?\b/i.test(t) && t.length >= 12 && !/[.!?]$/.test(t)) return true;
  if (/^(you|your|gain|grants|adds|cannot|always|enemies|allies|magic utility)\b/i.test(t) && t.length >= 16) return true;
  return false;
}

function keepRollMeta(roll, text, kind, slot, pick) {
  const row = { text, kind, slot, pick };
  if (Number.isInteger(roll?.affix) && roll.affix > 0) row.affix = roll.affix;
  if (Number(roll?.tier) > 0) row.tier = Number(roll.tier);
  if (roll?.unique) row.unique = true;
  if (roll?.fractured) row.fractured = true;
  if (roll?.desecrated) row.desecrated = true;
  if (roll?.crafted) row.crafted = true;
  if (roll?.eldritch === "eater" || roll?.eldritch === "exarch") row.eldritch = roll.eldritch;
  if (/^(lesser|greater|grand|exceptional|exquisite|perfect)$/.test(roll?.eldritchRank || "")) row.eldritchRank = roll.eldritchRank;
  if (roll?.charm) row.charm = true;
  if (roll?.pickedOff) row.pickedOff = true;
  if (Number.isInteger(roll?.rid) && roll.rid > 0) row.rid = roll.rid;
  if (Number.isFinite(roll?.lo) && Number.isFinite(roll?.hi)) {
    row.lo = Number(roll.lo);
    row.hi = Number(roll.hi);
    row.value = Number.isFinite(roll.value) ? Number(roll.value) : firstClipboardRoll(text);
    row.wantMin = Number.isFinite(roll.wantMin) ? Number(roll.wantMin) : row.value;
    if (Number.isFinite(roll.wantMax)) row.wantMax = Number(roll.wantMax);
    if (roll.flatAvg) {
      row.flatAvg = true;
      if (Number.isFinite(roll.flatA)) row.flatA = Number(roll.flatA);
      if (Number.isFinite(roll.flatB)) row.flatB = Number(roll.flatB);
    }
    if (Number.isFinite(roll.spanLo)) row.spanLo = Number(roll.spanLo);
    if (Number.isFinite(roll.spanHi)) row.spanHi = Number(roll.spanHi);
    if (Number(roll.spanSteps) > 1) row.spanSteps = Number(roll.spanSteps);
    const tiers = parseSpanTiers(roll.spanTiers);
    if (tiers.length) row.spanTiers = tiers;
    if (Array.isArray(roll.extra) && roll.extra.length) {
      row.extra = roll.extra
        .map((ex) => {
          const lo = Number(ex?.lo);
          const hi = Number(ex?.hi);
          const value = Number.isFinite(ex.value) ? Number(ex.value) : lo;
          if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null;
          const next = { lo, hi, value: Number.isFinite(value) ? value : lo };
          if (Number.isFinite(ex.spanLo)) next.spanLo = Number(ex.spanLo);
          if (Number.isFinite(ex.spanHi)) next.spanHi = Number(ex.spanHi);
          if (Number.isFinite(ex.wantMin)) next.wantMin = Number(ex.wantMin);
          if (Number.isFinite(ex.wantMax)) next.wantMax = Number(ex.wantMax);
          const extraTiers = parseSpanTiers(ex.spanTiers);
          if (extraTiers.length) next.spanTiers = extraTiers;
          return next;
        })
        .filter(Boolean);
    }
  }
  return row;
}

function markHybridRolls(rows) {
  const counts = new Map();
  for (const row of rows || []) {
    if (!row.affix || !rollSlot(row)) continue;
    counts.set(row.affix, (counts.get(row.affix) || 0) + 1);
  }
  for (const row of rows || []) {
    if (row.affix && rollSlot(row) && counts.get(row.affix) > 1) row.hybrid = true;
    else delete row.hybrid;
  }
  return rows;
}

function cleanClipboardRolls(mods, ctx) {
  const out = [];
  const splitPersonality = activeGame() === "poe1" && /^unique$/i.test(ctx?.rarity || "") &&
    namesMatch(ctx?.name, "Split Personality");
  let rid = 0;
  for (const mod of mods || []) {
    const kind = canonicalRollKind(mod && typeof mod === "object" ? mod.kind : "");
    const slot = rollSlot(mod);
    const raw = rollLineText(mod) || String(mod || "");
    const text = stripReminderText(stripAdvancedRanges(
      parseAffixStrings(raw)
        .replace(/\s*\((?:augmented|unmet|implicit|enchant|fractured|(?:added )?(?:rune|augment))\)/gi, "")
        .replace(/\s+/g, " ")
        .trim()
    ));
    if (!isUsefulRoll(text, kind, { charm: mod?.charm, unique: mod?.unique, affix: mod?.affix, viscera: !!ctx?.viscera, className: ctx?.className })) continue;
    const clusterEnchant = activeGame() === "poe1" && kind === "enchant" && clusterJewelSize(ctx) &&
      !isDefaultPoe1ClusterSocket({ text }, ctx);
    const splitVariant = splitPersonality && kind === "explicit" &&
      /^\+\d+ to (?:Accuracy Rating|Armour|Evasion Rating|Strength|Dexterity|Intelligence|maximum (?:Life|Mana|Energy Shield))$/i.test(text);
    const row = keepRollMeta(mod, text, kind, slot,
      !mod?.pickedOff && (clusterEnchant || splitVariant || (ctx?.viscera || poe1VisceraItem(ctx)) && kind === "implicit"));
    if (weaponEleFlatOnlyForDps(row, ctx)) row.pick = false;
    row.rid = ++rid;
    applyRollSpan(row, raw);
    out.push(row);
    if (out.length >= 32) break;
  }
  return expandRollSpans(markHybridRolls(out), ctx);
}

function shortRoll(text) {
  return stripAdvancedRanges(String(text || ""))
    .replace(/\s*\((?:augmented|unmet|implicit|enchant|fractured|rune)\)/gi, "")
    .replace(/\bmaximum /gi, "")
    .replace(/\bto Fire Resistance/gi, " Fire Res")
    .replace(/\bto Cold Resistance/gi, " Cold Res")
    .replace(/\bto Lightning Resistance/gi, " Lightning Res")
    .replace(/\bto Chaos Resistance/gi, " Chaos Res")
    .replace(/\bto all Elemental Resistances/gi, " all Res")
    .replace(/\ball Elemental Resistances/gi, " all Res")
    .replace(/\bto Spirit/gi, " Spirit")
    .replace(/\bto Strength/gi, " Str")
    .replace(/\bto Dexterity/gi, " Dex")
    .replace(/\bto Intelligence/gi, " Int")
    .replace(/\bto all Attributes/gi, " all Attr")
    .replace(/\bto Accuracy Rating/gi, " Acc")
    .replace(/\bto Life/gi, " Life")
    .replace(/\bto Mana/gi, " Mana")
    .replace(/\bincreased /gi, "")
    .replace(/\badditional /gi, "")
    .replace(/\bGlobal Armour, Evasion and Energy Shield/gi, " defences")
    .replace(/\bEnergy Shield/gi, " ES")
    .replace(/\bEvasion Rating/gi, " Evasion")
    .replace(/\bStun Threshold/gi, " Stun")
    .replace(/\bLife Regeneration per second/gi, " Life regen")
    .replace(/\sper Socket filled/gi, "/sock")
    .replace(/\sper Socketed Item/gi, "/sock")
    .replace(/\sper Socket/gi, "/sock")
    .replace(/\s+/g, " ")
    .trim();
}

function rollLineText(roll) {
  return typeof roll === "string" ? roll : roll?.text || "";
}

function normalizeRolls(rolls, ctx) {
  const out = [];
  let rid = 0;
  for (const roll of rolls || []) {
    if (Number.isInteger(roll?.rid) && roll.rid > rid) rid = roll.rid;
  }
  for (const roll of rolls || []) {
    const kind = canonicalRollKind(roll && typeof roll === "object" ? roll.kind : "");
    const slot = rollSlot(roll);
    const raw = rollLineText(roll);
    const text = stripReminderText(stripAdvancedRanges(parseAffixStrings(raw)));
    const viscera = ctx?.viscera || poe1VisceraItem(ctx);
    const flask = /\bflasks?\b/i.test(String(ctx?.className || "")) && !/\bcharms?\b/i.test(String(ctx?.className || ""));
    const keepClass = viscera || isPoe1Map(ctx?.className) || /logbooks?/i.test(ctx?.className || "") || flask;
    const context = keepClass ? { ...roll, className: ctx?.className, viscera } : roll;
    if (!isUsefulRoll(text, kind, context)) continue;
    const visceraOn = (ctx?.viscera || poe1VisceraItem(ctx)) && kind === "implicit" && !roll?.pickedOff;
    const row = keepRollMeta(roll, text, kind, slot, visceraOn || !!(roll && typeof roll === "object" && roll.pick));
    if (weaponEleFlatOnlyForDps(row, ctx)) row.pick = false;
    if (!Number.isInteger(row.rid) || row.rid < 1) row.rid = ++rid;
    else if (row.rid > rid) rid = row.rid;
    applyRollSpan(row, raw);
    out.push(row);
    if (out.length >= 32) break;
  }
  if (activeGame() === "poe1") {
    const grants = out.filter(isClusterGrantEnchant);
    if (grants.length > 1) {
      const affix = 1 + Math.max(0, ...out.filter(roll => !isClusterGrantEnchant(roll)).map(roll => roll.affix || 0));
      const pick = grants.some(roll => roll.pick);
      const pickedOff = !pick && grants.some(roll => roll.pickedOff);
      for (const roll of grants) {
        roll.affix = affix;
        roll.pick = pick;
        roll.pickedOff = pickedOff;
      }
    }
  }
  return expandRollSpans(markHybridRolls(out), ctx);
}

function tabletUsesText(drop) {
  const uses = Number(drop?.usesRemaining);
  if (!(uses > 0)) return "";
  return uses === 1 ? "1 use remaining" : uses + " uses remaining";
}

function isTabletUsesRoll(text) {
  return /^\d+\s+uses? remaining$/i.test(String(text || "").trim());
}

function withTabletUsesRoll(drop, rolls) {
  const text = tabletUsesText(drop);
  if (!text) return rolls;
  if (rolls.some((roll) => isTabletUsesRoll(roll.text))) {
    return rolls.map((roll) => (isTabletUsesRoll(roll.text) ? { ...roll, pick: !!drop.pickUses, kind: "implicit" } : roll));
  }
  const row = { text, kind: "implicit", pick: !!drop.pickUses };
  const list = rolls.slice();
  let at = -1;
  for (let i = 0; i < list.length; i++) {
    if (/^adds .+\s+to a map$/i.test(list[i].text)) at = i + 1;
    else if (at < 0 && list[i].kind === "implicit") at = i + 1;
  }
  if (at < 0) list.unshift(row);
  else list.splice(at, 0, row);
  return list;
}

function clusterJewelSize(drop) {
  return `${drop?.baseType || ""} ${drop?.name || ""}`.match(/\b(small|medium|large) cluster jewel\b/i)?.[1].toLowerCase();
}

function isDefaultPoe1ClusterSocket(roll, drop) {
  if (activeGame() !== "poe1") return false;
  const sockets = (roll?.text || "").match(/^(\d+) Added Passive Skills? (?:is|are) (?:a )?Jewel Sockets?$/i);
  if (!sockets) return false;
  return Number(sockets[1]) === { small: 0, medium: 1, large: 2 }[clusterJewelSize(drop)];
}

function isPoe1TimelessJewelDescription(roll, drop) {
  return activeGame() === "poe1" && /^timeless jewel$/i.test(drop?.baseType || "") &&
    /^(?:Historic|Passives in radius are conquered by .+)$/i.test(roll.text);
}

function pickedRolls(drop) {
  let rolls = withTabletUsesRoll(drop, normalizeRolls(drop?.rolls, drop)).filter(roll =>
    roll.pick && !isDefaultPoe1ClusterSocket(roll, drop) && !isPoe1TimelessJewelDescription(roll, drop));
  if (drop?.collapseRes) {
    rolls = rolls.filter((roll) => resistanceValue(roll) == null);
    if (drop.pickTotalRes) rolls.push({ text: "Total Resistance", totalResistance: true, wantMin: Number.isFinite(drop.wantTotalRes) ? drop.wantTotalRes : resistanceTotal(drop).value, pick: true });
  }
  return rolls;
}

function resistanceValue(roll) {
  const text = stripAdvancedRanges(parseAffixStrings(roll?.text || "")).trim();
  const match = text.match(/^([+-]?\d+(?:\.\d+)?)% to (all elemental resistances|all resistances|(?:fire|cold|lightning|chaos)(?: and (?:fire|cold|lightning|chaos))? resistances?)$/i);
  if (!match) return null;
  const types = match[2].toLowerCase();
  if (types === "all resistances" || types.includes("chaos")) return null;
  const count = types === "all elemental resistances" ? 3 : types.includes(" and ") ? 2 : 1;
  return Number(match[1]) * count;
}

function resistanceTotal(drop) {
  const rows = inspectRolls(drop).filter((roll) => resistanceValue(roll) != null);
  return { count: rows.length, value: rows.reduce((sum, roll) => sum + resistanceValue(roll), 0) };
}

function changeResistanceView(log, drop, action, value) {
  if (!drop) return;
  const key = action === "collapse" ? "collapseRes" : action === "pick" ? "pickTotalRes" : "";
  if (!key) return;
  // Apply the state requested by the rendered control, even if a message is repeated.
  const next = value === "true" || value === true;
  if (!!drop[key] === next) return;
  drop[key] = next;
  commitDropSliderMin(log, drop);
}

function resistanceControlsHtml(log, drop) {
  if (activeGame() === "poe1" && drop.unidentified) return "";
  const total = resistanceTotal(drop);
  if (!total.count) return "";
  const mark = `data-pick-drop="${esc(drop.id)}" data-pick-log="${esc(log.id)}"`;
  const lo = Math.min(0, total.value, Number.isFinite(drop.wantTotalRes) ? drop.wantTotalRes : 0);
  const hi = Math.max(1, total.value, Number.isFinite(drop.wantTotalRes) ? drop.wantTotalRes : 0);
  const value = Math.max(lo, Math.min(hi, Number.isFinite(drop.wantTotalRes) ? drop.wantTotalRes : total.value));
  return `<div class="price-overlay-resistance-controls" data-res-state="${!!drop.collapseRes}:${!!drop.pickTotalRes}">${drop.collapseRes ? `<div class="price-overlay-mod-wrap${drop.pickTotalRes ? " is-on" : ""}"><div class="price-overlay-mod-line" data-res-action="pick" data-res-value="${!drop.pickTotalRes}" ${mark} title="Total fire, cold and lightning resistance"><button type="button" class="price-overlay-q-toggle" aria-pressed="${!!drop.pickTotalRes}" aria-label="Select total resistance"><i class="price-overlay-dps-box" aria-hidden="true"></i></button><div class="price-overlay-mod"><span class="price-overlay-mod-main"><span class="price-overlay-mod-text"><b data-roll-live="total-resistance">${value}</b>% Total Resistance</span></span></div></div><div class="price-overlay-span"><span>${lo}</span><div class="price-overlay-span-bar"><input type="range" min="${lo}" max="${hi}" step="1" value="${value}" data-span-rid="total-resistance" ${mark} style="--fill:${(value-lo)/(hi-lo)*100}" aria-label="Total resistance minimum" /></div><span>${hi}</span></div></div>` : ""}<button type="button" class="btn" data-res-action="collapse" data-res-value="${!drop.collapseRes}" ${mark} aria-expanded="${!drop.collapseRes}">${drop.collapseRes ? "Expand resistances" : "Collapse resistances"}</button></div>`;
}

function inspectRolls(drop) {
  const rolls = normalizeRolls(drop?.rolls, drop).filter(roll => !isDefaultPoe1ClusterSocket(roll, drop));
  let list = rolls;
  if (!rolls.some((roll) => {
    const kind = canonicalRollKind(roll.kind);
    return kind === "implicit" || kind === "corrupt" || kind === "skill";
  })) {
    const seen = new Set(rolls.map((roll) => roll.text.toLowerCase()));
    const extras = [];
    for (const line of lookupLore(drop?.name)?.implicits || []) {
      const text = parseAffixStrings(line)
        .replace(/\s*\((?:augmented|unmet|implicit|enchant|rune)\)/gi, "")
        .replace(/\s+/g, " ")
        .trim();
      if (!isUsefulRoll(text, "implicit") || seen.has(text.toLowerCase())) continue;
      seen.add(text.toLowerCase());
      extras.push({ text, kind: "implicit", pick: false, ghost: true });
    }
    list = extras.concat(rolls);
  }
  return withTabletUsesRoll(drop, list);
}

function overlayLogDrop(logId, dropId) {
  const target = inspectTarget();
  const log =
    (logId && state.logs.find((item) => item.id === logId)) ||
    target?.log ||
    liveLog() ||
    (target ? { id: target.log?.id || "", drops: [target.drop] } : null);
  const drop = dropId
    ? (log?.drops || []).find(item => item.id === dropId) || (target?.drop?.id === dropId ? target.drop : null)
    : target?.drop || null;
  return { log, drop };
}

function inspectTarget() {
  if (!ui.inspect?.dropId) return null;
  const held = ui.inspect.drop;
  if (held?.id === ui.inspect.dropId) {
    const log = state.logs.find((item) => item.id === ui.inspect.logId) || ui.inspect.log || { id: ui.inspect.logId || "", drops: [held] };
    const drop = (log.drops || []).find((item) => item.id === ui.inspect.dropId) || held;
    return { log, drop };
  }
  const log = state.logs.find((item) => item.id === ui.inspect.logId);
  const drop = (log?.drops || []).find((item) => item.id === ui.inspect.dropId);
  if (!log || !drop) return null;
  return { log, drop };
}

function openInspect(log, drop) {
  if (!drop) return;
  if (!drop.id) drop.id = uid();
  ui.inspect = { logId: log?.id || "", dropId: drop.id, log, drop };
  ui.dashRollId = drop.id;
  hideItemTip();
  paintPriceOverlay(false, true);
}

function handleOverlayClick(msg) {
  if (!msg) return;
  if (msg.resAction) {
    const { log, drop } = overlayLogDrop(msg.pickLog, msg.pickDrop);
    changeResistanceView(log, drop, msg.resAction, msg.resValue);
    return;
  }
  if (!msg) return;
  if (msg.closeInspect != null) {
    closeInspect();
    return;
  }
  if (msg.overlayRate != null) {
    return;
  }
  if (msg.currencyUnit) {
    const poe1 = activeGame() === "poe1";
    const target = inspectTarget();
    if (!target || target.drop.id !== msg.pickDrop || !currencyOverlayCanConvert(target.drop)) return;
    if (msg.currencyUnit !== "divine" && msg.currencyUnit !== (poe1 ? "chaos" : "exalted")) return;
    ui.inspect.currencyUnit = msg.currencyUnit;
    paintPriceOverlay();
    return;
  }
  if (msg.pickBase) {
    const { log, drop } = overlayLogDrop(msg.pickLog, msg.pickDrop);
    applyDropBaseMode(log, drop, msg.pickBase);
    return;
  }
  if (msg.pickRarity) {
    const { log, drop } = overlayLogDrop(msg.pickLog, msg.pickDrop);
    applyDropRarity(log, drop, msg.pickRarity);
    return;
  }
  if (msg.pickFaction && activeGame() === "poe1") {
    const { log, drop } = overlayLogDrop(msg.pickLog, msg.pickDrop);
    if (!poe1Logbook(drop) || !drop.props?.factions?.includes(msg.pickFaction)) return;
    const selected = selectedLogbookFactions(drop);
    drop.pickFactions = selected.includes(msg.pickFaction)
      ? selected.filter(name => name !== msg.pickFaction)
      : [...selected, msg.pickFaction];
    delete drop.pickFaction;
    commitDropSliderMin(log, drop);
    return;
  }
  if (msg.pickInfluence && activeGame() === "poe1") {
    const { log, drop } = overlayLogDrop(msg.pickLog, msg.pickDrop);
    if (!drop?.influences?.includes(msg.pickInfluence)) return;
    const ignored = new Set(drop.ignoredInfluences || []);
    if (ignored.has(msg.pickInfluence)) ignored.delete(msg.pickInfluence); else ignored.add(msg.pickInfluence);
    drop.ignoredInfluences = [...ignored];
    delete drop.quote;
    drop.quoteTried = false;
    if (log?.id) save();
    paintPriceOverlay();
    return;
  }
  if (msg.pickUnique) {
    const { log, drop } = overlayLogDrop(msg.pickLog, msg.pickDrop);
    applyUniquePick(log, drop, msg.pickUnique);
    return;
  }
  if (msg.pickCorrupt) {
    const { log, drop } = overlayLogDrop(msg.pickLog, msg.pickCorrupt);
    if (!drop) return;
    drop.pickCorrupt = msg.current === "true" ? false : msg.current === "false" ? true : searchCorrupted(drop) === false;
    drop.quoteTried = false;
    delete drop.quote;
    if (log?.id) save();
    paintPriceOverlay();
    return;
  }
  if (msg.pickUnid) {
    const { log, drop } = overlayLogDrop(msg.pickLog, msg.pickUnid);
    if (!drop) return;
    drop.pickUnid = msg.current === "true" ? false : msg.current === "false" ? true : searchUnidentified(drop) === false;
    drop.quoteTried = false;
    delete drop.quote;
    if (log?.id) save();
    paintPriceOverlay();
    return;
  }
  if (msg.pickRaven) {
    const { log, drop } = overlayLogDrop(msg.pickLog, msg.pickRaven);
    if (!drop) return;
    drop.pickRaven = drop.pickRaven === false;
    drop.quoteTried = false;
    delete drop.quote;
    if (log?.id) save();
    paintPriceOverlay();
    return;
  }
  if (msg.pickFractured) {
    const { log, drop } = overlayLogDrop(msg.pickLog, msg.pickFractured);
    if (!drop) return;
    drop.pickFractured = msg.current === "true" ? false : msg.current === "false" ? true : searchFractured(drop) === false;
    drop.quoteTried = false;
    delete drop.quote;
    if (log?.id) save();
    paintPriceOverlay();
    return;
  }
  if (msg.pickRunes != null) {
    const { log, drop } = overlayLogDrop(msg.pickLog, msg.pickDrop);
    setDropRunePick(log, drop, msg.pickRunes);
    return;
  }
  if (msg.pickRunesToggle != null) {
    const { log, drop } = overlayLogDrop(msg.pickLog, msg.pickDrop);
    toggleDropRunePick(log, drop, msg.current);
    return;
  }
  if (msg.pickLinksToggle != null) {
    const { log, drop } = overlayLogDrop(msg.pickLog, msg.pickDrop);
    toggleDropLinkPick(log, drop, msg.current);
    return;
  }
  if (msg.pickProp) {
    const { log, drop } = overlayLogDrop(msg.pickLog, msg.pickDrop);
    togglePickProp(log, drop, msg.pickProp, msg.current);
    return;
  }
  if (msg.pickDpsType) {
    const { log, drop } = overlayLogDrop(msg.pickLog, msg.pickDrop);
    setDropDpsType(log, drop, msg.pickDpsType);
    return;
  }
  if (msg.pickSearch) {
    const { log, drop } = overlayLogDrop(msg.pickLog, msg.pickDrop);
    applyDropSearchToggle(log, drop, msg.pickSearch, msg.current);
    return;
  }
  if (msg.qStep != null) {
    const { log, drop } = overlayLogDrop(msg.pickLog, msg.pickDrop);
    if (String(msg.spanRid || "") === "ilvl") stepDropIlvl(log, drop, msg.qStep, false);
    else stepDropQuality(log, drop, msg.qStep, false);
    return;
  }
  if (msg.pickHave) {
    const { log, drop } = overlayLogDrop(msg.pickLog, msg.pickDrop);
    setExchangeHave(log, drop, msg.pickHave);
    return;
  }
  if (msg.spanRid) {
    const { log, drop } = overlayLogDrop(msg.pickLog, msg.pickDrop);
    const live = msg.spanLive === true || msg.spanLive === "true";
    setRollWantMin(log, drop, msg.spanRid, msg.spanMin, live);
    return;
  }
  if (msg.pickRid || msg.pickText || msg.pickAffix) {
    const { log, drop } = overlayLogDrop(msg.pickLog, msg.pickDrop);
    if (msg.pickRid) {
      toggleInspectRoll(log, drop, msg.pickText, msg.pickKind, msg.pickRid, msg.current);
      return;
    }
    if (msg.pickText) {
      toggleInspectRoll(log, drop, msg.pickText, msg.pickKind, "", msg.current);
      return;
    }
    if (!drop) return;
    drop.rolls = normalizeRolls(drop.rolls, drop);
    const row = drop.rolls.find((roll) => String(roll.affix) === String(msg.pickAffix));
    if (row) toggleInspectRoll(log, drop, row.text, row.kind, row.rid, msg.current);
    return;
  }
  if (msg.quoteDrop) {
    const { log, drop } = overlayLogDrop(msg.quoteLog, msg.quoteDrop);
    if (!drop) return;
    if (drop.quoting) return;
    drop.quoteTried = false;
    drop.manualQuoteRequested = true;
    quoteRolledDrop(log, drop);
    return;
  }
  if (msg.openTrade) {
    if (window.chrome?.webview) chrome.webview.postMessage({ type: "open-url", url: msg.openTrade });
    else window.open(msg.openTrade, "_blank", "noopener");
    return;
  }
  if (msg.openTradeSite) {
    const { drop } = overlayLogDrop(msg.openTradeLog, msg.openTradeSite);
    openTradeWebsite(drop);
    return;
  }
  if (msg.priceLookup) lookupOnePrice(msg.priceLookup);
}

function closeInspect() {
  ui.inspect = null;
  ui.dashRollId = null;
  overlayRateOpen = false;
  paintPriceOverlay();
}

function overlayThemeVars() {
  const cs = getComputedStyle(document.documentElement);
  const vars = [
    "--bg",
    "--panel",
    "--panel-2",
    "--ink",
    "--gold",
    "--gold-2",
    "--line",
    "--line-strong",
    "--muted",
    "--unique",
    "--unique-2",
    "--font-display",
    "--shadow",
  ]
    .map((key) => key + ":" + cs.getPropertyValue(key).trim())
    .join(";");
  if (state.mainWindowTheme !== "dark-matter") return vars;
  const skin = getComputedStyle(document.body);
  return vars + ["--popup-surface", "--popup-frame", "--popup-bar", "--popup-footer", "--popup-accent"]
    .map(key => ";" + key + ":" + skin.getPropertyValue(key).trim()).join("");
}

function pushNativeOverlay(html, notice, fresh) {
  if (!window.chrome?.webview) return false;
  if (notice) {
    delete pushNativeOverlay.last;
    chrome.webview.postMessage({ type: "overlay-notice", text: notice, vars: overlayThemeVars(), clickAway: overlayClickAway() });
    return true;
  }
  if (!html) {
    delete pushNativeOverlay.last;
    chrome.webview.postMessage({ type: "overlay-hide" });
    return true;
  }
  const vars = overlayThemeVars();
  const clickAway = overlayClickAway();
  const overlayScale = overlayScaleValue();
  const previous = pushNativeOverlay.last;
  if (!fresh && previous?.html === html && previous.vars === vars && previous.clickAway === clickAway && previous.overlayScale === overlayScale) return true;
  chrome.webview.postMessage({ type: "overlay-show", html, vars, fresh: !!fresh, clickAway, overlayScale });
  pushNativeOverlay.last = { html, vars, clickAway, overlayScale };
  return true;
}

function overlayNotice(text) {
  showToast(text);
  pushNativeOverlay("", text);
}

function openHttps(url) {
  if (window.chrome?.webview) chrome.webview.postMessage({ type: "open-url", url });
  else window.open(url, "_blank", "noopener");
}

function copyText(text) {
  if (window.chrome?.webview) chrome.webview.postMessage({ type: "copy-text", text });
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).catch(() => {});
}

function rollKindLabel(roll, tierOverride) {
  if (roll?.ghost) return "Typical";
  const kind = canonicalRollKind(roll?.kind);
  let tag = "";
  if (roll?.fractured) tag = "Fractured";
  else if (kind === "skill" || isGrantedSkillRoll(roll?.text)) tag = "Skill";
  else if (roll?.eldritch && (roll.eldritchRank || activeGame() === "poe1")) {
    const source = roll.eldritch === "eater" ? "Eater" : "Searing";
    const rank = roll.eldritchRank;
    tag = rank ? rank.charAt(0).toUpperCase() + rank.slice(1) + " " + source : source;
  }
  else if (kind === "implicit") tag = "Implicit";
  else if (kind === "corrupt") tag = "Corrupted";
  else if (kind === "enchant") tag = "Enchant";
  else if (kind === "rune") tag = "Augment";
  else if (roll?.crafted) {
    const slot = rollSlot(roll);
    tag = slot === "prefix" ? "Crafted Prefix" : slot === "suffix" ? "Crafted Suffix" : "Crafted";
  }
  else {
    const slot = rollSlot(roll);
    if (slot === "prefix") tag = "Prefix";
    else if (slot === "suffix") tag = "Suffix";
  }
  const tier = Number.isInteger(tierOverride) && tierOverride > 0 ? tierOverride : Number(roll?.tier);
  if (tag && tier > 0 && !roll?.unique && !roll?.crafted && (roll?.fractured || rollHasAffixTiers(roll) || kind === "corrupt")) tag += " T" + tier;
  if (tag && roll?.hybrid) tag += " · hyb";
  return tag;
}

function rollKindClass(roll) {
  const kind = canonicalRollKind(roll?.kind);
  let cls = "";
  if (kind === "skill" || isGrantedSkillRoll(roll?.text)) cls = " is-skill";
  else if (kind === "implicit") cls = " is-implicit";
  else if (kind === "corrupt") cls = " is-corrupt";
  else if (kind === "enchant") cls = " is-enchant";
  else if (kind === "rune") cls = " is-rune";
  else {
    const slot = rollSlot(roll);
    if (slot === "prefix") cls = " is-prefix";
    else if (slot === "suffix") cls = " is-suffix";
  }
  if (roll?.eldritch === "eater") cls += " is-eater";
  else if (roll?.eldritch === "exarch") cls += " is-exarch";
  if (roll?.fractured) cls += " is-fractured";
  if (roll?.desecrated) cls += " is-desecrated";
  if (roll?.crafted) cls += " is-crafted";
  return cls;
}

// PoE 2 timeless jewels search for their exact number, so they have no slider.
function isPoe2SeedRoll(roll) {
  return activeGame() === "poe2" && /\bPassives in radius are Conquered by the /i.test(String(roll?.text || ""));
}

function overlayModText(roll) {
  const text = String(roll?.text || "");
  if (isPoe2SeedRoll(roll)) return text.replace(/ (?=Passives in radius are Conquered|Desecration makes this item)/g, " · ");
  if (isGrantedSkillRoll(text)) return text.replace(/^grants skill:\s*/i, "").trim();
  return text;
}

function formatRollNum(n, step) {
  if (!Number.isFinite(n)) return "";
  if (step === "0.1") return String(Math.round(n * 10) / 10);
  if (step === "0.01") return String(Math.round(n * 100) / 100);
  return String(Math.round(n));
}

function formatSignedRollNum(n, step, signed) {
  if (!Number.isFinite(n)) return "";
  const mag = formatRollNum(Math.abs(n), step);
  if (signed) return (n < 0 ? "-" : "+") + mag;
  return n < 0 ? "-" + mag : mag;
}

function sliderDriver(roll) {
  const selfLo = Number.isFinite(roll?.spanLo) ? Number(roll.spanLo) : Number(roll?.lo);
  const selfHi = Number.isFinite(roll?.spanHi) ? Number(roll.spanHi) : Number(roll?.hi);
  let best = { extra: null, lo: selfLo, hi: selfHi, tiers: parseSpanTiers(roll?.spanTiers) };
  let width = Number.isFinite(selfHi) && Number.isFinite(selfLo) ? selfHi - selfLo : -1;
  for (const ex of roll?.extra || []) {
    const lo = Number.isFinite(ex.spanLo) ? Number(ex.spanLo) : Number(ex.lo);
    const hi = Number.isFinite(ex.spanHi) ? Number(ex.spanHi) : Number(ex.hi);
    if (!(hi > lo)) continue;
    if (hi - lo > width + 0.01) {
      width = hi - lo;
      best = { extra: ex, lo, hi, tiers: parseSpanTiers(ex.spanTiers) };
    }
  }
  return best;
}

function overlayDivSlot(n, pos) {
  if (!(n > 0) || !Number.isFinite(pos)) return null;
  if (pos <= 0) return { i: 0, u: 0 };
  if (pos >= n) return { i: n - 1, u: 1 };
  const i = Math.min(n - 1, Math.max(0, Math.ceil(pos) - 1));
  return { i, u: Math.min(1, Math.max(0, pos - i)) };
}

function tiersAreFlat(tiers) {
  const list = parseSpanTiers(tiers);
  return list.length > 1 && list.every((t) => !(Number(t.hi) > Number(t.lo)));
}

function applyDivRange(lo, hi, u) {
  if (u <= 0) return lo;
  if (u >= 1) return hi;
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return lo;
  if (String(lo).includes(".") || String(hi).includes(".")) return lo + u * (hi - lo);
  const span = hi - lo;
  if (!(span > 0)) return lo;
  // First/last tenth of each tier stick to lo/hi so endpoints are easy to hit while dragging.
  const edge = 0.1;
  if (u <= edge) return lo;
  if (u >= 1 - edge) return hi;
  return lo + Math.round(((u - edge) / (1 - 2 * edge)) * span);
}

function damageToDiv(tiers, dmg) {
  const list = parseSpanTiers(tiers);
  if (!list.length || !Number.isFinite(dmg)) return 0;
  if (tiersAreFlat(list)) {
    for (let i = 0; i < list.length; i++) {
      if (Math.abs(dmg - list[i].lo) < 0.02) return i;
    }
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < list.length; i++) {
      const d = Math.abs(dmg - list[i].lo);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return best;
  }
  const pos = tierPos(list, dmg);
  if (!pos) return 0;
  if (pos.u <= 0 && pos.i > 0) return pos.i + 0.0001;
  return pos.i + pos.u;
}

function divToDamage(tiers, pos) {
  const list = parseSpanTiers(tiers);
  if (!list.length || !Number.isFinite(pos)) return NaN;
  if (tiersAreFlat(list)) {
    const i = Math.min(list.length - 1, Math.max(0, Math.round(pos)));
    return list[i].lo;
  }
  const slot = overlayDivSlot(list.length, pos);
  if (!slot) return NaN;
  const t = list[slot.i];
  return applyDivRange(t.lo, t.hi, slot.u);
}

function overlayDivPos(roll) {
  const d = sliderDriver(roll);
  const n = d.tiers.length;
  if (!(n > 1) || !(Number(d.hi) > Number(d.lo))) return NaN;
  const w = Number(roll?.wantMin);
  let dmg;
  if (d.extra) {
    dmg = Number.isFinite(w) && w + 0.01 >= d.lo && w - 0.01 <= d.hi ? w : Number(d.extra.value);
  } else {
    dmg = Number.isFinite(w) && w + 0.01 >= d.lo && w - 0.01 <= d.hi ? w : Number.isFinite(roll?.value) ? Number(roll.value) : d.lo;
  }
  if (!Number.isFinite(dmg)) dmg = d.lo;
  if (sliderIsTierStep(d.tiers, roll)) {
    if (Number.isFinite(roll?.wantMax)) {
      for (let i = 0; i < d.tiers.length; i++) {
        if (Math.abs(d.tiers[i].lo - dmg) < 0.02 && Math.abs(d.tiers[i].hi - Number(roll.wantMax)) < 0.02) return i;
      }
    }
    const hit = tierPos(d.tiers, dmg);
    return hit ? hit.i : 0;
  }
  return damageToDiv(d.tiers, dmg);
}
function overlaySliderValue(roll) {
  const pos = overlayDivPos(roll);
  if (Number.isFinite(pos)) return pos;
  const d = sliderDriver(roll);
  const w = Number(roll?.wantMin);
  if (d.extra) {
    if (Number.isFinite(w) && w + 0.01 >= d.lo && w - 0.01 <= d.hi) return snapRollNum(w, roll);
    const ev = Number(d.extra.value);
    if (Number.isFinite(ev)) return snapRollNum(Math.min(d.hi, Math.max(d.lo, ev)), roll);
  }
  const lo = Number.isFinite(roll?.spanLo) ? Number(roll.spanLo) : Number(roll?.lo);
  const hi = Number.isFinite(roll?.spanHi) ? Number(roll.spanHi) : Number(roll?.hi);
  const v = Number.isFinite(w) ? w : Number.isFinite(roll?.value) ? Number(roll.value) : lo;
  if (!Number.isFinite(v)) return NaN;
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return snapRollNum(v, roll);
  return snapRollNum(Math.min(hi, Math.max(lo, v)), roll);
}

/** PoE 2 shows the item's own numbers until a slider moves, then the exact minimum it was moved to. */
function poe2ShownRoll(roll, extra) {
  if (activeGame() !== "poe2" || rollUsesTierSnap(roll)) return NaN;
  const driver = sliderDriver(roll).extra;
  const w = Number.isFinite(roll?.wantMin) ? Number(roll.wantMin) : Number(roll?.value);
  const moved = driver ? Number.isFinite(driver.wantMin) : w !== Number(roll?.value);
  if (!moved) return snapRollNum(Number((extra || roll)?.value ?? NaN), roll);
  const lo = Number(roll.spanLo);
  const hi = Number(roll.spanHi);
  if (driver) {
    if (extra === driver) return snapRollNum(Number(driver.wantMin), roll);
    if (extra || parseSpanTiers(driver.spanTiers).length) return NaN;
    const from = Number(driver.spanLo);
    return snapRollNum(lo + ((Number(driver.wantMin) - from) / (Number(driver.spanHi) - from)) * (hi - lo), roll);
  }
  return extra || !(hi > lo) ? NaN : snapRollNum(Math.min(hi, Math.max(lo, w)), roll);
}

function extraLiveValue(roll, extra) {
  if (roll?.flatAvg) return overlayLiveValue(roll);
  const shown = poe2ShownRoll(roll, extra);
  if (Number.isFinite(shown)) return shown;
  const extraTiers = parseSpanTiers(extra?.spanTiers);
  const pos = overlayDivPos(roll);
  if (Number.isFinite(pos) && extraTiers.length) {
    const n = divToDamage(extraTiers, pos);
    if (Number.isFinite(n)) return rollUsesDecimals(roll) ? Math.round(n * 10) / 10 : Math.round(n);
  }
  const d = sliderDriver(roll);
  const slide = overlaySliderValue(roll);
  const from = d.tiers.length ? d.tiers : parseSpanTiers(roll?.spanTiers);
  const to = extraTiers.length ? extraTiers : from;
  const mapped = mapByTier(from, slide, to);
  if (Number.isFinite(mapped)) return rollUsesDecimals(roll) ? Math.round(mapped * 10) / 10 : Math.round(mapped);
  const elo = Number.isFinite(extra?.spanLo) ? Number(extra.spanLo) : Number(extra?.lo);
  const ehi = Number.isFinite(extra?.spanHi) ? Number(extra.spanHi) : Number(extra?.hi);
  if (Number.isFinite(extra?.value) && !(ehi > elo)) return Number(extra.value);
  const lo = Number.isFinite(roll?.spanLo) ? Number(roll.spanLo) : Number(roll?.lo);
  const hi = Number.isFinite(roll?.spanHi) ? Number(roll.spanHi) : Number(roll?.hi);
  const v = overlayLiveValue(roll);
  if (!Number.isFinite(v) || !(hi > lo) || !(ehi > elo)) return Number.isFinite(extra?.value) ? Number(extra.value) : elo;
  const n = elo + ((v - lo) / (hi - lo)) * (ehi - elo);
  if (String(elo).includes(".") || String(ehi).includes(".")) return Math.round(n * 10) / 10;
  return Math.round(n);
}

function overlayLiveValue(roll) {
  if (roll?.flatAvg) {
    const w = Number(roll.wantMin);
    if (Number.isFinite(w)) return snapRollNum(w, roll);
    return snapRollNum(Number(roll.value), roll);
  }
  const shown = poe2ShownRoll(roll);
  if (Number.isFinite(shown)) return shown;
  const pos = overlayDivPos(roll);
  const first = parseSpanTiers(roll?.spanTiers);
  if (Number.isFinite(pos) && first.length) {
    const n = divToDamage(first, pos);
    if (Number.isFinite(n)) return snapRollNum(n, roll);
  }
  const d = sliderDriver(roll);
  const slide = overlaySliderValue(roll);
  if (d.extra && d.tiers.length) {
    const n = mapByTier(d.tiers, slide, roll.spanTiers);
    if (Number.isFinite(n)) return snapRollNum(n, roll);
  }
  const lo = Number.isFinite(roll?.spanLo) ? Number(roll.spanLo) : Number(roll?.lo);
  const hi = Number.isFinite(roll?.spanHi) ? Number(roll.spanHi) : Number(roll?.hi);
  const v = Number.isFinite(slide) ? slide : Number.isFinite(roll?.value) ? Number(roll.value) : lo;
  if (!Number.isFinite(v)) return NaN;
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return snapRollNum(v, roll);
  return snapRollNum(Math.min(hi, Math.max(lo, v)), roll);
}

function overlayModTextHtml(roll) {
  const html = overlayModValuesHtml(roll);
  if (canonicalRollKind(roll?.kind) !== "skill" && !isGrantedSkillRoll(roll?.text)) return html;
  const match = html.match(/^Level\s+(<b\b[^>]*>.*?<\/b>|\d+)\s+(.+)$/i);
  if (!match) return html;
  return `<span class="price-overlay-granted-skill"><span>${match[2]}</span><span class="price-overlay-skill-level">Level ${match[1]}</span></span>`;
}

function overlayModValuesHtml(roll) {
  const text = overlayModText(roll);
  if (roll?.flatAvg) {
    const n = overlayLiveValue(roll);
    if (!Number.isFinite(n)) return esc(text);
    const rid = Number.isInteger(roll.rid) && roll.rid > 0 ? String(roll.rid) : "";
    const shown = formatRollNum(n, rollUsesDecimals(roll) ? "0.1" : "1");
    const re = /\d+(?:\.\d+)?/g;
    let out = "";
    let last = 0;
    let i = 0;
    let hit;
    while (i < 2 && (hit = re.exec(text))) {
      out += esc(text.slice(last, hit.index));
      out += "<b data-roll-live=\"" + esc(rid) + "\">" + esc(shown) + "</b>";
      last = hit.index + hit[0].length;
      i += 1;
    }
    return out + esc(text.slice(last));
  }
  const n = overlayLiveValue(roll);
  const d = sliderDriver(roll);
  if (!Number.isFinite(n) || (!(Number(d.hi) > Number(d.lo)) && (!Number.isFinite(roll?.lo) || roll.lo === roll.hi))) return esc(text);
  const extras = Array.isArray(roll.extra) ? roll.extra : [];
  const values = [n, ...extras.map((ex) => extraLiveValue(roll, ex))];
  const rid = Number.isInteger(roll.rid) && roll.rid > 0 ? String(roll.rid) : "";
  const step = rollStep(roll);
  const stepAttr = activeGame() === "poe2" && step !== "1" ? ` data-roll-step="${step}"` : "";
  const re = /([+-]?)(\d+(?:\.\d+)?)/g;
  let out = "";
  let last = 0;
  let i = 0;
  let hit;
  while (i < values.length && (hit = re.exec(text))) {
    const signed = hit[1] === "+" || hit[1] === "-";
    const shown = formatSignedRollNum(values[i], step, signed);
    out += esc(text.slice(last, hit.index));
    if (i === 0) {
      const lo = Number.isFinite(roll.spanLo) ? Number(roll.spanLo) : Number(roll.lo);
      const hi = Number.isFinite(roll.spanHi) ? Number(roll.spanHi) : Number(roll.hi);
      const tiers = encodeSpanTiers(parseSpanTiers(roll.spanTiers));
      const tierAttr = tiers ? ` data-span-tiers="${esc(tiers)}"` : "";
      const signAttr = signed ? ` data-signed="1"` : "";
      out += `<b data-roll-live="${esc(rid)}" data-span-lo="${lo}" data-span-hi="${hi}"${tierAttr}${signAttr}${stepAttr}>${esc(shown)}</b>`;
    } else {
      const ex = extras[i - 1];
      const elo = Number.isFinite(ex?.spanLo) ? Number(ex.spanLo) : Number(ex?.lo);
      const ehi = Number.isFinite(ex?.spanHi) ? Number(ex.spanHi) : Number(ex?.hi);
      const tiers = encodeSpanTiers(parseSpanTiers(ex?.spanTiers));
      const tierAttr = tiers ? ` data-span-tiers="${esc(tiers)}"` : "";
      const signAttr = signed ? ` data-signed="1"` : "";
      out += `<b data-roll-extra="${esc(rid)}" data-extra-lo="${elo}" data-extra-hi="${ehi}"${tierAttr}${signAttr}${stepAttr}>${esc(shown)}</b>`;
    }
    last = hit.index + hit[0].length;
    i += 1;
  }
  if (!i) return esc(text);
  return out + esc(text.slice(last));
}

function rollTierWidth(roll) {
  const w = Number(roll?.hi) - Number(roll?.lo);
  return Number.isFinite(w) && w > 0 ? w : 1;
}

function rollTierAtValue(roll, value) {
  const d = sliderDriver(roll);
  const tiers = d.tiers.length ? d.tiers : parseSpanTiers(roll?.spanTiers);
  const n = tiers.length;
  if (n > 1) {
    let pos = Number.isFinite(value) ? value : overlayDivPos(roll);
    if (Number.isFinite(pos)) {
      if (tiersAreFlat(tiers)) {
        const i = Math.min(n - 1, Math.max(0, Math.round(pos)));
        return n - i;
      }
      if (pos >= 0 && pos <= n + 0.001) {
        const slot = overlayDivSlot(n, pos);
        if (slot) return n - slot.i;
      }
      const hit = tierPos(tiers, pos);
      if (hit) return n - hit.i;
    }
  }
  const t0 = Number(roll?.tier);
  if (!(t0 > 0) || !Number.isFinite(value)) return 0;
  const v0 = Number.isFinite(roll.value) ? Number(roll.value) : Number(roll.lo);
  return Math.max(1, Math.round(t0 - (value - v0) / rollTierWidth(roll)));
}

function canHaveRunes(drop) {
  if (poe1VisceraItem(drop) || poe1Logbook(drop)) return false;
  if (/currency|gem|divination|charm|flask|jewel|belt|amulet|ring|waystone|tablet|relic|map/i.test(drop?.rarity || "")) return false;
  if (/currency|gem|divination|charm|flask|jewel|belt|amulet|ring|waystone|tablet|relic|map|socketable|omen/i.test(drop?.className || "")) return false;
  return true;
}

function isQuiverItem(drop) {
  return /quiver/i.test(String(drop?.className || ""));
}

function isCharmItem(drop) {
  return /charm/i.test(drop?.className || "");
}

function isBeltItem(drop) {
  return /belt/i.test(drop?.className || "");
}

function isCharmSlotRoll(roll) {
  return /^has\b.+\bcharm slots?\b/i.test(String(roll?.text || ""));
}

function charmSlotBounds(drop) {
  const roll = (drop?.rolls || []).find(isCharmSlotRoll);
  const value = Number.isFinite(roll?.value)
    ? Number(roll.value)
    : Number.isInteger(drop?.charmSlots) && drop.charmSlots > 0
      ? drop.charmSlots
      : 0;
  const lo = Number.isFinite(roll?.spanLo) ? Number(roll.spanLo) : Number.isFinite(roll?.lo) ? Number(roll.lo) : 1;
  const hi = Number.isFinite(roll?.spanHi) ? Number(roll.spanHi) : Number.isFinite(roll?.hi) ? Number(roll.hi) : 3;
  return { roll, value, lo: Math.max(1, lo), hi: Math.max(Math.max(1, lo), hi) };
}

function itemSocketCount(drop) {
  return Math.max(0, Math.min(6, Number.isInteger(drop?.runeSockets) ? drop.runeSockets : 0));
}

function socketSearchCount(drop) {
  if (poe1Logbook(drop) || !Number.isInteger(drop?.pickRunes)) return null;
  const n = Math.max(0, Math.min(6, drop.pickRunes));
  if (activeGame() === "poe1" && n < 6) return null;
  return n;
}

function itemLinkCount(drop) {
  const sockets = itemSocketCount(drop);
  const n = Number.isInteger(drop?.links) ? drop.links : 0;
  return Math.max(0, Math.min(sockets || 6, n));
}

function linkSearchCount(drop) {
  if (poe1Logbook(drop) || !Number.isInteger(drop?.pickLinks)) return null;
  const sockets = socketSearchCount(drop);
  const cap = sockets == null ? itemSocketCount(drop) || 6 : sockets;
  const n = Math.max(0, Math.min(cap, drop.pickLinks));
  if (n < 6) return null;
  return n;
}

function setDropRunePick(log, drop, value, live) {
  if (!drop) return;
  const prevRunes = drop.pickRunes;
  const prevLinks = drop.pickLinks;
  if (value == null || value === "" || value === "any" || value === "off") drop.pickRunes = null;
  else {
    const n = Math.max(0, Math.min(6, Math.round(Number(value) || 0)));
    if (n <= 0) drop.pickRunes = null;
    else {
      drop.pickRunes = n;
      drop.wantRunes = drop.pickRunes;
      if (Number.isInteger(drop.pickLinks) && drop.pickLinks > drop.pickRunes) drop.pickLinks = drop.pickRunes;
    }
  }
  if (drop.pickRunes === prevRunes && drop.pickLinks === prevLinks) return;
  if (live) return;
  drop.quoteTried = false;
  delete drop.quote;
  if (log?.id) save();
  if (ui.inspect) paintPriceOverlay();
  else render();
}

function toggleNext(current, onNow) {
  if (current === "true" || current === true) return false;
  if (current === "false" || current === false) return true;
  return !onNow;
}

function toggleDropRunePick(log, drop, current) {
  if (!drop) return;
  const onNow = Number.isInteger(drop.pickRunes) && drop.pickRunes > 0;
  if (!toggleNext(current, onNow)) {
    setDropRunePick(log, drop, null);
    return;
  }
  const n = Number.isInteger(drop.runeSockets) ? drop.runeSockets : 0;
  setDropRunePick(log, drop, Math.max(0, Math.min(6, n)));
}

function setDropLinkPick(log, drop, value, live) {
  if (!drop) return;
  const prev = drop.pickLinks;
  const cap = Number.isInteger(drop.pickRunes) ? drop.pickRunes : itemSocketCount(drop) || 6;
  if (value == null || value === "" || value === "any" || value === "off") drop.pickLinks = null;
  else {
    const n = Math.max(0, Math.min(cap, Math.round(Number(value) || 0)));
    drop.pickLinks = n > 0 ? n : null;
  }
  if (drop.pickLinks === prev) return;
  if (live) return;
  drop.quoteTried = false;
  delete drop.quote;
  if (log?.id) save();
  if (ui.inspect) paintPriceOverlay();
  else render();
}

function toggleDropLinkPick(log, drop, current) {
  if (!drop) return;
  const onNow = Number.isInteger(drop.pickLinks) && drop.pickLinks > 0;
  if (!toggleNext(current, onNow)) {
    setDropLinkPick(log, drop, null);
    return;
  }
  setDropLinkPick(log, drop, itemLinkCount(drop));
}

const SOCKET_PATH = [
  { c: 0, r: 0 },
  { c: 1, r: 0 },
  { c: 1, r: 1 },
  { c: 0, r: 1 },
  { c: 0, r: 2 },
  { c: 1, r: 2 },
];
const SOCKET_EDGES = [
  { a: 0, b: 1, dir: "h", c: 0, r: 0 },
  { a: 1, b: 2, dir: "v", c: 1, r: 0 },
  { a: 2, b: 3, dir: "h", c: 0, r: 1 },
  { a: 3, b: 4, dir: "v", c: 0, r: 1 },
  { a: 4, b: 5, dir: "h", c: 0, r: 2 },
];

function socketEdgeOn(step, count, linked) {
  return linked >= step + 2 && count > step + 1;
}

function socketBoardHtml(count, linkCount, colors, showLinks = true, hidden = false) {
  const linked = showLinks ? Math.max(0, Math.min(count, linkCount)) : 0;
  const used = SOCKET_PATH.slice(0, Math.max(0, count));
  const shiftC = used.length ? Math.min(...used.map((slot) => slot.c)) : 0;
  const shiftR = used.length ? Math.min(...used.map((slot) => slot.r)) : 0;
  const cols = used.length ? Math.max(...used.map((slot) => slot.c)) - shiftC + 1 : 2;
  const rows = used.length ? Math.max(...used.map((slot) => slot.r)) - shiftR + 1 : 1;
  const sock = (i) => {
    const slot = SOCKET_PATH[i];
    const color = socketColorClass(colors?.[i]);
    const lit = i < linked ? " is-lit" : "";
    return `<i class="price-overlay-socket is-${color}${lit}" data-i="${i}" style="--c:${slot.c - shiftC};--r:${slot.r - shiftR}"${i < count ? "" : " hidden"}></i>`;
  };
  const bars = showLinks ? SOCKET_EDGES.map((edge) => `<i class="socket-link ${edge.dir}${socketEdgeOn(edge.a, count, linked) ? "" : " is-off"}" data-link="${edge.a}-${edge.b}" style="--c:${edge.c - shiftC};--r:${edge.r - shiftR}"></i>`).join("") : "";
  const label = showLinks ? `${count} sockets, ${linked} linked` : `${count} sockets`;
  return `<span class="price-overlay-socket-preview is-board" role="img" aria-label="${label}" style="--cols:${cols};--rows:${rows}"${hidden ? " hidden" : ""}>${bars}${[0, 1, 2, 3, 4, 5].map(sock).join("")}<span class="price-overlay-no-sockets"${count ? " hidden" : ""}>None</span></span>`;
}

function overlayRuneHtml(log, drop) {
  const gem = activeGame() !== "poe1" && isSkillGem(drop);
  if (!gem && !canHaveRunes(drop)) return "";
  if (!gem && isQuiverItem(drop) && itemSocketCount(drop) <= 0 && !Number.isInteger(drop?.pickRunes)) return "";
  if (gem && itemSocketCount(drop) <= 0 && !Number.isInteger(drop?.pickRunes)) return "";
  const poe1 = activeGame() === "poe1";
  const searched = socketSearchCount(drop);
  const on = poe1 ? Number.isInteger(drop.pickRunes) && drop.pickRunes > 0 : Number.isInteger(drop.pickRunes);
  const inputValue = poe1
    ? (Number.isInteger(drop?.pickRunes) && drop.pickRunes > 0 ? String(Math.min(6, drop.pickRunes)) : "")
    : String(on ? searched : itemSocketCount(drop));
  const mark = `data-pick-drop="${esc(drop.id)}" data-pick-log="${esc(log.id)}"`;
  const linkValue = poe1 && Number.isInteger(drop?.pickLinks) && drop.pickLinks > 0 ? Math.min(6, drop.pickLinks) : 0;
  const socketN = inputValue === "" ? 0 : Math.max(0, Math.min(6, Number(inputValue) || 0));
  const showArt = socketN > 0 || linkValue > 0;
  const sockets = socketBoardHtml(socketN || linkValue, linkValue && socketN ? Math.min(socketN, linkValue) : linkValue, poe1 ? drop.socketColors : null, poe1, !showArt);
  const title = gem ? (on ? "Clear socket filter" : "Search this many support sockets") : searched === 6 ? "Clear socket filter" : "Only a 6-link is added to the search";
  const field = `<span class="price-overlay-q-edit"><input type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" spellcheck="false" class="price-overlay-q-input" min="0" max="6" value="${inputValue}" data-span-rid="runes" ${mark} aria-label="Socket count" /></span>`;
  return `<div class="price-overlay-prop price-overlay-prop-num is-meta is-sockets${on ? " is-on" : ""}"><button type="button" class="price-overlay-q-toggle" data-pick-runes-toggle data-current="${on ? "true" : "false"}" ${mark} title="${title}"><i class="price-overlay-dps-box" aria-hidden="true"></i><span>Sockets</span></button>${field}${sockets}</div>`;
}

function overlayLinksHtml(log, drop) {
  if (activeGame() !== "poe1" || !canHaveRunes(drop)) return "";
  if (isQuiverItem(drop) && itemLinkCount(drop) <= 0 && !Number.isInteger(drop?.pickLinks)) return "";
  const on = Number.isInteger(drop.pickLinks) && drop.pickLinks > 0;
  const filtering = linkSearchCount(drop) === 6;
  const mark = `data-pick-drop="${esc(drop.id)}" data-pick-log="${esc(log.id)}"`;
  const title = filtering ? "Clear link filter" : "Only a 6-link is added to the search";
  const linkShown = Number.isInteger(drop?.pickLinks) && drop.pickLinks > 0 ? String(Math.min(6, drop.pickLinks)) : "";
  const field = `<span class="price-overlay-q-edit"><input type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" spellcheck="false" class="price-overlay-q-input" min="0" max="6" value="${linkShown}" data-span-rid="links" ${mark} aria-label="Link count" /></span>`;
  return `<div class="price-overlay-prop price-overlay-prop-num is-meta is-links${on ? " is-on" : ""}"><button type="button" class="price-overlay-q-toggle" data-pick-links-toggle data-current="${on ? "true" : "false"}" ${mark} title="${title}"><i class="price-overlay-dps-box" aria-hidden="true"></i><span>Links</span></button>${field}</div>`;
}

function overlayCharmHtml(log, drop) {
  if (activeGame() === "poe1") return "";
  if (!isBeltItem(drop) && !charmSlotBounds(drop).roll) return "";
  const { roll, value, lo, hi } = charmSlotBounds(drop);
  if (!roll && !(value > 0) && !isBeltItem(drop)) return "";
  const want = Number.isFinite(roll?.wantMin) ? Number(roll.wantMin) : value || lo;
  const clamped = Math.min(hi, Math.max(lo, want));
  const pct = hi > lo ? (((clamped - lo) / (hi - lo)) * 100).toFixed(2) : "0";
  const rid = roll?.rid || "charm";
  return `<div class="price-overlay-rune price-overlay-charms"><span>Charm slots</span><div class="price-overlay-span"><span>${esc(String(lo))}</span><div class="price-overlay-span-bar"><input type="range" min="${lo}" max="${hi}" step="1" value="${clamped}" style="--fill:${pct}" data-span-rid="${rid}" data-pick-drop="${esc(drop.id)}" data-pick-log="${esc(log.id)}" /></div><span>${esc(String(hi))}</span></div><em>${esc(String(clamped))}</em></div>`;
}

function overlayCorruptHtml(log, drop) {
  if (!isSkillGem(drop) && (/currency|gem|divination/i.test(drop?.rarity || "") || /currency|gem|divination/i.test(drop?.className || ""))) return "";
  if (typeof drop?.corrupted !== "boolean") return "";
  const on = searchCorrupted(drop) === true;
  return `<button type="button" class="price-overlay-corrupt${on ? " is-on" : ""}" data-pick-corrupt="${esc(drop.id)}" data-pick-log="${esc(log.id)}" data-current="${on}" aria-pressed="${on}" title="${on ? "Searching corrupted" : "Searching not corrupted"}"><span class="flag-check${on ? " is-checked" : ""}" aria-hidden="true"></span><span>Corrupted</span></button>`;
}

function overlayUnidHtml(log, drop) {
  if (!drop?.unidentified) return "";
  const on = searchUnidentified(drop) !== false;
  const tier = Number(drop.unidentifiedTier) > 0 ? " T" + drop.unidentifiedTier : "";
  const label = on ? "Unidentified" + tier : "Identified";
  return `<button type="button" class="price-overlay-unid${on ? " is-on" : ""}" data-pick-unid="${esc(drop.id)}" data-pick-log="${esc(log.id)}" data-current="${on}" aria-pressed="${on}" title="${on ? "Searching unidentified" : "Searching identified"}"><span class="flag-check${on ? " is-checked" : ""}" aria-hidden="true"></span><span>${label}</span></button>`;
}

function overlayRavenHtml(log, drop) {
  if (!drop?.ravenTouched) return "";
  const on = drop.pickRaven !== false;
  return `<button type="button" class="price-overlay-raven${on ? " is-on" : ""}" data-pick-raven="${esc(drop.id)}" data-pick-log="${esc(log.id)}" aria-pressed="${on}" title="${on ? "Searching Raven-Touched" : "Not filtering for Raven-Touched"}"><span class="flag-check${on ? " is-checked" : ""}" aria-hidden="true"></span><span>Raven-Touched</span></button>`;
}

function overlayFracturedHtml(log, drop) {
  if (!isFracturedDrop(drop)) return "";
  const on = searchFractured(drop) !== false;
  return `<button type="button" class="price-overlay-fractured${on ? " is-on" : ""}" data-pick-fractured="${esc(drop.id)}" data-pick-log="${esc(log.id)}" data-current="${on}" aria-pressed="${on}" title="${on ? "Searching fractured mods" : "Searching as regular mods"}"><span class="flag-check${on ? " is-checked" : ""}" aria-hidden="true"></span><span>Fractured</span></button>`;
}

function overlayInfluenceHtml(drop, log) {
  const labels = { shaper: "Shaper", elder: "Elder", crusader: "Crusader", hunter: "Hunter", redeemer: "Redeemer", warlord: "Warlord" };
  return (drop?.influences || [])
    .filter((name) => labels[name])
    .map((name) => {
      if (activeGame() !== "poe1") return `<span class="price-overlay-influence is-${name}">${labels[name]}</span>`;
      const on = !drop.ignoredInfluences?.includes(name);
      return `<button type="button" class="price-overlay-influence is-${name}${on ? " is-on" : ""}" data-pick-influence="${name}" data-pick-drop="${esc(drop.id)}" data-pick-log="${esc(log.id)}" aria-pressed="${on}">${labels[name]}</button>`;
    })
    .join("");
}

function poe1TradeName(drop) {
  const name = String(drop?.name || "").trim();
  const hit = name.match(/^foulborn\s+(.+)$/i);
  return hit ? hit[1].trim() : name;
}

const POE1_LOGBOOK_FACTIONS = {
  "Black Scythe Mercenaries": "mercenaries", "Druids of the Broken Circle": "druids",
  "Knights of the Sun": "knights", "Order of the Chalice": "order"
};

function poe1LogbookFactionName(text) {
  const clean = String(text || "").replace(/\s*\(implicit\)\s*$/i, "").trim().toLowerCase();
  return Object.keys(POE1_LOGBOOK_FACTIONS).find(name => name.toLowerCase() === clean) || "";
}

function poe1Logbook(drop) {
  return activeGame() === "poe1" && (/\blogbooks?\b/i.test(drop?.className || "") ||
    /^Expedition Logbook$/i.test(drop?.baseType || drop?.name || ""));
}

function selectedLogbookFactions(drop) {
  const picked = Array.isArray(drop.pickFactions) ? drop.pickFactions : [drop.pickFaction];
  return Object.keys(POE1_LOGBOOK_FACTIONS).filter(name => picked.includes(name) && drop.props?.factions?.includes(name));
}

function overlayLogbookFactionsHtml(log, drop) {
  if (!poe1Logbook(drop) || !drop.props?.factions?.length) return "";
  const selected = selectedLogbookFactions(drop);
  const buttons = drop.props.factions.map(name => {
    const on = selected.includes(name);
    return `<button type="button" class="chip${on ? " is-active" : ""}" data-pick-faction="${esc(name)}" data-pick-drop="${esc(drop.id)}" data-pick-log="${esc(log.id)}" aria-pressed="${on}">${esc(name)}</button>`;
  });
  return `<div class="price-overlay-mod-group" role="group" aria-label="Require selected factions"><div class="price-overlay-mod-group-label">Factions</div>${buttons.join(" ")}</div>`;
}

function logbookAreaRoll(roll) {
  const text = String(roll?.text || "").trim();
  if (!text || /\d/.test(text)) return false;
  return !/\b(increased|reduced|more|less|chance|contains|additional|explosives?|remnants?|markers?|artifacts?|monsters?|suffix|prefix|placement|radius)\b/i.test(text);
}

function logbookFactionSections(drop, implicitRolls) {
  const names = new Map((drop.props?.factions || []).map(name => [name.toLowerCase(), name]));
  if (!names.size) return [];
  const sections = [];
  let current = null;
  for (const roll of implicitRolls) {
    const faction = names.get(String(roll.text || "").trim().toLowerCase());
    if (faction) {
      let area = null;
      if (current?.rolls.length && logbookAreaRoll(current.rolls[current.rolls.length - 1])) {
        area = current.rolls.pop();
        if (!current.name && !current.rolls.length) sections.pop();
      }
      current = { name: faction, rolls: area ? [area] : [] };
      sections.push(current);
      continue;
    }
    if (!current) {
      current = { name: "", rolls: [] };
      sections.push(current);
    }
    current.rolls.push(roll);
  }
  return sections.filter(section => section.name || section.rolls.length);
}

const POE1_ULTIMATUM_CHALLENGES = {
  "defeat waves of enemies": "Exterminate", "survive": "Survival",
  "protect the altar": "Defense", "stand in the stone circles": "Conquer",
};

const POE1_ULTIMATUM_REWARDS = {
  "doubles sacrificed currency": "DoubleCurrency", "doubles sacrificed divination cards": "DoubleDivCards",
  "item and mirrored copy": "MirrorRare",
};

function poe1UltimatumKey(item) {
  const challenge = POE1_ULTIMATUM_CHALLENGES[item?.challenge?.trim().toLowerCase()];
  const sacrifice = priceKey(item?.sacrifice);
  const reward = priceKey(item?.reward);
  const count = value => Number(String(value || "").replace(/^[x×]\s*/i, ""));
  const sacrificeAmount = count(item?.sacrificeAmount);
  const doubles = /^doubles sacrificed (currency|divination cards)$/.test(reward);
  const rewardAmount = count(item?.rewardAmount ?? (doubles ? 2 : 1));
  if (!challenge || !sacrifice || !reward || !(sacrificeAmount > 0) || !(rewardAmount > 0)) return "";
  return JSON.stringify(["InscribedUltimatum", challenge, sacrifice, sacrificeAmount, reward, rewardAmount]);
}

function poe1UltimatumFilters(item) {
  if (!item) return [];
  const reward = item.reward && (POE1_ULTIMATUM_REWARDS[priceKey(item.reward)] || "ExchangeUnique");
  const sacrifice = priceKey(item.sacrifice) === "mirrorable rare item" ? "" : item.sacrifice;
  const options = { ultimatum_reward: reward, ultimatum_input: sacrifice };
  if (reward === "ExchangeUnique") options.ultimatum_output = item.reward;
  const rows = Object.entries(options).filter(([, option]) => option).map(([key, option]) => ({ id: "ultimatum." + key, option }));
  const quantity = Number(item.sacrificeAmount);
  if (sacrifice && Number.isInteger(quantity) && quantity > 0 && reward !== "MirrorRare") {
    rows.push({ id: "ultimatum.sacrifice_quantity", min: quantity });
  }
  return rows;
}

function poe1MarkFilters(drop) {
  const rows = poe1UltimatumFilters(drop.props?.ultimatum);
  if (poe1Logbook(drop)) for (const name of selectedLogbookFactions(drop)) {
    rows.push({ id: "pseudo.pseudo_logbook_faction_" + POE1_LOGBOOK_FACTIONS[name] });
  }
  if (drop.props?.heistWings) {
    rows.push({ id: "heist.heist_wings", min: drop.props.heistWings[0] }, { id: "heist.heist_max_wings", min: drop.props.heistWings[1] });
  }
  const fractured = searchFractured(drop);
  if (typeof fractured === "boolean") rows.push({ id: "misc.fractured_item:" + (fractured ? "true" : "false") });
  if (/^foulborn\s+\S/i.test(drop?.name || "")) rows.push({ id: "misc.mutated:true" });
  else if (/^unique$/i.test(drop?.rarity || "") && !unidentifiedUniqueNeedsPick(drop)) rows.push({ id: "misc.mutated:false" });
  if (/^maps?$/i.test(drop?.className || "") && !/^unique$/i.test(drop.rarity || "")) {
    const tier = Number(drop?.props?.mapTier);
    const area = Number(drop?.props?.monsterLevel);
    if (tier > 0) rows.push({ id: "map.map_tier", min: tier });
    if (area > 0) rows.push({ id: "map.area_level", min: area });
  }
  for (const name of drop?.influences || []) {
    if (drop.ignoredInfluences?.includes(name)) continue;
    if (!/^(shaper|elder|crusader|hunter|redeemer|warlord)$/.test(name)) continue;
    rows.push({ id: "pseudo.pseudo_has_" + name + "_influence", min: 1 });
  }
  return rows;
}

function overlayFlagsHtml(log, drop) {
  const raven = overlayRavenHtml(log, drop);
  const fractured = overlayFracturedHtml(log, drop);
  const corrupt = overlayCorruptHtml(log, drop);
  const unid = overlayUnidHtml(log, drop);
  const influence = overlayInfluenceHtml(drop, log);
  if (!raven && !fractured && !corrupt && !unid && !influence) return "";
  return `<div class="price-overlay-flags">${raven}${fractured}${corrupt}${unid}${influence}</div>`;
}

function equipTradeKey(id) {
  return (
    {
      "item.armour": "ar",
      "item.evasion_rating": "ev",
      "item.energy_shield": "es",
      "item.runic_ward": "ward",
      "item.block": "block",
      "item.total_dps": "dps",
      "item.physical_dps": "pdps",
      "item.elemental_dps": "edps",
      "item.crit": "crit",
      "item.aps": "aps",
      "item.spirit": "spirit",
    }[id] || ""
  );
}

// Base on/off, ilvl caps and Q20 damage follow Exiled Exchange 2 (MIT).
function canRelaxBase(drop) {
  if (poe1Gem(drop) || /^unique$/i.test(String(drop?.rarity || ""))) return false;
  return !!tradeBaseType(drop) && !!tradeCategory(drop?.className);
}

function searchExactBase(drop) {
  if (!canRelaxBase(drop)) return true;
  return drop?.pickExactBase !== false;
}

function canPickRarity(drop) {
  return /^(normal|magic|rare)$/i.test(drop?.rarity || "");
}

function searchRarityFilter(drop) {
  if (!canPickRarity(drop)) return /^unique$/i.test(drop?.rarity || "") ? "unique" : "";
  return ["nonunique", "normal", "magic", "rare"].includes(drop.pickRarity) ? drop.pickRarity : "nonunique";
}

function applyDropRarity(log, drop, rarity) {
  if (!canPickRarity(drop) || !["nonunique", "normal", "magic", "rare"].includes(rarity)) return;
  if (searchRarityFilter(drop) === rarity) return;
  drop.pickRarity = rarity;
  if (activeGame() === "poe2") delete drop.quoting;
  drop.quoteTried = false;
  delete drop.quote;
  if (log?.id) save();
  paintPriceOverlay();
}

function overlayRarityHtml(log, drop) {
  if (!canPickRarity(drop)) return "";
  const options = ["nonunique", "normal", "magic", "rare"];
  const labels = { nonunique: "Any rarity", normal: "Normal", magic: "Magic", rare: "Rare" };
  const letters = { nonunique: "A", normal: "N", magic: "M", rare: "R" };
  const current = searchRarityFilter(drop);
  return `<span class="price-overlay-rarity-picker"><span class="price-overlay-rarity-label">Rarity</span><span class="price-overlay-rarity-options" role="group" aria-label="Search rarity">${options.map((rarity) => `<button type="button" class="price-overlay-rarity is-${rarity}${rarity === current ? " is-selected" : ""}" data-pick-rarity="${rarity}" data-pick-drop="${esc(drop.id)}" data-pick-log="${esc(log.id)}" title="${labels[rarity]}" aria-label="Search rarity: ${labels[rarity]}" aria-pressed="${rarity === current}"><span class="price-overlay-rarity-letter">${letters[rarity]}</span></button>`).join("")}</span></span>`;
}

function maxUsefulItemLevel(category) {
  return (
    {
      "weapon.wand": 81,
      "weapon.staff": 81,
      "sanctum.relic": 80,
      "map.tablet": 1,
      "map.waystone": 1,
      "map.fragment": 1,
      jewel: 1,
    }[category] || 82
  );
}

function poe1Gem(drop) {
  return activeGame() === "poe1" && isSkillGem(drop);
}

function isSkillGem(drop) {
  return /^gem$/i.test(drop?.rarity || "") || /\bgems?\b/i.test(String(drop?.className || ""));
}

function ilvlFilterState(drop) {
  if (poe1Gem(drop) || (activeGame() !== "poe1" && isSkillGem(drop))) {
    const value = Number(drop.props?.gemLevel) || 1;
    return { value, cap: 40, min: drop.wantIlvl ?? value, on: drop.pickIlvl !== false };
  }
  const poe1 = activeGame() === "poe1";
  if (poe1 && /^maps?$/i.test(String(drop?.className || ""))) return null;
  const raw = Number(drop?.props?.ilvl);
  if (!Number.isFinite(raw) || raw <= 0) return null;
  if (/^unique$/i.test(String(drop?.rarity || ""))) return null;
  const categoryCap = maxUsefulItemLevel(tradeCategory(drop?.className));
  if (categoryCap <= 1 && !(poe1 && (clusterJewelSize(drop) || poe1TradeCategory(drop.className) === "jewel.cluster"))) return null;
  const cap = poe1 ? Math.max(100, raw) : categoryCap;
  const value = Math.min(raw, cap);
  const want = Number(drop?.wantIlvl);
  return { value, cap, min: Number.isFinite(want) ? Math.min(cap, Math.max(1, want)) : value, on: drop?.pickIlvl === true };
}

function qualityCap(drop) {
  const q = Math.round(Number(drop?.props?.quality) || 0);
  return Math.max(30, q);
}

function hasWantQuality(drop) {
  return drop != null && Object.prototype.hasOwnProperty.call(drop, "wantQuality") && Number.isFinite(Number(drop.wantQuality));
}

function qualityFilterState(drop) {
  const cat = tradeCategory(drop?.className);
  if (!isSkillGem(drop) && !/^weapon\.|^armour\.|^flask$|^flask\./.test(String(cat || ""))) return null;
  const q = Number.isFinite(Number(drop?.props?.quality)) ? Math.round(Number(drop.props.quality)) : 0;
  const cap = qualityCap(drop);
  let on = false;
  if (cat === "flask.charm") on = q >= 10;
  else if (cat === "flask") on = q > 20;
  else if (q > 20) on = !/^rare$/i.test(String(drop?.rarity || ""));
  else if (q >= 20 && /^(rare|magic)$/i.test(String(drop?.rarity || ""))) on = true;
  if (isSkillGem(drop)) on = q > 0;
  if (typeof drop?.pickQuality === "boolean") on = drop.pickQuality;
  const min = hasWantQuality(drop) ? Math.min(cap, Math.max(0, Math.round(Number(drop.wantQuality)))) : q;
  return { value: q, cap, min, on };
}

const DPS_DISPLAY_QUALITY = 20;

function qualityForDps(drop) {
  return dpsDisplayQuality(drop);
}

function physAtQuality(drop, qAt) {
  const itemQ = Number.isFinite(Number(drop?.props?.quality)) ? Number(drop.props.quality) : 0;
  const want = Number.isFinite(Number(qAt)) ? Number(qAt) : itemQ;
  const lo = Number(drop?.props?.physLo);
  const hi = Number(drop?.props?.physHi);
  const phys = Number(drop?.props?.phys);
  if (Number.isFinite(lo) && Number.isFinite(hi) && hi > 0) {
    if (itemQ === want) return (lo + hi) / 2;
    return (scaleDamageByQuality(lo, itemQ, want) + scaleDamageByQuality(hi, itemQ, want)) / 2;
  }
  if (!Number.isFinite(phys) || phys <= 0) return NaN;
  if (itemQ === want) return phys;
  return scaleDamageByQuality(phys, itemQ, want);
}

function overlayAps(drop) {
  const aps = Number(drop?.props?.apsVal);
  if (!Number.isFinite(aps) || aps <= 0) return NaN;
  return Math.round(aps * 100) / 100;
}

function overlayPhysDps(drop, qAt) {
  const q = Number.isFinite(Number(drop?.props?.quality)) ? Number(drop.props.quality) : 0;
  const want = Number.isFinite(Number(qAt)) ? Number(qAt) : q;
  const physAt = physAtQuality(drop, want);
  const aps = overlayAps(drop);
  if (Number.isFinite(physAt) && Number.isFinite(aps) && physAt > 0) return physAt * aps;
  // Clip (N DPS) only when range/APS missing — game parentheticals can hide APS precision.
  const clip = Number(drop?.props?.physDps);
  if (Number.isFinite(clip) && clip > 0 && want === q) return clip;
  return NaN;
}

function isSliderPropId(id) {
  return ["item.armour", "item.evasion_rating", "item.energy_shield", "item.runic_ward"].includes(String(id || ""));
}

function propSliderState(drop, id, value) {
  if (!isSliderPropId(id)) return null;
  const hi = Math.round(Number(value));
  if (!Number.isFinite(hi) || hi <= 1) return null;
  const want = Number(drop?.wantProps?.[id]);
  return { lo: 1, hi, min: Number.isFinite(want) ? Math.min(hi, Math.max(1, Math.round(want))) : hi, on: !!drop?.pickProps?.[id] };
}

function isDpsPropId(id) {
  return ["item.total_dps", "item.physical_dps", "item.elemental_dps"].includes(String(id || ""));
}

function isTypedPropId(id) {
  return (
    isDpsPropId(id) ||
    [
      "item.aps",
      "item.crit",
      "item.spirit",
      "item.armour",
      "item.evasion_rating",
      "item.energy_shield",
      "item.runic_ward",
      "item.block",
    ].includes(String(id || ""))
  );
}

function dpsDisplayQuality(drop) {
  const itemQ = Number.isFinite(Number(drop?.props?.quality)) ? Number(drop.props.quality) : 0;
  if (!dropIsModifiable(drop)) return itemQ;
  return DPS_DISPLAY_QUALITY;
}

function dpsSearchSlack(drop) {
  return /^unique$/i.test(String(drop?.rarity || "")) ? 2 : 10;
}

function percentRollMin(value, pct) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.floor(n - (Math.abs(n) * pct) / 100 + Number.EPSILON);
}

function isDecimalPropId(id) {
  return isDpsPropId(id) || ["item.aps", "item.crit", "item.block"].includes(id);
}

function snapTypedProp(id, n) {
  if (isDecimalPropId(id)) return Math.round(n * 100 + Number.EPSILON) / 100;
  return Math.round(n);
}

function propNumState(drop, id, value) {
  if (!isTypedPropId(id)) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  let hi = 99999;
  if (id === "item.aps") hi = 99;
  else if (id === "item.crit") hi = 100;
  else if (!isDpsPropId(id)) hi = Math.max(1, Math.ceil(n));
  const want = Number(drop?.wantProps?.[id]);
  const seed = snapTypedProp(id, Number.isFinite(want) ? want : n);
  return { lo: 0, hi, value: Math.min(hi, Math.max(0, seed)) };
}

function dpsDefaultOn() {
  return false;
}

function propPicked(drop, id, fallback) {
  if (drop?.pickProps && Object.prototype.hasOwnProperty.call(drop.pickProps, id)) return !!drop.pickProps[id];
  return !!fallback;
}

function dpsTypeLabel(tag) {
  return { physical: "Physical", any: "Any", fire: "Fire", cold: "Cold", lightning: "Lightning" }[String(tag || "")] || "";
}

function dpsTypeRowLabel(tag) {
  if (tag === "physical") return "Physical DPS";
  if (tag === "fire") return "Fire DPS";
  if (tag === "cold") return "Cold DPS";
  if (tag === "lightning") return "Lightning DPS";
  return "Elemental DPS";
}

function dpsTypeTradeId(tag) {
  return tag === "physical" ? "item.physical_dps" : "item.elemental_dps";
}

function pickedDpsType(drop, tags) {
  const want = String(drop?.dpsType || "");
  if (tags.includes(want)) return want;
  return tags.includes("any") ? "any" : tags[0] || "";
}

function dropIsModifiable(drop) {
  return drop?.corrupted !== true && drop?.mirrored !== true && drop?.sanctified !== true;
}

function formatDpsShown(n) {
  if (!Number.isFinite(n)) return "";
  // Match pathofexile.com / trade extended.pdps / common DPS calcs: two decimals (166.155→166.16).
  return (Math.round(n * 100 + Number.EPSILON) / 100).toFixed(2);
}

function weaponHitAverages(drop) {
  const p = drop?.props || {};
  const phys =
    Number.isFinite(Number(p.physLo)) && Number.isFinite(Number(p.physHi)) && Number(p.physHi) > 0
      ? (Number(p.physLo) + Number(p.physHi)) / 2
      : Number(p.phys);
  let ele = Number(p.ele);
  const fromAdds = eleAvgFromLocalAdds(drop);
  if (Number.isFinite(fromAdds) && fromAdds > 0) {
    ele = Number.isFinite(ele) && ele > 0 ? Math.max(ele, fromAdds) : fromAdds;
  }
  const chaos = Number(p.chaos);
  return {
    phys: Number.isFinite(phys) && phys > 0 ? phys : NaN,
    ele: Number.isFinite(ele) && ele > 0 ? ele : NaN,
    chaos: Number.isFinite(chaos) && chaos > 0 ? chaos : NaN,
  };
}

function weaponDpsRollNatural(roll) {
  const t = String(roll?.text || "")
    .replace(/\s*\((?:augmented|unmet|implicit|enchant|rune|unscalable(?: value)?)\)/gi, "")
    .replace(/\s+/g, " ");
  const nums = t.match(/\d+(?:\.\d+)?/g) || [];
  return { a: Number(nums[0]), b: Number(nums[1]) };
}

function weaponDpsRollsTouched(drop) {
  // True only if the user moved a slidable phys/%phys/AS roll off the clipboard value.
  // flatAvg phys rows store wantMin as the pair average (trade), not the lo end — compare to that.
  for (const roll of inspectRolls(drop) || []) {
    const kind = weaponDpsRollKind(roll);
    if (!kind || kind === "eflat") continue;
    const { a, b } = weaponDpsRollNatural(roll);
    const w = Number(roll.wantMin);
    if (kind === "pincr" || kind === "asincr") {
      if (Number.isFinite(w) && Number.isFinite(a) && Math.abs(w - a) > 0.02) return true;
      continue;
    }
    if (kind === "pflat") {
      if (roll.flatAvg) {
        const avg = Number.isFinite(a) && Number.isFinite(b) ? (a + b) / 2 : NaN;
        const nat =
          Number.isFinite(avg) && Number.isInteger(a) && Number.isInteger(b)
            ? Math.round(avg)
            : Number.isFinite(avg)
              ? Math.round(avg * 10) / 10
              : NaN;
        if (Number.isFinite(w) && Number.isFinite(nat) && Math.abs(w - nat) > 0.02) return true;
        continue;
      }
      if (Number.isFinite(w) && Number.isFinite(a) && Math.abs(w - a) > 0.02) return true;
      const ew = Number(Array.isArray(roll.extra) ? roll.extra[0]?.wantMin : NaN);
      if (Number.isFinite(ew) && Number.isFinite(b) && Math.abs(ew - b) > 0.02) return true;
    }
  }
  return false;
}

function formatOverlayProp(value, kind) {
  if (!Number.isFinite(value)) return "";
  if (kind === "pct") return "+" + Math.round(value) + "%";
  if (kind === "aps") return (Math.round(value * 100) / 100).toFixed(2);
  if (kind === "crit") return (Math.round(value * 100) / 100).toFixed(2) + "%";
  if (kind === "block") return Math.round(value) + "%";
  if (kind === "dps") return formatDpsShown(value);
  return String(Math.round(value));
}

function eleAvgByTypeFromLocalAdds(drop) {
  const out = { fire: 0, cold: 0, lightning: 0 };
  let hit = false;
  const rows = Array.isArray(drop?.rolls) ? drop.rolls : Array.isArray(drop?.mods) ? drop.mods : [];
  for (const row of rows) {
    const text = String(row?.text || row?.name || row?.fold || "");
    if (/spell/i.test(text)) continue;
    const m = text.match(/adds\s+(\d+(?:\.\d+)?)\s+to\s+(\d+(?:\.\d+)?)\s+(fire|cold|lightning)\s+damage/i);
    if (!m) continue;
    out[m[3].toLowerCase()] += (Number(m[1]) + Number(m[2])) / 2;
    hit = true;
  }
  return hit ? out : null;
}

function eleAvgFromLocalAdds(drop) {
  const parts = eleAvgByTypeFromLocalAdds(drop);
  return parts ? parts.fire + parts.cold + parts.lightning : NaN;
}

function weaponDpsRollKind(roll) {
  if (!roll || roll.ghost) return "";
  const t = String(roll.text || "")
    .trim()
    .toLowerCase()
    .replace(/\s*\((?:augmented|unmet|implicit|enchant|fractured|crafted|(?:added )?(?:rune|augment)|unscalable(?: value)?)\)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!t || /spell/.test(t)) return "";
  if (/^adds \d+(?:\.\d+)? to \d+(?:\.\d+)? physical damage$/.test(t)) return "pflat";
  if (/^adds \d+(?:\.\d+)? to \d+(?:\.\d+)? (?:fire|cold|lightning) damage$/.test(t)) return "eflat";
  if (/^\d+(?:\.\d+)?% increased physical damage$/.test(t)) return "pincr";
  if (/^\d+(?:\.\d+)?% increased attack speed$/.test(t)) return "asincr";
  return "";
}

function isWeaponItem(drop) {
  const cls = String(drop?.className || "").toLowerCase();
  if (/weapon|sword|axe|mace|bow|wand|staff|warstaff|quarterstaff|spear|flail|claw|dagger|sceptre|talisman|crossbow|trap/.test(cls)) return true;
  return itemPoolTags(drop).includes("weapon");
}

function isWeaponEleFlatRoll(roll, drop) {
  if (drop && !isWeaponItem(drop)) return false;
  // Socketed runes stay in the mod list (RUNE tag / trade). Local weapon ele flats stay EDPS-only.
  if (canonicalRollKind(roll?.kind) === "rune") return false;
  return weaponDpsRollKind(roll) === "eflat";
}

function weaponEleFlatOnlyForDps(roll, drop) {
  return isWeaponEleFlatRoll(roll, drop) && !(activeGame() === "poe1" && roll.fractured);
}

function isFlatDamageRoll(roll) {
  const t = String(roll?.text || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  return /^adds -?\d+(?:\.\d+)? to -?\d+(?:\.\d+)? (?:physical|fire|cold|lightning|chaos) damage(?: to (?:attacks|spells(?: and attacks)?))?$/.test(
    stripAdvancedRanges(parseAffixStrings(t))
  );
}

function flatDamagePairFromText(text) {
  const t = stripAdvancedRanges(parseAffixStrings(String(text || "")))
    .trim()
    .replace(/\s+/g, " ");
  const m = t.match(
    /^adds\s+(-?\d+(?:\.\d+)?)\s+to\s+(-?\d+(?:\.\d+)?)\s+(?:physical|fire|cold|lightning|chaos)\s+damage(?:\s+to\s+(?:attacks|spells(?:\s+and\s+attacks)?))?$/i
  );
  if (!m) return null;
  return { a: Number(m[1]), b: Number(m[2]) };
}

function flatDamageAvg(roll) {
  const pair = flatDamagePairFromText(roll?.text);
  if (pair && Number.isFinite(pair.a) && Number.isFinite(pair.b)) {
    const avg = (pair.a + pair.b) / 2;
    return Number.isInteger(pair.a) && Number.isInteger(pair.b) ? Math.round(avg) : Math.round(avg * 10) / 10;
  }
  const a = Number.isFinite(Number(roll?.value))
    ? Number(roll.value)
    : Number.isFinite(Number(roll?.lo))
      ? Number(roll.lo)
      : NaN;
  const ex = Array.isArray(roll?.extra) ? roll.extra[0] : null;
  const b = Number.isFinite(Number(ex?.value))
    ? Number(ex.value)
    : Number.isFinite(Number(ex?.lo))
      ? Number(ex.lo)
      : Number(roll?.hi);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return NaN;
  const avg = (a + b) / 2;
  return Number.isInteger(a) && Number.isInteger(b) ? Math.round(avg) : Math.round(avg * 10) / 10;
}

// EE2: trade filters flat "# to #" damage as the average of the two rolls.
// Pass drop so weapon local ele flats stay EDPS-only; socketed runes still flatten (incl. weapons).
function flattenFlatDamageRoll(row, drop) {
  if (!row || !isFlatDamageRoll(row)) return row;
  if (isWeaponEleFlatRoll(row, drop)) return row;
  const pair = flatDamagePairFromText(row.text);
  if (!pair || !Number.isFinite(pair.a) || !Number.isFinite(pair.b)) return row;
  const a = pair.a;
  const b = pair.b;
  const avg = (a + b) / 2;
  const snapped = Number.isInteger(a) && Number.isInteger(b) ? Math.round(avg) : Math.round(avg * 10) / 10;
  const prevWant = Number(row.wantMin);
  const firstPass = !row.flatAvg;
  row.flatAvg = true;
  row.flatA = a;
  row.flatB = b;
  row.value = snapped;
  row.lo = snapped;
  row.hi = snapped;
  row.spanLo = snapped;
  row.spanHi = snapped;
  delete row.spanSteps;
  delete row.spanTiers;
  row.extra = [{ value: snapped, lo: snapped, hi: snapped }];
  if (
    firstPass ||
    !Number.isFinite(prevWant)
  ) {
    row.wantMin = snapped;
  }
  return row;
}

function rollIsRuneMod(roll) {
  if (canonicalRollKind(roll?.kind) === "rune") return true;
  const t = String(roll?.text || "");
  return /\((?:added )?(?:rune|augment)\)/i.test(t) || /\brune modifier\b/i.test(t);
}

function rollFlatPairIsStatic(roll) {
  if (
    Number.isFinite(Number(roll?.flatA)) &&
    Number.isFinite(Number(roll?.flatB)) &&
    Math.abs(Number(roll.flatA) - Number(roll.flatB)) < 0.02
  ) {
    return true;
  }
  const pair = flatDamagePairFromText(roll?.text);
  return !!(pair && Number.isFinite(pair.a) && Number.isFinite(pair.b) && Math.abs(pair.a - pair.b) < 0.02);
}

function rollUsesTierSnap(roll, drop) {
  if (!isWeaponEleFlatRoll(roll, drop)) return false;
  const tiers = sliderDriver(roll).tiers;
  return parseSpanTiers(tiers).length > 1;
}

function sliderIsTierStep(tiers) {
  return tiersAreFlat(tiers);
}

function selectedTierIndex(roll) {
  const d = sliderDriver(roll);
  const list = d.tiers.length ? d.tiers : parseSpanTiers(roll?.spanTiers);
  if (!list.length) return 0;
  if (sliderIsTierStep(list, roll)) {
    const pos = overlayDivPos(roll);
    if (Number.isFinite(pos)) return Math.min(list.length - 1, Math.max(0, Math.round(pos)));
  }
  const pos = overlayDivPos(roll);
  if (Number.isFinite(pos)) {
    const slot = overlayDivSlot(list.length, pos);
    if (slot) return slot.i;
  }
  const hit = tierPos(list, Number(roll?.wantMin));
  return hit ? hit.i : 0;
}

function formatTierRange(lo, hi) {
  if (!(Number(hi) > Number(lo))) return String(lo);
  return lo + "—" + hi;
}

function overlayTierSnapText(roll) {
  const d = sliderDriver(roll);
  const i = selectedTierIndex(roll);
  const minTiers = parseSpanTiers(roll?.spanTiers);
  const maxTiers = d.extra ? parseSpanTiers(d.extra.spanTiers) : parseSpanTiers(roll?.extra?.[0]?.spanTiers);
  const a = minTiers[i] || minTiers[0];
  const b = maxTiers[i] || d.tiers[i] || a;
  const type = weaponDpsRollEle(roll) || "Elemental";
  if (!a || !b) return overlayModText(roll);
  const n = Math.max(minTiers.length, maxTiers.length, d.tiers.length);
  const t = n > 0 ? "T" + (n - i) + " " : "";
  return (
    t +
    "Adds (" +
    formatTierRange(a.lo, a.hi) +
    ") to (" +
    formatTierRange(b.lo, b.hi) +
    ") " +
    type.charAt(0).toUpperCase() +
    type.slice(1) +
    " Damage"
  );
}

function applyTierSnapWant(row, pos) {
  const d = sliderDriver(row);
  const list = d.tiers;
  if (!list.length) return;
  const i = Math.min(list.length - 1, Math.max(0, Math.round(Number(pos))));
  const t = list[i];
  row.wantMin = t.lo;
  row.wantMax = t.hi;
  if (d.extra) {
    d.extra.wantMin = t.lo;
    d.extra.wantMax = t.hi;
  }
}

function ensureTierSnapWant(row) {
  if (!rollUsesTierSnap(row)) return;
  const d = sliderDriver(row);
  if (!d.tiers.length) return;
  if (Number.isFinite(row.wantMin) && Number.isFinite(row.wantMax)) {
    for (let i = 0; i < d.tiers.length; i++) {
      if (Math.abs(d.tiers[i].lo - row.wantMin) < 0.02 && Math.abs(d.tiers[i].hi - row.wantMax) < 0.02) return;
    }
  }
  const pos = overlayDivPos(row);
  applyTierSnapWant(row, Number.isFinite(pos) ? pos : 0);
}


// Baseline = clipboard numbers from the mod text. Live = slider-mapped.
function weaponDpsRollNums(roll, live) {
  const nums = String(roll?.text || "")
    .replace(/\s*\((?:augmented|unmet|implicit|enchant|rune|unscalable(?: value)?)\)/gi, "")
    .match(/\d+(?:\.\d+)?/g) || [];
  const a0 = Number(nums[0]);
  const b0 = Number(nums[1]);
  const extra = Array.isArray(roll?.extra) ? roll.extra[0] : null;
  if (!live) {
    // Always prefer the numbers in the mod text for the item as-is.
    if (Number.isFinite(a0) && Number.isFinite(b0)) return { a: a0, b: b0 };
    const a = Number.isFinite(Number(roll?.value)) ? Number(roll.value) : a0;
    const b = extra && Number.isFinite(Number(extra.value)) ? Number(extra.value) : b0;
    return { a, b };
  }
  if (!Number.isFinite(Number(roll?.lo)) || !Number.isFinite(Number(roll?.hi)) || roll.lo === roll.hi) {
    return { a: a0, b: b0 };
  }
  const a = overlayLiveValue(roll);
  return {
    a: Number.isFinite(a) ? a : a0,
    b: extra ? extraLiveValue(roll, extra) : b0,
  };
}

function weaponDpsRollEle(roll) {
  const t = String(roll?.text || "")
    .trim()
    .toLowerCase()
    .replace(/\s*\((?:augmented|unmet|implicit|enchant|rune|unscalable(?: value)?)\)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const m = t.match(/^adds \d+(?:\.\d+)? to \d+(?:\.\d+)? (fire|cold|lightning) damage$/i);
  return m ? m[1].toLowerCase() : "";
}

function weaponDpsSums(rolls, live) {
  const out = { flatLo: 0, flatHi: 0, incr: 0, asIncr: 0, ele: 0, fire: 0, cold: 0, lightning: 0 };
  for (const roll of rolls || []) {
    const kind = weaponDpsRollKind(roll);
    if (!kind) continue;
    const { a, b } = weaponDpsRollNums(roll, live);
    if (kind === "pincr" || kind === "asincr") {
      if (Number.isFinite(a)) {
        if (kind === "pincr") out.incr += a;
        else out.asIncr += a;
      }
      continue;
    }
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    if (kind === "pflat") {
      out.flatLo += a;
      out.flatHi += b;
    } else {
      const avg = (a + b) / 2;
      out.ele += avg;
      const type = weaponDpsRollEle(roll);
      if (type) out[type] += avg;
    }
  }
  return out;
}

function weaponDpsModel(drop) {
  const p = drop?.props || {};
  const aps = Number(p.apsVal);
  if (!Number.isFinite(aps) || aps <= 0) return null;
  const rolls = inspectRolls(drop);
  const base = weaponDpsSums(rolls, false);
  function shownEle(clip, added) {
    const n = Number(clip);
    if (Number.isFinite(n) && n > 0) return n;
    return added > 0 ? added : NaN;
  }
  return {
    aps,
    itemQ: Number.isFinite(Number(p.quality)) ? Number(p.quality) : 0,
    qAt: qualityForDps(drop),
    physLo: Number(p.physLo),
    physHi: Number(p.physHi),
    phys: Number(p.phys),
    chaos: Number(p.chaos),
    ele: shownEle(p.ele, base.ele),
    fire: shownEle(p.fire, base.fire),
    cold: shownEle(p.cold, base.cold),
    lightning: shownEle(p.lightning, base.lightning),
    physDps: Number(p.physDps),
    eleDps: Number(p.eleDps),
    totalDps: Number(p.totalDps),
    base,
    now: weaponDpsSums(rolls, true),
  };
}

// EE2 calc-q20: strip the item's own flat/increased/quality off the shown damage, then reapply the slider's.
// Rune locals are in the roll list (and already baked into clipboard phys/ele/aps when untouched).
function weaponDamageAt(m, sums, qAt) {
  const q = Number.isFinite(Number(qAt)) ? Number(qAt) : m.itemQ;
  const inc0 = 1 + m.base.incr / 100;
  const inc1 = 1 + sums.incr / 100;
  const more = 1 + q / 100;
  function at(shown, f0, f1) {
    if (f0 === f1 && inc0 === inc1) return scaleDamageByQuality(shown, m.itemQ, q);
    const base = Math.max(0, shown / (1 + m.itemQ / 100) / inc0 - f0);
    return (base + f1) * inc1 * more;
  }
  let physAvg = NaN;
  if (Number.isFinite(m.physLo) && Number.isFinite(m.physHi) && m.physHi > 0) {
    physAvg = (at(m.physLo, m.base.flatLo, sums.flatLo) + at(m.physHi, m.base.flatHi, sums.flatHi)) / 2;
  } else if (Number.isFinite(m.phys) && m.phys > 0) {
    const raw = Math.max(0, m.phys / (1 + m.itemQ / 100) / inc0 - (m.base.flatLo + m.base.flatHi) / 2);
    physAvg = (raw + (sums.flatLo + sums.flatHi) / 2) * inc1 * more;
  }
  function eleAt(type) {
    return Number.isFinite(m[type]) ? Math.max(0, m[type] - m.base[type] + sums[type]) : NaN;
  }
  const as0 = 1 + (m.base.asIncr || 0) / 100;
  const as1 = 1 + (sums.asIncr || 0) / 100;
  let aps = m.aps;
  if (as0 > 0 && Number.isFinite(aps)) {
    if (as0 !== as1) aps = (aps / as0) * as1;
    aps = Math.round(aps * 100) / 100;
  }
  return { physAvg, ele: eleAt("ele"), fire: eleAt("fire"), cold: eleAt("cold"), lightning: eleAt("lightning"), aps };
}

function weaponDpsCardAttrs(drop) {
  const m = weaponDpsModel(drop);
  if (!m) return "";
  function attr(name, value) {
    return Number.isFinite(value) ? ` data-dps-${name}="${value}"` : "";
  }
  const qAt = qualityForDps(drop);
  return (
    attr("aps", m.aps) +
    attr("item-q", m.itemQ) +
    attr("q", qAt) +
    attr("show-q", qAt) +
    attr("phys-lo", m.physLo) +
    attr("phys-hi", m.physHi) +
    attr("phys", m.phys) +
    attr("chaos", m.chaos) +
    attr("ele", m.ele) +
    attr("fire", m.fire) +
    attr("cold", m.cold) +
    attr("lightning", m.lightning) +
    attr("phys-dps", m.physDps) +
    attr("ele-dps", m.eleDps) +
    attr("total-dps", m.totalDps) +
    attr("flat-lo", m.base.flatLo) +
    attr("flat-hi", m.base.flatHi) +
    attr("incr", m.base.incr) +
    attr("as-incr", m.base.asIncr) +
    attr("ele-add", m.base.ele) +
    attr("fire-add", m.base.fire) +
    attr("cold-add", m.base.cold) +
    attr("lightning-add", m.base.lightning)
  );
}

function weaponDpsLineAttrs(roll) {
  const kind = weaponDpsRollKind(roll);
  if (!kind) return "";
  const { a, b } = weaponDpsRollNums(roll, false);
  const first = Number.isFinite(a) ? ` data-dps-a="${a}"` : "";
  const second = kind === "pincr" || kind === "asincr" ? "" : Number.isFinite(b) ? ` data-dps-b="${b}"` : "";
  const type = weaponDpsRollEle(roll);
  return ` data-dps-kind="${kind}"${type ? ` data-dps-ele="${type}"` : ""}${first}${second}`;
}

function dropPropRows(drop) {
  const p = drop?.props || {};
  const q = Number.isFinite(Number(p.quality)) ? Math.round(Number(p.quality)) : 0;
  const qAt = Math.round(Number(qualityForDps(drop)) || 0);
  const atItemQ = qAt === q;
  const rollsLive = weaponDpsRollsTouched(drop);
  const hits = weaponHitAverages(drop);
  const apsClip = Number.isFinite(overlayAps(drop)) ? overlayAps(drop) : Number(p.apsVal);
  const m = weaponDpsModel(drop);
  const live = m && rollsLive ? weaponDamageAt(m, m.now, qAt) : null;
  const aps = rollsLive && live && Number.isFinite(live.aps) ? live.aps : apsClip;

  // Canonical: avg(hit) × APS. Clipboard already includes quality/runes. Only rebuild phys if Q or a phys roll moved.
  let physAvg = hits.phys;
  if (rollsLive && live && Number.isFinite(live.physAvg)) physAvg = live.physAvg;
  else if (!atItemQ) physAvg = physAtQuality(drop, qAt);

  // Prefer avg × displayed APS (PoB). Clip parenthetical DPS only if range/APS missing.
  let pdps = NaN;
  if (Number.isFinite(physAvg) && Number.isFinite(aps) && physAvg > 0) pdps = physAvg * aps;
  else if (atItemQ && !rollsLive && Number.isFinite(Number(p.physDps)) && Number(p.physDps) > 0) pdps = Number(p.physDps);

  const ele = hits.ele;
  let edps = NaN;
  if (Number.isFinite(ele) && Number.isFinite(aps) && ele > 0) edps = aps * ele;
  else if (Number.isFinite(Number(p.eleDps)) && Number(p.eleDps) > 0) edps = Number(p.eleDps);

  const localAdds = eleAvgByTypeFromLocalAdds(drop);
  const eleDps = {};
  for (const type of ["fire", "cold", "lightning"]) {
    let avg = Number(p[type]);
    if (!Number.isFinite(avg) || avg <= 0) avg = localAdds ? localAdds[type] : NaN;
    eleDps[type] = Number.isFinite(aps) && Number.isFinite(avg) && avg > 0 ? aps * avg : NaN;
  }
  const chaos = hits.chaos;
  const cdps = Number.isFinite(aps) && Number.isFinite(chaos) && chaos > 0 ? aps * chaos : NaN;
  const hasPhys = Number.isFinite(pdps) && pdps > 0;
  const hasEle = Number.isFinite(edps) && edps > 0;
  const hasChaos = Number.isFinite(cdps) && cdps > 0;

  let dps = NaN;
  const hitSum = [physAvg, ele, chaos].filter((n) => Number.isFinite(n) && n > 0).reduce((a, b) => a + b, 0);
  const apsForTotal = Number.isFinite(aps) ? aps : apsClip;
  if (hitSum > 0 && Number.isFinite(apsForTotal)) dps = hitSum * apsForTotal;
  else {
    const sumParts = [pdps, edps, cdps].filter((n) => Number.isFinite(n) && n > 0).reduce((a, b) => a + b, 0);
    if (sumParts > 0) dps = sumParts;
    else if (atItemQ && !rollsLive && Number.isFinite(Number(p.totalDps)) && Number(p.totalDps) > 0) dps = Number(p.totalDps);
  }
  const rows = [];
  function add(id, label, value, kind, tag) {
    if (!Number.isFinite(value) || value <= 0) return null;
    const row = { id: id || "", label, value, kind: kind || "", tag: tag || "", shown: formatOverlayProp(value, kind) };
    const num = propNumState(drop, row.id, value);
    if (num) row.numInput = num;
    rows.push(row);
    return row;
  }
  const quality = qualityFilterState(drop);
  if (quality) {
    rows.push({
      id: "",
      pick: "quality",
      label: "Quality",
      value: quality.value,
      kind: "pct",
      tag: "",
      on: quality.on,
      shown: String(quality.value),
      qInput: { lo: 0, hi: quality.cap, value: quality.min, rid: "quality", steps: false },
    });
  } else if (q > 0) add("", "Quality", q, "pct");
  const ilvl = ilvlFilterState(drop);
  if (ilvl) {
    rows.push({
      id: "",
      pick: "ilvl",
      label: isSkillGem(drop) ? "Gem level" : "Item level",
      value: ilvl.value,
      kind: "",
      tag: "",
      on: ilvl.on,
      shown: String(ilvl.value),
      qInput: { lo: 1, hi: ilvl.cap, value: ilvl.min, rid: "ilvl", steps: false },
    });
  }
  if (/^maps?$/i.test(String(drop?.className || ""))) {
    const tier = Number(drop?.props?.mapTier);
    const area = Number(drop?.props?.monsterLevel);
    if (tier > 0) rows.push({ id: "", label: "Map tier", shown: String(tier), kind: "", tag: "", value: tier });
    if (area > 0) rows.push({ id: "", label: "Monster level", shown: String(area), kind: "", tag: "", value: area });
  }
  if (isSkillGem(drop)) return rows;
  // EE2: Total, Elemental DPS (+ type tags), Physical DPS below
  if (hasEle || (hasPhys && hasChaos)) add("item.total_dps", "Total DPS", dps, "dps");
  if (hasEle) {
    const eleTags = ["any"];
    for (const type of ["fire", "cold", "lightning"]) if (Number.isFinite(eleDps[type]) && eleDps[type] > 0) eleTags.push(type);
    const type = pickedDpsType(drop, eleTags);
    const value = type === "any" ? edps : eleDps[type];
    const row = add(dpsTypeTradeId(type), dpsTypeRowLabel(type), value, "dps");
    if (row) {
      row.dpsType = type;
      if (eleTags.length > 1) row.dpsTags = eleTags;
    }
  }
  if (hasPhys) {
    const row = add("item.physical_dps", "Physical DPS", pdps, "dps");
    if (row) {
      row.q20 = dropIsModifiable(drop) && qAt !== q && qAt >= 20;
      if (row.q20) row.q20Label = "Q " + Math.round(qAt) + "%";
    }
  }
  if (hasChaos && !hasPhys && !hasEle) add("item.total_dps", "Total DPS", dps, "dps");
  const totalRow = rows.find((row) => row.id === "item.total_dps");
  if (totalRow) {
    totalRow.q20 = dropIsModifiable(drop) && qAt !== q && qAt >= 20;
    if (totalRow.q20) totalRow.q20Label = "Q " + Math.round(qAt) + "%";
  }
  add("item.aps", "APS", Number.isFinite(aps) ? aps : Number(p.apsVal), "aps");
  add("item.crit", "Crit", Number(p.critVal), "crit");
  add("", "Reload", Number(p.reload), "aps");
  add("item.spirit", "Spirit", Number(p.spirit));
  add("item.armour", "Armour", Number(p.ar));
  add("item.evasion_rating", "Evasion", Number(p.ev));
  add("item.energy_shield", "Energy Shield", Number(p.es));
  add("item.runic_ward", "Ward", Number(p.ward));
  add("item.block", "Block", Number(p.blockChance), "block");
  for (const row of rows) {
    if (!isTypedPropId(row.id)) continue;
    row.dpsDefaultOn = dpsDefaultOn(drop, row.id, row.value, dps);
    row.on = propPicked(drop, row.id, row.dpsDefaultOn);
  }
  return rows;
}

function pickedPropFilters(drop) {
  return dropPropRows(drop)
    .filter((row) => row.id && propPicked(drop, row.id, row.dpsDefaultOn))
    .map((row) => {
      const next = { id: row.id };
      const min = row.numInput ? row.numInput.value : row.slider ? row.slider.min : row.value;
      if (Number.isFinite(min)) next.min = snapTypedProp(row.id, min);
      return next;
    });
}

function poe1EquipFilterGroups(drop) {
  const weapon = {};
  const armour = {};
  for (const row of pickedPropFilters(drop)) {
    const key = equipTradeKey(row.id);
    const min = Number(row.min);
    if (!key || key === "spirit" || !Number.isFinite(min) || !(min > 0)) continue;
    const weaponKey = key === "dps" || key === "pdps" || key === "edps" || key === "aps" || key === "crit";
    if (weaponKey) weapon[key] = { min };
    else if (key === "ar" || key === "ev" || key === "es" || key === "ward" || key === "block") armour[key] = { min };
  }
  return { weapon, armour };
}

function togglePickProp(log, drop, id, current) {
  if (!drop || !id || !equipTradeKey(id)) return;
  drop.pickProps = drop.pickProps && typeof drop.pickProps === "object" ? drop.pickProps : {};
  const row = dropPropRows(drop).find((item) => item.id === id);
  const on = propPicked(drop, id, row?.dpsDefaultOn);
  const next = toggleNext(current, on);
  if (Object.prototype.hasOwnProperty.call(drop.pickProps, id) && !!drop.pickProps[id] === next) return;
  drop.pickProps[id] = next;
  drop.quoteTried = false;
  delete drop.quote;
  if (log?.id) save();
  paintPriceOverlay();
}

function applyDropSearchToggle(log, drop, what, current) {
  if (!drop) return;
  if (what === "exact") {
    const next = toggleNext(current, searchExactBase(drop));
    if (drop.pickExactBase === next || (drop.pickExactBase == null && next === searchExactBase(drop))) return;
    drop.pickExactBase = next;
  }
  else if (what === "ilvl") {
    const next = toggleNext(current, !!ilvlFilterState(drop)?.on);
    if (drop.pickIlvl === next) return;
    drop.pickIlvl = next;
    if (next && !Number.isFinite(Number(drop.wantIlvl))) {
      const raw = Number(poe1Gem(drop) ? drop.props.gemLevel : drop?.props?.ilvl);
      if (Number.isFinite(raw) && raw > 0) drop.wantIlvl = Math.round(raw);
    }
  } else if (what === "quality") {
    const next = toggleNext(current, !!qualityFilterState(drop)?.on);
    if (drop.pickQuality === next) return;
    drop.pickQuality = next;
    if (next && !hasWantQuality(drop)) {
      drop.wantQuality = Math.round(Number(drop.props?.quality) || 0);
    }
  } else return;
  drop.quoteTried = false;
  delete drop.quote;
  delete drop.quoting;
  if (log?.id) save();
  if (ui.inspect) paintPriceOverlay();
  else render();
}

function applyDropBaseMode(log, drop, mode) {
  if (!drop || !canRelaxBase(drop)) return;
  const exact = String(mode || "") !== "any";
  if (searchExactBase(drop) === exact) return;
  drop.pickExactBase = exact;
  drop.quoteTried = false;
  delete drop.quote;
  delete drop.quoting;
  if (log?.id) save();
  paintPriceOverlay();
}

function commitDropSliderMin(log, drop) {
  drop.quoteTried = false;
  delete drop.quote;
  delete drop.quoting;
  if (log?.id) save();
  paintPriceOverlay();
}

function setDropIlvlMin(log, drop, raw, live) {
  const state = ilvlFilterState(drop);
  if (!drop || !state) return;
  if (String(raw).trim() === "") return;
  const n = Number(raw);
  if (!Number.isFinite(n)) return;
  drop.wantIlvl = Math.min(state.cap, Math.max(1, Math.round(n)));
  drop.pickIlvl = true;
  if (live) return;
  commitDropSliderMin(log, drop);
}

function setDropQualityMin(log, drop, raw, live) {
  const state = qualityFilterState(drop);
  if (!drop || !state) return;
  if (String(raw).trim() === "") return;
  const n = Number(raw);
  if (!Number.isFinite(n)) return;
  drop.wantQuality = Math.min(state.cap, Math.max(0, Math.round(n)));
  drop.pickQuality = true;
  if (live) return;
  if (log?.id) save();
  paintPriceOverlay();
}

function stepDropQuality(log, drop, delta, live) {
  const state = qualityFilterState(drop);
  if (!drop || !state) return;
  const cur = hasWantQuality(drop) ? Number(drop.wantQuality) : state.value;
  setDropQualityMin(log, drop, cur + Number(delta || 0), live);
}

function stepDropIlvl(log, drop, delta, live) {
  const state = ilvlFilterState(drop);
  if (!drop || !state) return;
  const cur = Number.isFinite(Number(drop.wantIlvl)) ? Number(drop.wantIlvl) : state.value;
  setDropIlvlMin(log, drop, cur + Number(delta || 0), live);
}

function setDropPropMin(log, drop, id, raw, live) {
  if (!drop || !isTypedPropId(id) && !isSliderPropId(id)) return;
  if (String(raw).trim() === "") return;
  const n = Number(raw);
  if (!Number.isFinite(n)) return;
  const row = dropPropRows(drop).find((item) => item.id === id);
  const bounds = row?.slider || row?.numInput;
  if (!bounds) return;
  drop.wantProps = drop.wantProps && typeof drop.wantProps === "object" ? drop.wantProps : {};
  drop.wantProps[id] = Math.min(bounds.hi, Math.max(bounds.lo, snapTypedProp(id, n)));
  drop.pickProps = drop.pickProps && typeof drop.pickProps === "object" ? drop.pickProps : {};
  drop.pickProps[id] = true;
  if (live) return;
  commitDropSliderMin(log, drop);
}

function setDropDpsType(log, drop, tag) {
  const next = String(tag || "").toLowerCase();
  if (!drop || !dpsTypeLabel(next) || next === "physical") return;
  const rows = dropPropRows(drop);
  const prev = rows.find((row) => row.dpsType);
  if ((prev?.dpsType || "") === next) return;
  const wasOn = propPicked(drop, "item.elemental_dps", prev?.dpsDefaultOn);
  drop.dpsType = next;
  if (drop.wantProps) delete drop.wantProps["item.elemental_dps"];
  drop.pickProps = drop.pickProps && typeof drop.pickProps === "object" ? drop.pickProps : {};
  drop.pickProps["item.elemental_dps"] = wasOn;
  drop.quoteTried = false;
  delete drop.quote;
  delete drop.quoting;
  if (log?.id) save();
  if (ui.inspect) paintPriceOverlay();
  else render();
}

const OVERLAY_SWAP_ICON = '<span class="price-overlay-swap-icon" aria-hidden="true">⇄</span>';

function overlayBaseHtml(log, drop, includeRarity = true, asTitle = false) {
  const rarity = includeRarity ? overlayRarityHtml(log, drop) : "";
  let base = tradeBaseType(drop) || drop.baseType || drop.className || "";
  if (!base) return "";
  if (poe1VisceraItem(drop) && !asTitle) return "";
  const canToggle = canRelaxBase(drop);
  if (namesMatch(base, drop.name) && !canToggle && !asTitle) {
    if (overlayUsesExchange(drop) && drop.className && !namesMatch(drop.className, drop.name)) {
      base = drop.className;
    } else {
      return "";
    }
  }
  if (!canToggle) return `<div class="price-overlay-base-row"><div class="item-tip-base${asTitle ? " item-tip-name" : ""}">${esc(base)}</div>${rarity}</div>`;
  const on = searchExactBase(drop);
  const mark = `data-pick-drop="${esc(drop.id)}" data-pick-log="${esc(log.id)}"`;
  const category = String(drop.className || base).trim();
  const irregular = { quarterstaves: "Quarterstaff", warstaves: "Warstaff", staves: "Staff", foci: "Focus" };
  const broad = irregular[category.toLowerCase()] || (/^(gloves|boots|focus)$/i.test(category) ? category : category.replace(/s$/i, ""));
  const shown = on ? base : `Any ${broad}`;
  const hint = on ? `Search any ${broad}; click again to return to ${base}` : `Search this exact base: ${base}`;
  const poe1 = activeGame() === "poe1";
  return `<div class="price-overlay-base-row"><button type="button" class="item-tip-base price-overlay-base-choice${poe1 ? " price-overlay-swap-control" : ""}" data-pick-base="${on ? "any" : "exact"}" aria-pressed="${on}" title="${esc(hint)}" ${mark}><span class="price-overlay-base-label${asTitle ? " item-tip-name" : ""}">${esc(shown)}</span>${poe1 ? OVERLAY_SWAP_ICON : ""}</button>${rarity}</div>`;
}

function overlayPropSliderHtml(log, drop, opt) {
  const lo = Math.round(Number(opt?.lo));
  const hi = Math.round(Number(opt?.hi));
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi < lo) return "";
  const clamped = Math.min(hi, Math.max(lo, Math.round(Number(opt.value))));
  const pct = hi > lo ? (((clamped - lo) / (hi - lo)) * 100).toFixed(2) : "0";
  return `<div class="price-overlay-rune price-overlay-charms"><span>${esc(opt.label)}</span><div class="price-overlay-span"><span>${lo}</span><div class="price-overlay-span-bar"><input type="range" min="${lo}" max="${hi}" step="1" value="${clamped}" style="--fill:${pct}" data-span-rid="${esc(opt.rid)}" data-pick-drop="${esc(drop.id)}" data-pick-log="${esc(log.id)}" /></div><span>${hi}</span></div><em>${clamped}</em></div>`;
}

function overlayPropSlidersHtml(log, drop, rows) {
  const out = [];
  for (const row of rows) {
    if (!row.slider?.on) continue;
    out.push(overlayPropSliderHtml(log, drop, { rid: row.id, label: row.label, lo: row.slider.lo, hi: row.slider.hi, value: row.slider.min }));
  }
  return out.join("");
}

function sanitizeOverlayMinInput(el) {
  if (!el) return;
  if (el.dataset.liveDefault != null) el.dataset.liveDefault = "0";
  const raw = String(el.value || "");
  let next = raw;
  if (el.dataset.spanDec) {
    next = raw.replace(/[^\d.]/g, "");
    const i = next.indexOf(".");
    if (i >= 0) next = next.slice(0, i + 1) + next.slice(i + 1).replace(/\./g, "");
  } else {
    next = raw.replace(/\D/g, "");
  }
  if (el.dataset.spanRid === "total-resistance" && raw.trimStart().startsWith("-")) next = "-" + next;
  if (next !== raw) el.value = next;
  if (el.dataset.spanRid === "runes" || el.dataset.spanRid === "links") paintSocketPreview(el);
}

function paintSocketPreview(input) {
  const column = input.closest(".price-overlay-sockets-column") || input.closest(".is-sockets");
  const preview = column?.querySelector(".price-overlay-socket-preview");
  if (!preview) return;
  if (preview.classList.contains("is-board")) {
    const socketInput = column.querySelector('[data-span-rid="runes"]');
    const linkInput = column.querySelector('[data-span-rid="links"]');
    const socketText = (socketInput || input).value.trim();
    const linkText = linkInput ? linkInput.value.trim() : "";
    const socketN = socketText === "" ? 0 : Math.max(0, Math.min(6, Math.round(Number(socketText) || 0)));
    const linkN = linkText === "" ? 0 : Math.max(0, Math.min(6, Math.round(Number(linkText) || 0)));
    const count = socketN || linkN;
    let links = socketN ? Math.min(count, linkN) : linkN;
    if (socketN && linkInput && linkN > socketN) {
      links = socketN;
      linkInput.value = String(links);
    }
    preview.hidden = count <= 0;
    const used = SOCKET_PATH.slice(0, count);
    const shiftC = used.length ? Math.min(...used.map((slot) => slot.c)) : 0;
    const shiftR = used.length ? Math.min(...used.map((slot) => slot.r)) : 0;
    const cols = used.length ? Math.max(...used.map((slot) => slot.c)) - shiftC + 1 : 2;
    const rows = used.length ? Math.max(...used.map((slot) => slot.r)) - shiftR + 1 : 1;
    preview.style.setProperty("--cols", String(cols));
    preview.style.setProperty("--rows", String(rows));
    preview.querySelectorAll(".price-overlay-socket").forEach((el) => {
      const i = Number(el.dataset.i);
      el.hidden = i >= count;
      el.classList.toggle("is-lit", i < links);
      const slot = SOCKET_PATH[i];
      if (slot) {
        el.style.setProperty("--c", String(slot.c - shiftC));
        el.style.setProperty("--r", String(slot.r - shiftR));
      }
    });
    preview.querySelectorAll(".socket-link[data-link]").forEach((el) => {
      const step = Number(String(el.dataset.link).split("-")[0]);
      const edge = SOCKET_EDGES[step];
      el.classList.toggle("is-off", !socketEdgeOn(step, count, links));
      if (edge) {
        el.style.setProperty("--c", String(edge.c - shiftC));
        el.style.setProperty("--r", String(edge.r - shiftR));
      }
    });
    const none = preview.querySelector(".price-overlay-no-sockets");
    if (none) none.hidden = count > 0;
    preview.setAttribute("aria-label", linkInput ? `${count} sockets, ${links} linked` : `${count} sockets`);
    return;
  }
  const sockets = [...preview.querySelectorAll(".price-overlay-socket")];
  const count = Math.max(0, Math.min(sockets.length, Math.round(Number(input.value) || 0)));
  sockets.forEach((socket, i) => { socket.hidden = i >= count; });
  const none = preview.querySelector(".price-overlay-no-sockets");
  if (none) none.hidden = count > 0;
  preview.hidden = count <= 0;
  preview.setAttribute("aria-label", `${count} sockets`);
}

function overlayMinFilterHtml(log, drop, row, compact = false) {
  const q = row.qInput;
  if (!q) return "";
  const mark = `data-pick-drop="${esc(drop.id)}" data-pick-log="${esc(log.id)}"`;
  const rid = q.rid || row.pick;
  const minus = q.steps ? `<button type="button" class="price-overlay-q-step" data-q-step="-1" data-span-rid="${esc(rid)}" ${mark} aria-label="Decrease">−</button>` : "";
  const plus = q.steps ? `<button type="button" class="price-overlay-q-step" data-q-step="1" data-span-rid="${esc(rid)}" ${mark} aria-label="Increase">+</button>` : "";
  const label = row.label;
  return `<div class="price-overlay-prop price-overlay-prop-num${compact ? " is-meta" : ""}${row.pick === "quality" ? " is-quality" : ""}${row.pick === "ilvl" ? " is-ilvl" : ""}${row.on ? " is-on" : ""}"><button type="button" class="price-overlay-q-toggle" data-pick-search="${esc(row.pick)}" data-current="${row.on ? "true" : "false"}" ${mark}><i class="price-overlay-dps-box" aria-hidden="true"></i><span>${esc(label)}</span>${compact ? "" : `<b>${esc(row.shown)}</b>`}</button><span class="price-overlay-q-edit">${minus}<input type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" spellcheck="false" class="price-overlay-q-input" min="${q.lo}" max="${q.hi}" value="${q.value}" data-span-rid="${esc(rid)}" ${mark} />${plus}</span></div>`;
}

function overlayPropsHtml(log, drop) {
  const rows = dropPropRows(drop);
  const quality = rows.find((row) => row.qInput && row.pick === "quality");
  const ilvl = rows.find((row) => row.qInput && row.pick === "ilvl");
  const rest = rows.filter((row) => row !== quality && row !== ilvl);
  const weaponOrder = ["item.crit", "item.aps", "item.physical_dps", "item.elemental_dps", "item.total_dps"];
  const weaponRank = (row) => row.dpsType ? 3 : weaponOrder.indexOf(row.id);
  rest.sort((a, b) => weaponRank(a) - weaponRank(b));
  const compactWeapon = tradeCategory(drop.className).startsWith("weapon.") && rest.some((row) => weaponRank(row) >= 0);
  const rune = overlayRuneHtml(log, drop);
  const links = overlayLinksHtml(log, drop);
  const metaBits = [
    ilvl ? overlayMinFilterHtml(log, drop, ilvl, true) : "",
    quality ? overlayMinFilterHtml(log, drop, quality, true) : "",
  ].filter(Boolean);
  const meta = metaBits.length ? `<div class="price-overlay-meta">${metaBits.join("")}</div>` : "";
  const props = rest.length ? `<div class="price-overlay-props">${rest
    .map((row) => {
      const mark = `data-pick-drop="${esc(drop.id)}" data-pick-log="${esc(log.id)}"`;
      if (row.qInput) return overlayMinFilterHtml(log, drop, row);
      const live =
        row.dpsType
          ? ` data-live-typed-dps="${esc(row.dpsType)}"`
          : row.id === "item.physical_dps"
            ? " data-live-pdps"
            : row.id === "item.elemental_dps"
              ? " data-live-edps"
              : row.id === "item.total_dps"
                ? " data-live-dps"
                : "";
      if (row.numInput) {
        const n = row.numInput;
        const on = row.on ? " is-on" : "";
        const tags = (row.dpsTags || [])
          .map((tag) => `<button type="button" class="price-overlay-dps-tag is-${esc(tag)}${tag === row.dpsType ? " is-on" : ""}" data-pick-dps-type="${esc(tag)}" ${mark}>${esc(dpsTypeLabel(tag))}</button>`)
          .join("");
        const decimal = isDecimalPropId(row.id);
        const dec = decimal ? ` data-span-dec="1" step="0.01"` : "";
        const typed = decimal ? Number(n.value).toFixed(2) : n.value;
        const automatic = !Number.isFinite(Number(drop.wantProps?.[row.id]));
        const unit = row.kind === "crit" || row.kind === "block" ? '<span class="price-overlay-prop-unit">%</span>' : "";
        const compactClass = compactWeapon ? row.id === "item.crit" ? " is-weapon-crit" : row.id === "item.aps" ? " is-weapon-aps" : "" : "";
        return `<div class="price-overlay-prop price-overlay-prop-num is-inline-value${on}${compactClass}"><button type="button" class="price-overlay-q-toggle" data-pick-prop="${esc(row.id)}" data-current="${row.on ? "true" : "false"}" ${mark}><i class="price-overlay-dps-box" aria-hidden="true"></i><span>${esc(row.label)}:</span></button><span class="price-overlay-q-edit"><input type="text" inputmode="${decimal ? "decimal" : "numeric"}" pattern="${decimal ? "[0-9.]*" : "[0-9]*"}" autocomplete="off" spellcheck="false" class="price-overlay-q-input" min="${n.lo}" max="${n.hi}" value="${typed}" data-span-rid="${esc(row.id)}"${dec}${live} data-live-default="${automatic ? "1" : "0"}" ${mark} aria-label="${esc(row.label)} minimum" />${unit}</span>${row.q20 ? `<em class="price-overlay-q20">${esc(row.q20Label || "Q 20%")}</em>` : ""}</div>${tags ? `<div class="price-overlay-dps-tags">${tags}</div>` : ""}`;
      }
      const shown = `<span>${esc(row.label)}</span><b${live}>${esc(row.shown)}</b>`;
      if (row.pick) return `<button type="button" class="price-overlay-prop${row.on ? " is-on" : ""}" data-pick-search="${esc(row.pick)}" ${mark}>${shown}</button>`;
      if (!row.id) return `<div class="price-overlay-prop is-static">${shown}</div>`;
      const on = drop.pickProps?.[row.id] ? " is-on" : "";
      const defence = ["item.armour", "item.evasion_rating", "item.energy_shield"].includes(row.id) ? " is-defence" : "";
      return `<button type="button" class="price-overlay-prop${defence}${on}" data-pick-prop="${esc(row.id)}" data-current="${on ? "true" : "false"}" ${mark}>${shown}</button>`;
    })
    .join("")}</div>` : "";
  if (!meta && !props && !rune && !links) return "";
  return `<div class="price-overlay-properties${compactWeapon ? " is-weapon-layout" : ""}"><div class="price-overlay-property-column">${meta}${props}</div>${rune || links ? `<div class="price-overlay-sockets-column">${rune}${links}</div>` : ""}</div>`;
}

function poe1GeneralPriceItem(drop) {
  if (activeGame() !== "poe1" || drop?.viscera || poe1VisceraItem(drop)) return false;
  if (drop?.beast) return !!poe1BeastPriceName(drop);
  if (isClipboardCurrency(drop)) return true;
  if (poe1BeastPriceName(drop)) return true;
  if (/invitations?$/i.test(drop?.className || "") || /invitation$/i.test(drop?.name || "")) return true;
  return /^(?:wombgifts?|corpses?|incubators?|runegrafts?|allflame embers?|tattoos?|omens?|djinn coins?|ducats?|enshrouding crystals?|artifacts?|oils?|fossils?|resonators?|essences?|delirium orbs?|astrolabes?)$/i.test(drop?.className || "");
}

function overlayUsesExchange(drop) {
  if (activeGame() === "poe1") return false;
  const rarity = String(drop?.rarity || "");
  const cls = String(drop?.className || "");
  if (/gem/i.test(rarity) || /gem/i.test(cls)) return false;
  return /currency|omen/i.test(rarity) || /currency|stackable currency|^omen$/i.test(cls);
}

function exchangeWantTag(drop) {
  if (drop?.quote?.tag) return String(drop.quote.tag);
  const folded = String(drop?.name || drop?.baseType || "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const aliases = {
    "scroll of wisdom": "wisdom",
    "orb of transmutation": "transmute",
    "orb of augmentation": "aug",
    "orb of chance": "chance",
    "orb of alchemy": "alch",
    "chaos orb": "chaos",
    "vaal orb": "vaal",
    "regal orb": "regal",
    "exalted orb": "exalted",
    "divine orb": "divine",
    "orb of annulment": "annul",
    "artificers orb": "artificers",
    "mirror of kalandra": "mirror",
    "armourers scrap": "scrap",
    "blacksmiths whetstone": "whetstone",
    "arcanists etcher": "etcher",
    "glassblowers bauble": "bauble",
    "gemcutters prism": "gcp",
  };
  if (aliases[folded]) return aliases[folded];
  return folded.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function exchangeHaveOptions(drop) {
  const want = exchangeWantTag(drop);
  return ["exalted", "chaos", "divine"].filter((tag) => tag !== want);
}

function exchangeHavePick(drop) {
  const options = exchangeHaveOptions(drop);
  if (!options.length) return convertMain() || "exalted";
  const picked = String(drop?.exchangeHave || "").toLowerCase();
  if (options.includes(picked)) return picked;
  const main = convertMain();
  if (options.includes(main)) return main;
  return options[0];
}

function exchangeHaveCurrencies(drop) {
  return [exchangeHavePick(drop)];
}

function setExchangeHave(log, drop, tag) {
  if (!drop) return;
  const next = String(tag || "").toLowerCase();
  if (!exchangeHaveOptions(drop).includes(next)) return;
  drop.exchangeHave = next;
  drop.quoteTried = false;
  delete drop.quote;
  delete drop.quoting;
  if (log?.id) save();
  paintPriceOverlay();
}

function overlayExchangeHaveHtml(log, drop) {
  if (!overlayUsesExchange(drop)) return "";
  const picked = exchangeHavePick(drop);
  const chips = exchangeHaveOptions(drop)
    .map((tag) => {
      const label = tag === "exalted" ? "Exalt" : tag === "divine" ? "Divine" : "Chaos";
      return `<button type="button" class="price-overlay-prop${picked === tag ? " is-on" : ""}" data-pick-have="${esc(tag)}" data-pick-drop="${esc(drop.id)}" data-pick-log="${esc(log.id)}">${esc(label)}</button>`;
    })
    .join("");
  if (!chips) return "";
  return `<div class="price-overlay-flags"><span class="price-overlay-sec-label">Pay with</span>${chips}</div>`;
}

function tradeSiteQuery(drop, filters) {
  const rarity = String(drop?.rarity || "");
  const unique = /^unique$/i.test(rarity);
  const typeLine = tradeBaseType(drop);
  const category = tradeCategory(drop.className);
  const statsRows = (filters || [])
    .filter((row) => !equipTradeKey(row.id))
    .map((row) => {
      const next = { id: row.id, disabled: false };
      if (Number.isFinite(row.min) || Number.isFinite(row.max)) {
        next.value = {};
        if (Number.isFinite(row.min)) next.value.min = row.min;
        if (Number.isFinite(row.max)) next.value.max = row.max;
      }
      return next;
    });
  const stats = [{ type: "and", filters: statsRows }];
  // The same wording can have two IDs. Accept a listing with either.
  for (const row of filters || []) {
    const at = row.also?.length ? statsRows.findIndex((next) => next.id === row.id) : -1;
    if (at < 0) continue;
    const [first] = statsRows.splice(at, 1);
    stats.push({ type: "count", value: { min: 1 }, filters: [row.id, ...row.also].map((id) => ({ ...first, id })) });
  }
  if (wantsRavenTouched(drop)) {
    stats.push({
      type: "count",
      value: { min: 1 },
      filters: [
        { id: "explicit.stat_3198163869", disabled: false },
        { id: "rune.stat_3198163869", disabled: false },
      ],
    });
  }
  const query = {
    status: { option: "securable" },
    stats,
    filters: {},
  };
  if (unique && drop?.name && !isUnidentifiedLine(drop.name) && !(searchUnidentified(drop) && namesMatch(drop.name, typeLine))) query.name = drop.name;
  if (typeLine && searchExactBase(drop)) query.type = typeLine;
  const typeBag = {};
  if (category) typeBag.category = { option: category };
  if (unique) typeBag.rarity = { option: "unique" };
  else if (canPickRarity(drop)) typeBag.rarity = { option: searchRarityFilter(drop) };
  const ilvl = ilvlFilterState(drop);
  if (ilvl?.on) typeBag.ilvl = { min: ilvl.min };
  const quality = qualityFilterState(drop);
  if (quality?.on) typeBag.quality = { min: quality.min };
  if (Object.keys(typeBag).length) query.filters.type_filters = { filters: typeBag };
  const misc = {};
  if (typeof searchCorrupted(drop) === "boolean") misc.corrupted = { option: searchCorrupted(drop) ? "true" : "false" };
  if (searchUnidentified(drop)) {
    misc.identified = { option: "false" };
    if (Number(drop.unidentifiedTier) > 0) misc.unidentified_tier = { min: Number(drop.unidentifiedTier) };
  }
  if (Object.keys(misc).length) query.filters.misc_filters = { filters: misc };
  const equip = {};
  const sockets = socketSearchCount(drop);
  if (sockets !== null) {
    equip.rune_sockets = { min: sockets, max: sockets };
  }
  for (const row of filters || []) {
    const key = equipTradeKey(row.id);
    if (!key) continue;
    const range = {};
    if (Number.isFinite(row.min)) range.min = row.min;
    if (Number.isFinite(row.max)) range.max = row.max;
    if (Object.keys(range).length) equip[key] = range;
  }
  if (Object.keys(equip).length) query.filters.equipment_filters = { filters: equip };
  return { query, sort: { price: "asc" } };
}

async function poe1SelectedStatFilters(drop, rolls = pickedRolls(drop)) {
  const picked = rolls.filter(roll => !isTabletUsesRoll(roll.text));
  if (!picked.length) return [];
  const gem = poe1Gem(drop);
  const needsCatalog = picked.some(roll => !roll.totalResistance && !isOriginatorMemoryLine(roll.text) &&
    !(gem && knownPoe1ImbuedSupportId(roll.text)));
  const index = needsCatalog ? await ensureTradeStats() : null;
  if (needsCatalog && !index?.size) throw new Error("Trade filters could not load. Try Check trade again.");
  const matched = new Set();
  const filters = mapRollsToTradeFilters(picked, index, true, {
    props: drop.props, className: drop.className, baseType: drop.baseType, rarity: drop.rarity,
    visceraSlot: drop.visceraSlot, fractured: searchFractured(drop), matched,
  }).filter(row => row.id && !String(row.id).startsWith("item."));
  const missing = picked.filter(roll => !matched.has(roll));
  if (missing.length) {
    const text = missing[0].text;
    const label = text.length > 55 ? text.slice(0, 54) + "…" : text;
    throw new Error("Trade filter unavailable for " + label + (missing.length > 1 ? " and " + (missing.length - 1) + " more" : ""));
  }
  if (filters.length > 12) throw new Error("Trade filters are limited to 12 selected stats. Untick some modifiers.");
  return filters;
}

// Check trade and Trade ↗ must describe the same selection. A failed
// catalogue lookup should never silently widen a search to an entire base.
function poe2SelectedStatFilters(drop, index, rolls) {
  const picked = rolls.filter(roll => !isTabletUsesRoll(roll.text));
  if (!index?.size && (drop.pickUses || picked.some(roll => !roll.totalResistance && !isOriginatorMemoryLine(roll.text)))) {
    throw new Error("Trade filters could not load. Try Check trade again.");
  }
  const matched = new Set();
  const mapped = mapRollsToTradeFilters(picked, index, true, {
    props: drop.props, className: drop.className, fractured: searchFractured(drop), matched,
  });
  const missing = picked.find(roll => !matched.has(roll));
  const stats = mergeTabletUseFilter(drop, index, mapped);
  if (stats.length > 12 || (missing && mapped.length === 12)) {
    throw new Error("Trade filters are limited to 12 selected stats. Untick some modifiers.");
  }
  if (missing) {
    const label = missing.text.length > 55 ? missing.text.slice(0,54) + "…" : missing.text;
    throw new Error("Trade filter unavailable for " + label + ". Untick it to search the rest.");
  }
  return stats.concat(pickedPropFilters(drop));
}

async function tradeSiteUrl(drop) {
  const poe1 = activeGame() === "poe1";
  const league = poe1 ? econLeagueName() : leagueId();
  if (!league) return "";
  // Always build from current toggles — never reuse a stale quote.url.
  if (poe1 && overlayUsesExchange(drop)) {
    const want = exchangeWantTag(drop);
    if (!want) return "";
    const q = JSON.stringify({
      exchange: {
        status: { option: "online" },
        have: exchangeHaveCurrencies(drop),
        want: [want],
      },
    });
    return "https://www.pathofexile.com/trade/exchange/" + encodeURIComponent(league) + "?q=" + encodeURIComponent(q);
  }
  if (poe1) {
    const query = {
      status: { option: "securable" },
      stats: [{ type: "and", filters: [] }],
      filters: {},
    };
    const identity = await poe1TradeIdentity(drop);
    const beast = drop?.beast ? (poe1BeastPriceName(drop) || drop.baseType || drop.name) : "";
    const typeLine = beast || identity?.type || tradeBaseType(drop);
    const unique = /^unique$/i.test(drop?.rarity || "");
    const tradeName = identity?.name || poe1TradeName(drop);
    if (unique && tradeName && tradeName !== typeLine && !isUnidentifiedLine(tradeName)) {
      query.name = identity?.name ? { option: tradeName, discriminator: identity.discriminator } : tradeName;
    }
    if (typeLine && (beast || identity || drop.props?.ultimatum || searchExactBase(drop))) {
      query.type = identity ? { option: typeLine, discriminator: identity.discriminator } : typeLine;
    }
    const statFilters = beast ? [] : await poe1SelectedStatFilters(drop);
    query.stats = [{
      type: "and",
      filters: statFilters.map((row) => {
        const next = { id: row.id, disabled: false };
        if (Number.isFinite(row.min) || Number.isFinite(row.max)) {
          next.value = {};
          if (Number.isFinite(row.min)) next.value.min = row.min;
          if (Number.isFinite(row.max)) next.value.max = row.max;
        }
        return next;
      }),
    }];
    const typeBag = {};
    const category = poe1SearchCategory(drop) || (poe1TalismanBase(typeLine) ? "accessory.amulet" : "");
    if (category) typeBag.category = { option: category };
    if (/unique/i.test(drop?.rarity || "")) typeBag.rarity = { option: "unique" };
    else if (canPickRarity(drop)) {
      const picked = searchRarityFilter(drop);
      typeBag.rarity = { option: ["normal", "magic", "rare"].includes(picked) ? picked : "nonunique" };
    }
    if (Object.keys(typeBag).length) query.filters.type_filters = { filters: typeBag };
    const misc = {};
    const mapBag = {};
    const ilvl = ilvlFilterState(drop);
    if (ilvl?.on) misc[poe1Gem(drop) ? "gem_level" : "ilvl"] = { min: ilvl.min };
    const quality = qualityFilterState(drop);
    if (quality?.on) misc.quality = { min: quality.min };
    if (typeof searchCorrupted(drop) === "boolean") misc.corrupted = { option: searchCorrupted(drop) ? "true" : "false" };
    if (drop?.unidentified) misc.identified = { option: searchUnidentified(drop) === false ? "true" : "false" };
    for (const row of poe1MarkFilters(drop)) {
      const id = String(row.id || "");
      if (id.startsWith("ultimatum.")) {
        if (!row.option) continue;
        query.filters.ultimatum_filters ??= { filters: {}, disabled: false };
        query.filters.ultimatum_filters.filters[id.slice("ultimatum.".length)] = { option: row.option };
        continue;
      }
      if (id.startsWith("heist.")) {
        query.filters.heist_filters ??= { filters: {} };
        query.filters.heist_filters.filters[id.slice(6)] = { min: row.min };
        continue;
      }
      if (id.startsWith("pseudo.")) {
        const value = row.option != null ? { option: Number(row.option) } : row.min == null ? null : { min: row.min };
        query.stats[0].filters.push({ id, ...(value ? { value } : {}), disabled: false });
        continue;
      }
      if (id.startsWith("map.")) {
        const key = id.slice(4);
        if (key && Number.isFinite(row.min)) mapBag[key] = { min: row.min };
        continue;
      }
      const mark = id.slice(5).split(":");
      if (mark[0] && mark[1]) misc[mark[0]] = { option: mark[1] };
    }
    if (Object.keys(misc).length) query.filters.misc_filters = { filters: misc };
    if (Object.keys(mapBag).length) query.filters.map_filters = { filters: mapBag };
    const socketBag = {};
    const sockets = socketSearchCount(drop);
    if (sockets !== null) socketBag.sockets = { min: sockets, max: sockets };
    const links = linkSearchCount(drop);
    if (links !== null && links >= 2) socketBag.links = { min: links };
    if (Object.keys(socketBag).length) query.filters.socket_filters = { filters: socketBag };
    const equip = poe1EquipFilterGroups(drop);
    if (Object.keys(equip.weapon).length) query.filters.weapon_filters = { filters: equip.weapon };
    if (Object.keys(equip.armour).length) query.filters.armour_filters = { filters: equip.armour };
    return "https://www.pathofexile.com/trade/search/" + encodeURIComponent(league) + "?q=" + encodeURIComponent(JSON.stringify({ query, sort: { price: "asc" } }));
  }
  if (overlayUsesExchange(drop)) {
    const want = exchangeWantTag(drop);
    if (!want) return "";
    const q = JSON.stringify({
      exchange: {
        status: { option: "online" },
        have: exchangeHaveCurrencies(drop),
        want: [want],
      },
    });
    return "https://www.pathofexile.com/trade2/exchange/poe2/" + encodeURIComponent(league) + "?q=" + encodeURIComponent(q);
  }
  const picked = pickedRolls(drop);
  const index = picked.length || drop.pickUses ? await ensureTradeStats() : null;
  if (activeGame() !== "poe2" || leagueId() !== league) return "";
  const filters = poe2SelectedStatFilters(drop, index, picked);
  const q = JSON.stringify(tradeSiteQuery(drop, filters));
  return "https://www.pathofexile.com/trade2/search/poe2/" + encodeURIComponent(league) + "?q=" + encodeURIComponent(q);
}

function openTradeWebsite(drop) {
  if (!drop) return;
  tradeSiteUrl(drop).then((url) => {
    if (!url) return;
    if (window.chrome?.webview) chrome.webview.postMessage({ type: "open-url", url });
    else window.open(url, "_blank", "noopener");
  }).catch(error => {
    const message = error?.message || "Could not build the trade search.";
    drop.quote = { error: message };
    drop.quoteTried = false;
    paintPriceOverlay();
  });
}

function overlayTradeSiteHtml(log, drop) {
  return `<button type="button" class="btn ghost price-overlay-web" data-open-trade-site="${esc(drop.id || "")}" data-open-trade-log="${esc(log.id || "")}" title="Open on pathofexile.com">Trade ↗</button>`;
}

// Transient overlay timings only. Never write them into a saved drop or log.
const listingProgress = new WeakMap();
function overlayQuoteHtml(drop, logId) {
  const quote = drop?.quote;
  const timing = activeGame() === "poe2" ? listingProgress.get(drop) : null;
  if (drop?.quoting)
    return `<span class="price-overlay-status">${esc(timing?.label || "Checking trade…")}</span>`;
  if (quote && !quote.error) {
    const listed = quote.listings ? quote.listings.toLocaleString() + " listings" : "trade";
    if (pricedHit(quote) && Number(quote.amount) > 0) {
      const label = quote.unit && Number.isFinite(quote.amount) ? formatAmount(quote.amount, quote.unit) : formatDivine(quote.divine);
      const currency = quoteCurrencyName(quote);
      const shown = quote.offers?.length;
      const detail = activeGame() === "poe2" && !quote.bulk && shown && shown < quote.listings
        ? shown + " shown of " + listed + ". Open Trade for all results." : listed;
      const count = activeGame() === "poe2" && !quote.bulk && shown && shown < quote.listings ? shown + " of " + listed : listed;
      const cached = activeGame() === "poe2" && Number.isFinite(quote.cachedAt);
      const age = cached ? Math.max(0, Math.floor((Date.now() - quote.cachedAt) / 1000)) : 0;
      const hint = [detail, cached && "Cached price · " + age + "s old when displayed",
        timing?.quote === quote && timing.summary].filter(Boolean).join("\n");
      return `<span class="btn gold" title="${esc(hint)}">${itemIconHtml(currency)}${esc(label)} · ${esc(count)}${cached ? " · Cached" : ""}</span>`;
    }
    return `<span class="price-overlay-status">${pickedRolls(drop).length ? "No listing with these mods" : "No listings"}</span>`;
  }
  const err = quote?.error ? ` · ${quote.error}` : "";
  const label = "Check trade";
  return `<button type="button" class="btn gold" data-quote-drop="${esc(drop.id || "")}" data-quote-log="${esc(logId || "")}">${esc(label)}${esc(err)}</button>`;
}

function overlayOfferAgeHtml(indexed, now) {
  const at = Date.parse(indexed);
  if (!Number.isFinite(at)) return '<span title="Listing time unavailable">—</span>';
  const minutes = Math.max(0, Math.floor((now - at) / 60000));
  const age = minutes < 1 ? "Just now" : minutes < 60 ? `${minutes}m ago` :
    minutes < 1440 ? `${Math.floor(minutes / 60)}h ago` : `${Math.floor(minutes / 1440)}d ago`;
  return `<time datetime="${esc(indexed)}" title="${esc(formatWhen(at))}">${age}</time>`;
}

const poe2ListingUnits = new Map(Object.entries({
  regal: "Reg", alch: "Alch", aug: "Aug", transmute: "Tr", chance: "Ch",
  vaal: "Vaal", annul: "Ann", mirror: "Mir", blessed: "Bl", jeweller: "Jew",
  gcp: "GCP", bauble: "Bau", artificer: "Art", whetstone: "Whet",
  scrap: "Scr", etcher: "Etch", wisdom: "Wis", ex: "Ex", d: "Div", c: "C"
}));

function overlayOffersHtml(drop) {
  if (drop?.quoting && activeGame() === "poe2") return "";
  const offers = drop?.quote?.offers;
  if (!Array.isArray(offers) || !offers.length) return "";
  const now = Date.now();
  const compact = activeGame() === "poe2";
  const rows = offers
    .map((offer) => {
      const amount = Number(offer?.amount);
      if (!Number.isFinite(amount) || amount <= 0) return "";
      const unit = tradeUnit(offer.currency);
      const { name: currency, short } = tradeCurrency(unit);
      const label = compact ? `${amount} ${poe2ListingUnits.get(short) || short}` : formatAmount(amount, unit);
      const title = compact ? `${amount} ${currency}` : label;
      return `<tr><td><span class="price-overlay-offer-price" title="${esc(title)}">${itemIconHtml(currency)}<span>${esc(label)}</span></span></td>
        <td class="price-overlay-offer-age">${overlayOfferAgeHtml(offer.indexed, now)}</td></tr>`;
    })
    .filter(Boolean)
    .join("");
  if (!rows) return "";
  return `<aside class="price-overlay-side" aria-label="Trade listings">
    <div class="price-overlay-offers"><table class="price-overlay-offer-table${compact ? " poe2-listings" : ""}">
      <thead><tr><th scope="col">Price</th><th scope="col">Listed</th></tr></thead><tbody>${rows}</tbody>
    </table></div>
  </aside>`;
}

function overlayAffixDisplayOrder(groups) {
  const isExplicit = (group) => group.rolls.every((roll) => canonicalRollKind(roll.kind) === "explicit");
  const isDesecrated = (group) => isExplicit(group) && group.rolls.some((roll) => roll.desecrated);
  // Advanced clipboard order differs from the tooltip: Desecrated affixes are last.
  const regular = groups.filter((group) => !isDesecrated(group));
  const desecrated = groups.filter(isDesecrated);
  function orderResistances(list) {
    const slots = [];
    const resistances = [];
    const ranks = { fire: 0, cold: 1, lightning: 2, chaos: 3 };
    list.forEach((group, index) => {
      if (!isExplicit(group) || group.rolls.length !== 1) return;
      const match = String(group.rolls[0].text || "").match(/^[+]?\d+(?:\.\d+)?%\s+to\s+(Fire|Cold|Lightning|Chaos) Resistance$/i);
      if (!match) return;
      slots.push(index);
      resistances.push({ group, rank: ranks[match[1].toLowerCase()] });
    });
    resistances.sort((a, b) => a.rank - b.rank);
    const ordered = list.slice();
    slots.forEach((index, i) => { ordered[index] = resistances[i].group; });
    return ordered;
  }
  return orderResistances(regular).concat(orderResistances(desecrated));
}

function overlayHeaderClasses(drop) {
  if (activeGame() === "poe1") return drop?.foil ? "poe1-item-header poe1-foil" : "poe1-item-header";
  const classes = [];
  if (drop?.runeforged === true || isRuneforgedBaseType(drop?.baseType)) classes.push("has-runic-header");
  if (drop?.desecrated === true || (drop?.rolls || []).some((roll) => roll.desecrated)) classes.push("has-desecrated-header");
  if (/^unique$/i.test(drop?.rarity || "")) {
    if (drop.foil === true || drop.isFoil === true) classes.push("has-foil-header");
    const vaalProperty = (lookupLore(drop.name)?.properties || []).some((line) => /^Vaal\s/i.test(line));
    if (drop.vaalUnique === true || vaalProperty || VAAL_HEADER_UNIQUES.has(String(drop.name || "").trim().toLowerCase())) classes.push("has-vaal-header");
  }
  return classes.join(" ");
}

function priceOverlayHtml(log, drop) {
  if (activeGame() === "poe1" ? poe1GeneralPriceItem(drop) : isClipboardCurrency(drop)) return currencyOverlayHtml(drop);
  const fracturedSearchOn = searchFractured(drop) !== false;
  const rolls = inspectRolls(drop).filter((roll) => (!drop.collapseRes || resistanceValue(roll) == null) &&
    !weaponEleFlatOnlyForDps(roll, drop)).map((roll) =>
    roll?.fractured && !fracturedSearchOn ? { ...roll, fractured: false } : roll
  );
  const order = ["enchant", "corrupt", "rune", "skill", "implicit", "explicit"];
  function affixGroups(list) {
    const out = [];
    for (const roll of list) {
      const key = Number.isInteger(roll.affix) && roll.affix > 0 ? "a" + roll.affix : "n" + out.length;
      let g = Number.isInteger(roll.affix) && roll.affix > 0 ? out.find((row) => row.key === key) : null;
      if (!g) {
        g = { key, rolls: [] };
        out.push(g);
      }
      g.rolls.push(roll);
    }
    return overlayAffixDisplayOrder(out);
  }
  function pickAttrs(roll) {
    const affix = Number.isInteger(roll.affix) && roll.affix > 0 ? ` data-pick-affix="${roll.affix}"` : "";
    const rid = Number.isInteger(roll.rid) && roll.rid > 0 ? ` data-pick-rid="${roll.rid}"` : "";
    return `data-pick-text="${esc(roll.text)}" data-pick-kind="${esc(canonicalRollKind(roll.kind))}" data-current="${roll.pick ? "true" : "false"}" data-pick-drop="${esc(drop.id)}" data-pick-log="${esc(log.id)}"${affix}${rid}`;
  }
  function pillHtml(tag, kind, roll) {
    if (!tag) return "";
    const rollKind = canonicalRollKind(roll?.kind);
    const eldritchImplicit = activeGame() === "poe1" && rollKind === "implicit" && !!roll?.eldritch;
    const categoryInHeading = ["enchant", "corrupt", "rune", "skill", "implicit"].includes(rollKind) && !roll?.fractured && !roll?.ghost && !eldritchImplicit;
    let pillBase = String(tag || "").replace(/\s*·\s*hyb/i, "").replace(/\s+T\d+\s*$/i, "").trim();
    if (categoryInHeading) {
      const tier = String(tag).match(/\bT\d+\b/i)?.[0] || "";
      const hybrid = /\bhyb\b/i.test(tag) ? "· hyb" : "";
      if (!tier && !hybrid) return "";
      tag = [tier, hybrid].filter(Boolean).join(" ");
      pillBase = "";
    }
    const live = rollHasAffixTiers(roll) && Number(roll?.tier) > 0
      ? ` data-roll-tier data-pill-base="${esc(pillBase)}"`
      : "";
    return `<span class="price-overlay-pill${kind}"${live}>${esc(tag)}</span>`;
  }
  function rollFlatAvgInputHtml(roll) {
    if (!roll?.flatAvg) return "";
    // Socketed runes / augments are fixed — never a right-hand want box (weapon or armour).
    if (rollIsRuneMod(roll)) return "";
    // Static equal pair (non-rune) — no want box.
    if (rollFlatPairIsStatic(roll)) return "";
    const avg = Number.isFinite(Number(roll.value)) ? Number(roll.value) : flatDamageAvg(roll);
    const want = Number.isFinite(Number(roll.wantMin)) ? Number(roll.wantMin) : avg;
    if (!Number.isFinite(want)) return "";
    const mark = `data-pick-drop="${esc(drop.id)}" data-pick-log="${esc(log.id)}"`;
    const shown = formatRollNum(want, rollUsesDecimals(roll) ? "0.1" : "1");
    return `<span class="price-overlay-q-edit"><input type="text" inputmode="decimal" pattern="[0-9.]*" autocomplete="off" spellcheck="false" class="price-overlay-q-input" min="0" max="99999" value="${esc(shown)}" data-span-rid="${roll.rid}" data-span-dec="${rollUsesDecimals(roll) ? "1" : "0"}" ${mark} /></span>`;
  }
  function rollSpanHtml(roll) {
    if (isPoe2SeedRoll(roll)) return "";
    if (rollIsRuneMod(roll) || (activeGame() === "poe1" && isClusterGrantEnchant(roll))) return "";
    if (roll?.flatAvg) return "";
    const d = sliderDriver(roll);
    const lo = d.lo;
    const hi = d.hi;
    if (!(Number(hi) > Number(lo))) return "";
    const tiers = d.tiers;
    const n = tiers.length;
    const divs = n > 1;
    const flat = divs && tiersAreFlat(tiers);
    const clamped = overlaySliderValue(roll);
    const inMin = divs ? 0 : lo;
    const inMax = divs ? (flat ? n - 1 : n) : hi;
    const inVal = Number.isFinite(clamped) ? clamped : divs ? 0 : lo;
    const step = flat ? "1" : divs ? "0.01" : activeGame() === "poe2" ? rollStep(roll) : String(lo).includes(".") || String(hi).includes(".") || String(inVal).includes(".") ? "0.1" : "1";
    const w = Number(hi) - Number(lo) > 0 ? Number(hi) - Number(lo) : 1;
    const t0 = rollHasAffixTiers(roll) && Number(roll.tier) > 0 ? Number(roll.tier) : "";
    const v0 = Number.isFinite(inVal) ? inVal : Number.isFinite(roll.value) ? Number(roll.value) : lo;
    const pct = inMax > inMin ? (((inVal - inMin) / (inMax - inMin)) * 100).toFixed(2) : "0";
    const tierAttr = tiers.length ? ` data-span-tiers="${esc(encodeSpanTiers(tiers))}"` : "";
    const divAttr = divs ? ` data-span-divs="${n}"` : "";
    const flatAttr = flat ? ` data-span-flat="1"` : "";
    const label = clusterPassiveRange(roll, drop) ? ' aria-label="Exact added passive count"' : "";
    return `<div class="price-overlay-span"><span>${esc(String(lo))}</span><div class="price-overlay-span-bar"><input type="range" min="${inMin}" max="${inMax}" step="${step}" value="${inVal}" style="--fill:${pct}" data-span-rid="${roll.rid}" data-pick-drop="${esc(drop.id)}" data-pick-log="${esc(log.id)}" data-tier0="${t0}" data-value0="${v0}" data-tier-w="${w}"${tierAttr}${divAttr}${flatAttr}${label} /></div><span>${esc(String(hi))}</span></div>`;
  }
  function oneModButton(roll, tag) {
    const on = roll.pick ? " is-on" : "";
    const kind = rollKindClass(roll);
    const ghost = roll.ghost ? " is-ghost" : "";
    const hint = roll.ghost
      ? "Typical implicit · F8 this item to capture the real roll · "
      : activeGame() === "poe1" && isClusterGrantEnchant(roll)
        ? "Select this enchantment · "
        : "Select this mod to set its minimum · " + (tag ? tag + " · " : "");
    const live = rollHasAffixTiers(roll) && Number(roll.tier) > 0
      ? rollKindLabel(roll, rollTierAtValue(roll, overlaySliderValue(roll)))
      : tag;
    const dpsAttrs = isWeaponEleFlatRoll(roll, drop) ? "" : weaponDpsLineAttrs(roll);
    return `<div class="price-overlay-mod-wrap${on}${ghost}"><div class="price-overlay-mod-line"><button type="button" class="price-overlay-q-toggle" ${pickAttrs(roll)} title="${esc(hint + roll.text)}"><i class="price-overlay-dps-box" aria-hidden="true"></i></button><div class="price-overlay-mod${kind}"><span class="price-overlay-mod-main"><span class="price-overlay-mod-text" ${pickAttrs(roll)}${dpsAttrs}>${overlayModTextHtml(roll)}</span></span><span class="price-overlay-mod-trail">${rollFlatAvgInputHtml(roll)}${pillHtml(live, kind, roll)}</span></div></div>${rollSpanHtml(roll)}</div>`;
  }
  function modButtons(list) {
    return affixGroups(list)
      .map((group) => {
        const sample = group.rolls[0];
        const together = group.rolls.length > 1 && Number.isInteger(sample.affix) && sample.affix > 0 && group.rolls.some((roll) => roll.text !== sample.text);
        const tag = rollKindLabel({ ...sample, hybrid: !!(together && sample.hybrid) });
        if (!together) return group.rolls.map((roll) => oneModButton(roll, tag)).join("");
        const on = group.rolls.some((roll) => roll.pick) ? " is-on" : "";
        const kind = rollKindClass(sample);
        const hint = (activeGame() === "poe1" && isClusterGrantEnchant(sample)
          ? "Select this enchantment · " : "Select this mod to set its minimums · ") +
          (tag ? tag + " · " : "") + group.rolls.map((roll) => roll.text).join(" / ");
        const liveTag = rollHasAffixTiers(sample) && Number(sample.tier) > 0
          ? rollKindLabel({ ...sample, hybrid: true }, rollTierAtValue(sample, overlaySliderValue(sample)))
          : tag;
        const rows = group.rolls
          .map((roll) => {
            const span = rollSpanHtml(roll);
            return `<div class="price-overlay-hybrid-row" data-hybrid-rid="${esc(String(roll.rid || ""))}"><span class="price-overlay-hybrid-line" ${pickAttrs(roll)}${weaponDpsLineAttrs(roll)}>${overlayModTextHtml(roll)}</span>${span}</div>`;
          })
          .join("");
        return `<div class="price-overlay-mod-wrap${on}"><div class="price-overlay-mod-line"><button type="button" class="price-overlay-q-toggle" ${pickAttrs(sample)} title="${esc(hint)}"><i class="price-overlay-dps-box" aria-hidden="true"></i></button><div class="price-overlay-mod is-hybrid${kind}"><span class="price-overlay-mod-main"><div class="price-overlay-hybrid-rows">${rows}</div></span><span class="price-overlay-mod-trail">${pillHtml(liveTag, kind, sample)}</span></div></div></div>`;
      })
      .join("");
  }
  const charmExtra = overlayCharmHtml(log, drop);
  const kindClass = [
    String(drop.rarity || "unique").toLowerCase().replace(/\s+/g, "-") || "unique",
    isCharmItem(drop) ? "is-charm" : "",
    isBeltItem(drop) ? "is-belt" : "",
  ].filter(Boolean).join(" ");
  const pickHtml = overlayUniquePickHtml(log, drop);
  const listedByKind = order
    .map((kind) => ({
      kind,
      rolls: rolls.filter((roll) => !(activeGame() === "poe1" && drop.props?.factions?.includes(roll.text)) && canonicalRollKind(roll.kind) === kind && !isCharmSlotRoll(roll)),
    }))
    .filter((group) => group.rolls.length || group.kind === "explicit" && (activeGame() !== "poe1" || !drop.unidentified && inspectRolls(drop).some(roll => canonicalRollKind(roll.kind) === "explicit")) && resistanceTotal(drop).count);
  const modGroupLabels = {
    enchant: "Enchantments",
    corrupt: "Corrupted modifiers",
    rune: "Augments",
    skill: "Granted Skills",
    implicit: "Implicit modifiers",
    explicit: "Affixes",
  };
  const factions = overlayLogbookFactionsHtml(log, drop);
  const logbookSections = poe1Logbook(drop)
    ? logbookFactionSections(drop, rolls.filter(roll => canonicalRollKind(roll.kind) === "implicit" || drop.props?.factions?.includes(String(roll.text || "").trim())))
    : [];
  const logbookHtml = logbookSections.some(section => section.name)
    ? logbookSections.map(section => {
        const on = selectedLogbookFactions(drop).includes(section.name);
        const area = section.rolls.length && logbookAreaRoll(section.rolls[0]) ? section.rolls[0] : null;
        const mods = area ? section.rolls.slice(1) : section.rolls;
        const chip = section.name
          ? `<button type="button" class="chip logbook-faction${on ? " is-active" : ""}" data-pick-faction="${esc(section.name)}" data-pick-drop="${esc(drop.id)}" data-pick-log="${esc(log.id)}" aria-pressed="${on}">${esc(section.name)}</button>`
          : `<div class="price-overlay-mod-group-label is-implicit">Implicit modifiers</div>`;
        return `<div class="price-overlay-mod-group is-implicit is-logbook-faction">${chip}${modButtons(mods)}</div>`;
      }).join("")
    : "";
  const ultimatum = activeGame() === "poe1" ? drop.props?.ultimatum : null;
  const ultimatumDetails = ultimatum ? `<div class="price-overlay-mod-group"><div class="price-overlay-mod-group-label">Ultimatum</div>
    ${ultimatum.challenge ? `<div>Challenge · ${esc(ultimatum.challenge)}</div>` : ""}
    ${ultimatum.sacrifice ? `<div>Sacrifice · ${esc(ultimatum.sacrifice)} ×${esc(ultimatum.sacrificeAmount)}</div>` : ""}
    ${ultimatum.reward ? `<div>Reward · ${esc(ultimatum.reward)}</div>` : ""}</div>` : "";
  const modsBody = (logbookHtml ? "" : factions) + ultimatumDetails + logbookHtml + listedByKind
    .filter(({ kind }) => !(logbookHtml && kind === "implicit"))
    .map(({ kind, rolls: list }) => {
      const body = modButtons(list) + (kind === "explicit" ? resistanceControlsHtml(log, drop) : "");
      return `<div class="price-overlay-mod-group is-${kind}"><div class="price-overlay-mod-group-label is-${kind}" role="heading" aria-level="3">${modGroupLabels[kind] || "Modifiers"}</div>${body}</div>`;
    })
    .join("");
  const mods = pickHtml || (modsBody ? `<div class="price-overlay-mods">${modsBody}</div>` : "");
  const props = overlayPropsHtml(log, drop);
  const offers = pickHtml ? "" : overlayOffersHtml(drop);
  const hasOffers = !!offers;
  const tradeBtns = drop.uiPreview
    ? `<span class="price-overlay-trade-btns"><button type="button" class="btn gold" disabled>Check trade</button><button type="button" class="btn ghost" disabled>Trade ↗</button></span>`
    : pickHtml
    ? ""
    : `<span class="price-overlay-trade-btns">${overlayQuoteHtml(drop, log.id)}${overlayTradeSiteHtml(log, drop)}</span>`;
  const exchange = overlayExchangeHaveHtml(log, drop);
  const footBits = [charmExtra, exchange, tradeBtns].filter(Boolean).join("");
  const foot = pickHtml || !footBits ? "" : `<div class="price-overlay-foot">${footBits}</div>`;
  return `
    <article class="price-overlay-card item-tip-card is-item-framed ${esc(kindClass)} ${overlayHeaderClasses(drop)}${hasOffers ? " has-offers" : ""}"${weaponDpsCardAttrs(drop)}>
      <div class="price-overlay-shell">
        <div class="price-overlay-main">
          ${overlayBarHtml(!!tradeBtns, !!drop.uiPreview)}
          <div class="item-tip-head is-item-banner-head">
            <div class="price-overlay-item-banner${/^(normal|magic)$/i.test(drop.rarity || "") ? " is-single-line" : ""}">
              ${/^(normal|magic|rare)$/i.test(drop.rarity || "") ? overlayBaseHtml(log, drop, false, true) : `<div class="item-tip-name-row">
                <div class="item-tip-name" title="${esc(drop.name)}">${esc(drop.name)}</div>
              </div>
              ${overlayBaseHtml(log, drop, false)}`}
            </div>
          </div>
          <div class="price-overlay-body">
          <div class="item-tip-head is-item-header">
            ${dropIconHtml(drop, "lg")}
            <div class="item-tip-title">
              ${overlayRarityHtml(log, drop)}
              ${overlayFlagsHtml(log, drop)}
            </div>
          </div>
          ${props}
          ${mods}
          </div>
          ${foot}
        </div>
      ${offers}
      </div>
    </article>`;
}

function overlayUniquePickHtml(log, drop) {
  if (!unidentifiedUniqueNeedsPick(drop)) return "";
  const base = drop.baseType || drop.name;
  const rows = uniqueVariantsForBase(base, drop.className);
  if (!rows.length) {
    return drop.uniqueListPending
      ? `<div class="price-overlay-identify"><div class="price-overlay-identify-label">Which ${esc(base)}?</div></div>`
      : "";
  }
  const btns = rows
    .map(
      (row) =>
        `<button type="button" class="price-overlay-identify-item" data-pick-unique="${esc(row.name)}" data-pick-drop="${esc(drop.id)}" data-pick-log="${esc(log.id)}">${itemIconHtml(row.name, "lg")}<span>${esc(row.name)}</span></button>`
    )
    .join("");
  const jewelGrid = activeGame() === "poe1" && /\bjewels?\b/i.test(drop.className || "") ? " is-poe1-jewel-picker" : "";
  return `<div class="price-overlay-identify"><div class="price-overlay-identify-label">Which ${esc(base)}?</div><div class="price-overlay-identify-grid${jewelGrid}">${btns}</div></div>`;
}

function paintPriceOverlay(forceInApp = false, fresh = false) {
  if (inspectTarget() && !isClipboardCurrency(inspectTarget().drop) && !window.AFFIX_LADDERS && !affixTried) {
    affixTried = true;
    ensureAffixLadders().finally(() => paintPriceOverlay(forceInApp, fresh));
    return;
  }
  const pending = inspectTarget();
  if (pending && unidentifiedUniqueNeedsPick(pending.drop)) {
    const rows = uniqueVariantsForBase(pending.drop.baseType || pending.drop.name, pending.drop.className);
    if (!rows.length && !pending.drop.uniquePickTried && !pending.drop.uniqueListPending) {
      pending.drop.uniqueListPending = true;
      ensureUniqueVariants(pending.log, pending.drop).finally(() => {
        pending.drop.uniqueListPending = false;
        if (!uniqueVariantsForBase(pending.drop.baseType || pending.drop.name, pending.drop.className).length) pending.drop.uniquePickTried = true;
        paintPriceOverlay(forceInApp, fresh);
      });
    }
  }
  const root = document.getElementById("price-overlay");
  const target = inspectTarget();
  if (target) ensureDropIcon(target.drop);
  const html = target ? priceOverlayHtml(target.log, target.drop) : "";
  if (!forceInApp && pushNativeOverlay(html, "", fresh)) {
    if (root) {
      root.hidden = true;
      root.innerHTML = "";
    }
    return;
  }
  if (!root) return;
  if (!target) {
    root.hidden = true;
    root.innerHTML = "";
    return;
  }
  root.hidden = false;
  const back = overlayClickAway()
    ? `<div class="price-overlay-back" data-close-inspect></div>`
    : `<div class="price-overlay-back is-inert" aria-hidden="true"></div>`;
  root.innerHTML = `${back}${html}`;
  const card = root.querySelector(".price-overlay-card");
  if (card) card.style.zoom = String(overlayScaleValue());
}

function toggleInspectRoll(log, drop, text, kind, rid, current) {
  if (!drop) return;
  const want = String(text || "").trim();
  if (isTabletUsesRoll(want)) {
    drop.pickUses = !drop.pickUses;
    drop.quoteTried = false;
    delete drop.quote;
    if (log?.id) save();
    paintPriceOverlay();
    return;
  }
  drop.rolls = normalizeRolls(drop.rolls, drop);
  const as = canonicalRollKind(kind);
  let row = Number.isInteger(Number(rid)) && Number(rid) > 0
    ? drop.rolls.find((roll) => String(roll.rid) === String(rid))
    : null;
  if (!row) row = drop.rolls.find((roll) => !roll.pick && canonicalRollKind(roll.kind) === as && String(roll.text).toLowerCase() === want.toLowerCase());
  if (!row) row = drop.rolls.find((roll) => canonicalRollKind(roll.kind) === as && String(roll.text).toLowerCase() === want.toLowerCase());
  if (!row) row = drop.rolls.find((roll) => String(roll.text).toLowerCase() === want.toLowerCase());
  if (!row) {
    row = { text: want, kind: as, slot: "", pick: false, rid: drop.rolls.reduce((n, roll) => Math.max(n, Number(roll.rid) || 0), 0) + 1 };
    if (as !== "explicit") drop.rolls.unshift(row);
    else drop.rolls.push(row);
  }
  const next = toggleNext(current, !!row.pick);
  if (row.pick === next && !!row.pickedOff === !next) return;
  row.pick = next;
  row.pickedOff = !row.pick;
  if (Number.isInteger(row.affix) && row.affix > 0 && drop.rolls.some((roll) => roll.affix === row.affix && roll.text !== row.text)) {
    const on = row.pick;
    drop.rolls.forEach((roll) => {
      if (roll.affix === row.affix) {
        roll.pick = on;
        roll.pickedOff = !on;
      }
    });
  }
  drop.quoteTried = false;
  delete drop.quote;
  if (log?.id) save();
  paintPriceOverlay();
}

function ensureCharmSlotRoll(drop) {
  drop.rolls = normalizeRolls(drop.rolls, drop);
  let row = drop.rolls.find(isCharmSlotRoll);
  if (row) return row;
  const n = Number.isInteger(drop.charmSlots) && drop.charmSlots > 0 ? drop.charmSlots : 1;
  row = {
    text: "Has " + n + " Charm Slots",
    kind: "implicit",
    slot: "",
    pick: true,
    rid: drop.rolls.reduce((m, roll) => Math.max(m, Number(roll.rid) || 0), 0) + 1,
    value: n,
    lo: 1,
    hi: 3,
    spanLo: 1,
    spanHi: 3,
    wantMin: n,
  };
  drop.rolls.unshift(row);
  return row;
}

function overlayLiveEl(wrap, rid, extra) {
  if (!wrap) return extra ? [] : null;
  const attr = extra ? "data-roll-extra" : "data-roll-live";
  const nodes = [...wrap.querySelectorAll("[" + attr + "]")];
  const matched = rid ? nodes.filter((el) => el.getAttribute(attr) === rid) : nodes;
  if (extra) return matched;
  return matched[0] || nodes[0] || null;
}

function formatDpsLive(n) {
  return formatDpsShown(n);
}

function paintDpsValue(el, value) {
  if (!el || !Number.isFinite(value)) return;
  if (el.tagName === "INPUT") {
    if (el.dataset.liveDefault === "1" && document.activeElement !== el) el.value = formatDpsLive(value);
  } else el.textContent = formatDpsLive(value);
}

function paintLiveDps(card) {
  const d = card?.dataset;
  const baseAps = Number(d?.dpsAps);
  if (!Number.isFinite(baseAps) || baseAps <= 0) return;
  const itemQ = Number(d.dpsItemQ) || 0;
  const q = Number.isFinite(Number(d.dpsShowQ)) ? Number(d.dpsShowQ) : DPS_DISPLAY_QUALITY;
  let flatLo = 0;
  let flatHi = 0;
  let incr = 0;
  let asIncr = 0;
  let eleAdd = 0;
  let hasEflat = false;
  let hasPflat = false;
  let hasPincr = false;
  let hasAsincr = false;
  const eleAddBy = { fire: 0, cold: 0, lightning: 0 };
  for (const el of card.querySelectorAll("[data-dps-kind]")) {
    const liveEl = el.querySelector("[data-roll-live]");
    const extraEl = el.querySelector("[data-roll-extra]");
    const a = liveEl ? Number(liveEl.textContent) : Number(el.dataset.dpsA);
    const b = extraEl ? Number(extraEl.textContent) : Number(el.dataset.dpsB);
    if (el.dataset.dpsKind === "pincr") {
      hasPincr = true;
      if (Number.isFinite(a)) incr += a;
      continue;
    }
    if (el.dataset.dpsKind === "asincr") {
      hasAsincr = true;
      if (Number.isFinite(a)) asIncr += a;
      continue;
    }
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    if (el.dataset.dpsKind === "pflat") {
      hasPflat = true;
      flatLo += a;
      flatHi += b;
    } else if (el.dataset.dpsKind === "eflat") {
      hasEflat = true;
      const type = el.dataset.dpsEle;
      eleAdd += (a + b) / 2;
      if (type && eleAddBy[type] != null) eleAddBy[type] += (a + b) / 2;
    }
  }
  const baseIncr = Number(d.dpsIncr) || 0;
  const baseAs = Number(d.dpsAsIncr) || 0;
  if (!hasPincr) incr = baseIncr;
  if (!hasAsincr) asIncr = baseAs;
  const as0 = 1 + baseAs / 100;
  const as1 = 1 + asIncr / 100;
  let aps = baseAps;
  if (as0 > 0 && as0 !== as1) aps = Math.round((baseAps / as0) * as1 * 100) / 100;
  const inc0 = 1 + baseIncr / 100;
  const inc1 = 1 + incr / 100;
  const more = 1 + q / 100;
  const f0Lo = Number(d.dpsFlatLo) || 0;
  const f0Hi = Number(d.dpsFlatHi) || 0;
  function at(shown, f0, f1) {
    if (f0 === f1 && inc0 === inc1) return scaleDamageByQuality(shown, itemQ, q);
    const base = Math.max(0, shown / (1 + itemQ / 100) / inc0 - f0);
    return (base + f1) * inc1 * more;
  }
  const physLo = Number(d.dpsPhysLo);
  const physHi = Number(d.dpsPhysHi);
  const phys = Number(d.dpsPhys);
  let physAt = NaN;
  if (Number.isFinite(physLo) && Number.isFinite(physHi) && physHi > 0) {
    // Only strip/reapply flats when those rolls are on the card. Dataset flats alone
    // (with hidden or missing DOM nodes) were zeroing live flats and eating PDPS.
    const useFlat = hasPflat;
    physAt = (at(physLo, useFlat ? f0Lo : 0, useFlat ? flatLo : 0) + at(physHi, useFlat ? f0Hi : 0, useFlat ? flatHi : 0)) / 2;
  } else if (Number.isFinite(phys) && phys > 0) {
    if (hasPflat) {
      physAt = (Math.max(0, phys / (1 + itemQ / 100) / inc0 - (f0Lo + f0Hi) / 2) + (flatLo + flatHi) / 2) * inc1 * more;
    } else if (f0Lo === flatLo && f0Hi === flatHi && inc0 === inc1) {
      physAt = scaleDamageByQuality(phys, itemQ, q);
    } else {
      physAt = (Math.max(0, phys / (1 + itemQ / 100) / inc0 - (f0Lo + f0Hi) / 2) + (flatLo + flatHi) / 2) * inc1 * more;
    }
  }
  const clipEle = Number(d.dpsEle);
  const eleParts = [Number(d.dpsFire), Number(d.dpsCold), Number(d.dpsLightning)].filter((n) => Number.isFinite(n) && n > 0);
  const eleFromParts = eleParts.length ? eleParts.reduce((a, b) => a + b, 0) : NaN;
  const eleBase = Number(d.dpsEleAdd) || 0;
  const eleClip = Number.isFinite(eleFromParts) && eleFromParts > 0 ? eleFromParts : clipEle;
  const eleAt = Number.isFinite(eleClip)
    ? hasEflat
      ? Math.max(0, eleClip - eleBase + eleAdd)
      : eleClip
    : NaN;
  const chaos = Number(d.dpsChaos);
  const physUntouched = incr === baseIncr && asIncr === baseAs && (!hasPflat || (flatLo === f0Lo && flatHi === f0Hi));
  const eflatUntouched = !hasEflat || Math.abs(eleAdd - eleBase) < 1e-9;
  // Clip parenthetical DPS only when range/avg missing (game may hide APS precision).
  const useClip = itemQ === q && physUntouched && eflatUntouched;
  const clipPdps = Number(d.dpsPhysDps);
  const clipEdps = Number(d.dpsEleDps);
  const clipTdps = Number(d.dpsTotalDps);
  let pdps = Number.isFinite(physAt) ? aps * physAt : NaN;
  let edps = Number.isFinite(eleAt) ? aps * eleAt : NaN;
  const cdps = Number.isFinite(chaos) ? aps * chaos : NaN;
  if (!Number.isFinite(pdps) && useClip && Number.isFinite(clipPdps) && clipPdps > 0) pdps = clipPdps;
  if (!Number.isFinite(edps) && useClip && Number.isFinite(clipEdps) && clipEdps > 0) edps = clipEdps;
  let dps = [pdps, edps, cdps].filter((n) => Number.isFinite(n) && n > 0).reduce((a, b) => a + b, 0);
  if (!(dps > 0) && useClip && Number.isFinite(clipTdps) && clipTdps > 0) dps = clipTdps;
  const pdpsEl = card.querySelector("[data-live-pdps]");
  paintDpsValue(pdpsEl, pdps);
  const edpsEl = card.querySelector("[data-live-edps]");
  paintDpsValue(edpsEl, edps);
  const dpsEl = card.querySelector("[data-live-dps]");
  if (dps > 0) paintDpsValue(dpsEl, dps);
  const typedEl = card.querySelector("[data-live-typed-dps]");
  if (!typedEl) return;
  const type = typedEl.getAttribute("data-live-typed-dps");
  function partDps(name) {
    const clip = Number(name === "fire" ? d.dpsFire : name === "cold" ? d.dpsCold : d.dpsLightning);
    const was = Number(name === "fire" ? d.dpsFireAdd : name === "cold" ? d.dpsColdAdd : d.dpsLightningAdd) || 0;
    if (!Number.isFinite(clip)) return NaN;
    if (!hasEflat) return aps * clip;
    return aps * Math.max(0, clip - was + eleAddBy[name]);
  }
  const typed = type === "physical" ? pdps : type === "any" ? edps : partDps(type);
  if (typed > 0) paintDpsValue(typedEl, typed);
}

function paintOverlaySpanLive(input) {
  if (!input) return;
  if (input.dataset.spanRid === "runes" || input.dataset.spanRid === "links") sanitizeOverlayMinInput(input);
  const value = Number(input.value);
  if (!Number.isFinite(value)) return;
  const rid = String(input.dataset.spanRid || "");
  if (rid === "quality" || rid === "ilvl" || rid === "runes" || rid === "links") {
    input.closest(".price-overlay-prop-num")?.classList.add("is-on");
    return;
  }
  if (isTypedPropId(rid)) {
    input.closest(".price-overlay-prop-num")?.classList.add("is-on");
    return;
  }
  if (input.classList?.contains("price-overlay-q-input")) {
    const wrap = input.closest(".price-overlay-mod-wrap");
    if (wrap) {
      wrap.classList.add("is-on");
      for (const el of wrap.querySelectorAll('[data-roll-live="' + rid.replace(/"/g, "") + '"]')) {
        const signed = el.dataset.signed === "1";
        const mag =
          input.dataset.spanDec === "1" ? String(Math.round(Math.abs(value) * 10) / 10) : String(Math.round(Math.abs(value)));
        el.textContent = signed ? (value < 0 ? "-" : "+") + mag : value < 0 ? "-" + mag : mag;
      }
    }
    return;
  }
  const min = Number(input.min);
  const max = Number(input.max);
  const pct = Number.isFinite(min) && Number.isFinite(max) && max > min ? ((value - min) / (max - min)) * 100 : 0;
  input.style.setProperty("--fill", String(pct));
  const wrap = input.closest(".price-overlay-mod-wrap");
  const host = wrap || input.closest(".price-overlay-charms");
  if (!host) return;
  const hybridRow = input.closest(".price-overlay-hybrid-row");
  if (wrap) {
    for (const row of wrap.querySelectorAll(".price-overlay-hybrid-row.is-sliding")) row.classList.remove("is-sliding");
    if (hybridRow) hybridRow.classList.add("is-sliding");
  }
  const scope = hybridRow || wrap;
  const step = input.step === "0.1" ? "0.1" : "1";
  const shown = formatSignedRollNum(value, step, false);
  const driverTiers = parseSpanTiers(input.dataset.spanTiers);
  const divs = Number(input.dataset.spanDivs);
  const u = Number.isFinite(min) && Number.isFinite(max) && max > min ? (value - min) / (max - min) : 0;
  function showAt(n, lo, hi, signed, step) {
    return formatSignedRollNum(
      n,
      step || (String(lo).includes(".") || String(hi).includes(".") ? "0.1" : "1"),
      !!signed
    );
  }
  function mapped(el, elo, ehi) {
    const lineTiers = parseSpanTiers(el.dataset.spanTiers);
    const signed = el.dataset.signed === "1";
    if (divs > 1 && lineTiers.length) {
      const n = divToDamage(lineTiers, value);
      if (Number.isFinite(n)) return showAt(n, elo, ehi, signed, el.dataset.rollStep);
    }
    const n = mapByTier(driverTiers, value, lineTiers);
    if (Number.isFinite(n)) return showAt(n, elo, ehi, signed, el.dataset.rollStep);
    if (ehi > elo) return showAt(elo + u * (ehi - elo), elo, ehi, signed, el.dataset.rollStep);
    return "";
  }
  for (const el of scope ? scope.querySelectorAll("[data-roll-live]") : []) {
    const elo = Number(el.dataset.spanLo);
    const ehi = Number(el.dataset.spanHi);
    const text = mapped(el, elo, ehi);
    if (text) el.textContent = text;
    else if (el.getAttribute("data-roll-live") === rid) {
      el.textContent = formatSignedRollNum(value, step, el.dataset.signed === "1");
    }
  }
  for (const el of overlayLiveEl(scope, "", true)) {
    const elo = Number(el.dataset.extraLo);
    const ehi = Number(el.dataset.extraHi);
    const text = mapped(el, elo, ehi);
    if (text) el.textContent = text;
    else if (ehi > elo) el.textContent = showAt(elo + u * (ehi - elo), elo, ehi, el.dataset.signed === "1", el.dataset.rollStep);
  }
  const em = host.querySelector("em");
  if (em) em.textContent = shown;
  const pill = wrap?.querySelector("[data-roll-tier]");
  const t0 = Number(input.dataset.tier0);
  const v0 = Number(input.dataset.value0);
  const base = String(pill?.dataset.pillBase || "").trim();
  if (pill && t0 > 0) {
    const tier = rollTierAtValue({ spanTiers: input.dataset.spanTiers, tier: t0, value: v0, lo: Number(input.min), hi: Number(input.max) }, value);
    const hyb = /hyb/i.test(pill.textContent) ? " · hyb" : "";
    pill.textContent = (base ? base + " " : "") + "T" + tier + hyb;
  }
}

function scaleLinkedRolls() {
  // Hybrid lines each have their own slider; do not force-link rolls.
}

function resetOverlayMin(log, drop, rid) {
  if (!drop) return;
  if (rid === "total-resistance") delete drop.wantTotalRes;
  else if (rid === "ilvl") delete drop.wantIlvl;
  else if (rid === "quality") delete drop.wantQuality;
  else if (rid === "runes") {
    setDropRunePick(log, drop, itemSocketCount(drop), false);
    return;
  } else if (rid === "links") {
    setDropLinkPick(log, drop, itemLinkCount(drop), false);
    return;
  } else if (isSliderPropId(rid) || isTypedPropId(rid)) {
    if (drop.wantProps) delete drop.wantProps[rid];
  } else {
    drop.rolls = normalizeRolls(drop.rolls, drop);
    const roll = drop.rolls.find((row) => String(row.rid) === rid);
    if (!roll) return;
    delete roll.wantMin;
    delete roll.wantMax;
    for (const extra of roll.extra || []) {
      delete extra.wantMin;
      delete extra.wantMax;
    }
  }
  commitDropSliderMin(log, drop);
}

function setRollWantMin(log, drop, rid, raw, live) {
  if (!drop) return;
  if (raw == null) return;
  if (String(raw).trim() === "") {
    if (!live) resetOverlayMin(log, drop, String(rid));
    return;
  }
  if (String(rid) === "total-resistance") {
    const value = Number(raw);
    if (!Number.isFinite(value)) return;
    drop.wantTotalRes = Math.max(-99999, Math.min(99999, value));
    drop.pickTotalRes = true;
    if (!live) commitDropSliderMin(log, drop);
    return;
  }
  if (String(rid) === "ilvl") {
    setDropIlvlMin(log, drop, raw, live);
    return;
  }
  if (String(rid) === "quality") {
    setDropQualityMin(log, drop, raw, live);
    return;
  }
  if (String(rid) === "runes") {
    setDropRunePick(log, drop, raw, live);
    return;
  }
  if (String(rid) === "links") {
    setDropLinkPick(log, drop, raw, live);
    return;
  }
  if (isSliderPropId(rid) || isTypedPropId(rid)) {
    setDropPropMin(log, drop, String(rid), raw, live);
    return;
  }
  drop.rolls = normalizeRolls(drop.rolls, drop);
  let row = drop.rolls.find((roll) => String(roll.rid) === String(rid));
  if (!row && (String(rid) === "charm" || isBeltItem(drop))) row = ensureCharmSlotRoll(drop);
  if (!row) return;
  const n0 = Number(raw);
  if (!Number.isFinite(n0)) return;
  if (row.flatAvg) {
    row.wantMin = snapRollNum(Math.min(99999, Math.max(0, n0)), row);
    if (!live) commitDropSliderMin(log, drop);
    return;
  }
  const d = sliderDriver(row);
  const lo = Number(d.lo);
  const hi = Number(d.hi);
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return;
  const divs = d.tiers.length;
  let n = n0;
  if (divs > 1 && n0 >= 0 && n0 <= divs + 0.001) n = divToDamage(d.tiers, n0);
  if (!Number.isFinite(n)) n = n0;
  row.wantMin = snapRollNum(Math.min(hi, Math.max(lo, n)), row);
  if (d.extra) d.extra.wantMin = row.wantMin;
  scaleLinkedRolls(drop, row, overlayLiveValue(row));
  if (live) return;
  if (isCharmSlotRoll(row)) row.pick = true;
  drop.quoteTried = false;
  delete drop.quote;
  delete drop.quoting;
  if (log?.id) save();
  paintPriceOverlay();
}

function rollChipsHtml(drop, logId) {
  const rolls = normalizeRolls(drop?.rolls || (Array.isArray(drop) ? drop : []), Array.isArray(drop) ? null : drop);
  const dropId = drop?.id || "";
  const canPick = dropId && logId;
  const ravenFlag = drop && !Array.isArray(drop) && drop.ravenTouched
    ? canPick
      ? `<button type="button" class="roll-chip is-flag is-raven${drop.pickRaven !== false ? " is-on" : ""}" data-pick-raven="${esc(dropId)}" data-pick-log="${esc(logId)}" title="${drop.pickRaven !== false ? "Searching Raven-Touched" : "Not searching Raven-Touched"}">${drop.pickRaven !== false ? "Raven-Touched" : "Not Raven-Touched"}</button>`
      : `<span class="roll-chip is-flag is-raven is-on">Raven-Touched</span>`
    : "";
  const fracturedOn = searchFractured(drop) !== false;
  const fracturedFlag = isFracturedDrop(drop)
    ? canPick
      ? `<button type="button" class="roll-chip is-flag is-fractured${fracturedOn ? " is-on" : ""}" data-pick-fractured="${esc(dropId)}" data-pick-log="${esc(logId)}" aria-pressed="${fracturedOn}" title="${fracturedOn ? "Searching fractured mods" : "Searching as regular mods"}"><span class="flag-check${fracturedOn ? " is-checked" : ""}" aria-hidden="true"></span><span>Fractured</span></button>`
      : `<span class="roll-chip is-flag is-fractured is-on"><span class="flag-check is-checked" aria-hidden="true"></span><span>Fractured</span></span>`
    : "";
  const unidFlag = drop && !Array.isArray(drop) && drop.unidentified
    ? canPick
      ? `<button type="button" class="roll-chip is-flag is-unid${searchUnidentified(drop) !== false ? " is-on" : ""}" data-pick-unid="${esc(dropId)}" data-pick-log="${esc(logId)}" title="${searchUnidentified(drop) !== false ? "Searching unidentified" : "Searching identified"}">${searchUnidentified(drop) !== false ? "Unidentified" : "Identified"}</button>`
      : `<span class="roll-chip is-flag is-unid is-on">Unidentified</span>`
    : "";
  const showCorrupt =
    drop &&
    !Array.isArray(drop) &&
    typeof drop.corrupted === "boolean" &&
    !/currency|gem|divination/i.test(drop.rarity || "") &&
    !/currency|gem|divination/i.test(drop.className || "");
  const corruptOn = showCorrupt && searchCorrupted(drop) === true;
  const flag = showCorrupt
    ? canPick
      ? `<button type="button" class="roll-chip is-flag is-corrupted${corruptOn ? " is-on" : ""}" data-pick-corrupt="${esc(dropId)}" data-pick-log="${esc(logId)}" aria-pressed="${corruptOn}" title="${corruptOn ? "Searching corrupted" : "Searching not corrupted"}"><span class="flag-check${corruptOn ? " is-checked" : ""}" aria-hidden="true"></span><span>Corrupted</span></button>`
      : `<span class="roll-chip is-flag is-corrupted${corruptOn ? " is-on" : ""}"><span class="flag-check${corruptOn ? " is-checked" : ""}" aria-hidden="true"></span><span>Corrupted</span></span>`
    : "";
  if (!rolls.length && !flag && !ravenFlag && !fracturedFlag && !unidFlag) return "";
  return `<div class="roll-chips">${ravenFlag}${fracturedFlag}${unidFlag}${flag}${rolls
    .map((roll, i) => {
      if (weaponEleFlatOnlyForDps(roll, drop)) return "";
      const label = shortRoll(roll.text);
      if (!label) return "";
      const kind = rollKindClass(roll);
      const tag = rollKindLabel(roll);
      const title = (tag ? tag + " · " : "") + roll.text;
      if (!canPick) return `<span class="roll-chip${kind}" title="${esc(title)}">${esc(label)}</span>`;
      return `<button type="button" class="roll-chip${roll.pick ? " is-on" : ""}${kind}" data-pick-roll="${i}" data-pick-drop="${esc(dropId)}" data-pick-log="${esc(logId)}" title="${esc(title)}">${esc(label)}</button>`;
    })
    .join("")}</div>`;
}

function tradeWaiting() {
  return Number.isFinite(tradeRate.readyAt) && tradeRate.readyAt > Date.now();
}

async function quoteRolledDrop(log, drop, force = true, auto = false) {
  const poe1BeastTrade = activeGame() === "poe1" && drop?.beast && !poe1BeastPriceName(drop);
  const uniqueAuto = auto && /^unique$/i.test(drop?.rarity || "") && !unidentifiedUniqueNeedsPick(drop);
  // Automatically check uniques, and PoE 1 beasts that poe.ninja does not list.
  if (!drop?.manualQuoteRequested && !uniqueAuto && !(auto && poe1BeastTrade)) return;
  delete drop.manualQuoteRequested;
  if (auto && inspectTarget()?.drop !== drop) return;
  if (drop?.uiPreview) return;
  const game = activeGame();
  const poe1 = game === "poe1";
  if (poe1 ? poe1GeneralPriceItem(drop) : isClipboardCurrency(drop)) { paintPriceOverlay(); return; }
  if (!window.chrome?.webview) return;
  if (drop?.uniqueListPending) return;
  if (unidentifiedUniqueNeedsPick(drop) && uniqueVariantsForBase(drop.baseType || drop.name, drop.className).length) return;
  if (!drop.id) drop.id = uid();
  drop.rolls = normalizeRolls(drop.rolls, drop);
  const picked = pickedRolls(drop);
  if (!inspectTarget()) openInspect(log, drop);
  if (drop.quoting) return;
  if (drop.quoteTried) return;
  // Reserve this item before waiting for a rate-limit slot so duplicate click
  // messages cannot queue a second search while the first one is waiting.
  const request = Symbol();
  const league = poe1 ? econLeagueName() : leagueId();
  const listing = !poe1 && !overlayUsesExchange(drop);
  const timing = listing ? { start: Date.now(), since: Date.now(), phase: "Setup", elapsed: {} } : null;
  if (timing) listingProgress.set(drop, timing);
  function stage(phase, label) {
    if (!timing || drop.quoting !== request) return;
    const now = Date.now();
    timing.elapsed[timing.phase] = (timing.elapsed[timing.phase] || 0) + now - timing.since;
    timing.since = now;
    timing.phase = phase;
    if (label && label !== timing.label && inspectTarget()?.drop === drop) {
      timing.label = label;
      paintPriceOverlay();
    }
  }
  drop.quoting = request;
  drop.quoteTried = true;
  paintPriceOverlay();
  const giveUp = poe1 ? setTimeout(() => {
    if (drop.quoting !== request) return;
    drop.quote = { listings: 0, league, at: Date.now(), error: "trade timed out" };
    drop.quoteTried = false;
    delete drop.quoting;
    paintPriceOverlay();
  }, 20000) : 0;
  const current = () => drop.quoting === request && drop.quoteTried && activeGame() === game &&
    (poe1 ? econLeagueName() : leagueId()) === league && (!auto || inspectTarget()?.drop === drop);
  try {
    if (!poe1 && tradeWaiting()) {
      const readyAt = listing && !tradeRate.limited ? tradeRate.listingReadyAt ?? tradeRate.readyAt : tradeRate.readyAt;
      const wait = Math.max(0, readyAt - Date.now());
      // Don't silently queue old items for a burst when a long cooldown ends.
      if (wait > 3000) throw new Error("Trade cooldown");
      if (wait > 0) {
        stage("Queue", "Waiting for trade slot…");
        await new Promise(resolve => setTimeout(resolve, wait));
      }
    }
    if (!current()) return;
    const identity = poe1 ? await poe1TradeIdentity(drop) : null;
    if (!current()) return;
    const beastName = poe1 && drop.beast ? (poe1BeastPriceName(drop) || drop.baseType || drop.name) : "";
    const extra = {
      typeLine: beastName || identity?.type || tradeBaseType(drop),
      category: poe1 ? poe1SearchCategory(drop) : tradeCategory(drop.className),
      rarity: beastName ? "" : (drop.rarity || ""),
      rarityFilter: searchRarityFilter(drop),
      game: poe1 ? "poe1" : "poe2",
    };
    if (overlayUsesExchange(drop)) {
      extra.exchange = true;
      extra.have = exchangeHavePick(drop);
    } else if (poe1 && beastName) {
      extra.filters = [];
      extra.exactBase = true;
    } else if (poe1) {
      const statFilters = await poe1SelectedStatFilters(drop, picked);
      if (!current()) return;
      const markFilters = poe1MarkFilters(drop);
      extra.filters = markFilters.filter(row => row.id.startsWith("ultimatum.")).concat(
        statFilters,
        pickedPropFilters(drop), markFilters.filter(row => !row.id.startsWith("ultimatum.")));
      if (identity) extra.filters.unshift({ id: "trade.discriminator", option: identity.discriminator });
      if (!extra.category && poe1TalismanBase(extra.typeLine)) extra.category = "accessory.amulet";
      extra.exactBase = !!(identity || drop.props?.ultimatum) || searchExactBase(drop);
      const ilvl = ilvlFilterState(drop);
      if (ilvl?.on) extra.ilvlMin = ilvl.min;
      const quality = qualityFilterState(drop);
      if (quality?.on) extra.qualityMin = quality.min;
      if (typeof searchCorrupted(drop) === "boolean") extra.corrupted = searchCorrupted(drop);
      if (drop?.unidentified) extra.unidentified = searchUnidentified(drop) !== false;
      const sockets = socketSearchCount(drop);
      if (sockets !== null) extra.runeSockets = sockets;
      const links = linkSearchCount(drop);
      if (links !== null) extra.links = links;
    } else {
      if (picked.length || drop.pickUses) stage("Filters", "Preparing filters…");
      const index = picked.length || drop.pickUses ? await ensureTradeStats() : null;
      if (!current()) return;
      extra.overlayListings = true;
      extra.onStage = key => {
        if (!current()) return;
        if (key === "queue") stage("Queue", "Waiting for trade slot…");
        if (key === "pending") stage("Shared check", "Waiting for matching check…");
        if (key === "search") stage("Search", "Searching trade…");
        if (key === "fetch") stage("Listings", "Fetching prices…");
      };
      extra.filters = poe2SelectedStatFilters(drop, index, picked);
      extra.rolls = picked.map((roll) => roll.text);
      extra.exactBase = searchExactBase(drop);
      const ilvl = ilvlFilterState(drop);
      if (ilvl?.on) extra.ilvlMin = ilvl.min;
      const quality = qualityFilterState(drop);
      if (quality?.on) extra.qualityMin = quality.min;
      if (typeof searchCorrupted(drop) === "boolean") extra.corrupted = searchCorrupted(drop);
      if (searchUnidentified(drop)) {
        extra.unidentified = true;
        if (Number(drop.unidentifiedTier) > 0) extra.unidentifiedTier = Number(drop.unidentifiedTier);
      }
      if (wantsRavenTouched(drop)) extra.ravenTouched = true;
      const sockets = socketSearchCount(drop);
      if (sockets !== null) extra.runeSockets = sockets;
      stage("Setup");
    }
    const row = await tradeFetch(beastName || (poe1 && /^unique$/i.test(drop?.rarity || "") ? identity?.name || poe1TradeName(drop) : drop.name), league, !!force, false, extra);
    const replaced = drop.quoting && drop.quoting !== request;
    if (!poe1 && (!current() || (row?.league && row.league !== league))) {
      if (drop.quoting === request) drop.quoteTried = false;
      return;
    }
    if (replaced || activeGame() !== game || (poe1 ? econLeagueName() : leagueId()) !== league || (auto && inspectTarget()?.drop !== drop)) return;
    const cachedAt = listing && Number.isFinite(row.cachedAt) ? row.cachedAt : null;
    applyQuote(row);
    if (timing) {
      stage("Done");
      timing.quote = drop.quote;
      timing.summary = ["Total " + (timing.since - timing.start) + " ms",
        ...Object.entries(timing.elapsed).map(([name, ms]) => name + " " + ms + " ms")].join(" · ");
    }

    function applyQuote(row) {
      const unit = tradeUnit(row?.currency);
      const amount = Number(row?.amount);
      const priced = Number.isFinite(amount) && amount > 0;
      drop.quote = {
        amount: priced ? amount : null,
        unit,
        listings: row.listings || 0,
        divine: priced ? (poe1 ? divineWithRates(amount, unit, poe1Prices.exaltedPerDivine, poe1Prices.chaosPerDivine) : toDivine(amount, unit)) : null,
        url: row.url || "",
        tag: row.tag || "",
        bulk: !!row.bulk,
        league: row.league || league,
        mapped: row.mapped || 0,
        offers: Array.isArray(row.offers) ? row.offers : [],
        ...(cachedAt !== null ? {cachedAt} : {}),
        at: cachedAt ?? Date.now(),
      };
    }
  } catch (err) {
    if (!current()) return;
    const raw = String(err?.message || err || "");
    const error = /element of type|target element has type|json/i.test(raw) ? "trade search failed" : raw;
    drop.quote = drop.quote || { listings: 0, league, at: Date.now(), error };
    if (/rate limited/i.test(raw) || /^Trade filter/i.test(raw) || (!poe1 && raw === "Trade cooldown")) drop.quoteTried = false;
  } finally {
    if (giveUp) clearTimeout(giveUp);
    const mine = drop.quoting === request;
    if (mine) {
      if (!current()) drop.quoteTried = false;
      delete drop.quoting;
    }
    if (mine || drop.quote) {
      // Ctrl+D inspects a temporary item. Its price isn't in the saved log,
      // so don't serialize the whole account before showing its listings.
      const transient = listing && !log?.id;
      if (!transient) {
        try { save(); } catch { /* keep the result on screen */ }
      }
      paintPriceOverlay();
      if (!transient) paintLivePrices();
    }
  }
}

function catalogOwners(name) {
  if (!name) return [];
  const id = slug(name);
  const canon = canonicalName(name);
  const canonId = slug(canon);
  const hits = [];
  for (const boss of allBosses()) {
    const item = (boss.uniques || []).find(
      (row) =>
        row.id === id ||
        row.id === canonId ||
        namesMatch(row.name, name) ||
        namesMatch(row.name, canon)
    );
    if (item) hits.push({ boss, item });
  }
  return hits;
}

function isClipboardCurrency(parsed) {
  if (activeGame() === "poe1") {
    if (parsed?.beast || parsed?.viscera || poe1VisceraItem(parsed)) return false;
    if (/Inscribed Ultimatum/i.test(parsed?.className || "") || parsed?.name === "Inscribed Ultimatum") return false;
    if (/map fragments?|scarabs?|divination cards?|invitations?/i.test(parsed?.className || "") || / Thread$/i.test(parsed?.name || "") || /invitation$/i.test(parsed?.name || "")) return true;
  }
  if (/currency/i.test(parsed?.rarity || "") || /currency/i.test(parsed?.className || "")) return true;
  return activeGame() === "poe1" && /divination/i.test(parsed?.rarity || parsed?.className || "");
}

function matchClipboardDrop(parsed) {
  const candidates = [parsed.name, parsed.baseType, canonicalName(parsed.name), canonicalName(parsed.baseType)].filter(Boolean);
  const owners = [];
  const seen = new Set();
  for (const n of candidates) {
    for (const hit of catalogOwners(n)) {
      const key = hit.boss.id + ":" + hit.item.id;
      if (seen.has(key)) continue;
      seen.add(key);
      owners.push(hit);
    }
  }
  if (owners.length) {
    const live = liveLog();
    return (live && owners.find((hit) => hit.boss.id === live.bossId)) || owners[0];
  }
  if (isClipboardCurrency(parsed)) {
    return { boss: getBoss(farmBossId()), item: { id: slug(parsed.name), name: parsed.name } };
  }
  return null;
}

function ingestClipboardItem(text, mode) {
  const parsed = parsePoeItem(text);
  if (!parsed?.name) {
    const hint = mode === "price" ? hotkeys().price : hotkeys().log;
    if (mode === "price") overlayNotice("No PoE item on the cursor. Hover it and press " + hint + ".");
    else showToast("No PoE item on the clipboard. Hover it in-game and press " + hint + ".");
    return;
  }
  if (/^Unidentified(?:\s*\(Tier\s*\d+\))?\s*$/im.test(text) && mode !== "price") {
    showToast("Identify it first, then press " + hotkeys().log + ".");
    return;
  }
  if (mode === "price") {
    const drop = {
      id: uid(),
      uniqueId: slug(parsed.name),
      name: parsed.name,
      qty: parsed.qty || 1,
      stackMax: parsed.stackMax || 0,
      baseType: parsed.baseType || "",
      rarity: parsed.rarity || "",
      className: parsed.className || "",
      corrupted: !!parsed.corrupted,
    };
    if (parsed.mirrored) drop.mirrored = true;
    if (parsed.sanctified) drop.sanctified = true;
    if (parsed.foil) drop.foil = true;
    if (parsed.vaalUnique) drop.vaalUnique = true;
    if (parsed.desecrated) drop.desecrated = true;
    if (parsed.ravenTouched) {
      drop.ravenTouched = true;
      drop.pickRaven = true;
    }
    if (parsed.fractured) drop.fractured = true;
    if (parsed.unidentified) {
      drop.unidentified = true;
      drop.pickUnid = true;
      if (parsed.unidentifiedTier > 0) drop.unidentifiedTier = parsed.unidentifiedTier;
    }
    if (parsed.influences?.length) {
      drop.influences = parsed.influences;
      if (activeGame() === "poe1") drop.ignoredInfluences = parsed.influences.slice();
    }
    if (parsed.props) drop.props = parsed.props;
    if (parsed.usesRemaining > 0) drop.usesRemaining = parsed.usesRemaining;
    if (parsed.runeSockets > 0 && (canHaveRunes(parsed) || (activeGame() !== "poe1" && isSkillGem(parsed)))) {
      drop.runeSockets = parsed.runeSockets;
      if (parsed.socketColors?.length) drop.socketColors = parsed.socketColors;
      if (activeGame() === "poe1") {
        if (parsed.links > 0) drop.links = parsed.links;
        if (parsed.links >= 6 && parsed.runeSockets >= 6) {
          drop.pickRunes = 6;
          drop.pickLinks = 6;
        }
      } else drop.pickRunes = parsed.runeSockets;
    }
    if (parsed.charmSlots > 0) drop.charmSlots = parsed.charmSlots;
    if (parsed.visceraSlot) drop.visceraSlot = parsed.visceraSlot;
    if (parsed.beast) drop.beast = true;
    if (!isClipboardCurrency(parsed) && parsed.mods?.length) drop.rolls = parsed.mods.slice(0, 24);
    const log = { id: "", drops: [drop] };
    openInspect(log, drop);
    void quoteRolledDrop(log, drop, false, true);
    return;
  }
  const matched = matchClipboardDrop(parsed);
  if (!matched) {
    showToast("Skipped " + parsed.name + " — boss uniques and currency only.");
    return;
  }
  const entry = {
    uniqueId: matched.item?.id || slug(parsed.name),
    name: matched.item?.name || parsed.name,
    qty: parsed.qty || 1,
    baseType: parsed.baseType || "",
    rarity: parsed.rarity || "",
    className: parsed.className || "",
    corrupted: !!parsed.corrupted,
  };
  if (parsed.mirrored) entry.mirrored = true;
  if (parsed.sanctified) entry.sanctified = true;
  if (parsed.foil) entry.foil = true;
  if (parsed.vaalUnique) entry.vaalUnique = true;
  if (parsed.desecrated) entry.desecrated = true;
  if (parsed.ravenTouched) {
    entry.ravenTouched = true;
    entry.pickRaven = true;
  }
  if (parsed.fractured) entry.fractured = true;
  if (parsed.props) entry.props = parsed.props;
  if (parsed.usesRemaining > 0) entry.usesRemaining = parsed.usesRemaining;
  if (parsed.runeSockets > 0 && canHaveRunes(parsed)) {
    entry.runeSockets = parsed.runeSockets;
    if (parsed.socketColors?.length) entry.socketColors = parsed.socketColors;
    if (activeGame() === "poe1") {
      if (parsed.links > 0) entry.links = parsed.links;
      if (parsed.links >= 6 && parsed.runeSockets >= 6) {
        entry.pickRunes = 6;
        entry.pickLinks = 6;
      }
    } else entry.pickRunes = parsed.runeSockets;
  }
  if (parsed.charmSlots > 0) entry.charmSlots = parsed.charmSlots;
  if (parsed.visceraSlot) entry.visceraSlot = parsed.visceraSlot;
  if (!isClipboardCurrency(parsed) && parsed.mods?.length) entry.rolls = parsed.mods.slice(0, 24);
  farmLogDrop(matched.boss?.id || farmBossId(), entry);
}

function signalUiPainted() {
  const view = ui.view;
  requestAnimationFrame(() => {
    try { window.chrome?.webview?.postMessage({ type: "ui-painted", view }); } catch (_) {}
  });
}

function lastCompanionView() {
  const game = activeGame();
  const view = state.lastCompanionViews?.[game];
  if (COMPANION_VIEWS.has(view) && !(game === "poe1" && view === "dash") && (view !== "cards" || cardsEnabled())) return view;
  return game === "poe1" ? "econ" : "dash";
}

function rememberEconPlace() {
  const game = activeGame() === "poe1" ? "poe1" : "poe2";
  const allowed = new Set(ninjaTypes());
  const types = (ui.econTypes || []).filter((type) => allowed.has(type));
  const place = {
    mode: ui.econMode === "trend" ? "trend" : "browse",
    all: !!ui.econAll,
    types: types.length ? types : ["Currency"],
  };
  const prev = state.econPlace?.[game];
  if (prev && prev.mode === place.mode && !!prev.all === place.all && JSON.stringify(prev.types) === JSON.stringify(place.types)) return;
  state.econPlace = { ...(state.econPlace || {}), [game]: place };
  try { save(); } catch { /* the category still shows this session */ }
}

function restoreEconPlace() {
  const game = activeGame() === "poe1" ? "poe1" : "poe2";
  if (game === "poe2") ui.econLimit = 100;
  const place = state.econPlace?.[game];
  const allowed = new Set(ninjaTypes());
  const types = (Array.isArray(place?.types) ? place.types : []).filter((type) => allowed.has(type));
  if (!place || !types.length) {
    ui.econMode = "browse";
    ui.econAll = true;
    ui.econTypes = ["Currency"];
    ui.econType = "Currency";
    return;
  }
  ui.econMode = place.mode === "trend" ? "trend" : "browse";
  ui.econAll = !!place.all;
  ui.econTypes = ui.econAll ? types : types.slice(0, 1);
  ui.econType = ui.econTypes[0];
}

function rememberCompanionView() {
  const game = activeGame();
  if (!COMPANION_VIEWS.has(ui.view) || state.lastCompanionViews?.[game] === ui.view) return;
  state.lastCompanionViews = { ...state.lastCompanionViews, [game]: ui.view };
  try { save(); } catch { /* the current page still works */ }
}

function handleAppHotkey(msg) {
  if (["open-last-view", "open-settings", "open-dashboard", "open-wealth"].includes(msg?.action)) {
    closeInspect();
    const next = msg.action === "open-last-view" ? lastCompanionView()
      : msg.action === "open-settings" ? "settings" : msg.action === "open-wealth" ? "wealth" : "dash";
    const resolved = activeGame() === "poe1" && next === "dash" ? "econ" : next;
    if (ui.view !== resolved) {
      ui.view = next;
      render();
    }
    signalUiPainted();
    return;
  }
  if (msg?.action === "refresh-wealth") {
    if (msg.auto === true && activeGame() === "poe1" && poe1LaunchReadReady && poe1LaunchReadPending) {
      askPoe1Session();
      schedulePoe1StashRetry();
      return;
    }
    readWealthTab({ auto: msg.auto === true });
    return;
  }
  if (msg?.action === "next-kill") {
    finishFarmKill(true);
    return;
  }
  if (msg?.action === "log-item" || msg?.action === "price-item") {
    const mode = msg.action === "price-item" ? "price" : "log";
    const read = () => {
      try {
        ingestClipboardItem(msg.text || "", mode);
      } catch (error) {
        console.error("SSE item hotkey failed", error);
        if (mode === "price") {
          const detail = String(error?.message || error || "Unknown error").replace(/\s+/g, " ").slice(0, 180);
          overlayNotice("Could not open this item (" + detail + ").");
        } else {
          showToast("Could not read this item. Try the hotkey again.");
        }
      }
    };
    const wait = poe2StatsReady();
    if (wait) void wait.then(read);
    else read();
  }
}

function farmBossId() {
  return state.farmBossId || state.logs[0]?.bossId || allBosses()[0]?.id || "";
}

function sessionLogs() {
  return state.logs.filter((log) => log.at >= sessionStarted);
}

// Only PoE 2 boss jewels. A shared Diamond base alone cannot identify a jewel.
// Keep Unid trade quotes out of the general market and loot totals.
const bossJewelBases = new Map([
  ["Prism of Belief", "Diamond"], ["From Nothing", "Diamond"],
  ["Controlled Metamorphosis", "Diamond"], ["Megalomaniac", "Diamond"],
  ["Flesh Crucible", "Diamond"], ["The Adorned", "Diamond"],
  ["Heroic Tragedy", "Timeless Jewel"], ["Undying Hate", "Timeless Jewel"],
  ["Against the Darkness", "Time-Lost Diamond"], ["Split Personality", "Ruby"],
  ["Voices", "Sapphire"],
]);
// Share trade quotes with Cards, keeping them out of general prices, loot and backups.
// Keep the original storage key so existing jewel prices survive updates.
const BOSS_UNID_CACHE = "poe2-exile-ledger-boss-unid-v1";
const BOSS_UNID_TTL = 10 * 60 * 1000;
const BOSS_UNID_KEEP = 60 * 60 * 1000;
// The Cards catalogue now exceeds 512 uniques. Allow a full pass to survive a restart.
const CARD_QUOTE_LIMIT = 1024;
let uniqueQuotesLoaded = false, bossUnidTimer, bossSearchAfter = 0, bossUnidBlocked = false;
const uniqueQuotes = new Map();
// Name and base distinguish the three Grand Spectrums. Older dashboard
// entries have no stored base, but each of their names has a single base.
const uniqueTradeKey = (league,name,base=bossJewelBases.get(name)) => JSON.stringify([league,name,base]);
const CARD_TRADE_INTERVAL = 60 * 60 * 1000;
const CARD_GAP_INTERVAL = 4 * CARD_TRADE_INTERVAL;
// One upgrade per league. A pending timestamp survives restarts so a
// partially completed pass resumes without rechecking its fresh quotes.
const cardCacheLeagues = new Map();
function cardPriceStart(complete=false) {
  const league=leagueId();
  if (!league) return Infinity;
  const key="sse-poe2-card-prices-v2:"+league;
  if (!cardCacheLeagues.has(league) || (complete && cardCacheLeagues.get(league))) {
    let start=complete ? 0 : Date.now();
    try {
      const saved=localStorage.getItem(key);
      if (!complete && saved==="ready") start=0;
      else if (!complete && Number.isSafeInteger(+saved) && +saved>0 && +saved<=start) start=+saved;
      else localStorage.setItem(key,complete ? "ready" : String(start));
    } catch { /* Keep the current session's progress. */ }
    cardCacheLeagues.set(league,start);
  }
  return cardCacheLeagues.get(league);
}
function cardCacheReady(complete=false) {
  return cardPriceStart(complete)===0;
}
let cardPriceRevision = 0;
const cardTradeChecks = new Map();
function knownJewel(name,base) {
  return !!base && (bossJewelBases.get(name) === base ||
    (name === "Grand Spectrum" && ["Ruby","Emerald","Sapphire"].includes(base)) ||
    (base === "Diamond" && (name === "Heart of the Well" || name === "Pale Sovereign's Demand")));
}

// Count all Cards requests, including retries, across tabs, leagues and restarts.
// Wait ten seconds between starts and five minutes after the third start.
const CARD_TRADE_STEP = 10000, CARD_TRADE_PAUSE = 5 * 60 * 1000;
const CARD_TRADE_PACE = "sse-poe2-card-trade-pace-v1";
let cardBatch = 0, cardNext = 0;
try {
  const pace = JSON.parse(localStorage.getItem(CARD_TRADE_PACE));
  if (Number.isSafeInteger(pace?.next) && pace.next <= Date.now() + 24 * CARD_TRADE_INTERVAL &&
      [0,1,2].includes(pace.count)) {
    cardNext = pace.next;
    cardBatch = pace.count;
  }
} catch { /* The in-memory limiter still works without local storage. */ }

function setCardPace(next,count) {
  cardNext = next;
  cardBatch = count;
  try {
    localStorage.setItem(CARD_TRADE_PACE,JSON.stringify({count,next}));
  } catch { /* Keep the current session's pace. */ }
}
function recordCardTrade() {
  const now = Date.now();
  const lastStart = cardNext - CARD_TRADE_STEP;
  const count = now-lastStart >= CARD_TRADE_PAUSE ? 1 : (cardBatch+1)%3;
  setCardPace(now+(count ? CARD_TRADE_STEP : CARD_TRADE_PAUSE),count);
}
const cardTradeStart = (automatic = true) => Math.max(cardNext,bossSearchAfter,tradeRate.readyAt || 0,
  automatic ? tradeRate.cardReadyAt || 0 : 0);
const cardQuoteUsable = entry => entry?.amount>0 && ["divine","exalted","chaos","mirror"].includes(entry.unit);
const cardCheckPriced = entry => cardQuoteUsable(entry) && entry.at===entry.checkedAt;
function cardTradeDueAt(entry,gap) {
  // An empty search can retain a historical sale price. Only a recent
  // successful price can clear a missing item for the pack draw.
  if (!entry) return 0;
  if (!gap) return entry.checkedAt+CARD_TRADE_INTERVAL;
  if (entry.checkedAt<cardPriceStart()) return 0;
  return entry.checkedAt + (entry.unlisted || cardCheckPriced(entry) ? CARD_GAP_INTERVAL : CARD_TRADE_PAUSE);
}
function cardTradeDue(item,gap=false) {
  if (activeGame() !== "poe2" || !item || item.bonus) return false;
  const {name,base} = item;
  if (item.type === "Jewels" ? !knownJewel(name,base) : !window.SSEUniqueCatalog?.includes(item)) return false;
  loadUniqueQuotes();
  const entry = cardTradeChecks.get(uniqueTradeKey(leagueId(),name,base));
  return Date.now() >= cardTradeDueAt(entry,gap);
}

function cardUnlisted(item) {
  loadUniqueQuotes();
  return cardTradeChecks.get(uniqueTradeKey(leagueId(),item.name,item.base))?.unlisted === true;
}

function cardTradeQuote(item) {
  if (activeGame() !== "poe2" || item.bonus) return;
  loadUniqueQuotes();
  const quote = cardTradeChecks.get(uniqueTradeKey(leagueId(),item.name,item.base));
  if (cardQuoteUsable(quote)) return quote;
}

function uniqueTradeUrl(url, league) {
  const prefix = "https://www.pathofexile.com/trade2/search/poe2/" + encodeURIComponent(league) + "/";
  return typeof url === "string" && url.startsWith(prefix) && /^[\w-]+$/.test(url.slice(prefix.length)) ? url : "";
}

function loadUniqueQuotes() {
  if (uniqueQuotesLoaded) return;
  uniqueQuotesLoaded = true;
  try {
    const rows = JSON.parse(localStorage.getItem(BOSS_UNID_CACHE) || "[]");
    if (!Array.isArray(rows)) return;
    const now = Date.now();
    for (const row of rows.slice(0,CARD_QUOTE_LIMIT)) {
      if (!row || typeof row.league !== "string" || !row.league.trim()) continue;
      const { league, name, amount, unit, listings, at, checkedAt=at } = row;
      // Older entries were unique by name, before Grand Spectrum was tracked.
      const base = row.base ?? bossJewelBases.get(name);
      // The catalogue loads after the dashboard. Match a stored non-jewel
      // only by its exact league, name and base when the card is available.
      if (!knownJewel(name,base) && (row.unique !== true || typeof name !== "string" || !name ||
          typeof base !== "string" || !base || name.length > 100 || base.length > 100)) continue;
      if (!Number.isSafeInteger(checkedAt) || checkedAt <= 0 || checkedAt > now) continue;
      const key = uniqueTradeKey(league,name,base);
      if ((cardTradeChecks.get(key)?.checkedAt || 0) >= checkedAt) continue;
      const flags = row.unlisted === true ? {unlisted:true} : row.confirmDue === true ? {confirmDue:true} : {};
      if (amount == null && at == null) {
        if (flags.unlisted || flags.confirmDue || now-checkedAt < CARD_GAP_INTERVAL) cardTradeChecks.set(key,{checkedAt,...flags});
        continue;
      }
      if (!Number.isSafeInteger(at) || at <= 0 || at > checkedAt ||
          !Number.isFinite(amount) || amount <= 0 || typeof unit !== "string" || !/^[a-z0-9-]{1,60}$/.test(unit)) continue;
      const quote = {
        amount, unit, at, listings:Number.isSafeInteger(listings) && listings > 0 ? listings : 0,
        url:uniqueTradeUrl(row.url,league)
      };
      cardTradeChecks.set(key,{...quote,checkedAt,...flags});
      // An empty search retains the card price, never a live dashboard listing.
      if (at === checkedAt && now-at < BOSS_UNID_KEEP) uniqueQuotes.set(key,quote);
    }
  } catch { /* A missing or unreadable cache does not block price checks. */ }
}

function saveUniqueQuotes() {
  try {
    const rows = [];
    for (const [key,quote] of cardTradeChecks) {
      const [league,name,base] = JSON.parse(key);
      if (quote.amount || quote.unlisted || quote.confirmDue || Date.now()-quote.checkedAt < CARD_GAP_INTERVAL)
        rows.push({league,name,base,unique:knownJewel(name,base)?undefined:true,...quote});
    }
    rows.sort((a,b)=>b.checkedAt-a.checkedAt);
    localStorage.setItem(BOSS_UNID_CACHE, JSON.stringify(rows.slice(0,CARD_QUOTE_LIMIT)));
  } catch { /* Keep the in-memory prices if the browser store is full. */ }
}

// Pack checks and individual reveals share the same queue and throttle.
const cardTradeQueue = new Map();
function packTradeState(item) {
  loadUniqueQuotes();
  const key = uniqueTradeKey(leagueId(),item.name,item.base);
  const entry = cardTradeChecks.get(key), request = uniqueQuotes.get(key);
  const due = cardTradeDueAt(entry,true);
  if (entry?.unlisted && due > Date.now()) return {unlisted:true,retryAt:due};
  if (due > Date.now() && cardCheckPriced(entry)) return {priced:true,retryAt:due};
  const status = request?.status || (entry ? (cardCheckPriced(entry) ? "Refresh due" : "No listing") : "Queued");
  return {pending:!!request?.pending, queued:cardTradeQueue.has(key), status,
    retryAt:Math.max(due,request?.retryAt || 0), blocked:bossUnidBlocked};
}
function queueCardTrade(item, eligible, gap=false) {
  if (!cardsEnabled() || (!gap && ui.view !== "cards") || !window.chrome?.webview || bossUnidBlocked ||
      window.navigator?.onLine === false || !cardTradeDue(item,gap)) return;
  const league = leagueId(), key = uniqueTradeKey(league,item.name,item.base);
  const previous = uniqueQuotes.get(key);
  if (!league || previous?.pending || previous?.retryAt > Date.now()) return;
  if (cardTradeQueue.has(key) && (!gap || cardTradeQueue.get(key).gap)) return;
  cardTradeQueue.set(key, {league,item,eligible,gap});
  scheduleBossUnids();
}

function cardTradePending(item) {
  const key = uniqueTradeKey(leagueId(),item.name,item.base);
  return cardTradeQueue.has(key) || !!uniqueQuotes.get(key)?.pending;
}

function checkNextCardTrade() {
  for (const [key,{league,item,eligible,gap}] of cardTradeQueue) {
    if ((!gap && ui.view !== "cards") || league !== leagueId() || !cardTradeDue(item,gap) ||
        !eligible(item) || uniqueQuotes.get(key)?.retryAt > Date.now()) {
      cardTradeQueue.delete(key);
      continue;
    }
    // Only the opt-in price pass continues away from the Cards tab.
    if (!gap && (!companionVisible || document.hidden)) continue;
    if (!window.chrome?.webview || window.navigator?.onLine === false) {
      bossUnidTimer = setTimeout(scheduleBossUnids,CARD_TRADE_STEP);
      return true;
    }
    if ([...uniqueQuotes.values()].some(q=>q.pending)) return true;
    const wait = cardTradeStart() - Date.now();
    if (wait > 0 || ui.inspect || ui.tradePreviewOpen) {
      bossUnidTimer = setTimeout(scheduleBossUnids,Math.max(1000,wait));
      return true;
    }
    cardTradeQueue.delete(key);
    void checkUniqueTrade(item,true,true,gap); // Completion schedules the next distinct card.
    return true;
  }
}

// Keep the Cards queue paced. Dashboard jewels only check on an explicit click.
function scheduleBossUnids() {
  clearTimeout(bossUnidTimer);
  if (cardTradeQueue.size) {
    if (!cardsEnabled() || bossUnidBlocked) cardTradeQueue.clear();
    else if (checkNextCardTrade()) return;
  }
}

function jewelPriceRow(name) {
  const league = leagueId();
  loadUniqueQuotes();
  const quote = uniqueQuotes.get(uniqueTradeKey(league,name));
  const description = "Unidentified " + name + " · " + league;
  const check = 'data-jewel-check="unid"';
  const price = quote?.amount ? formatAmount(quote.amount,quote.unit) : "";
  const cached = price && (quote.retryAt || Date.now() - quote.at >= BOSS_UNID_TTL);
  const details = (quote?.at ? " · " + quote.listings + " listings · Checked " + new Date(quote.at).toLocaleString() : "") +
    (price && quote.status ? " · " + quote.status : "");
  const label = price || quote?.status || "Check";
  const refresh = `<button type="button" ${check} title="${esc("Refresh " + description)}" aria-label="${esc("Refresh " + description)}">↻</button>`;
  const link = quote?.url && price;
  const title = esc(description + " · Official trade" + (cached ? " · Last known price" : "") + details);
  const icon = price ? itemIconHtml(tradeCurrency(quote.unit).name,"sm") : "";
  const amount = icon ? icon + esc(formatNum(quote.amount)) : esc(label);
  return `<span class="jewel-quote" data-jewel-side="Unid" aria-live="polite" title="${title}">
    <span>Unid</span>
    <button type="button" class="price-chip" ${link ? `data-open-trade="${esc(quote.url)}"` : check}
      ${quote?.pending ? "disabled" : ""} title="${title}"
      aria-label="${esc((link ? "" : "Check trade · ") + description + " · " + label + details)}">${amount}</button>
    ${link && !quote.pending ? refresh : ""}
    ${cached ? "<small>Cached</small>" : ""}
  </span>`;
}

function bossJewelTile(item, meta, marked) {
  if (activeGame() !== "poe2" || !bossJewelBases.has(item.name)) return "";
  // Separate hit targets keep the price and its refresh out of the drop button.
  return `<div class="boss-jewel drop-tile${marked ? " is-on-kill" : ""}" data-jewel="${esc(item.name)}">
    <button class="jewel-drop" data-farm-drop="${esc(item.id)}" type="button" aria-label="${esc("Log " + item.name)}">
      <span class="drop-art" ${itemHoverAttr(item.name)}>${itemIconHtml(item.name, "lg")}</span>
    </button>
    <span class="drop-copy">
      <span class="unique-name">${esc(item.name)}</span>
      <span class="drop-meta">${meta} ${jewelPriceRow(item.name)}</span>
    </span>
  </div>`;
}

function checkBossJewel(name) {
  const base = bossJewelBases.get(name);
  if (!base || ui.view !== "dash" || !getBoss(farmBossId())?.uniques?.some(item => item.name === name)) return;
  return checkUniqueTrade({name,base,type:"Jewels"},false,false);
}

async function checkUniqueTrade(item,automatic,card,gap=false) {
  const {name,base:typeLine} = item;
  const league = leagueId();
  if (!league || activeGame() !== "poe2") return;
  if (card) {
    if (!cardsEnabled() || (!gap && (ui.view !== "cards" || document.hidden)) ||
        !window.chrome?.webview || window.navigator?.onLine === false || !cardTradeDue(item,gap)) return;
    if (automatic && (bossUnidBlocked || ui.inspect || ui.tradePreviewOpen)) return;
    if (automatic && [...uniqueQuotes.values()].some(q=>q.pending)) return;
  }
  loadUniqueQuotes();
  const key = uniqueTradeKey(league,name,typeLine);
  const previous = uniqueQuotes.get(key);
  if (previous?.pending || (card && automatic && previous?.retryAt > Date.now())) return;
  const readyAt = card ? cardTradeStart(automatic) : tradeRate.readyAt;
  if (tradeWaiting() || (card && readyAt > Date.now())) {
    if (automatic) return card ? undefined : scheduleBossUnids();
    showToast("Trade is cooling down. Check again in " + Math.ceil((readyAt - Date.now()) / 1000) + "s.");
    return;
  }
  function paint(quote) {
    uniqueQuotes.set(key, quote);
    if (activeGame() !== "poe2" || leagueId() !== league || ui.view !== "dash") return;
    for (const node of document.querySelectorAll(".drop-grid [data-jewel]")) {
      if (node.dataset.jewel !== name) continue;
      const row = node.querySelector('[data-jewel-side="Unid"]');
      const focused = row?.contains(document.activeElement);
      if (row) row.outerHTML = jewelPriceRow(name);
      if (focused) node.querySelector('[data-jewel-side="Unid"] button')?.focus({preventScroll:true});
    }
  }
  clearTimeout(bossUnidTimer);
  if (card) recordCardTrade();
  bossSearchAfter = Date.now() + 6000;
  // Don't blank a good Unid quote while refreshing it or on a transient failure.
  const last = previous?.amount && Date.now()-previous.at < BOSS_UNID_KEEP ? previous : null;
  paint({...last, pending:true, status:"Checking…"});
  try {
    const jewel = item.type === "Jewels";
    const category = jewel ? "jewel" : tradeCategory(item.type);
    const saved = cardTradeChecks.get(key);
    // A named unique can move to a new base. On a later scheduled attempt
    // search by exact unique name and category, never by an unnamed base.
    // Keep jewel bases strict (e.g. the three different Grand Spectrums).
    const includeOffline = !!(gap && saved && (saved.unlisted || saved.confirmDue || saved.checkedAt !== saved.at));
    const byName = includeOffline && !jewel && category &&
      window.SSEUniqueCatalog.filter(row=>row.name === name).length === 1;
    // The desktop cache also stores empty results for ten minutes, longer
    // than the scheduled retry. Each due gap must actually check trade.
    const result = await tradeFetch(name, league, !automatic || gap, false, {
      game:"poe2", rarity:"Unique", typeLine, exactBase:!byName, category,
      cardPrice:card, cardBackground:card && automatic,
      ...(includeOffline ? {includeOffline:true} : {}),
      ...(jewel ? {unidentified:true} : {}),
    });
    const url = uniqueTradeUrl(result?.url,league);
    // The exact query above pins the unique AND its base. Trade hides the
    // name on unidentified listings, so the desktop can report just "Ruby".
    const hiddenName = jewel && knownJewel(name,typeLine) && result?.name === typeLine &&
      result.league === league && url;
    if (!result || (result.league && result.league !== league) ||
        (result.name && result.name !== name && !hiddenName) || (byName && result.name !== name))
      throw new Error("Unexpected trade response");
    let amount = Number(result.amount);
    let unit = tradeUnit(result.currency);
    if (card && !cardQuoteUsable({amount,unit}) && Array.isArray(result.offers)) {
      // The cheapest offer may use a currency the price table cannot convert.
      // Reuse the first supported offer from this same search without another request.
      for (const offer of result.offers) {
        const price = Number(offer?.amount), currency = tradeUnit(offer?.currency);
        if (!Number.isFinite(price) || !cardQuoteUsable({amount:price,unit:currency})) continue;
        amount = price;
        unit = currency;
        break;
      }
    }
    const priced = Number.isFinite(amount) && amount > 0 && unit;
    if (card && priced && !cardQuoteUsable({amount,unit}))
      throw new Error("Unsupported card currency");
    // A failed search can come back without a query ID. Don't record an
    // empty market unless trade actually completed the search.
    if (!priced && (result.listings > 0 || (gap && !url) || (!card && last && result.url === ""))) throw new Error("No trade response");
    bossUnidBlocked = false;
    const checkedAt = Date.now();
    if (priced) {
      const quote = {amount, unit, url, listings:Number(result.listings) || 0, at:checkedAt};
      const previousPrice = cardTradeChecks.get(key);
      cardTradeChecks.set(key,{...quote,checkedAt});
      if (previousPrice?.unlisted || previousPrice?.amount !== amount || previousPrice?.unit !== unit ||
          (gap && previousPrice?.checkedAt < cardPriceStart())) cardPriceRevision++;
      paint(quote);
    } else {
      // Only a validated, all-seller zero result can take the card out of
      // draws. Keep any earlier quote for copies the player already owns.
      const unlisted = includeOffline && result.confirmedEmpty === true && result.listings === 0 &&
        result.name === name && result.league === league && !!url && !result.offers?.length;
      if (includeOffline && !unlisted) throw new Error("No trade response");
      const change = unlisted ? {unlisted:true,confirmDue:undefined} : gap ? {confirmDue:true} : {};
      cardTradeChecks.set(key,{...cardTradeChecks.get(key),checkedAt,...change});
      if (unlisted && !saved?.unlisted) cardPriceRevision++;
      paint({status:"No listing", retryAt:checkedAt+(unlisted ? CARD_GAP_INTERVAL : gap ? CARD_TRADE_PAUSE : BOSS_UNID_TTL)});
    }
    saveUniqueQuotes();
  } catch (error) {
    if (error?.message === "Trade cooldown") {
      paint({...last, status:"Waiting for trade", retryAt:Math.max(readyAt || 0, tradeRate.readyAt || 0,
        automatic ? tradeRate.cardReadyAt || 0 : 0, Date.now()+1000)});
      return;
    }
    const limited = tradeRateError(error), blocked = tradeBlockedError(error);
    const status = limited ? "Rate limited" : blocked ? "Blocked" :
      /no listings/i.test(error?.message || "") ? "No listing" :
      error?.message === "Unexpected trade response" ? "Listing mismatch" :
      error?.message === "Unsupported card currency" ? "Unsupported currency" :
      /timed out/i.test(error?.message || "") ? "Timed out" : "Trade unavailable";
    if (limited) {
      bossSearchAfter = Math.max(tradeRate.readyAt || 0, Date.now()+(card ? CARD_TRADE_PAUSE : 60000));
      if (card) setCardPace(bossSearchAfter,0);
    }
    if (blocked) bossUnidBlocked = true; // A successful manual check re-enables automatic checks.
    // A timeout is not a four-hour quote. Keep the previous observation
    // intact and let the per-request retry time pace the next gap attempt.
    if (card && !gap && status === "No listing") {
      cardTradeChecks.set(key,{...cardTradeChecks.get(key),checkedAt:Date.now()});
      saveUniqueQuotes();
    }
    paint({...last, status, retryAt:Date.now()+(gap ? CARD_TRADE_PAUSE : BOSS_UNID_TTL)});
  } finally {
    // Publish the price and recompute the draw table before testing the next gap.
    if ((ui.view === "cards" || gap) && leagueId() === league && cardsEnabled()) {
      globalThis.SSEVault?.refresh(!automatic,card && automatic);
      const status = uniqueQuotes.get(key)?.status;
      if (!automatic && card && status) showToast(status + (cardTradeChecks.get(key)?.amount ? " · Keeping the last price" : ""));
    }
    scheduleBossUnids();
  }
}

function renderDash() {
  const farmId = farmBossId();
  const farm = getBoss(farmId);
  const kills = killCount(farmId);
  const counts = dropCounts(farmId);
  const hits = dropHits(farmId);
  const live = liveLog();
  const liveForFarm = live && live.bossId === farmId ? live : null;
  const topBosses = allBosses()
    .map((boss) => ({ boss, kills: killCount(boss.id), value: totalLootValue(logsFor(boss.id)) }))
    .filter((row) => row.kills)
    .sort((a, b) => b.kills - a.kills)
    .slice(0, 6);
  const maxKills = topBosses[0]?.kills || 1;
  const tally = new Map();
  for (const log of state.logs) {
    for (const drop of log.drops || []) {
      const key = drop.name;
      const prev = tally.get(key) || { name: key, qty: 0, divine: 0 };
      prev.qty += drop.qty || 1;
      prev.divine += dropValue(drop);
      tally.set(key, prev);
    }
  }
  const topLoot = [...tally.values()].sort((a, b) => b.divine - a.divine || b.qty - a.qty).slice(0, 8);
  const recent = state.logs.slice(0, 8);
  const onKill = new Set((liveForFarm?.drops || []).map((drop) => drop.uniqueId || drop.name));
  const progress = uniqueProgress(farm);
  const progressPct = progress.total ? Math.round((progress.have / progress.total) * 100) : 0;
  const dropTiles = (farm?.uniques || [])
    .map((item) => {
      const qty = counts[item.id] || 0;
      const meta = `${qty} · ${esc(formatPct(hits[item.id] || 0, kills))}`;
      const jewel = bossJewelTile(item, meta, onKill.has(item.id));
      if (jewel) return jewel;
      const tile = `<button class="drop-tile${onKill.has(item.id) ? " is-on-kill" : ""}" data-farm-drop="${esc(item.id)}" type="button">
        <span class="drop-art" ${itemHoverAttr(item.name)}>${itemIconHtml(item.name, "lg")}</span>
        <span class="drop-copy">
          <span class="unique-name">${esc(item.name)}</span>
          <span class="drop-meta">${meta} ${priceChip(item.name)}</span>
        </span>
      </button>`;
      return tile;
    })
    .join("");
  const canClear = !!(kills || (liveForFarm?.drops || []).length);
  const completeTile = `<div class="farm-complete">
        <div class="metrics">
          <div class="metric"><span>Kills</span><strong>${kills}</strong></div>
          <div class="metric"><span>Uniques</span><strong>${progress.total ? `${progress.have}/${progress.total}` : "—"}</strong></div>
          <div class="metric"><span>Complete</span><strong>${progress.total ? esc(formatPct(progress.have, progress.total)) : "—"}</strong></div>
        </div>
        <div class="progress" aria-hidden="true"><i style="width:${progressPct}%"></i></div>
        <button class="btn danger" data-clear-boss="${esc(farmId)}" ${canClear ? "" : "disabled"} type="button">Clear all</button>
      </div>`;
  return `
    <section class="dash">
      <article class="farm-pad">
        <div class="farm-art" aria-hidden="true">${bossArtHtml(farm, "farm-art-img")}</div>
        <div class="farm-head">
          <div>
            <h2>${esc(farm?.name || "Pick a boss")}</h2>
            ${farm?.area ? `<p class="muted">${esc(farm.area)}</p>` : ""}
          </div>
        </div>
        ${
          liveForFarm && (liveForFarm.drops || []).length
            ? `<div class="live-kill">
                <div>
                  <div class="muted">This kill</div>
                  ${dropPills(liveForFarm.drops, liveForFarm.id)}
                </div>
                <button class="btn gold" data-farm-next type="button">Next kill</button>
              </div>`
            : ""
        }
        <div class="drop-grid">
          ${dropTiles || `<p class="muted" style="grid-column:1/-1">Use ${esc(hotkeys().log)} in-game to log a drop.</p>`}
        </div>
        <div class="farm-foot">
          <div class="farm-foot-end">
            ${completeTile}
            <button class="btn ghost" data-minus="${esc(farmId)}" ${dropUndo.length || (liveForFarm?.drops || []).length || kills ? "" : "disabled"} type="button">Undo</button>
          </div>
        </div>
      </article>
      <div class="dash-grid">
        <article class="panel">
          <h3>Most farmed</h3>
          <div class="bar-list">${
            topBosses.length
              ? topBosses
                  .map(
                    (row) => `<button class="bar-row" data-farm="${esc(row.boss.id)}" type="button">
                      <span>${esc(row.boss.name)}</span>
                      <span class="muted">${row.kills} · ${valueHtml(row.value)}</span>
                      <i style="width:${Math.max(8, (row.kills / maxKills) * 100)}%"></i>
                    </button>`
                  )
                  .join("")
              : `<p class="muted">Log a kill to fill this in.</p>`
          }</div>
        </article>
        <article class="panel">
          <h3>Most valuable drops</h3>
          <div class="bar-list">${
            topLoot.length
              ? topLoot
                  .map(
                    (row) => `<div class="bar-row static">
                      <span class="unique-name">${itemNameHtml(row.name)}</span>
                      <span class="muted">${row.qty} · ${row.divine ? valueHtml(row.divine) : "no price"}</span>
                    </div>`
                  )
                  .join("")
              : `<p class="muted">Loot with a known price will show here.</p>`
          }</div>
        </article>
      </div>
      <article class="panel">
        <h3>Recent kills</h3>
        ${
          recent.length
            ? `<div class="log-list" style="margin-top:10px">${recent
                .map((log) => {
                  const boss = getBoss(log.bossId);
                  const value = logValue(log);
                  return `<div class="log-item">
                    <div class="when">${esc(boss?.name || "Unknown")} · ${esc(formatWhen(log.at))}${value ? " · " + valueHtml(value) : ""}</div>
                    ${dropPills(log.drops, log.id)}
                  </div>`;
                })
                .join("")}</div>`
            : `<p class="muted">Nothing yet. Pick a boss and tap a drop.</p>`
        }
      </article>
    </section>
  `;
}

function ninjaTypes() {
  if (activeGame() === "poe1") return [...new Set([...POE1_EXCHANGE, ...POE1_ITEMS, ...Object.keys(poe1Prices.tables)])];
  return [...NINJA_EXCHANGE, ...NINJA_ITEMS];
}

function selectedEconTypes() {
  if (ui.econAll) return ninjaTypes();
  const allowed = new Set(ninjaTypes());
  const types = (ui.econTypes || []).filter((type) => allowed.has(type));
  return types.length ? types : ["Currency"];
}

function gatherEconRows() {
  const rows = [];
  for (const type of selectedEconTypes()) {
    for (const row of econRows(type)) rows.push(row);
  }
  return rows;
}

function pickEconCat(type) {
  ui.econLimit = 100;
  ui.econAll = false;
  ui.econTypes = [type];
  ui.econType = type;
  rememberEconPlace();
}

function pickEconAll() {
  if (activeGame() === "poe2") ui.econLimit = 100;
  ui.econAll = true;
  rememberEconPlace();
}

function syncEconMode(mode) {
  ui.econMode = mode;
  if (!ui.econAll && selectedEconTypes().length > 1) {
    ui.econTypes = [selectedEconTypes()[0]];
    ui.econType = ui.econTypes[0];
  }
  rememberEconPlace();
}

function dedupeEconItems(rows) {
  const merged = new Map();
  const normalize = (text) => String(text || "").trim().toLowerCase().replace(/\s+/g, " ").replace(/\brunemasted\b/g, "runemastered");
  for (const row of rows) {
    const key = JSON.stringify([normalize(row.name), normalize(row.baseType), !!row.corrupted, Number(row.links) || 0, row.gemLevel, row.gemQuality, Number(row.levelRequired) || 0, normalize(row.variant)]);
    const prev = merged.get(key);
    // Keep the quote and chart ID together, preferring the better-supported row.
    if (!prev || (Number.isFinite(row.divine) && !Number.isFinite(prev.divine)) ||
        (Number.isFinite(row.divine) === Number.isFinite(prev.divine) && (row.listings || 0) > (prev.listings || 0))) {
      merged.set(key, row);
    }
  }
  return [...merged.values()];
}

function econRows(type) {
  const bag = econPrices();
  const poe1 = activeGame() === "poe1";
  const table = bag.tables[type];
  const showLowConfidence = ui.econShowLowConfidence;
  const cacheKey = type + ":" + !!showLowConfidence;
  const cache = poe1 ? poe1EconRowsCache : poe2EconRowsCache;
  const cached = cache.get(cacheKey);
  let rows = cached?.table === table ? cached?.rows : null;
  if (!rows) {
    rows = prepareEconRows(table || [], type, showLowConfidence);
    cache.set(cacheKey, { table, rows });
  }
  if (poe1 && type === "SkillGem" && (ui.gemLevel || ui.gemQuality || ui.gemCorrupt)) {
    rows = rows.filter(row => (!ui.gemLevel || Number(row.gemLevel) === Number(ui.gemLevel)) &&
      (!ui.gemQuality || Number(row.gemQuality || 0) === Number(ui.gemQuality)) &&
      (!ui.gemCorrupt || Boolean(row.corrupted) === (ui.gemCorrupt === "yes")));
  }
  if (!poe1 && type === "UncutGems" && !ui.econAll && ui.uncutGemLevel) {
    rows = rows.filter(row => Number(/\(Level (\d+)\)\s*$/i.exec(row.name)?.[1]) === Number(ui.uncutGemLevel));
  }
  const q = ui.econSearch.trim().toLowerCase();
  if (q) rows = rows.filter(row => `${row.name} ${row.baseType || ""} ${row.variant || ""} ${row.levelRequired || ""}`.toLowerCase().includes(q));
  return rows;
}

function rowLowConfidence(row) {
  if (row?.lowConfidence) return true;
  const poe2 = activeGame() === "poe2";
  const count = poe2 && row?.sampleCount == null ? NaN : Number(row?.sampleCount);
  if (Number.isFinite(count) && count < 5) return true;
  if (poe2 && row?.kind === "item" && row.listings != null) {
    const listings = Number(row.listings);
    // Older caches wrote zero even when the provider omitted listingCount.
    // A genuine reported zero on a new row already sets lowConfidence at ingestion.
    return Number.isFinite(listings) && listings > 0 && listings < 5;
  }
  return false;
}

function prepareEconRows(table, type, showLowConfidence) {
  const rows = table.filter(row => showLowConfidence || !rowLowConfidence(row)).map(row => ({ ...row, type: row.type || type }));
  if (econItemTypes().includes(type)) return dedupeEconItems(rows);
  const merged = new Map();
  for (const row of rows) {
    const key = (row.name || "").toLowerCase();
    if (!key) continue;
    const prev = merged.get(key);
    if (!prev) {
      merged.set(key, row);
      continue;
    }
    prev.listings = Math.max(prev.listings || 0, row.listings || 0);
    if (Number.isFinite(row.divine) && (!Number.isFinite(prev.divine) || row.divine < prev.divine)) {
      prev.divine = row.divine;
      prev.amount = row.amount;
      prev.unit = row.unit;
      if (row.icon) prev.icon = row.icon;
      if (row.ninjaId != null) prev.ninjaId = row.ninjaId;
      if (row.kind) prev.kind = row.kind;
    }
    const prevSpark = sparkPoints(prev.spark?.data).length;
    const nextSpark = sparkPoints(row.spark?.data).length;
    if (nextSpark > prevSpark) prev.spark = row.spark;
  }
  return [...merged.values()];
}

function clusterEconDetail(row) {
  return [row?.baseType, row?.levelRequired ? "Level " + row.levelRequired : "", row?.variant].filter(Boolean).join(" · ");
}

function econListedBase(row, cat) {
  const base = String(row?.baseType || "").trim();
  if (!base || base.includes("|")) return "";
  if (["ValdoMap", "ScryingOrb", "IncursionTemple", "Beast", "Map", "BlightedMap", "BlightRavagedMap", "UniqueMap", "Invitation", "Corpse", "Wombgift", "Flask", "SkillGem", "ImbuedGem", "ClusterJewel", "BaseType"].includes(cat)) return "";
  if (String(row?.name || "").toLowerCase().includes(base.toLowerCase())) return "";
  return base;
}

function econItemTitle(row, cat) {
  const type = cat || row?.type || "";
  const name = row?.name || "";
  if (type === "ImbuedGem") return row?.variant ? `${name}, ${row.variant}` : name;
  if (["SkillGem", "ClusterJewel", "BaseType", "Beast"].includes(type)) return name;
  const parts = [name];
  if (Number(row?.links) > 0) parts.push(`${row.links}L`);
  const variant = String(row?.variant || "").trim();
  if (variant && !/^(?:gen-\d+|atlas)$/i.test(variant)) parts.push(variant);
  const base = econListedBase(row, type);
  if (base) parts.push(base);
  return parts.filter(Boolean).join(", ");
}

function econItemDetail(row, cat) {
  const type = cat || row?.type || "";
  if (type === "ClusterJewel") return clusterEconDetail(row);
  if (type === "SkillGem") {
    const bits = [`Level ${row.gemLevel ?? "—"}`];
    if (row.gemQuality != null && row.gemQuality !== "") bits.push(`${row.gemQuality}% quality`);
    if (row.corrupted) bits.push("corrupted");
    return bits.join(" · ");
  }
  if (type === "BaseType") {
    const level = Number(row.levelRequired);
    const levelText = level >= 86 ? "86+" : level > 0 ? String(level) : "";
    return [levelText, row.variant].filter(Boolean).join(" · ");
  }
  return "";
}

function poe2QuoteLabel(row) {
  const info = ["poe.ninja"];
  if (Number.isFinite(row.marketAt) && row.marketAt > 0) info.push("recorded " + new Date(row.marketAt).toLocaleString());
  if (Number.isSafeInteger(row.sampleCount) && row.sampleCount >= 0) info.push(row.sampleCount + (row.sampleCount === 1 ? " sample" : " samples"));
  // Older caches also used zero for an absent listing count.
  if (row.listings > 0) info.push(row.listings.toLocaleString() + (row.listings === 1 ? " listing" : " listings"));
  if (rowLowConfidence(row)) info.push("Low confidence");
  return info.join(" · ");
}

function econRowHtml(row, type) {
  const cat = type || row.type || ui.econType;
  const spark = row.spark || { data: [], change: activeGame() === "poe2" ? null : 0 };
  const title = econItemTitle(row, cat);
  const detail = econItemDetail(row, cat);
  const open = ui.econChart && ui.econChart.name === row.name && String(ui.econChart.ninjaId) === String(row.ninjaId) && econItemTitle(ui.econChart, ui.econChart.type) === title;
  const extra = [detail || row.baseType || econTypeLabel(cat) || "", row.corrupted && cat !== "SkillGem" ? "corrupted" : "", row.listings ? row.listings.toLocaleString() + " listed" : ""]
    .filter(Boolean)
    .join(" · ");
  const priced = Number.isFinite(row.amount) || Number.isFinite(row.divine);
  const lowConfidence = rowLowConfidence(row);
  const art = gameIcon(row.icon);
  const poe2 = activeGame() === "poe2";
  const info = poe2 ? poe2QuoteLabel(row) : "";
  const label = poe2 ? [title, detail, "7-day overview", info].filter(Boolean).join(", ") : title + ", " + extra;
  return `<button class="econ-row${open ? " is-open" : ""}" type="button"${info ? ` title="${esc(info)}"` : ""} aria-label="${esc(label)}" data-econ-open="${esc(row.name)}" data-econ-id="${esc(String(row.ninjaId ?? ""))}" data-econ-kind="${esc(row.kind || "")}" data-econ-type="${esc(cat)}">
    <span class="econ-art" ${itemHoverAttr(title)}>${art ? `<img class="item-icon" src="${esc(art)}" alt="" draggable="false" onerror="this.remove()" />` : itemIconHtml(title, "", true)}</span>
    <span class="econ-copy">
      <span class="${econItemTypes().includes(cat) ? "unique-name" : "econ-name"}">${esc(title)}</span>${detail ? `<span class="econ-base">${esc(detail)}</span>` : ""}
    </span>
    ${sparkSvg(spark.data, spark.change)}
    ${poe2 ? `<span class="poe2-trend"><small>7d</small>${econTrendHtml(spark)}</span>` : econTrendHtml(spark)}
    <span class="econ-price"${lowConfidence ? ' title="Low confidence: few listings or a provider warning"' : ""}>${lowConfidence ? '<span class="muted" aria-label="Low confidence">≈ </span>' : ""}${priced ? rowValueHtml(row) : "—"}</span>
  </button>${open ? econChartHtml() : ""}`;
}

function econTrendHtml(spark) {
  if (activeGame() === "poe2" && !Number.isFinite(spark.change)) return '<span class="chg flat" title="No reported 7-day change">—</span>';
  if (sparkPoints(spark.data).length < 2) {
    return '<span class="chg flat" title="Not enough data for a 7-day trend">—</span>';
  }
  return changeHtml(spark.change);
}

function rowPriceLabel(row) {
  const divine = Number.isFinite(row?.divine) ? row.divine : toDivine(row?.amount, row?.unit);
  return formatDivine(divine);
}

function cachedItemHistory(row) {
  const cached = econPrices().history?.[`${row.type}:${row.ninjaId}`];
  if (cached && typeof cached.then !== "function" && historyPoints(cached).length >= 2) return cached;
  return null;
}

function itemHistoryNote(row) {
  const unit = row.unit || "exalted";
  const spark = row.spark || { data: [], change: 0 };
  const unitLabel = unit === "exalted" ? "exalted" : unit === "chaos" ? "chaos" : "divine";
  return `<p class="muted">League history in ${unitLabel} · last change ${changeHtml(spark.change)}</p>`;
}

function exchangeHistoryHtml(details, poe1) {
  const pairIds = poe1 ? ["chaos", "divine"] : ["divine", "exalted", "chaos"];
  if (!Array.isArray(details?.pairs)) return "";
  return details.pairs.map((pair) => {
    if (!Array.isArray(pair?.history) || !pairIds.includes(pair.id)) return "";
    const points = new Map();
    for (const sample of pair.history) {
      const timestamp = Date.parse(sample?.timestamp);
      const rate = Number(sample?.rate);
      if (Number.isFinite(timestamp) && Number.isFinite(rate) && rate > 0) {
        points.set(timestamp, { daysAgo: -timestamp / 86400000, value: rate, time: timestamp });
      }
    }
    const plot = historySvg([...points.values()], pair.id);
    return plot ? `<p class="muted">${esc(currencyNameForUnit(pair.id))} exchange history</p>${plot}` : "";
  }).filter(Boolean).join("");
}

function cachedExchangeDetails(row) {
  const poe1 = activeGame() === "poe1";
  const bag = poe1 ? poe1Prices : prices;
  const id = poe1 ? (row.detailsId || row.ninjaId) : row.detailsId;
  if (!id || bag.league !== econLeagueName()) return null;
  const root = poe1 ? "/poe1/api/economy/" : "/poe2/api/economy/";
  const path = root + "exchange/current/details?" + new URLSearchParams({ league: econLeagueName(), type: row.type, id });
  return bag.history[path]?.details || null;
}

function econChartHtml() {
  const row = ui.econChart;
  if (!row) return "";
  const poe1 = activeGame() === "poe1";
  const spark = row.spark || { data: [], change: poe1 ? 0 : null };
  const itemSeries = row.kind === "item" ? cachedItemHistory(row) : null;
  const exchangeDetails = row.kind === "exchange" ? cachedExchangeDetails(row) : null;
  const plot = itemSeries
    ? historySvg(itemSeries, row.unit || "exalted", true)
    : exchangeHistoryHtml(exchangeDetails, poe1);
  const body = plot || (!poe1 && (itemSeries || exchangeDetails) ? '<p class="muted">Not enough price history.</p>' : `<div class="econ-chart-pending"></div>`);
  return `<div class="econ-chart" id="econ-chart">
    <div class="econ-chart-head">
      <div class="econ-chart-title" ${itemHoverAttr(row.name)}>
        ${itemIconHtml(row.name, "lg")}
        <div>
          <h3>${esc(econItemTitle(row, row.type))}</h3>
          <p class="muted">${esc(econItemDetail(row, row.type) || econTypeLabel(row.type) || "")} · ${poe1 ? "7-day trend" : "7-day overview"} ${econTrendHtml(spark)}</p>
        </div>
      </div>
      <button class="btn ghost" data-econ-chart-close type="button">Close</button>
    </div>
    ${poe1 ? "" : `<p class="poe2-guide">${esc(poe2QuoteLabel(row))}<br>The row uses poe.ninja’s 7-day overview. Each chart compares its first and last available prices. Different dates, samples or currency pairs can give a different percentage.</p>`}
    <div id="econ-chart-body">${body}</div>
    ${poe1 && row.kind === "item" ? itemHistoryNote(row) : ""}
    <p class="muted">${esc(rowPriceLabel(row))}</p>
  </div>`;
}

function placeEconChart(anchor) {
  document.getElementById("econ-chart")?.remove();
  document.querySelectorAll(".econ-row.is-open").forEach((el) => el.classList.remove("is-open"));
  if (!ui.econChart) return;
  const id = String(ui.econChart.ninjaId ?? "");
  const button = anchor?.matches?.("[data-econ-open]") ? anchor : [...document.querySelectorAll("[data-econ-open]")].find((el) => el.dataset.econOpen === ui.econChart.name && String(el.dataset.econId ?? "") === id);
  if (!button) return;
  button.classList.add("is-open");
  button.insertAdjacentHTML("afterend", econChartHtml());
  fillEconChart();
}

async function fillExchangeChart(row) {
  const poe1 = activeGame() === "poe1";
  const league = econLeagueName();
  const bag = poe1 ? poe1Prices : prices;
  if (bag.league !== league) return;
  const id = poe1 ? (row.detailsId || row.ninjaId) : row.detailsId;
  if (!id) return;
  const root = poe1 ? "/poe1/api/economy/" : "/poe2/api/economy/";
  const path = root + "exchange/current/details?" + new URLSearchParams({ league, type: row.type, id });
  const cache = bag.history;
  const request = cache[path] ??= ninjaFetch(path);
  if (request.details) return;
  const currentMount = () => ui.econChart === row && activeGame() === (poe1 ? "poe1" : "poe2") && econLeagueName() === league
    ? document.getElementById("econ-chart-body") : null;
  try {
    const details = await request;
    request.details = details;
    const mount = currentMount();
    if (!mount) return;
    if (!Array.isArray(details?.pairs)) throw new Error("Invalid exchange history");
    const charts = exchangeHistoryHtml(details, poe1);
    if (charts) mount.innerHTML = charts;
    else mount.innerHTML = `<p class="muted">Not enough history yet this league.</p>`;
  } catch {
    if (cache[path] === request) delete cache[path];
    const mount = currentMount();
    if (mount) mount.innerHTML = '<p class="muted">Could not load exchange history.</p>';
  }
}

async function fillEconChart() {
  const row = ui.econChart;
  const mount = document.getElementById("econ-chart-body");
  if (!row || !mount) return;
  if (row.kind === "exchange" && (row.detailsId || (activeGame() === "poe1" && row.ninjaId))) {
    return fillExchangeChart(row);
  }
  const poe2 = activeGame() === "poe2";
  const unavailable = '<p class="muted">Price history unavailable.</p>';
  if (row.kind !== "item" || row.ninjaId == null || row.ninjaId === "") {
    if (poe2) mount.innerHTML = unavailable;
    return;
  }
  const key = `${row.type}:${row.ninjaId}`;
  const unit = row.unit || "exalted";
  try {
    const bag = econPrices();
    const cached = bag.history[key];
    if (cached && typeof cached.then !== "function" && historyPoints(cached).length >= 2) return;
    if (!cached) {
      const q = encodeURIComponent(econLeagueName());
      const root = activeGame() === "poe1" ? "/poe1/api/economy/" : "/poe2/api/economy/";
      bag.history[key] = await ninjaFetch(
        `${root}stash/current/item/history?league=${q}&type=${encodeURIComponent(row.type)}&id=${encodeURIComponent(row.ninjaId)}`
      );
    }
    if (ui.econChart !== row || !document.getElementById("econ-chart-body")) return;
    const plot = historySvg(bag.history[key], unit, true);
    if (plot) mount.innerHTML = plot;
    else if (poe2) mount.innerHTML = unavailable;
  } catch {
    if (poe2 && ui.econChart === row) mount.innerHTML = unavailable;
  }
}

function trendChange(row) {
  const n = Number(row?.spark?.change);
  return Number.isFinite(n) ? n : 0;
}

function trendingLists() {
  const rows = gatherEconRows().filter(row => sparkPoints(row.spark?.data).length >= 2 &&
    (activeGame() === "poe1" || Number.isFinite(row.spark.change)));
  const byAbs = (a, b) => Math.abs(trendChange(b)) - Math.abs(trendChange(a)) || a.name.localeCompare(b.name);
  const up = rows.filter((row) => trendChange(row) >= 0.05).sort(byAbs);
  const down = rows.filter((row) => trendChange(row) <= -0.05).sort(byAbs);
  const flat = rows
    .filter((row) => Math.abs(trendChange(row)) < 0.05)
    .sort(
      (a, b) =>
        (Number.isFinite(b.divine) ? b.divine : -1) - (Number.isFinite(a.divine) ? a.divine : -1) ||
        a.name.localeCompare(b.name)
    );
  return { up: up.slice(0, 24), down: down.slice(0, 24), flat: flat.slice(0, 80) };
}

function trendCol(title, rows, empty) {
  return `<article class="econ-trend-col">
    <h3>${esc(title)}${rows.length ? ` · ${rows.length}` : ""}</h3>
    <div class="econ-list">${rows.length ? rows.map((row) => econRowHtml(row, row.type)).join("") : `<p class="muted">${esc(empty)}</p>`}</div>
  </article>`;
}

function renderEcon(page) {
  const bag = econPrices();
  const types = selectedEconTypes();
  ui.econType = types[0] || "Currency";
  const picked = new Set(types);
  const showBases = types.some((type) => econItemTypes().includes(type));
  const chips = [
    `<button class="chip ${ui.econAll ? "is-active" : ""}" data-econ-all type="button">All items</button>`,
    ...ninjaTypes().map(
      (type) =>
        `<button class="chip ${!ui.econAll && picked.has(type) ? "is-active" : ""}" data-econ-cat="${esc(type)}" type="button">${esc(
          econTypeLabel(type)
        )}</button>`
    ),
  ].join("");
  const modes = `<div class="econ-modes">
    <button class="chip ${ui.econMode === "browse" ? "is-active" : ""}" data-econ-mode="browse" type="button">Browse</button>
    <button class="chip ${ui.econMode === "trend" ? "is-active" : ""}" data-econ-mode="trend" type="button">Trending</button>
  </div>`;
  let body = "";
  const haveEcon = Object.keys(bag.tables || {}).length || bag.byName?.size;
  if (bag.status === "loading" && !haveEcon) body = `<p class="muted">Loading prices…</p>`;
  else if (bag.status === "error" && !haveEcon) {
    body = `<p class="muted">Could not load prices${bag.error ? " — " + esc(bag.error) : ""}. Click the dot to refresh.</p>`;
  } else if (ui.econMode === "trend") {
    const { up, down, flat } = trendingLists();
    if (!up.length && !down.length && !flat.length) {
      const empty = activeGame() === "poe2"
        ? "No items with enough 7-day price history."
        : ui.econSearch ? "No matches moving right now." : "No listings in this category yet. Use Check prices in the header.";
      body = `<p class="muted">${empty}</p>`;
    } else {
      const movers = up.length || down.length;
      const scopeLabel = ui.econAll
        ? "all items"
        : types.map((type) => econTypeLabel(type)).join(", ") || "this category";
      body = `${
        movers
          ? `<div class="econ-trend">${trendCol("Rising", up, "Nothing rising.")}${trendCol("Falling", down, "Nothing falling.")}</div>`
          : `<p class="muted">No 7-day price move in ${esc(scopeLabel)} yet. Early-league uniques often sit at 0% until poe.ninja has history.</p>`
      }${
        flat.length
          ? `<div class="econ-trend-flat">
              <h3>Unchanged · ${flat.length}</h3>
              <p class="muted">${activeGame() === "poe2" ? "Less than 0.05% change over 7 days." : "Still listed — just no 7-day spark yet."}</p>
              <div class="econ-list">${flat.map((row) => econRowHtml(row, row.type)).join("")}</div>
            </div>`
          : ""
      }`;
    }
  } else {
    const rows = gatherEconRows().sort(
      (a, b) =>
        (Number.isFinite(b.divine) ? b.divine : -1) - (Number.isFinite(a.divine) ? a.divine : -1) || a.name.localeCompare(b.name)
    );
    if (!rows.length) {
      body = `<p class="muted">${ui.econSearch ? "No matches in this category." : "No listings in this category yet."}</p>`;
    } else {
      const limit = ui.econLimit || 100;
      if (page && limit < rows.length && activeGame() === "poe2") page.rows = rows;
      body = `<div class="econ-list">${rows.slice(0, limit).map((row) => econRowHtml(row, row.type)).join("")}</div>${limit < rows.length ? '<button type="button" class="btn" data-econ-more>Show more</button>' : ""}`;
    }
  }
  const searchHint = ui.econMode === "trend" ? "Search trending…" : ui.econAll ? "Search items…" : "Search this category…";
  const refreshLabel = activeGame() === "poe1" ? "Prices checked every 15 minutes. Click to refresh." : "Prices update hourly. Click to refresh.";
  const poe2 = activeGame() === "poe2";
  const recorded = poe2 ? (bag.cached ? "cached " : "checked ") : bag.cached ? "last recorded " : "";
  const timestamp = bag.fetchedAt ? " · " + recorded + esc(poe2 ? new Date(bag.fetchedAt).toLocaleString() : formatWhen(bag.fetchedAt)) : "";
  return `
    <section class="econ">
      <article class="panel">
        <div class="econ-head">
          <div>
            <div class="econ-title-line"><p class="wealth-kicker">${activeGame() === "poe1" ? "PoE 1" : "PoE 2"}</p><h2>Economy</h2><button class="econ-update" type="button" data-check-prices title="${refreshLabel}" aria-label="${refreshLabel}"><span id="econ-live" class="econ-live-dot" aria-hidden="true"></span></button></div>
            <p class="muted">${esc(bag.league || econLeagueName())}${poe2 ? " · poe.ninja · 7-day overview" : ""}${timestamp}${
              bag.status === "loading" && haveEcon ? " · updating" : ""
            }</p>
          </div>
          <div class="econ-tools">
            ${modes}
            <input id="econ-search" type="search" placeholder="${esc(searchHint)}" value="${esc(ui.econSearch)}" />
            <label title="${activeGame() === "poe1" ? "Include items poe.ninja marks low confidence, under five samples" : "Include provider warnings and quotes with fewer than five samples or item listings"}"><input type="checkbox" data-econ-low-confidence ${ui.econShowLowConfidence ? "checked" : ""}> Show low confidence</label>
          </div>
        </div>
        <div class="filters econ-cats">${chips}</div>
        ${activeGame() === "poe1" && types.length === 1 && types[0] === "SkillGem" ? `<div class="filters">
        <label>Level <input type="number" min="1" max="40" data-gem-filter="gemLevel" value="${esc(ui.gemLevel || "")}" placeholder="Any"></label>
        <label>Quality <input type="number" min="0" max="100" data-gem-filter="gemQuality" value="${esc(ui.gemQuality || "")}" placeholder="Any"></label>
        <label>Corruption <select data-gem-filter="gemCorrupt"><option value="">Any</option><option value="yes" ${ui.gemCorrupt === "yes" ? "selected" : ""}>Corrupted</option><option value="no" ${ui.gemCorrupt === "no" ? "selected" : ""}>Uncorrupted</option></select></label></div>` : ""}
        ${activeGame() === "poe2" && types.length === 1 && types[0] === "UncutGems" ? `<div class="filters">
        <label>Level <input type="number" min="1" max="40" data-gem-filter="uncutGemLevel" value="${esc(ui.uncutGemLevel || "")}" placeholder="Any"></label></div>` : ""}
        ${body}
      </article>
    </section>
  `;
}

function applyImportedState(next) {
  if (!next || typeof next !== "object" || Array.isArray(next)) throw new Error("Invalid file");
  if (Object.hasOwn(next, "sseCardBackup")) return importCardBackup(next);
  // Validate before touching the current session or its saved copy.
  if (!Array.isArray(next.logs)) throw new Error("Backup must contain a loot log");
  for (const key of ["hunted", "customBosses"]) {
    if (next[key] != null && !Array.isArray(next[key])) throw new Error("Invalid " + key);
  }
  for (const key of ["notes", "claimed", "theme", "poe2Cards"]) {
    if (next[key] != null && (typeof next[key] !== "object" || Array.isArray(next[key]))) throw new Error("Invalid " + key);
  }
  for (const log of next.logs) {
    if (!log || typeof log !== "object" || Array.isArray(log) ||
        (log.drops != null && (!Array.isArray(log.drops) || log.drops.some(drop => !drop || typeof drop !== "object" || Array.isArray(drop))))) {
      throw new Error("Invalid loot entry");
    }
  }
  if ((next.customBosses || []).some(boss => !boss || typeof boss !== "object" || Array.isArray(boss) || (boss.uniques != null && (!Array.isArray(boss.uniques) || boss.uniques.some(item => !item || typeof item !== "object"))))) {
    throw new Error("Invalid custom boss");
  }
  validateCardProgress(next.poe2Cards);
  const imported = {
    ...defaultState(),
    ...next,
    // Importing a collection does not opt this device into background activity.
    poe2CardsEnabled: state.poe2CardsEnabled === true,
    logs: next.logs || [],
    hunted: next.hunted || [],
    customBosses: next.customBosses || [],
    notes: next.notes || {},
    claimed: next.claimed || {},
    theme: migrateTheme(next.theme),
  };
  imported.poe2Cards = preservePackClaims(imported.poe2Cards);
  restorePoe1WealthState(imported);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(imported));
  state = imported;
  syncAppScale();
  if (state.activeGame === "poe2" && prices.league !== leagueId()) hydratePriceCache();
  applyTheme();
  render();
}

// Restoring an older backup must not make a spent pack code usable again.
function preservePackClaims(cards) {
  for (const key of ["welcomeClaimed", "tybtClaimed", "boosterBoxClaimed"]) {
    if (state.poe2Cards?.[key]) cards = { ...cards, [key]: true };
  }
  // A restore replaces the wallet and packs. Carry forward only spent
  // code IDs missing from that backup, never a second copy of the payout.
  const current = state.poe2Cards?.rewardClaims;
  if (Array.isArray(current) && current.length) {
    const claims = new Map((cards?.rewardClaims || []).map(row => [row.id, row]));
    for (const row of current) {
      if (validRewardClaim(row) && !claims.has(row.id)) claims.set(row.id, { id: row.id, divines: 0, exalts: 0 });
    }
    cards = { ...cards, rewardClaims: [...claims.values()] };
  }
  return cards;
}

function validateCardProgress(collection) {
  if (collection && ((!Number.isSafeInteger(collection.elapsed ?? 0) || collection.elapsed < 0) ||
      (collection.packMisses != null && (!Number.isInteger(collection.packMisses) ||
        collection.packMisses < 0 || collection.packMisses >= CARD_PACK_ODDS.length)) ||
      (collection.welcomeClaimed != null && typeof collection.welcomeClaimed !== "boolean") ||
      (collection.tybtClaimed != null && typeof collection.tybtClaimed !== "boolean") ||
      (collection.boosterBoxClaimed != null && typeof collection.boosterBoxClaimed !== "boolean") ||
      (collection.rewardClaims != null && (!Array.isArray(collection.rewardClaims) ||
        !collection.rewardClaims.every(validRewardClaim) ||
        new Set(collection.rewardClaims.map(row => row.id)).size !== collection.rewardClaims.length)) ||
      (collection.packs != null && (!Array.isArray(collection.packs) || collection.packs.some(row =>
        !Number.isInteger(row?.uniqueBox?.seed) || row.uniqueBox.seed < 0 || row.uniqueBox.seed >= 4294967296))))) {
    throw new Error("Invalid card progress");
  }
}

// Old kill rewards are real receipts. Move only their card fields to the
// front of the pack queue, in collectionReceipts() order, with no loot logs.
function cardBackupSnapshot(profile) {
  const cards = profile.poe2Cards;
  const legacy = (profile.logs || []).filter(row => row?.uniqueBox);
  if (!cards && !legacy.length) return null;
  validateCardProgress(cards);
  const packs = [...legacy, ...(cards?.packs || [])].map(({ at, uniqueBox }) => ({ at, uniqueBox }));
  const snapshot = { sseCardBackup: 1, poe2Cards: { ...cards, packs } };
  readCardBackup(snapshot);
  return snapshot;
}

function readCardBackup(snapshot) {
  const cards = snapshot?.poe2Cards;
  if (snapshot?.sseCardBackup !== 1 || !Array.isArray(cards?.packs)) throw new Error("Invalid card backup");
  validateCardProgress(cards);
  if ((cards.exchanges != null && !Array.isArray(cards.exchanges)) ||
      (cards.claimedSleeves != null && !Array.isArray(cards.claimedSleeves))) throw new Error("Invalid card history");
  return cards;
}

function requestLocalReset() {
  try {
    if (cardsEnabled()) syncCardClock(true);
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    const backup = cardBackupSnapshot(state) || cardBackupSnapshot(saved);
    window.chrome?.webview?.postMessage({ type: "reset-local-data", cardBackup: backup && JSON.stringify(backup) });
  } catch {
    showToast("Couldn’t read your card collection. Nothing was cleared.");
  }
}

function restoreResetCards(recovery) {
  if (!recovery) return "";
  try {
    // A failed/partial profile reset must not overwrite a surviving save.
    if (localStorage.getItem(STORAGE_KEY) !== null) throw new Error("Existing save");
    const cards = readCardBackup(JSON.parse(recovery.json));
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ poe2Cards: cards }));
    return "Cards restored. Backup saved to " + recovery.path;
  } catch {
    return "Cards couldn’t be restored automatically. Your backup is in " + recovery.path;
  }
}

function importCardBackup(snapshot) {
  const cards = readCardBackup(snapshot);
  if (!confirm("Replace your current collection, packs, wallet and rewards with this card backup? Other SSE data will stay as it is.")) return false;
  // Restoring replaces the card ledger. Strip the old reward from each kill
  // without losing the kill itself or duplicating its cards in the new queue.
  const withoutCards = logs => (logs || []).map(row => {
    if (!row?.uniqueBox) return row;
    const { uniqueBox, ...rest } = row;
    return rest;
  });
  const saved = standaloneBeta ? JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") : state;
  const poe2Cards = preservePackClaims(cards);
  const next = { ...saved, logs: withoutCards(saved.logs), poe2Cards };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  state = standaloneBeta ? { ...state, logs: withoutCards(state.logs), poe2Cards } : next;
  render();
  return true;
}

function samePath(a, b) {
  return String(a || "")
    .replace(/[\\/]+$/, "")
    .toLowerCase() === String(b || "")
    .replace(/[\\/]+$/, "")
    .toLowerCase();
}

function applyBackupInfo(res) {
  if (!res || typeof res !== "object") return;
  backupInfo.folder = res.folder || backupInfo.folder || "";
  backupInfo.downloads = res.downloads || backupInfo.downloads || "";
}

function backupFolderLabel() {
  if (backupInfo.downloads && samePath(backupInfo.folder, backupInfo.downloads)) return "Downloads";
  if (backupInfo.folder) {
    const parts = backupInfo.folder.replace(/[\\/]+$/, "").split(/[\\/]/);
    return parts.at(-1) || backupInfo.folder;
  }
  return "Downloads";
}

let backupBusy = false;

async function withBackupLock(work) {
  if (backupBusy) return;
  backupBusy = true;
  try {
    await work();
  } finally {
    backupBusy = false;
  }
}

async function exportData() {
  const json = JSON.stringify(state, null, 2);
  if (window.chrome?.webview) {
    await withBackupLock(async () => {
      showToast("Saving backup…");
      try {
        const res = await webviewJson({ type: "export", json }, 20000, "save timed out");
        applyBackupInfo(res);
        if (res?.cancelled) {
          showToast("Save cancelled.");
          return;
        }
        showToast(res?.path ? "Backup saved to " + res.path : "Backup saved.");
        if (ui.view === "settings") render();
      } catch (err) {
        showToast("Could not save backup: " + (err.message || "failed"));
      }
    });
    return;
  }
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "still-sane-exile.json";
  a.click();
  URL.revokeObjectURL(url);
  showToast("Backup downloaded.");
}

// Cards only: the same snapshot the reset flow writes, so Import accepts it.
async function exportCardBackup() {
  let json;
  try {
    if (cardsEnabled()) syncCardClock(true);
    const snapshot = cardBackupSnapshot(state);
    if (!snapshot) {
      showToast("There is no card collection to back up yet.");
      return;
    }
    json = JSON.stringify(snapshot, null, 2);
  } catch {
    showToast("Couldn’t read your card collection.");
    return;
  }
  if (window.chrome?.webview) {
    await withBackupLock(async () => {
      showToast("Saving card backup…");
      try {
        const res = await webviewJson({ type: "export", kind: "cards", json }, 20000, "save timed out");
        applyBackupInfo(res);
        if (res?.cancelled) {
          showToast("Save cancelled.");
          return;
        }
        showToast(res?.path ? "Card backup saved to " + res.path : "Card backup saved.");
      } catch (err) {
        showToast("Could not save card backup: " + (err.message || "failed"));
      }
    });
    return;
  }
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "sse-cards.json";
  a.click();
  URL.revokeObjectURL(url);
  showToast("Card backup downloaded.");
}

async function setBackupFolder(where) {
  if (!window.chrome?.webview) {
    showToast("Save location is set in the desktop app.");
    return;
  }
  await withBackupLock(async () => {
    try {
      const res = await webviewJson({ type: "backup-set", where }, 30 * 60 * 1000, "folder dialog timed out");
      if (res?.cancelled) return;
      applyBackupInfo(res);
      showToast("Exports will save to " + backupFolderLabel() + ".");
      if (ui.view === "settings") render();
    } catch (err) {
      showToast("Could not set save folder: " + (err.message || "failed"));
    }
  });
}

async function importBackup() {
  if (window.chrome?.webview) {
    await withBackupLock(async () => {
      showToast("Opening backup…");
      try {
        const res = await webviewJson({ type: "import" }, 30 * 60 * 1000, "open dialog timed out");
        applyBackupInfo(res);
        if (res?.cancelled) {
          showToast("Import cancelled.");
          return;
        }
        const next = typeof res.json === "string" ? JSON.parse(res.json) : res.json;
        if (applyImportedState(next) === false) return;
        showToast(res?.path ? "Imported from " + res.path : "Backup imported.");
      } catch {
        showToast("Could not import that file.");
      }
    });
    return;
  }
  document.getElementById("import-file")?.click();
}

function importData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const next = JSON.parse(reader.result);
      if (standaloneBeta && next?.sseCardBackup !== 1) throw new Error("Expected card backup");
      if (applyImportedState(next) === false) return;
      showToast("Backup imported.");
    } catch {
      showToast("Could not import that file.");
    }
  };
  reader.readAsText(file);
}

function convertMainChecks() {
  const main = convertMain();
  return convertUnits()
    .map(
      (unit) =>
        `<label class="rate-check${unit === main ? " is-on" : ""}" data-convert-main="${esc(unit)}">
          <input type="checkbox" ${unit === main ? "checked" : ""}>
          ${itemIconHtml(currencyNameForUnit(unit), "xs")}
          <span>${esc(unitLabel(unit))}</span>
        </label>`
    )
    .join("");
}

function renderDivineTape() {
  const btn = document.getElementById("rate-pop-btn");
  const card = document.getElementById("rate-pop-card");
  if (!btn || !card) return;
  const main = convertMain();
  const quote = convertQuote();
  const rates = activeRates();
  const checks = `<p class="muted rate-card-note">Item prices use this currency.</p>
    <div class="rate-checks">${convertMainChecks()}</div>`;
  if (!(rates.exaltedPerDivine > 0) && !(rates.chaosPerDivine > 0)) {
    btn.textContent = rates.status === "loading" ? "Rates…" : "Rates";
    card.innerHTML = `
      <div class="rate-card-head">
        <h3>Convert</h3>
      </div>
      ${checks}
      <p class="muted">${
        rates.status === "loading" ? "Checking prices…" : "Check prices in the header to fill conversions."
      }</p>`;
    return;
  }
  const shownQuote = activeGame() === "poe1" && main === "divine" ? "chaos" : quote;
  const oneView = amountFromDivine(amountInDivine(1, main), shownQuote);
  btn.innerHTML = `${itemIconHtml(currencyNameForUnit(main), "xs")}1${unitShort(main)} = ${itemIconHtml(
    currencyNameForUnit(shownQuote),
    "xs"
  )}${esc(formatAmount(oneView, shownQuote))}`;
  const cols = convertUnits();
  const summary = `<div class="rate-line">${itemIconHtml(currencyNameForUnit("divine"), "xs")}<b>1d</b>${allConvertUnits()
    .filter((unit) => unit !== "divine")
    .map(
      (to) =>
        `<span>=</span>${itemIconHtml(currencyNameForUnit(to), "xs")}<b>${esc(
          formatAmount(amountFromDivine(1, to), to)
        )}</b>`
    )
    .join("")}</div>`;
  const rows = convertSteps("divine")
    .map((amount) => {
      return `<tr>
        ${cols
          .map((unit) => `<td>${esc(formatAmount(amountFromDivine(amount, unit), unit))}</td>`)
          .join("")}
      </tr>`;
    })
    .join("");
  card.innerHTML = `
    <div class="rate-card-head">
      <h3>Convert</h3>
    </div>
    ${checks}
    ${summary}
    <table class="rate-table">
      <thead>
        <tr>${cols.map((unit) => `<th>${esc(unitLabel(unit))}</th>`).join("")}</tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>`;
}

function renderStats(show = true) {
  const stats = document.getElementById("stats");
  if (!show) {
    if (!stats.firstChild) return;
    renderStats.generation = (renderStats.generation || 0) + 1;
    destroyRankFx();
    stats.replaceChildren();
    return;
  }
  const html = rankBadgeHtml();
  if (renderStats.html === html && stats.querySelector(".rank-stat")) return;
  renderStats.html = html;
  const isCoin = html.includes("rank-coin");
  const currentCoin = isCoin && stats.querySelector(".rank-coin .rank-icon-stage");
  if (currentCoin && currentCoin.dataset.rank === bossRankProgress().current.id) {
    // Keep the WebGL context, pointer tracking and keyboard focus between unlocks.
    const template = document.createElement("template");
    template.innerHTML = html;
    stats.querySelector(".rank-copy").replaceWith(template.content.querySelector(".rank-copy"));
    return;
  }
  const generation = (renderStats.generation || 0) + 1;
  renderStats.generation = generation;
  destroyRankFx();
  stats.innerHTML = html;
  const mount = () => {
    if (renderStats.generation === generation) mountRankFx();
  };
  const later = typeof requestIdleCallback === "function"
    ? (fn) => requestIdleCallback(fn, { timeout: 1500 })
    : (fn) => setTimeout(fn, 600);
  if (isCoin) mount();
  else later(mount);
}

function renderFilters() {
  document.getElementById("filters").innerHTML = FILTERS.map(
    ([id, label]) =>
      `<button class="chip ${ui.filter === id ? "is-active" : ""}" data-filter="${id}">${label}</button>`
  ).join("");
}

function renderBossCard(boss) {
  const kills = killCount(boss.id);
  const progress = uniqueProgress(boss);
  const progressPct = progress.total ? Math.round((progress.have / progress.total) * 100) : 0;
  const done = progress.total > 0 && progress.have === progress.total;
  const counts = dropCounts(boss.id);
  const pips = (boss.uniques || [])
    .map((item) => {
      const got = (counts[item.id] || 0) > 0;
      return `<span class="drop-pip${got ? " got" : ""}">${itemNameHtml(item.name, "xs")}</span>`;
    })
    .join("");
  const badge = done
    ? `<span class="badge complete">All drops</span>`
    : progress.total
      ? `<span class="badge">${progress.have}/${progress.total}</span>`
      : `<span class="badge muted">No drop table</span>`;
  const artState = progress.total
    ? `<div class="card-art-state${done ? " is-done" : ""}"><b>${progress.have}/${progress.total}</b><span>${done ? "Complete" : esc(formatPct(progress.have, progress.total))}</span></div>`
    : "";
  return `
    <article class="card ${esc(boss.category)}${done ? " is-complete" : ""}" data-open="${esc(boss.id)}">
      <div class="card-art" aria-hidden="true">${bossArtHtml(boss, "card-art-img")}${artState}</div>
      <div class="card-body">
      <div class="card-top">
        <div class="tags">
          <span class="tag">${esc(boss.group || boss.category)}</span>
          ${boss.optional ? `<span class="tag">Optional</span>` : ""}
        </div>
        ${badge}
      </div>
      <div class="card-copy">
        <h3>${esc(boss.name)}</h3>
        <div class="area">${esc(boss.area || "")}</div>
      </div>
      ${
        progress.total
          ? `<div class="drop-pips">${pips}</div>`
          : `<p class="muted">Custom fight — no unique catalog.</p>`
      }
      <div class="metrics">
        <div class="metric"><span>Kills</span><strong>${kills}</strong></div>
        <div class="metric"><span>Uniques</span><strong>${
          progress.total ? `${progress.have}/${progress.total}` : "—"
        }</strong></div>
        <div class="metric"><span>Complete</span><strong>${progress.total ? esc(formatPct(progress.have, progress.total)) : "—"}</strong></div>
      </div>
      ${progress.total ? `<div class="progress" aria-hidden="true"><i style="width:${progressPct}%"></i></div>` : ""}
      </div>
    </article>
  `;
}

function renderBosses() {
  const { list, start, shown, slice } = slideWindow();
  if (!list.length) {
    return `<div class="empty">No bosses match that search.</div>`;
  }
  const boss = slice[0];
  ui.bossId = boss.id;
  const many = list.length > 1;
  const cards = slice
    .map((item, i) => `<div class="boss-slide${i === 0 ? " is-current" : ""}">${renderBossCard(item)}</div>`)
    .join("");
  return `
    <div class="boss-stage-slot">
    <section class="boss-stage" data-count="${shown}" style="${slideVars(shown)}">
      <button class="boss-arrow" data-boss-step="-1" type="button" aria-label="Previous boss" ${many ? "" : "disabled"}><span>‹</span></button>
      <div class="boss-stage-main">
        <div class="boss-stage-track">${cards}</div>
        <p class="muted boss-stage-count">${start + 1} of ${list.length}</p>
      </div>
      <button class="boss-arrow" data-boss-step="1" type="button" aria-label="Next boss" ${many ? "" : "disabled"}><span>›</span></button>
    </section>
    </div>
  `;
}

function renderLogView() {
  if (!state.logs.length) {
    return `<div class="empty">No kills logged yet. Farm from the dashboard, then this catalog fills in.</div>`;
  }
  const items = state.logs
    .map((log) => {
      const boss = getBoss(log.bossId);
      return `
        <article class="log-item">
          <div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start">
            <div>
              <strong>${esc(boss?.name || "Unknown boss")}</strong>
              <div class="when">${esc(formatWhen(log.at))}</div>
            </div>
            <button class="btn danger" data-delete-log="${esc(log.id)}" type="button">Delete</button>
          </div>
          ${dropPills(log.drops, log.id)}
        </article>`;
    })
    .join("");
  const rates = allBosses()
    .map((boss) => {
      const kills = killCount(boss.id);
      if (!kills) return "";
      const counts = dropCounts(boss.id);
      const hits = dropHits(boss.id);
      const rows = [
        ...(boss.uniques || []).map((item) => ({ name: item.name, qty: counts[item.id] || 0, hits: hits[item.id] || 0 })),
        ...extraDrops(boss),
      ];
      if (!rows.length) return "";
      return `
        <article class="log-item">
          <strong>${esc(boss.name)}</strong>
          <div class="when">${kills} kills · loot ${esc(formatPct(lootHit(boss.id), kills))}</div>
          <div class="unique-list" style="margin-top:10px">
            ${rows
              .map(
                (row) => `
              <div class="unique-row compact">
                <div class="unique-name">${itemNameHtml(row.name)}</div>
                ${rateHtml(row.qty, row.hits || 0, kills)}
              </div>`
              )
              .join("")}
          </div>
        </article>`;
    })
    .join("");
  return `
    <h2 class="section-title">Drop rates</h2>
    <p class="muted">Percent is how often it dropped per kill. Two copies on one kill still count as one drop.</p>
    <div class="log-list" style="margin-top:10px">${rates || `<div class="empty">Log kills from the dashboard to see rates.</div>`}</div>
    <h2 class="section-title" style="margin-top:28px">Kill history</h2>
    <div class="log-list" style="margin-top:10px">${items}</div>
  `;
}

const WEALTH_STASHES = [
  { id: "abyss", name: "Abyss", price: "waystone-1" },
  { id: "breach", name: "Breach", price: "waystone-2" },
  { id: "currency", name: "Currency", price: "waystone-3", category: "currency" },
  { id: "delirium", name: "Delirium", price: "waystone-4" },
  { id: "essences", name: "Essences", price: "waystone-5" },
  { id: "expedition", name: "Expedition", price: "waystone-6" },
  { id: "fragments", name: "Fragments", price: "waystone-7" },
  { id: "ritual", name: "Ritual", price: "waystone-8" },
  { id: "socketables", name: "Augments", price: "waystone-9" },
];

function wealthTabName(stash) {
  return "~price 99 " + stash.price;
}

function wealthOn(id) {
  const flags = state.wealthTabs;
  if (!flags || typeof flags !== "object" || !Object.prototype.hasOwnProperty.call(flags, id)) return true;
  return !!flags[id];
}

function poe1TabName(name) {
  const text = String(name ?? "");
  return /^currancy$/i.test(text.trim()) ? "Currency" : text;
}

function savedPoe1Tabs(league) {
  const rows = state.poe1StashTabs?.[league];
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((tab) => Number.isInteger(Number(tab?.index)) && tab?.name)
    .map(normalizePoe1Tab);
}

function normalizePoe1Tab(tab) {
  return {
    index: Number(tab.index), id: String(tab.id || ""), name: poe1TabName(tab.name),
    type: String(tab.type || ""), colour: String(tab.colour || ""), hidden: !!tab.hidden,
  };
}

function poe1TabIndexMap(previous, next) {
  const mapping = new Map();
  const available = new Map(next.map(tab => [tab.index, tab]));
  const match = (tab, replacement) => {
    mapping.set(String(tab.index), String(replacement.index));
    available.delete(replacement.index);
  };
  const byId = new Map(next.filter(tab => tab.id).map(tab => [tab.id, tab]));
  for (const tab of previous) {
    const replacement = byId.get(tab.id);
    if (replacement && available.has(replacement.index)) match(tab, replacement);
  }
  const key = tab => JSON.stringify([tab.type, tab.name.trim().toLowerCase()]);
  for (const tab of previous) {
    if (mapping.has(String(tab.index)) || previous.some(other => other !== tab && key(other) === key(tab))) continue;
    const candidates = next.filter(other => key(other) === key(tab) && !(tab.id && other.id));
    if (candidates.length === 1 && available.has(candidates[0].index)) match(tab, candidates[0]);
  }
  for (const tab of previous) {
    if (mapping.has(String(tab.index))) continue;
    const replacement = available.get(tab.index);
    if (replacement && !(tab.id && replacement.id) &&
      (!tab.type || !replacement.type || tab.type === replacement.type)) match(tab, replacement);
  }
  return mapping;
}

function rememberPoe1Tabs(league, tabs) {
  state.poe1StashTabs = { ...(state.poe1StashTabs || {}), [league]: tabs };
  try { save(); } catch { /* the checks still show this visit */ }
}

function applyPoe1StashTabs(draft, tabs) {
  if (!Array.isArray(tabs)) return;
  const previous = draft.poe1Tabs;
  const next = tabs.filter(tab => Number.isInteger(tab?.index) && tab.index >= 0 && tab.index <= 500 && tab.name)
    .map(normalizePoe1Tab);
  const mapping = previous.length ? poe1TabIndexMap(previous, next) : null;
  const saved = state.poe1StashOn?.[draft.league];
  if (mapping && saved) {
    const moved = Object.fromEntries(Object.entries(saved)
      .filter(([index]) => mapping.has(index))
      .map(([index, tracked]) => [mapping.get(index), tracked]));
    state.poe1StashOn = { ...state.poe1StashOn, [draft.league]: moved };
  }
  draft.poe1Tabs = next;
  draft.tabsAsked = true;
  const tracked = next.filter(tab => poe1StashOn(tab.index));
  if (tracked.length > POE1_WEALTH_TAB_LIMIT) {
    const existing = new Set(mapping?.values());
    const bag = { ...state.poe1StashOn?.[draft.league] };
    const defaults = tracked.filter(tab => !existing.has(String(tab.index)) && !Object.hasOwn(bag, tab.index));
    const room = Math.max(0, POE1_WEALTH_TAB_LIMIT - (tracked.length - defaults.length));
    const overflow = defaults.slice(room);
    if (overflow.length) {
      for (const tab of overflow) bag[tab.index] = false;
      state.poe1StashOn = { ...state.poe1StashOn, [draft.league]: bag };
    }
  }
  const names = new Map(next.map(tab => [String(tab.index), tab.name]));
  draft.slots = draft.slots.filter(slot => {
    const index = mapping ? mapping.get(slot.stash) : slot.stash;
    if (!names.has(index)) return false;
    slot.stash = index;
    slot.stashName = names.get(index);
    return true;
  });
  if (draft.stashFilter) {
    const index = mapping ? mapping.get(draft.stashFilter) : draft.stashFilter;
    draft.stashFilter = names.has(index) ? index : "";
  }
  if (JSON.stringify(next) !== JSON.stringify(savedPoe1Tabs(draft.league))) {
    rememberPoe1Tabs(draft.league, next);
    if (draft.stashReadAt) savePoe1StashSnapshot(draft);
  }
}

function poe1StashUnavailable(tab) {
  return /^(?:map|unique)stash$/i.test(String(tab?.type || "").trim());
}

function poe1StashOn(index) {
  const key = String(index);
  const rows = ui.wealth?.poe1Tabs?.length ? ui.wealth.poe1Tabs : savedPoe1Tabs(wealthLeague());
  const tab = rows.find(tab => String(tab.index) === key);
  if (poe1StashUnavailable(tab)) return false;
  const bag = state.poe1StashOn?.[wealthLeague()];
  if (bag && Object.prototype.hasOwnProperty.call(bag, key)) {
    const value = bag[key];
    return typeof value === "string" ? !/^(?:false|0)$/i.test(value.trim()) && !!value.trim() : !!value;
  }
  return !tab?.hidden;
}

function queuePoe1Tabs(draft) {
  if (!poe1SignedIn || draft.busy || draft.tabsAsked) return;
  if (Array.isArray(draft.poe1Tabs) && draft.poe1Tabs.length) return;
  draft.tabsAsked = true;
  setTimeout(() => { if (draft === wealthDraft()) listPoe1Stashes(); }, 0);
}

const POE1_STASH_ICONS = {
  normalstash: ["Regular", "BlankTabIcon"],
  premiumstash: ["Premium", "PremiumTabIcon"],
  quadstash: ["Quad", "QuadTabIcon"],
  folder: ["Folder", "StashFolderTabIcon"],
  folderstash: ["Folder", "StashFolderTabIcon"],
  currencystash: ["Currency", "CurrencyTabIcon"],
  fragmentstash: ["Fragments", "FragmentTabIcon"],
  divinationcardstash: ["Divination cards", "DivinationTabIcon"],
  mapstash: ["Maps", "MapTabIcon"],
  scarabstash: ["Scarabs"],
  essencestash: ["Essences", "EssenceTabIcon"],
  delvestash: ["Delve", "DelveTabIcon"],
  deliriumstash: ["Delirium", "DeliriumTabIcon"],
  blightstash: ["Blight", "BlightTabIcon"],
  ultimatumstash: ["Ultimatum", "MetamorphTabIcon"],
  metastash: ["Metamorph", "MetamorphTabIcon"],
  metamorphstash: ["Metamorph", "MetamorphTabIcon"],
  gemstash: ["Gems", "GemStash"],
  flaskstash: ["Flasks", "FlaskStash"],
  uniquestash: ["Uniques", "UniqueTabIcon"],
  breachstash: ["Breach", "BreachTabIcon"],
  tradestash: ["Merchant's", "BlankTabIcon"],
};

function poe1StashTabIcon(tab) {
  const type = String(tab.type || "").trim();
  const key = type.toLowerCase();
  const [label, file] = (Object.hasOwn(POE1_STASH_ICONS, key) && POE1_STASH_ICONS[key]) ||
    [type ? type.replace(/Stash$/i, "").replace(/([a-z])([A-Z])/g, "$1 $2") : "Stash"];
  const src = file ? `https://cdn.poedb.tw/image/Art/2DArt/UIImages/InGame/MTX/${file}.webp`
    : key === "scarabstash" && poe1Prices.league === wealthLeague()
      ? gameIcon(poe1Prices.tables.Scarab?.find(row => row.icon)?.icon) : "";
  return `<span class="wealth-tab-icon" role="img" aria-label="${esc((label || "Stash") + " tab")}" title="${esc((label || "Stash") + " tab")}">
    ${src ? `<img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span aria-hidden="true">▤</span>'}</span>`;
}

function poe1StashAccent(tab) {
  return /^[0-9a-f]{6}$/i.test(tab.colour || "") ? ` style="--stash-accent:#${tab.colour}"` : "";
}

function poe1WealthSidebar(draft, tabs, totals) {
  const all = Array.isArray(draft.poe1Tabs) && draft.poe1Tabs.length ? draft.poe1Tabs : tabs;
  const shown = all.filter(tab => poe1StashOn(tab.index ?? tab.id));
  const stashRow = tab => {
    const id = String(tab.index ?? tab.id);
    const value = totals.get(id);
    return `<div class="wealth-stash-row"${poe1StashAccent(tab)}>
      <button type="button" data-wealth-select-tab="${esc(id)}" aria-pressed="${draft.stashFilter === id}">
        <span class="wealth-tab-name">${poe1StashTabIcon(tab)}<span>${esc(tab.name)}</span></span>${value > 0 ? `<small>${esc(wealthAmountText(value, "divine"))}</small>` : ""}
      </button>
    </div>`;
  };
  return `<aside class="panel wealth-stash-sidebar">
    <div class="wealth-stash-heading">
      <h3>Stash tabs</h3>
      <span class="muted">${shown.length}/${POE1_WEALTH_TAB_LIMIT} tracked</span>
    </div>
    <button type="button" class="wealth-all-tabs" data-wealth-select-tab="" aria-pressed="${!draft.stashFilter}">All tabs</button>
    <nav class="wealth-stash-nav" aria-label="Filter items by stash tab">
      ${shown.map(stashRow).join("")}
    </nav>
  </aside>`;
}

function poe1StashReadActions(draft) {
  const retry = poe1StashRetryLabel(draft);
  return `<div class="wealth-read-actions">
    <button type="button" class="btn gold" id="wealth-poe1-read" data-wealth-read-tab ${draft.busy || retry ? "disabled" : ""}>${retry || (draft.busy ? "Reading…" : "Read stash")}</button>
    <button type="button" class="btn ghost" data-poe1-sync-settings="open">Sync settings</button>
    ${poe1SignedIn ? '<span class="muted">Signed in</span>' :
      `<button type="button" class="btn ghost" data-poe1-login ${draft.busy ? "disabled" : ""}>Sign in</button>`}
  </div>`;
}

function renderPoe1SyncSettings(draft) {
  const tabs = draft.poe1Tabs;
  const tracked = tabs.filter(tab => poe1StashOn(tab.index)).length;
  const available = tabs.filter(tab => !poe1StashUnavailable(tab)).length;
  const atLimit = tracked >= POE1_WEALTH_TAB_LIMIT;
  const filteredCards = filteredWealthCardNames(trackedWealthSlots(draft)).length;
  const rows = tabs.map(tab => {
    const unavailable = poe1StashUnavailable(tab);
    const selected = poe1StashOn(tab.index);
    const limitBlocked = !unavailable && !draft.busy && atLimit && !selected;
    return `<label${poe1StashAccent(tab)}${unavailable ? ' class="is-unavailable" title="This tab type is temporarily unavailable for sync"' : ""}>
      <input type="checkbox" data-poe1-stash="${esc(tab.index)}" ${selected ? "checked" : ""} ${draft.busy || unavailable ? "disabled" : ""}${limitBlocked ? ' aria-disabled="true"' : ""}${unavailable ? ` aria-label="${esc(tab.name)} · unavailable for sync"` : ""}>
      <span class="wealth-tab-name">${poe1StashTabIcon(tab)}<span>${esc(tab.name)}</span></span>
    </label>`;
  }).join("");
  return `<section class="wealth-view poe1-wealth wealth-sync-settings">
    <header class="wealth-panel-title">
      <h2>Sync settings</h2>
    </header>
    <div class="wealth-sync-layout">
      <section class="panel wealth-sync-options" aria-label="Sync options">
        <div class="wealth-sync-field">
          <label for="wealth-poe1-league">League</label>
          <select id="wealth-poe1-league" ${draft.busy ? "disabled" : ""}>${leagueOptionsHtml(poe1LeagueChoices(), draft.league)}</select>
        </div>
        <label class="wealth-sync-hourly" title="The first automatic read waits an hour.">
          <input type="checkbox" id="wealth-poe1-hourly-sync" ${poe1HourlyStashEnabled(draft.league) ? "checked" : ""}>
          Hourly stash sync
        </label>
        ${poe1HourlyStashEnabled(draft.league) && poe1SignedIn && tracked > 0 && tracked <= POE1_WEALTH_TAB_LIMIT && !draft.busy && !draft.stashRead && !draft.tabsRetryAt
          ? `<small class="muted">Next hourly sync ${esc(formatWhen(Math.max(Date.now(), poe1NextHourlyStashAt(draft))))}</small>` : ""}
        <div class="wealth-price-options">
          <label for="wealth-min-chaos" title="Uses the total value of each row in the item table">Minimum stack value</label>
          <span><input type="number" id="wealth-min-chaos" min="0" max="1000000000" step="1" value="${esc(poe1WealthMinChaos())}" ${draft.busy ? "disabled" : ""}> Chaos</span>
        </div>
        ${!poe1SignedIn ? `<button type="button" class="btn ghost" data-poe1-login ${draft.busy ? "disabled" : ""}>Sign in</button>` : ""}
        <section class="wealth-sync-card-filters" aria-labelledby="wealth-sync-card-filters-title">
          <div class="wealth-stash-heading">
            <h3 id="wealth-sync-card-filters-title">Card filters</h3>
            <span class="muted">${filteredCards} filtered</span>
          </div>
          <button type="button" class="btn ghost" data-wealth-browse-cards>Browse cards</button>
          <div class="wealth-card-filter-actions">
            <button type="button" class="btn ghost" data-wealth-import-cards aria-label="Import card filters">Import</button>
            <button type="button" class="btn ghost" data-wealth-export-cards aria-label="Export card filters" ${filteredCards ? "" : "disabled"}>Export</button>
          </div>
        </section>
        <button type="button" class="btn ghost" data-poe1-sync-settings="close">Back to Wealth</button>
      </section>
      <section class="panel wealth-sync-tabs">
        <div class="wealth-stash-heading">
          <h3>Stash tabs</h3>
          <span class="muted">${tracked}/${POE1_WEALTH_TAB_LIMIT} tracked · ${tabs.length} total</span>
        </div>
        ${tabs.length ? `<div class="wealth-track-actions">
          <button type="button" class="btn ghost" data-poe1-stash-clear ${draft.busy || !tracked ? "disabled" : ""}>Deselect all</button>
        </div>` : ""}
        ${tracked > POE1_WEALTH_TAB_LIMIT ? `<p class="muted">Untrack ${tracked - POE1_WEALTH_TAB_LIMIT} to reach the ${POE1_WEALTH_TAB_LIMIT}-tab limit.</p>` : ""}
        ${available < tabs.length ? '<p class="muted">Map and Unique Collection tabs are temporarily unavailable.</p>' : ""}
        ${rows ? `<div class="wealth-poe1-tabs">${rows}</div>` : `<p class="muted" role="status">${esc(draft.message || (poe1SignedIn ? "Stash tabs appear after they load." : "Sign in to load your stash tabs."))}</p>`}
      </section>
    </div>
  </section>`;
}

function activeGame() {
  return state.activeGame === "poe1" ? "poe1" : "poe2";
}

function wealthLeague() {
  if (activeGame() === "poe1") {
    const named = String(state.poe1League || "").trim();
    return named || "Standard";
  }
  return leagueId();
}

function wealthDraft() {
  const league = wealthLeague();
  if (ui.wealth?.league !== league) {
    const snapshot = activeGame() === "poe1" ? loadPoe1StashSnapshot(league) : null;
    ui.wealth = {
      league, busy: false,
      message: snapshot ? `Last read ${formatWhen(snapshot.at)} · ${snapshot.slots.length} stacks` : "",
      account: typeof state.wealthAccount === "string" ? state.wealthAccount : "",
      slots: snapshot?.slots || [], find: "", stashFilter: "", setupOpen: false, setupAt: 0,
      poe1Tabs: savedPoe1Tabs(league),
      ...(snapshot ? { completeRead: true, stashReadAt: snapshot.at, awaitingValuation: !snapshot.valued } : {}),
    };
  }
  if (!Array.isArray(ui.wealth.poe1Tabs) || !ui.wealth.poe1Tabs.length) ui.wealth.poe1Tabs = savedPoe1Tabs(league);
  return ui.wealth;
}

function poe1StashSnapshotKey(league) {
  return `${STORAGE_KEY}:poe1-stash:${league}`;
}

function loadPoe1StashSnapshot(league) {
  try {
    const snapshot = JSON.parse(localStorage.getItem(poe1StashSnapshotKey(league)));
    if (Number.isFinite(snapshot?.at) && snapshot.at > 0 && Array.isArray(snapshot.slots) &&
        snapshot.slots.every(slot => typeof slot?.name === "string" && typeof slot.stash === "string")) return snapshot;
  } catch { /* Wealth can still start with an empty list. */ }
  return null;
}

function savePoe1StashSnapshot(draft) {
  try {
    localStorage.setItem(poe1StashSnapshotKey(draft.league), JSON.stringify({
      at: draft.stashReadAt, slots: draft.slots, valued: !draft.awaitingValuation,
    }));
    return true;
  } catch { return false; }
}

function wealthShown(divine) {
  if (activeGame() !== "poe1") return valueHtml(divine);
  if (!Number.isFinite(divine) || !(divine > 0)) return `<span class="muted">unpriced</span>`;
  const chaosRate = poe1WealthChaosRate();
  if (divine >= 1 || !(chaosRate > 0)) return valueFromAmount(divine, "divine");
  return valueFromAmount(divine * chaosRate, "chaos");
}

function poe1BeastNames() {
  if (poe1Prices.beastNames) return poe1Prices.beastNames;
  poe1Prices.beastNames = new Set((poe1Prices.tables?.Beast || []).map(row => priceKey(row.name)).filter(Boolean));
  return poe1Prices.beastNames;
}

function poe1BeastPriceName(slot) {
  const known = poe1BeastNames();
  const base = String(slot?.baseType || "");
  const name = String(slot?.name || "");
  if (base && known.has(priceKey(base))) return base;
  if (name && known.has(priceKey(name))) return name;
  return "";
}

function poe1SlotBeast(slot) {
  return !!slot?.beast || /bestiary/i.test(slot?.icon || "") || !!poe1BeastPriceName(slot);
}

function poe1WealthQuote(slot) {
  if (poe1Prices.league !== wealthLeague()) return null;
  const ultimatum = /^Inscribed Ultimatum$/i.test(slot.name);
  const lookupKey = ultimatum ? poe1UltimatumKey(slot.ultimatum) : priceKey(poe1BeastPriceName(slot) || slot.name);
  if (!lookupKey) return null;
  if (!poe1Prices.wealthIndex) {
    const index = new Map();
    for (const [type, rows] of Object.entries(poe1Prices.tables)) {
      if (!POE1_GENERAL_PRICES.has(type) && type !== "SkillGem" && type !== "InscribedUltimatum" && type !== "Beast") continue;
      for (const row of rows) {
        if (row.lowConfidence || !(row.divine > 0) || !Number.isFinite(row.divine)) continue;
        const key = type === "InscribedUltimatum" ? poe1UltimatumKey(row.ultimatum) : priceKey(row.name);
        if (!key) continue;
        if (!index.has(key)) index.set(key, []);
        index.get(key).push(row);
      }
    }
    poe1Prices.wealthIndex = index;
  }
  const rows = poe1Prices.wealthIndex.get(lookupKey) || [];
  const matched = rows.filter(row => {
    if (ultimatum) return row.type === "InscribedUltimatum";
    if (row.type === "SkillGem") {
      return slot.frameType === 4 && Number(row.gemLevel) === Number(slot.gemLevel)
        && Number(row.gemQuality || 0) === Number(slot.gemQuality || 0) && !!row.corrupted === !!slot.corrupted;
    }
    if (row.type === "Beast") return true;
    if (slot.frameType == null) return true;
    if (row.type === "DivinationCard") return slot.frameType === 6;
    return slot.frameType === 0 || slot.frameType === 5;
  });
  return matched.find(row => row.source !== "poe.watch") || matched[0] || null;
}

function wealthUnit(name, slot) {
  if (namesMatch(name, "Divine Orb")) return 1;
  if (activeGame() === "poe1") {
    const quote = poe1WealthQuote(slot || { name });
    if (slot?.frameType === 6 || quote?.type === "DivinationCard") {
      const pairValue = poe1WealthCardExchangeValue(name);
      if (pairValue != null) return pairValue;
    }
    if (quote) {
      if (quote.type === "DivinationCard" && !poe1CardQuoteSupported(name, quote)) return null;
      const converted = quote.unit
        ? divineWithRates(quote.amount, quote.unit, poe1Prices.exaltedPerDivine, poe1Prices.chaosPerDivine)
        : NaN;
      return Number.isFinite(converted) && converted > 0 ? converted : quote.divine;
    }
    if ((slot?.frameType == null || slot.frameType === 5) && namesMatch(name, "Chaos Orb")) {
      const rate = poe1WealthChaosRate();
      return rate > 0 ? 1 / rate : null;
    }
    return null;
  }
  const divine = hitDivine(lookupPrice(canonicalName(name)));
  return Number.isFinite(divine) && divine > 0 ? divine : null;
}

function poe1WealthCardExchangeValue(name) {
  if (poe1Prices.league !== wealthLeague()) return null;
  const pairs = poe1Prices.cardExchangePairs.get(priceKey(name));
  if (!pairs) return null;
  const now = Date.now();
  const recentValue = pair => {
    const age = now - pair?.timestamp * 1000;
    return pair?.lowConfidence === false && pair.volume > 0 &&
      Number.isFinite(pair.value) && pair.value > 0 && age >= 0 && age <= 24 * 60 * 60 * 1000
      ? pair.value : null;
  };
  const chaos = recentValue(pairs.chaos);
  const divine = recentValue(pairs.divine);
  const rate = poe1Prices.chaosPerDivine;
  if (chaos == null || !(rate > 0)) return divine;
  const converted = chaos / rate;
  return converted < 1 ? converted : divine ?? converted;
}

function importedWealthCard(name) {
  const filters = state.poe1ImportedCardFilters;
  return !!filters && Object.hasOwn(filters, priceKey(name));
}

function ignoredWealth(name, slot) {
  return activeGame() === "poe1" && (state.poe1IgnoredWealth?.includes(name) ||
    (slot && importedWealthCard(name) && isPoe1WealthCard(slot)));
}

function poe1WealthMinChaos() {
  const value = Number(state.poe1WealthMinChaos);
  return Number.isFinite(value) ? Math.max(0, Math.min(1000000000, Math.round(value))) : 0;
}

function isPoe1WealthCard(slot) {
  return slot.frameType === 6 || (slot.frameType == null && poe1WealthQuote(slot)?.type === "DivinationCard");
}

function poe1WealthCardStash(draft) {
  const stash = draft.stashFilter;
  if (!stash) return false;
  const tab = draft.poe1Tabs.find(row => String(row.index) === stash);
  const type = String(tab?.type || "").trim().toLowerCase();
  if (type === "divinationcardstash") return true;
  if (type && !["normalstash", "premiumstash", "quadstash"].includes(type)) return false;
  const stacks = draft.slots.filter(slot => slot.stash === stash);
  return stacks.length > 0 && stacks.every(isPoe1WealthCard);
}

function poe1WealthCardView(draft) {
  return draft.categoryFilter === "DivinationCard" || poe1WealthCardStash(draft);
}

function poe1WealthCardVolume(slot) {
  if (!isPoe1WealthCard(slot)) return undefined;
  if (poe1Prices.league !== wealthLeague()) return null;
  return poe1Prices.cardChaosPerHour.get(priceKey(slot.name)) ?? null;
}

function poe1CardQuoteSupported(name, quote) {
  const volume = poe1Prices.cardChaosPerHour.get(priceKey(name));
  return !rowLowConfidence(quote) && (volume > 0 || (volume == null && quote.kind !== "exchange" && quote.listings >= 5));
}

function filteredWealthCardNames(slots) {
  const names = new Map(Object.entries(state.poe1ImportedCardFilters || {}));
  for (const slot of slots) {
    if (isPoe1WealthCard(slot) && ignoredWealth(slot.name, slot)) {
      names.set(priceKey(slot.name), slot.name);
    }
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b));
}

let wealthCardRewardsTask;
const wealthCardCatalogDataUrl = "https://cdn.jsdelivr.net/npm/@navali/poe1-divination-cards@3.30.0/data";

function loadWealthCardRewards() {
  wealthCardRewardsTask ??= fetch(`${wealthCardCatalogDataUrl}/cards.json`, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(10000),
  }).then(async response => {
    if (!response.ok) throw new Error("Card rewards unavailable");
    const rows = await response.json();
    const text = document.createElement("template");
    const cards = new Map();
    for (const row of rows) {
      if (typeof row?.name !== "string" || !priceKey(row.name)) continue;
      text.innerHTML = String(row.reward_html || row.description || "")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/\[\[File:[^\]]*\]\]/gi, "")
        .replace(/\[\[(?:[^|\]]+\|)?([^\]]+)\]\]/g, "$1");
      const cardRewards = text.content.textContent.split("\n").map(cleanMod).filter(line => line && line !== "—");
      if (!cardRewards.length && row.name === "The Void") cardRewards.push("Reward from a random divination card set");
      const cardCatalogArt = typeof row.art_src === "string" && /^[^/\\]+\.png$/i.test(row.art_src)
        ? `${wealthCardCatalogDataUrl}/images/${encodeURIComponent(row.art_src)}` : "";
      cards.set(priceKey(row.name), { name: row.name, cardSetSize: Number(row.stack_size), cardRewards, cardCatalogArt,
        dropDisabled: row.is_disabled === true });
    }
    return cards;
  }).catch(() => {
    wealthCardRewardsTask = null;
    return null;
  });
  return wealthCardRewardsTask;
}

function wealthCardCatalogEntries(catalog, draft, rewards) {
  const cards = new Map();
  const add = (name, details = {}) => {
    const key = priceKey(name);
    if (!key) return;
    const previous = cards.get(key) || rewards?.get(key);
    cards.set(key, { ...previous, ...details, name, frameType: 6,
      cardSetSize: details.cardSetSize || previous?.cardSetSize,
      cardRewards: details.cardRewards?.length ? details.cardRewards : previous?.cardRewards,
      count: (previous?.count || 0) + (Number(details.count) || 0) });
  };
  for (const [key, row] of catalog || []) {
    if (key.startsWith("card:")) add(row.type);
  }
  if (!cards.size) {
    for (const row of rewards?.values() || []) add(row.name);
  }
  if (poe1Prices.league === draft.league) {
    for (const row of poe1Prices.tables.DivinationCard || []) add(row.name, { icon: row.icon });
  }
  for (const slot of draft.slots) {
    if (isPoe1WealthCard(slot)) add(slot.name, slot);
  }
  for (const name of Object.values(state.poe1ImportedCardFilters || {})) {
    if (!cards.has(priceKey(name))) add(name);
  }
  return [...cards.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function setWealthCatalogCard(name, excluded) {
  if (!excluded) {
    setWealthSelection([name], true, { cards: true });
    return;
  }
  state.poe1ImportedCardFilters = { ...state.poe1ImportedCardFilters, [priceKey(name)]: name };
  savePoe1WealthSelection();
}

async function exportFilteredWealthCards() {
  if (activeGame() !== "poe1") return;
  const draft = wealthDraft();
  const slots = trackedWealthSlots(draft);
  const names = filteredWealthCardNames(slots);
  if (!names.length) return;
  const text = names.join("\r\n") + "\r\n";
  if (window.chrome?.webview) {
    await withBackupLock(async () => {
      try {
        const result = await webviewJson({ type: "wealth-export-cards", text }, 20000, "Saving card filters timed out.");
        showToast(result?.path ? "Card filters saved to " + result.path : "Card filters saved.");
      } catch (error) {
        showToast("Could not save card filters. " + (error.message || ""));
      }
    });
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "sse-filtered-divination-cards.txt";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function importFilteredWealthCards(file) {
  if (activeGame() !== "poe1") return;
  try {
    if (file.size > 256_000) throw new Error("Choose a card list under 256 KB.");
    const text = (await file.text()).trim();
    if (activeGame() !== "poe1") return;
    const names = text.split(/\r\n?|\n/).map(name => name.trim()).filter(Boolean);
    if (!names.length || /^[\[{]/.test(text) || names.some(name => name.length > 160 || /[\u0000-\u001f\u007f\ufffd]/.test(name) || !priceKey(name))) {
      throw new Error("Choose a text file with one card name per line.");
    }
    const filters = { ...state.poe1ImportedCardFilters };
    let added = 0;
    for (const name of names) {
      const key = priceKey(name);
      if (Object.hasOwn(filters, key)) continue;
      filters[key] = name;
      added++;
    }
    if (!added) {
      showToast("These card filters are already saved.");
      return;
    }
    state.poe1ImportedCardFilters = filters;
    if (savePoe1WealthSelection()) showToast(`Imported ${added} card filter${added === 1 ? "" : "s"}.`);
  } catch (error) {
    showToast(error.message || "Could not import card filters.");
  }
}

function setWealthSelection(names, selected, { cards = false } = {}) {
  if (!names.length) return;
  const ignored = new Set(state.poe1IgnoredWealth || []);
  const imported = selected && cards && state.poe1ImportedCardFilters;
  for (const name of names) {
    if (selected) {
      ignored.delete(name);
      if (imported) delete imported[priceKey(name)];
    } else {
      ignored.add(name);
    }
  }
  state.poe1IgnoredWealth = [...ignored];
  savePoe1WealthSelection();
}

function savePoe1WealthSelection() {
  let saved = true;
  try { save(); } catch { saved = false; }
  repaintWealth();
  publishWealthLive();
  if (!saved) showToast("Wealth changes apply until SSE closes. They could not be saved.");
  return saved;
}

function poe1WealthChaosRate() {
  return poe1Prices.league === wealthLeague() ? Number(poe1Prices.chaosPerDivine) || 0 : 0;
}

function belowWealthMinimum(unit, count) {
  if (activeGame() !== "poe1" || unit == null || !(count > 0)) return false;
  const rate = poe1WealthChaosRate();
  return rate > 0 && unit * count * rate + 1e-8 < poe1WealthMinChaos();
}

function trackedWealthSlots(draft) {
  if (activeGame() !== "poe1") return draft.slots;
  const enabled = new Map();
  return draft.slots.filter(slot => {
    const stash = slot.stash;
    if (!enabled.has(stash)) enabled.set(stash, poe1StashOn(stash));
    return enabled.get(stash);
  });
}

function wealthSlotMatches(slot, stash, query) {
  return (!stash || slot.stash === stash) && (priceKey(slot.name).includes(query) || priceKey(slot.baseType).includes(query));
}

function poe1WealthScope() {
  const disabled = Object.keys(state.poe1StashOn?.[wealthLeague()] || {}).filter(id => !poe1StashOn(id)).sort();
  const ignored = [...(state.poe1IgnoredWealth || [])].sort();
  const minimum = poe1WealthMinChaos();
  const scope = [minimum, disabled, ignored];
  const imported = Object.keys(state.poe1ImportedCardFilters || {}).sort();
  if (imported.length) scope.push("imported-card-filters", imported);
  const tracked = poe1WealthTabs().map(tab => tab.index).sort((a, b) => a - b);
  if (tracked.length) scope.push("tracked-tabs", tracked);
  if (minimum > 0) scope.push("stack-value-minimum");
  return JSON.stringify(scope);
}

function wealthHistoryMatches(row, league, scope) {
  if (row?.league !== league) return false;
  return scope == null ? row.poe1Scope == null : (row.poe1Scope || "[0,[],[]]") === scope;
}

function wealthValue(slots, unitForSlot = slot => wealthUnit(slot.name, slot)) {
  let total = 0;
  let unpriced = 0;
  for (const slot of slots) {
    if (ignoredWealth(slot.name, slot)) continue;
    const count = Number(slot.count);
    if (!(count > 0)) continue;
    const price = unitForSlot(slot);
    if (price == null) unpriced++;
    else if (!belowWealthMinimum(price, count)) total += count * price;
  }
  return { total, unpriced };
}

function wealthTotalText(draft) {
  const value = wealthValue(draft.slots);
  if (!prices.byName.size) return "poe.ninja prices are still loading.";
  return formatDivine(value.total) + " divine · poe.ninja" +
    (value.unpriced ? " · " + value.unpriced + " without a price" : "");
}

function syncWealthAuto() {
  if (!window.chrome?.webview) return;
  const saved = activeGame() === "poe2" ? state.wealthAuto?.[leagueId()] : null;
  chrome.webview.postMessage({ type: "wealth-auto-config", config: saved?.enabled ? saved : null });
}

function setWealthAuto(config) {
  const draft = wealthDraft();
  const previous = state.wealthAuto;
  state.wealthAuto = { ...previous, [draft.league]: config };
  try {
    save();
  } catch {
    state.wealthAuto = previous;
    draft.message = "Could not save automatic capture settings.";
    repaintWealth();
    return;
  }
  syncWealthAuto();
  repaintWealth();
}

const CURRENCY_FRAME = { x: 13, y: 171, w: 594, h: 594 };
const CURRENCY_CONTENT = { x: 18, y: 168, w: 582, h: 606 };
const CURRENCY_SLOTS = [
  [50, 209, "Orb of Transmutation"], [108, 209, "Greater Orb of Transmutation"], [164, 209, "Perfect Orb of Transmutation"],
  [240, 208, "Orb of Alchemy"], [301, 209, "Vaal Orb"], [378, 209, "Orb of Annulment"],
  [438, 209, "Lesser Jeweller's Orb"], [495, 209, "Greater Jeweller's Orb"], [550, 208, "Perfect Jeweller's Orb"],
  [47, 271, "Orb of Augmentation"], [107, 271, "Greater Orb of Augmentation"], [161, 272, "Perfect Orb of Augmentation"],
  [240, 272, "Orb of Chance"], [300, 272, "Fracturing Orb"], [368, 271, "Divine Orb"], [554, 271, "Artificer's Orb"],
  [51, 334, "Regal Orb"], [104, 334, "Greater Regal Orb"], [159, 334, "Perfect Regal Orb"],
  [429, 354, "Arcanist's Etcher"], [491, 353, "Armourer's Scrap"], [555, 354, "Blacksmith's Whetstone"],
  [54, 397, "Exalted Orb"], [106, 397, "Greater Exalted Orb"], [163, 397, "Perfect Exalted Orb"],
  [489, 416, "Glassblower's Bauble"], [556, 416, "Gemcutter's Prism"],
  [53, 460, "Chaos Orb"], [101, 461, "Greater Chaos Orb"], [157, 460, "Perfect Chaos Orb"],
  [553, 498, "Scroll of Wisdom"],
  [200, 581, "Transmutation Shard"], [264, 580, "Regal Shard"], [328, 581, "Chance Shard"], [390, 581, "Artificer's Shard"],
];

function stashHue(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const span = max - min;
  if (!max || span / max < 0.25 || max < 52) return -1;
  let hue = max === r ? 60 * (((g - b) / span) % 6)
    : max === g ? 60 * ((b - r) / span + 2)
    : 60 * ((r - g) / span + 4);
  if (hue < 0) hue += 360;
  return Math.min(23, Math.floor(hue / 15));
}

function longestHueRun(hues, offset, stride, count, hue) {
  let best = 0;
  let bestStart = 0;
  let start = -1;
  let end = 0;
  let gap = 0;
  const finish = () => {
    const length = end - start + 1;
    if (length > best) {
      best = length;
      bestStart = start;
    }
  };
  for (let index = 0; index < count; index++) {
    if (hues[offset + index * stride] === hue) {
      if (start < 0) start = index;
      end = index;
      gap = 0;
    } else if (start >= 0 && ++gap > 2) {
      finish();
      start = -1;
      gap = 0;
    }
  }
  if (start >= 0) finish();
  return best ? { start: bestStart, len: best } : null;
}

function findStashPanel(pixels, width, height) {
  const step = Math.max(1, Math.round(Math.min(width, height) / 700));
  const columns = Math.ceil(width / step);
  const rows = Math.ceil(height / step);
  const hues = new Uint8Array(columns * rows);
  hues.fill(255);
  for (let row = 0; row < rows; row++) {
    const y = Math.min(height - 1, row * step);
    for (let column = 0; column < columns; column++) {
      const x = Math.min(width - 1, column * step);
      const index = (y * width + x) * 4;
      const hue = stashHue(pixels[index], pixels[index + 1], pixels[index + 2]);
      if (hue >= 0) hues[row * columns + column] = hue;
    }
  }
  let best = null;
  for (let hue = 0; hue < 24; hue++) {
    const horizontal = [];
    for (let row = 0; row < rows; row++) {
      const run = longestHueRun(hues, row * columns, 1, columns, hue);
      if (run && run.len * step >= 200) horizontal.push({ row, x0: run.start, x1: run.start + run.len - 1 });
    }
    const verticalMemo = new Map();
    const verticalAt = column => {
      if (verticalMemo.has(column)) return verticalMemo.get(column);
      const run = longestHueRun(hues, column, columns, rows, hue);
      verticalMemo.set(column, run);
      return run;
    };
    for (let top = 0; top < horizontal.length; top++) {
      for (let bottom = horizontal.length - 1; bottom > top; bottom--) {
        const upper = horizontal[top];
        const lower = horizontal[bottom];
        const sharesEnd = Math.abs(upper.x0 - lower.x0) <= 4 || Math.abs(upper.x1 - lower.x1) <= 4;
        const overlap = Math.min(upper.x1, lower.x1) - Math.max(upper.x0, lower.x0);
        if (!sharesEnd || overlap < Math.min(upper.x1 - upper.x0, lower.x1 - lower.x0) * 0.6) continue;
        const x = Math.min(upper.x0, lower.x0) * step;
        const w = (Math.max(upper.x1, lower.x1) - Math.min(upper.x0, lower.x0)) * step;
        const y = upper.row * step;
        const h = (lower.row - upper.row) * step;
        if (w < 200 || h < 200 || Math.min(w, h) / Math.max(w, h) < 0.8) continue;
        let vertical = null;
        const center = Math.round(x / step);
        for (let delta = -4; delta <= 4; delta++) {
          const column = Math.max(0, Math.min(columns - 1, center + delta));
          const run = verticalAt(column);
          if (run && (!vertical || run.len > vertical.len)) vertical = run;
        }
        if (!vertical || vertical.len * step < h * 0.8) continue;
        if (!best || w * h > best.w * best.h) best = { x, y, w, h };
      }
    }
  }
  return best;
}

function currencySlotsInFrame(image, frame) {
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  if (!frame) return [];
  const scaleX = frame.w / CURRENCY_FRAME.w;
  const scaleY = frame.h / CURRENCY_FRAME.h;
  const content = {
    x: frame.x + (CURRENCY_CONTENT.x - CURRENCY_FRAME.x) * scaleX,
    y: frame.y + (CURRENCY_CONTENT.y - CURRENCY_FRAME.y) * scaleY,
    w: CURRENCY_CONTENT.w * scaleX,
    h: CURRENCY_CONTENT.h * scaleY,
  };
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  return CURRENCY_SLOTS.flatMap(([cx, cy, name]) => {
    const centerX = content.x + (cx - CURRENCY_CONTENT.x) / CURRENCY_CONTENT.w * content.w;
    const centerY = content.y + (cy - CURRENCY_CONTENT.y) / CURRENCY_CONTENT.h * content.h;
    const box = snapDigitBox(pixels, canvas.width, canvas.height, centerX, centerY, scaleX, scaleY);
    if (!box) return [];
    return [{
      name, count: "",
      x: box.left / canvas.width, y: box.top / canvas.height,
      w: box.width / canvas.width, h: box.height / canvas.height,
    }];
  });
}

function snapDigitBox(pixels, width, height, centerX, centerY, scaleX, scaleY) {
  const reachX = Math.max(14, 22 * scaleX);
  const reachY = Math.max(8, 16 * scaleY);
  const x0 = Math.max(0, Math.floor(centerX - reachX * 0.45));
  const y0 = Math.max(0, Math.floor(centerY - reachY * 0.25));
  const x1 = Math.min(width, Math.ceil(centerX + reachX));
  const y1 = Math.min(height, Math.ceil(centerY + reachY * 1.15));
  const cols = x1 - x0;
  const rows = y1 - y0;
  if (cols < 8 || rows < 6) return null;
  const on = new Uint8Array(cols * rows);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const index = (y * width + x) * 4;
      const max = Math.max(pixels[index], pixels[index + 1], pixels[index + 2]);
      const min = Math.min(pixels[index], pixels[index + 1], pixels[index + 2]);
      if (max >= 168 && max - min <= 40) on[(y - y0) * cols + (x - x0)] = 1;
    }
  }
  const seen = new Uint8Array(on.length);
  let best = null;
  for (let start = 0; start < on.length; start++) {
    if (!on[start] || seen[start]) continue;
    const stack = [start];
    seen[start] = 1;
    let count = 0;
    let minX = cols;
    let minY = rows;
    let maxX = 0;
    let maxY = 0;
    let sumX = 0;
    let sumY = 0;
    while (stack.length) {
      const at = stack.pop();
      const x = at % cols;
      const y = (at / cols) | 0;
      count++;
      sumX += x;
      sumY += y;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= rows) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= cols) continue;
          const next = ny * cols + nx;
          if (!on[next] || seen[next]) continue;
          seen[next] = 1;
          stack.push(next);
        }
      }
    }
    const boxW = maxX - minX + 1;
    const boxH = maxY - minY + 1;
    if (count < 8 || boxH < 4 || boxW < 3 || boxH > reachY * 1.25 || boxW > reachX * 1.7) continue;
    const foundX = x0 + sumX / count;
    const foundY = y0 + sumY / count;
    const dist = Math.hypot((foundX - centerX) / Math.max(scaleX, 0.2), (foundY - centerY) / Math.max(scaleY, 0.2));
    if (!best || dist < best.dist) best = { dist, minX: x0 + minX, minY: y0 + minY, maxX: x0 + maxX, maxY: y0 + maxY };
  }
  if (!best) return null;
  const pad = Math.max(1, Math.round(Math.min(scaleX, scaleY)));
  const left = Math.max(0, best.minX - pad);
  const top = Math.max(0, best.minY - pad);
  const right = Math.min(width, best.maxX + 1 + pad);
  const bottom = Math.min(height, best.maxY + 1 + pad);
  if (right - left < 6 || bottom - top < 5) return null;
  return { left, top, width: right - left, height: bottom - top };
}

async function readFramedCurrency(draft, region) {
  const image = new Image();
  image.src = draft.image;
  await image.decode();
  if (draft !== wealthDraft() || image.src !== draft.image) return;
  const frame = {
    x: region.x * image.naturalWidth,
    y: region.y * image.naturalHeight,
    w: region.w * image.naturalWidth,
    h: region.h * image.naturalHeight,
  };
  if (frame.w < 180 || frame.h < 180) {
    draft.message = "Draw the box around the whole Currency tab, along the colored border.";
    repaintWealth();
    return;
  }
  const found = currencySlotsInFrame(image, frame);
  draft.frameTab = false;
  draft.autoCurrency = found.length > 0;
  draft.slots = found;
  draft.message = found.length
    ? "Reading Currency tab stacks…"
    : "No stack numbers were inside that box. Draw it again along the colored border.";
  if (!found.length) draft.frameTab = true;
  repaintWealth();
  if (found.length) await readWealthCounts();
}

async function markWealthTab(draft, region) {
  const image = new Image();
  image.src = draft.image;
  await image.decode();
  if (draft !== wealthDraft() || image.src !== draft.image) return;
  const { width, height } = draft;
  const x = Math.floor(region.x * width), y = Math.floor(region.y * height);
  const w = Math.floor(region.w * width), h = Math.floor(region.h * height);
  if (w < 40 || w > 600 || h < 24 || h > 300) {
    draft.message = "Mark a region between 40 × 24 and 600 × 300 game pixels.";
    repaintWealth();
    return;
  }
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(image, x, y, w, h, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const signature = [];
  for (let row = 0; row < 16; row++) {
    for (let column = 0; column < 24; column++) {
      const px = Math.floor((2 * column + 1) * w / 48);
      const py = Math.floor((2 * row + 1) * h / 32);
      const i = (py * w + px) * 4;
      signature.push((pixels[i] * 77 + pixels[i + 1] * 150 + pixels[i + 2] * 29) >> 8);
    }
  }

  if (Math.max(...signature) - Math.min(...signature) < 55 ||
      signature.filter(pixel => pixel >= 95).length < 20) {
    draft.message = "Mark a small, clear section of the Currency tab artwork. Include a distinctive bright icon or border and avoid stack numbers.";
    repaintWealth();
    return;
  }
  draft.markTab = false;
  draft.message = "Auto capture enabled. Open the Currency tab again to try it.";
  setWealthAuto({ enabled: true, width, height, x, y, w, h, signature: btoa(String.fromCharCode(...signature)) });
}

function wealthCountText(count) {
  const n = Number(count);
  if (!(n > 0)) return "0";
  if (n >= 1000000) return (n / 1000000).toFixed(n >= 10000000 ? 0 : 1).replace(/\.0$/, "") + "M";
  if (n >= 1000) return (n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, "") + "K";
  return String(Math.round(n));
}

function wealthSamples(draft) {
  const poe1 = activeGame() === "poe1";
  const scope = poe1 ? poe1WealthScope() : null;
  const ignored = poe1 ? new Set(state.poe1IgnoredWealth || []) : null;
  const rows = [];
  const push = (row, includePreviousScopes = false) => {
    if (poe1 && row?.priceArchived) return;
    if (includePreviousScopes ? row?.league !== draft.league : !wealthHistoryMatches(row, draft.league, scope)) return;
    const at = Number(row.at);
    let total = Number(row.total);
    if (!Number.isFinite(at) || !Number.isFinite(total)) return;
    let stashes = Array.isArray(row.stashes) ? row.stashes : [];
    if (poe1 && Array.isArray(row.cardValues)) {
      const changes = new Map();
      for (const entry of row.cardValues) {
        if (!Array.isArray(entry)) continue;
        const [name, stash, value] = entry;
        if (typeof name !== "string" || !Number.isFinite(value)) continue;
        const excluded = ignored.has(name) || (!row.partialCardValues && importedWealthCard(name));
        if ((value > 0) === !excluded) continue;
        total -= value;
        changes.set(stash, (changes.get(stash) || 0) - value);
      }
      if (changes.has(null)) stashes = [];
      else if (changes.size) stashes = stashes.map(stash => ({ ...stash, total: Math.max(0, stash.total + (changes.get(stash.id) || 0)) }));
      total = Math.max(0, total);
    }
    rows.push({ at, total, stashes, ...(poe1 ? { scope: poe1WealthScopeId(row.poe1Scope) } : {}) });
  };
  for (const row of (poe1 ? state.poe1WealthSeries : state.wealthSeries) || []) push(row, poe1);
  for (const row of state.wealthSnapshots || []) push(row);
  if (!poe1) {
    const slots = trackedWealthSlots(draft);
    if (slots.length) push({ at: Date.now(), league: draft.league, total: wealthValue(slots).total, stashes: wealthStashTotals(slots) });
  }
  rows.sort((a, b) => a.at - b.at);
  const out = [];
  for (const row of rows) {
    const prev = out[out.length - 1];
    if (prev && row.at - prev.at < 30000) out[out.length - 1] = row;
    else out.push(row);
  }
  return out;
}

function wealthPerHour(points) {
  if (points.length < 2) return null;
  const last = points[points.length - 1];
  let first = points[0];
  for (let i = points.length - 2; i >= 0; i--) {
    if (last.at - points[i].at >= 3600000) {
      first = points[i];
      break;
    }
  }
  const hours = (last.at - first.at) / 3600000;
  if (hours < 1 / 60) return null;
  return (last.total - first.total) / hours;
}

function poe1WealthPerHour(points) {
  const last = points[points.length - 1];
  if (!last) return null;
  const hour = POE1_HOURLY_STASH_MS;
  const earlyTolerance = 5 * 60000;
  let baseline = null;
  for (let i = points.length - 2; i >= 0; i--) {
    const first = points[i];
    const elapsed = last.at - first.at;
    if (first.scope !== last.scope || elapsed > 2 * hour) break;
    if (elapsed < hour - earlyTolerance) continue;
    if (!baseline || Math.abs(hour - elapsed) < Math.abs(hour - (last.at - baseline.at))) baseline = first;
    if (elapsed >= hour) break;
  }
  return baseline ? (last.total - baseline.total) * hour / (last.at - baseline.at) : null;
}

function poe1WealthRate(points) {
  const last = points.at(-1);
  if (!last || last.scope !== poe1WealthScopeId(poe1WealthScope())) return null;
  return poe1WealthPerHour(points);
}

function wealthDisplayUnit(divine) {
  const chaosRate = activeGame() === "poe1" ? poe1WealthChaosRate() : Number(prices.chaosPerDivine) || 0;
  if (Number.isFinite(divine) && divine > 0 && divine < 1 && chaosRate > 0) return "chaos";
  return "divine";
}

function wealthAmountText(divine, unit) {
  const shown = unit === "chaos" ? amountFromDivine(divine, "chaos") : divine;
  if (!Number.isFinite(shown)) return formatAmount(divine, "divine");
  return formatAmount(shown, unit || "divine");
}

function wealthTotalHtml(divine) {
  const unit = wealthDisplayUnit(divine);
  const amount = unit === "chaos" ? amountFromDivine(divine, "chaos") : divine;
  return valueFromAmount(Number.isFinite(amount) ? amount : 0, unit);
}

function wealthPlotAmount(divine, unit) {
  if (unit !== "chaos") return divine;
  const amount = amountFromDivine(divine, "chaos");
  return Number.isFinite(amount) ? amount : divine;
}

function wealthAxisMax(peak) {
  if (!(peak > 0)) return 1;
  const padded = peak * 1.12;
  const pow = Math.pow(10, Math.floor(Math.log10(padded)));
  const n = padded / pow;
  const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return nice * pow;
}

function poe1WealthAxis(peakDivine, unit) {
  const max = peakDivine > 0 ? wealthPlotAmount(peakDivine + Math.min(25, peakDivine / 2), unit) : 1;
  const target = max / 5;
  const magnitude = 10 ** Math.floor(Math.log10(target));
  const normalized = target / magnitude;
  const multiple = [1, 2, 2.5, 5, 10].reduce((best, candidate) =>
    Math.abs(candidate - normalized) < Math.abs(best - normalized) ? candidate : best);
  const step = multiple * magnitude;
  const intervals = Math.floor(max / step + 1e-9);
  return { step, intervals, max };
}

function wealthRateText(perHour) {
  if (!Number.isFinite(perHour)) return "";
  return `${perHour > 0 ? "+" : ""}${formatAmount(perHour, "divine")}/h`;
}

function wealthTickLabel(at, span) {
  const date = new Date(at);
  if (span >= 36 * 3600000) return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  if (date.getMinutes() === 0) return date.toLocaleTimeString(undefined, { hour: "numeric" });
  return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function wealthPointTitle(point, unit) {
  const when = new Date(point.at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  return wealthAmountText(point.total, unit) + " · " + when;
}

function wealthLiveLabel() {
  const poe1 = activeGame() === "poe1";
  const draft = poe1 ? wealthDraft() : null;
  const rows = poe1 ? wealthSamples(draft) : [];
  for (const row of poe1 ? [] : [...(state.wealthSeries || []), ...(state.wealthSnapshots || [])]) {
    if (!wealthHistoryMatches(row, wealthLeague(), null)) continue;
    const at = Number(row.at);
    const total = Number(row.total);
    if (!Number.isFinite(at) || !Number.isFinite(total)) continue;
    rows.push({ at, total });
  }
  rows.sort((a, b) => a.at - b.at);
  const slots = draft?.completeRead ? trackedWealthSlots(draft) : null;
  const live = slots && poe1WealthPricesReady(draft, slots);
  if (!rows.length && !live) return "";
  const total = live ? wealthValue(slots).total : rows.at(-1).total;
  const perHour = poe1 ? poe1WealthRate(rows) : wealthPerHour(rows);
  const rate = perHour == null ? "" : `   ${wealthRateText(perHour)}`;
  return `Total wealth  ${wealthAmountText(total, wealthDisplayUnit(total))}${rate}`;
}

function publishWealthLive(label) {
  if (!window.chrome?.webview) return;
  chrome.webview.postMessage({ type: "wealth-live", label: label == null ? wealthLiveLabel() : String(label) });
}

function wealthStashTotals(slots, unitForSlot = slot => wealthUnit(slot.name, slot)) {
  const byStash = new Map();
  for (const slot of slots || []) {
    const id = String(slot.stash || "");
    if (!id) continue;
    const count = Number(slot.count);
    const price = ignoredWealth(slot.name, slot) ? 0 : unitForSlot(slot);
    const row = byStash.get(id) || { id, name: poe1TabName(slot.stashName || "Stash"), total: 0 };
    if (count > 0 && price != null && !belowWealthMinimum(price, count)) row.total += count * price;
    if (slot.stashName) row.name = poe1TabName(slot.stashName);
    byStash.set(id, row);
  }
  return [...byStash.values()];
}

function poe1WealthCardValues(slots) {
  const byCard = new Map();
  for (const slot of slots) {
    if (!isPoe1WealthCard(slot)) continue;
    const count = Number(slot.count);
    const unit = wealthUnit(slot.name, slot);
    if (!(count > 0) || !(unit > 0) || belowWealthMinimum(unit, count)) continue;
    const key = JSON.stringify([slot.name, slot.stash]);
    const entry = byCard.get(key) || [slot.name, slot.stash, 0];
    entry[2] += (ignoredWealth(slot.name, slot) ? -1 : 1) * count * unit;
    byCard.set(key, entry);
  }
  return [...byCard.values()].map(([name, stash, value]) => [name, stash, Number(value.toFixed(6))]);
}

function poe1WealthPricesReady(draft, slots) {
  if (!slots.length) return true;
  if (poe1Prices.league !== draft.league || !poe1Prices.fetchedAt || !(poe1Prices.chaosPerDivine > 0)) return false;
  return !slots.some(isPoe1WealthCard) || !!poe1Prices.tables.DivinationCard?.length;
}

function rememberWealthPoint(draft) {
  const poe1 = activeGame() === "poe1";
  const slots = trackedWealthSlots(draft);
  if (poe1 && (!draft.completeRead || !poe1WealthPricesReady(draft, slots))) return false;
  const { total, unpriced } = wealthValue(slots);
  if (!Number.isFinite(total) || (poe1 ? !total && unpriced > 0 : !slots.length)) return false;
  const point = { at: (poe1 && draft.stashReadAt) || Date.now(), league: draft.league, total, stashes: wealthStashTotals(slots) };
  if (poe1) {
    point.poe1Scope = poe1WealthScope();
    point.cardValues = poe1WealthCardValues(slots);
    state.poe1WealthSeries = compactPoe1WealthSeries([point, ...(state.poe1WealthSeries || [])], point.at);
  } else {
    const rows = (Array.isArray(state.wealthSeries) ? state.wealthSeries : [])
      .filter(row => row && Number.isFinite(Number(row.at)) && Number.isFinite(Number(row.total)));
    state.wealthSeries = [point, ...rows].slice(0, 400);
  }
  try { save(); } catch { /* the chart still shows this read */ }
  publishWealthLive();
  return true;
}

function recordPoe1WealthWhenPriced() {
  if (activeGame() !== "poe1") return;
  const draft = wealthDraft();
  if (!draft.awaitingValuation || !rememberWealthPoint(draft)) return;
  draft.awaitingValuation = false;
  if (draft.stashReadAt) savePoe1StashSnapshot(draft);
  if (!draft.busy && draft.message.endsWith(" Waiting for market prices."))
    draft.message = draft.message.slice(0, -" Waiting for market prices.".length);
}

function wealthHourSamples(points, xy) {
  return points.map((point, index) => ({
    x: Number(xy[index][0].toFixed(1)),
    y: Number(xy[index][1].toFixed(1)),
    at: point.at,
    total: point.total,
  }));
}

function wealthHoverMarkup(points, xy, unit, top, base, left, plotW, plotH) {
  const hoverPts = encodeURIComponent(JSON.stringify(wealthHourSamples(points, xy)));
  return `<rect class="wealth-plot" x="${left}" y="${top}" width="${plotW}" height="${plotH}" fill="transparent" data-wealth-unit="${esc(unit)}" data-wealth-pts="${hoverPts}" />`;
}

function wealthCursorHtml() {
  return `<div class="wealth-cursor" hidden><span class="wealth-cursor-dot"></span></div>`;
}

function wealthHistoryLines(line, area, left, height, stashLines = "") {
  if (!line) return "";
  return `<defs><clipPath id="wealth-replay-clip"><rect x="${left - 2}" y="0" width="0" height="${height}" /></clipPath></defs>
    <g class="wealth-history-lines"><path class="wealth-area" d="${area}" /><path class="wealth-line" d="${line}" />${stashLines}</g>`;
}

function wealthChart(points) {
  if (activeGame() !== "poe1") return poe2WealthChart(points);
  const h = 236;
  const left = 78;
  const right = 28;
  const top = 16;
  const bottom = 36;
  const plotH = h - top - bottom;
  const base = top + plotH;
  const latest = points.length ? points[points.length - 1].total : 0;
  const unit = wealthDisplayUnit(latest);
  const amounts = points.map(point => Math.max(0, wealthPlotAmount(point.total, unit)));
  const peak = points.reduce((max, point) => Math.max(max, point.total), 0);
  const { step: valueStep, intervals, max } = poe1WealthAxis(peak, unit);
  const yAt = value => top + (1 - Math.min(value, max) / max) * plotH;
  const t0 = points[0]?.at ?? Date.now();
  const t1 = points[points.length - 1]?.at ?? t0;
  const span = Math.max(t1 - t0, 1);
  const steps = [15, 30, 60, 120, 240, 360, 720, 1440, 2880, 10080, 20160, 40320, 80640].map(minutes => minutes * 60000);
  const minimumStep = span >= 36 * 3600000 ? 86400000 : 0;
  const step = steps.find(candidate => candidate >= minimumStep && span / candidate < 6) || steps.at(-1);
  const w = 720;
  const plotW = w - left - right;
  const xAt = at => points.length < 2 ? left + plotW * 0.5 : left + ((at - t0) / span) * plotW;
  const grid = Array.from({ length: intervals + 1 }, (_, index) => {
    const value = (intervals - index) * valueStep;
    const y = yAt(value);
    return `<line x1="${left}" y1="${y.toFixed(1)}" x2="${w - right}" y2="${y.toFixed(1)}" /><text x="${left - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end">${esc(formatAmount(value, unit))}</text>`;
  }).join("");
  const xy = points.map((point, index) => [xAt(point.at), yAt(amounts[index])]);
  const line = xy.length > 1 ? xy.map((point, index) => `${index ? "L" : "M"}${point[0].toFixed(1)} ${point[1].toFixed(1)}`).join(" ") : "";
  const area = line
    ? `${line} L${xy[xy.length - 1][0].toFixed(1)} ${base.toFixed(1)} L${xy[0][0].toFixed(1)} ${base.toFixed(1)} Z`
    : "";
  const marks = wealthHoverMarkup(points, xy, unit, top, base, left, plotW, plotH);
  const rawTicks = [];
  for (let at = Math.ceil(t0 / step) * step; at <= t1; at += step) rawTicks.push(at);
  if (!rawTicks.length && points.length) rawTicks.push(t0);
  const palette = ["#7eb6d6", "#d07a6a", "#8fbf8f", "#b79ad6", "#d6b07a", "#8fd0c4", "#d68fb0", "#e0d2a0"];
  const stashOrder = [];
  const stashNames = new Map();
  for (const point of points) {
    for (const stash of point.stashes || []) {
      if (!stash?.id || stashNames.has(stash.id)) {
        if (stash?.id && stash.name) stashNames.set(stash.id, poe1TabName(stash.name));
        continue;
      }
      stashNames.set(stash.id, poe1TabName(stash.name || "Stash"));
      stashOrder.push(stash.id);
    }
  }
  const series = [];
  if (!stashOrder.length) series.push({ name: "Total", color: "var(--gold)", values: amounts });
  stashOrder.forEach((id, index) => {
    series.push({
      name: stashNames.get(id) || "Stash",
      color: palette[index % palette.length],
      values: points.map(point => {
        const hit = (point.stashes || []).find(stash => stash.id === id);
        return hit ? Math.max(0, wealthPlotAmount(hit.total, unit)) : null;
      }),
    });
  });
  const stashLines = series.length > 1 ? series.map(row => {
    let move = true;
    const path = row.values.map((value, i) => {
      if (value == null) { move = true; return ""; }
      const command = move ? "M" : "L";
      move = false;
      return command + xAt(points[i].at).toFixed(1) + " " + yAt(value).toFixed(1);
    }).join(" ");
    return `<path d="${path}" fill="none" stroke="${row.color}" />`;
  }).join("") : "";
  const axis = rawTicks.map(at =>
    `<text x="${xAt(at).toFixed(1)}" y="${h - 12}" text-anchor="middle">${esc(wealthTickLabel(at, span))}</text>`
  ).join("");
  return `<div class="wealth-chart-wrap"><svg class="wealth-chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Currency over time">
    <g class="wealth-grid">${grid}</g>
    ${wealthHistoryLines(line, area, left, h, stashLines)}
    ${marks}${axis}
  </svg>${wealthCursorHtml()}<p class="wealth-hover" hidden><span class="wealth-hover-when"></span><span class="wealth-hover-value"></span></p></div>`;
}

const wealthReplays = new WeakMap();

function toggleWealthReplay(button) {
  const running = wealthReplays.get(button);
  if (running) {
    running();
    return;
  }
  const panel = button.closest(".wealth-hero");
  const plot = panel.querySelector(".wealth-plot");
  const points = wealthPlotPoints(plot, true);
  if (points.length < 2) return;
  const clip = panel.querySelector("#wealth-replay-clip rect");
  const lines = panel.querySelector(".wealth-history-lines");
  const label = panel.querySelector(".wealth-replay-label");
  const amount = label.querySelector("[data-wealth-replay-value]");
  const date = label.querySelector("[data-wealth-replay-date]");
  const first = points[0];
  const last = points.at(-1);
  const game = activeGame();
  const started = performance.now();
  let frame;
  let index = 0;
  let shown;

  function stop() {
    cancelAnimationFrame(frame);
    wealthReplays.delete(button);
    panel.classList.remove("is-replaying");
    lines.removeAttribute("clip-path");
    label.hidden = true;
    button.textContent = "Replay";
  }

  function draw(now) {
    if (!button.isConnected || activeGame() !== game) {
      stop();
      return;
    }
    const progress = Math.min(1, Math.max(0, (now - started) / 14000));
    const at = first.at + progress * (last.at - first.at);
    while (index < points.length - 1 && points[index + 1].at <= at) index++;
    const point = points[index];
    clip.setAttribute("width", String(4 + progress * (last.x - first.x)));
    if (point !== shown) {
      amount.innerHTML = wealthTotalHtml(point.total);
      date.textContent = formatWhen(point.at);
      shown = point;
    }
    if (progress < 1) frame = requestAnimationFrame(draw);
    else stop();
  }

  hideWealthPlotHover(plot);
  wealthReplays.set(button, stop);
  panel.classList.add("is-replaying");
  lines.setAttribute("clip-path", "url(#wealth-replay-clip)");
  label.hidden = false;
  button.textContent = "Stop replay";
  draw(started);
}

function poe2WealthChart(points) {
  const w = 720;
  const h = 236;
  const left = 78;
  const right = 22;
  const top = 16;
  const bottom = 36;
  const plotW = w - left - right;
  const plotH = h - top - bottom;
  const base = top + plotH;
  const latest = points.length ? points[points.length - 1].total : 0;
  const unit = wealthDisplayUnit(latest);
  const amounts = points.map(point => Math.max(0, wealthPlotAmount(point.total, unit)));
  const max = wealthAxisMax(amounts.length ? Math.max(...amounts) : 0);
  const yAt = value => top + (1 - value / max) * plotH;
  const t0 = points[0]?.at ?? Date.now();
  const t1 = points[points.length - 1]?.at ?? t0;
  const span = Math.max(t1 - t0, 1);
  const xAt = at => points.length < 2 ? left + plotW * 0.5 : left + ((at - t0) / span) * plotW;
  const grid = [1, 0.5, 0].map(step => {
    const value = max * step;
    const y = yAt(value);
    return `<line x1="${left}" y1="${y.toFixed(1)}" x2="${w - right}" y2="${y.toFixed(1)}" /><text x="${left - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end">${esc(formatAmount(value, unit))}</text>`;
  }).join("");
  const xy = points.map((point, index) => [xAt(point.at), yAt(amounts[index])]);
  const line = xy.length > 1 ? xy.map((point, index) => `${index ? "L" : "M"}${point[0].toFixed(1)} ${point[1].toFixed(1)}`).join(" ") : "";
  const area = line
    ? `${line} L${xy[xy.length - 1][0].toFixed(1)} ${base.toFixed(1)} L${xy[0][0].toFixed(1)} ${base.toFixed(1)} Z`
    : "";
  const marks = wealthHoverMarkup(points, xy, unit, top, base, left, plotW, plotH);
  const minute = 60000;
  const steps = [15, 30, 60, 120, 180, 360, 720, 1440, 2880, 10080, 43200].map(count => count * minute);
  let step = steps[steps.length - 1];
  for (const candidate of steps) {
    if (span / candidate <= 5) { step = candidate; break; }
  }
  const rawTicks = [t0];
  for (let at = Math.ceil(t0 / step) * step; at < t1 - step * 0.2; at += step) rawTicks.push(at);
  if (points.length > 1) rawTicks.push(t1);
  const ticks = [];
  for (const at of rawTicks) {
    const x = xAt(at);
    const prev = ticks[ticks.length - 1];
    if (prev && Math.abs(x - prev.x) < 84 && at !== t1) continue;
    if (prev && at === t1 && Math.abs(x - prev.x) < 84) ticks.pop();
    ticks.push({ at, x });
  }
  const axis = ticks.map((tick, index) => {
    const anchor = ticks.length === 1 ? "middle" : index === 0 ? "start" : index === ticks.length - 1 ? "end" : "middle";
    const x = anchor === "start" ? Math.max(left, tick.x) : anchor === "end" ? Math.min(w - right, tick.x) : tick.x;
    return `<text x="${x.toFixed(1)}" y="${h - 12}" text-anchor="${anchor}">${esc(wealthTickLabel(tick.at, span, step))}</text>`;
  }).join("");
  return `<div class="wealth-chart-wrap"><svg class="wealth-chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Currency over time">
    <g class="wealth-grid">${grid}</g>
    ${wealthHistoryLines(line, area, left, h)}
    ${marks}${axis}
  </svg>${wealthCursorHtml()}<p class="wealth-hover" hidden><span class="wealth-hover-when"></span><span class="wealth-hover-value"></span></p></div>`;
}

function wealthDonut(parts, activeCategory = null) {
  const priced = parts.filter(part => part.value > 0);
  const total = priced.reduce((sum, part) => sum + part.value, 0);
  if (!(total > 0)) return `<p class="muted">No priced stacks yet.</p>`;
  const unit = wealthDisplayUnit(total);
  const colors = ["#c8a45a", "#7eb6d6", "#d07a6a", "#8fbf8f", "#b79ad6", "#d6b07a", "#8fd0c4", "#d68fb0", "#a8b0c0"];
  let cursor = 0;
  const stops = priced.map((part, index) => {
    const start = cursor;
    cursor += part.value / total * 100;
    return `${colors[index % colors.length]} ${start.toFixed(2)}% ${cursor.toFixed(2)}%`;
  }).join(", ");
  const legend = priced.map((part, index) => {
    const label = `<i style="background:${colors[index % colors.length]}"></i><b>${esc(part.name)}</b> <span>${esc(wealthAmountText(part.value, unit))}</span>`;
    return activeCategory == null ? `<li>${label}</li>` : `<li><button type="button" data-wealth-category="${esc(part.key)}"
      aria-pressed="${activeCategory === part.key}" title="Show contributing items in the table">${label}</button></li>`;
  }).join("");
  return `<div class="wealth-break"><div class="wealth-donut" style="background:conic-gradient(${stops})"><span>${esc(wealthAmountText(total, unit))}</span></div><ul class="wealth-legend">${legend}</ul></div>`;
}

function poe1WealthCategory(slot) {
  if (poe1SlotBeast(slot)) return poe1WealthQuote(slot)?.type || "Beast";
  if (/^Inscribed Ultimatum$/i.test(slot.name)) return "InscribedUltimatum";
  return poe1WealthQuote(slot)?.type || "Currency";
}

const WEALTH_HISTORY_PERIODS = [1, 3, 7];

function wealthCardRewardLines(slot) {
  return (slot.cardRewards || []).flatMap(text => text.split(/\r?\n/))
    .map(text => cleanMod(text.replace(/<+[^<>]*>+|[{}]/g, ""))).filter(Boolean);
}

function wealthCardTipHtml(slot) {
  const art = gameIcon(slot.icon);
  const rewards = wealthCardRewardLines(slot);
  const setSize = slot.cardSetSize;
  return `<div class="item-tip-card" role="tooltip">
    <div class="item-tip-head">
      ${art ? `<img class="item-icon lg" src="${esc(art)}" alt="">` : itemIconHtml(slot.name, "lg")}
      <div>
        <div class="item-tip-name">${esc(slot.name)}</div>
        <div class="item-tip-base">Divination card${setSize > 0 ? ` · ${esc(setSize)} in a set` : ""}</div>
      </div>
    </div>
    ${rewards.length ? rewards.map(text => `<div class="item-tip-mod">${esc(text)}</div>`).join("") :
      '<div class="item-tip-descr">Reward details unavailable.</div>'}
  </div>`;
}

function wealthCardCatalogArt(card) {
  const name = card.name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const known = String(card.cardArtFilename || "").replace(/\.png$/i, "");
  const filename = /^[a-z0-9_-]+$/i.test(known) ? known : name.split(/\s+/).map(word => {
    const clean = word.replace(/[^a-z0-9]/gi, "");
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  }).join("");
  return filename ? `https://web.poecdn.com/image/divination-card/${filename}.png` : "";
}

function wealthCardCatalogTile(card) {
  const excluded = ignoredWealth(card.name, card);
  const value = wealthUnit(card.name, card);
  const owned = wealthCountText(card.count);
  const progress = card.cardSetSize > 0 ? `${owned}/${card.cardSetSize} owned` : `${owned} owned`;
  const art = wealthCardCatalogArt(card) || card.cardCatalogArt;
  const rewards = wealthCardRewardLines(card);
  const searchText = priceKey([card.name, ...rewards].join(" "));
  return `<article class="wealth-catalog-tile" data-search="${esc(searchText)}"${card.dropDisabled ? " data-drop-disabled" : ""}>
    <div class="wealth-catalog-face">
      <h3>${esc(card.name)}</h3>
      <div class="wealth-catalog-art">
        ${art ? `<img src="${esc(art)}" alt="" loading="lazy" decoding="async"${card.cardCatalogArt && card.cardCatalogArt !== art ? ` data-fallback-src="${esc(card.cardCatalogArt)}"` : ""}>` : ""}
        <span class="wealth-catalog-art-unavailable">Artwork unavailable</span>
        <span class="wealth-catalog-owned">${esc(progress)}</span>
      </div>
      ${rewards.length ? `<p class="wealth-catalog-reward">${rewards.map(line => `<span>${esc(line)}</span>`).join("")}</p>` : ""}
    </div>
    <footer class="wealth-catalog-footer">
      ${value > 0 ? `<span class="wealth-catalog-price" title="Estimated market price per card">${wealthShown(value)} each</span>` : '<span>Unpriced</span>'}
    </footer>
    <button type="button" class="wealth-catalog-action" data-wealth-catalog-card="${esc(card.name)}"
      aria-label="Exclude ${esc(card.name)} from Wealth" aria-pressed="${excluded}"
      title="${excluded ? "Restore to Wealth" : "Exclude from Wealth"}"></button>
  </article>`;
}

function openWealthCardCatalog() {
  const dialog = document.getElementById("wealth-card-catalog");
  if (!dialog || dialog.open || activeGame() !== "poe1") return;
  // The card metadata pinned above describes the Covens drop pool.
  const covens = /^(?:(?:hardcore|hc|ssf|ruthless)\s+)*covens(?:\s+(?:hardcore|hc|ssf|ruthless))*$/i.test(wealthDraft().league.trim());
  dialog.innerHTML = `<div class="sheet-inner">
    <header><h2 id="wealth-card-catalog-title">Divination cards</h2>
      <form method="dialog"><button type="submit" class="close" aria-label="Close card catalog">×</button></form>
    </header>
    <div class="wealth-toolbar">
      <input type="search" aria-label="Search by card name or reward" placeholder="Search by card name or reward" autofocus>
      <select aria-label="Show cards"><option value="all">${covens ? "Available cards" : "All cards"}</option><option value="filtered">Filtered cards</option>${covens ? '<option value="disabled">Drop-disabled</option>' : ""}</select>
      <span class="wealth-catalog-status muted" role="status"></span>
    </div>
    <div class="wealth-catalog-grid"></div>
  </div>`;
  const find = dialog.querySelector("input");
  const show = dialog.querySelector("select");
  const status = dialog.querySelector("[role=status]");
  const results = dialog.querySelector(".wealth-catalog-grid");
  results.addEventListener("error", event => {
    const image = event.target;
    if (!image.matches(".wealth-catalog-art img")) return;
    const fallback = image.dataset.fallbackSrc;
    if (fallback) {
      delete image.dataset.fallbackSrc;
      image.src = fallback;
    } else {
      image.hidden = true;
    }
  }, true);
  let tiles = [];
  let loading = true;
  let fullCatalog = false;
  let catalog = null;
  let rewards = null;
  let loadingRewards = true;
  const empty = document.createElement("p");
  empty.className = "muted";
  const filterTiles = () => {
    const query = priceKey(find.value);
    const needsDropStatus = covens && show.value !== "filtered" && !rewards;
    const waitingForDrops = needsDropStatus && loadingRewards;
    let count = 0;
    for (const { tile, action } of tiles) {
      const disabled = covens && tile.hasAttribute("data-drop-disabled");
      const inView = show.value === "filtered" ? action.getAttribute("aria-pressed") === "true" :
        show.value === "disabled" ? disabled : !disabled;
      const visible = !waitingForDrops && inView && tile.dataset.search.includes(query);
      if (tile.hidden === visible) tile.hidden = !visible;
      if (visible) count++;
    }
    status.textContent = loading || waitingForDrops ? "Loading card catalog…" :
      needsDropStatus ? "Drop status unavailable" :
      `${count} card${count === 1 ? "" : "s"}${fullCatalog ? "" : " · trade catalog unavailable"}`;
    empty.hidden = count > 0;
    empty.textContent = loading || waitingForDrops ? "Loading cards…" :
      needsDropStatus && show.value === "disabled" ? "Reopen the catalog to retry." : "No matching cards.";
  };
  const refreshTiles = () => {
    const focused = document.activeElement?.dataset.wealthCatalogCard;
    const cards = wealthCardCatalogEntries(catalog, wealthDraft(), rewards);
    results.innerHTML = cards.map(wealthCardCatalogTile).join("");
    tiles = Array.from(results.children, tile => ({ tile, action: tile.querySelector("button") }));
    results.append(empty);
    filterTiles();
    if (focused) {
      const match = tiles.find(({ tile, action }) => !tile.hidden && action.dataset.wealthCatalogCard === focused);
      (match?.action || find).focus({ preventScroll: true });
    }
  };
  find.addEventListener("input", () => { filterTiles(); results.scrollTop = 0; });
  show.addEventListener("change", () => { filterTiles(); results.scrollTop = 0; });
  results.addEventListener("click", event => {
    const card = event.target.closest("[data-wealth-catalog-card]");
    if (!card || activeGame() !== "poe1") return;
    const excluded = card.getAttribute("aria-pressed") !== "true";
    setWealthCatalogCard(card.dataset.wealthCatalogCard, excluded);
    card.setAttribute("aria-pressed", String(excluded));
    card.title = excluded ? "Restore to Wealth" : "Exclude from Wealth";
    if (show.value === "filtered") {
      const visible = tiles.filter(({ tile }) => !tile.hidden);
      const index = visible.findIndex(entry => entry.action === card);
      filterTiles();
      (visible[index + 1]?.action || visible[index - 1]?.action || show).focus({ preventScroll: true });
    }
  });
  refreshTiles();
  dialog.showModal();
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    dialog.replaceChildren();
    document.querySelector("[data-wealth-browse-cards]")?.focus({ preventScroll: true });
  }, { once: true });
  const update = () => {
    if (!dialog.open || !results.isConnected || activeGame() !== "poe1") return;
    refreshTiles();
  };
  poe1TradeCatalog().then(result => {
    catalog = result;
    fullCatalog = !!catalog && [...catalog.keys()].some(key => key.startsWith("card:"));
    loading = false;
    update();
  });
  loadWealthCardRewards().then(result => {
    loadingRewards = false;
    rewards = result;
    update();
  });
  maybeRefreshPoe1();
  poe1RefreshTask?.then(update, () => {});
}

function poe1WealthSlotVisible(slot, draft, cardView, waitingPrices, unitForSlot = slot => wealthUnit(slot.name, slot)) {
  if (cardView && !isPoe1WealthCard(slot)) return false;
  const ignored = ignoredWealth(slot.name, slot);
  if (draft.itemFilter === "filtered-items") return ignored;
  if (ignored) return false;
  if (waitingPrices) return true;
  const unit = unitForSlot(slot);
  const count = Number(slot.count);
  if (!(count > 0)) return false;
  if (unit == null ? !isPoe1WealthCard(slot) && !poe1SlotBeast(slot) : belowWealthMinimum(unit, count)) return false;
  return !draft.categoryFilter || poe1WealthCategory(slot) === draft.categoryFilter;
}

function renderWealth() {
  const draft = wealthDraft();
  const poe1 = activeGame() === "poe1";
  if (poe1 && ui.poe1SyncSettingsOpen) {
    askPoe1Session();
    queuePoe1Tabs(draft);
    return renderPoe1SyncSettings(draft);
  }
  const slots = trackedWealthSlots(draft);
  const waitingPrices = poe1 && !!draft.completeRead && !poe1WealthPricesReady(draft, slots);
  const units = new Map();
  const unitForSlot = slot => {
    if (!poe1) return wealthUnit(slot.name, slot);
    if (!units.has(slot)) units.set(slot, wealthUnit(slot.name, slot));
    return units.get(slot);
  };
  const scope = poe1 ? poe1WealthScope() : null;
  const history = (Array.isArray(state.wealthSnapshots) ? state.wealthSnapshots : [])
    .filter(snapshot => wealthHistoryMatches(snapshot, draft.league, scope) && Number.isFinite(snapshot.total));
  const query = priceKey(draft.find || "");
  const cardView = poe1 && poe1WealthCardView(draft);
  const itemOptions = [["all", "All items"], ["filtered-items", cardView ? "Filtered cards" : "Filtered items"]];
  const itemFilter = draft.itemFilter === "filtered-items" ? "filtered-items" : "all";
  const filteredCardView = cardView && itemFilter === "filtered-items";
  const sort = poe1 ? draft.sort || "value" : "value";
  const sortValue = slot => {
    if (waitingPrices) return 0;
    const unit = unitForSlot(slot);
    if (sort === "unit-value") return unit ?? -1;
    const count = Number(slot.count);
    return unit == null || !(count > 0) ? -1 : unit * count;
  };
  const shown = slots.filter(slot => {
    if (!wealthSlotMatches(slot, draft.stashFilter, query)) return false;
    return !poe1 || poe1WealthSlotVisible(slot, draft, cardView, waitingPrices, unitForSlot);
  }).sort((a, b) => {
    if (sort === "name") return a.name.localeCompare(b.name);
    if (sort === "quantity") return Number(b.count) - Number(a.count);
    return sortValue(b) - sortValue(a);
  });
  const bulkSelection = filteredCardView
    ? `<button type="button" class="btn ghost" data-wealth-card-select="all" title="Include all matching cards" ${shown.length ? "" : "disabled"}>Select all</button>`
    : '<button type="button" class="btn ghost" data-wealth-card-select="none" title="Exclude all matching cards">Deselect all</button>';
  const limit = poe1 ? (draft.limit || 100) : shown.length;
  const rows = shown.slice(0, limit).map(slot => {
    const card = poe1 && isPoe1WealthCard(slot);
    const count = Number(slot.count);
    const unit = waitingPrices ? null : unitForSlot(slot);
    const each = waitingPrices ? "—" : unit != null ? wealthShown(unit) : !poe1 ? '<span class="muted">unpriced</span>' :
      card ? '<span class="muted" title="No reliable market price">Unpriced</span>' : "—";
    const line = unit == null || !(count > 0) ? "—" : wealthShown(unit * count);
    const art = poe1 && slot.icon ? gameIcon(slot.icon) : "";
    const beastLabel = poe1 ? poe1BeastPriceName(slot) : "";
    const itemLabel = beastLabel || slot.name;
    let variant = "";
    if (beastLabel && priceKey(beastLabel) !== priceKey(slot.name)) variant = `<small>${esc(slot.name)}</small>`;
    if (poe1 && slot.frameType === 4) {
      variant = `<small>Level ${esc(slot.gemLevel ?? "?")} · ${esc(slot.gemQuality || 0)}% quality${slot.corrupted ? " · corrupted" : ""}</small>`;
    }
    if (poe1 && slot.ultimatum) {
      const { sacrifice, sacrificeAmount, challenge } = slot.ultimatum;
      variant = `<small>${esc(sacrifice)} ×${esc(String(sacrificeAmount).replace(/^x/i, ""))} · ${esc(challenge)}</small>`;
    }
    const volume = poe1 && !waitingPrices ? poe1WealthCardVolume(slot) : undefined;
    const volumeLabel = typeof volume === "number" ? volume.toLocaleString(undefined, { maximumFractionDigits: 2 }) : "";
    const ignored = poe1 && ignoredWealth(slot.name, slot);
    if (typeof volume === "number") {
      variant = `<small title="Exchange volume per hour in Chaos Orbs">${esc(volumeLabel)}c/h</small>`;
    }
    const item = `${art ? `<img class="item-icon" src="${esc(art)}" alt="">` : itemIconHtml(itemLabel)}<span>${esc(itemLabel)}${variant}</span>`;
    const preview = card ? `<span class="wealth-card-preview" data-tip="${esc(slot.name)}" tabindex="0" aria-describedby="item-tip">${item}</span>` : item;
    return `<tr${ignored ? ' class="wealth-excluded"' : ""}>
      <td><div class="wealth-item">${poe1 ? `<button type="button" class="wealth-include" data-wealth-ignore="${esc(slot.name)}" aria-label="${ignored ? "Include" : "Exclude"} ${esc(itemLabel)}" aria-pressed="${!ignored}"${card ? ' data-wealth-card' : ""} title="Include or exclude all stacks with this name">${ignored ? "−" : "✓"}</button>` : ""}${preview}</div></td>
      <td><span class="wealth-stash">${esc(poe1TabName(slot.stashName || ""))}</span></td>
      <td class="num">${esc(wealthCountText(count))}</td>
      <td class="num">${each}</td>
      <td class="num wealth-line">${line}</td>
    </tr>`;
  }).join("");
  if (poe1) askPoe1Session();
  const stashRows = poe1
    ? draft.poe1Tabs.length ? poe1WealthTabs().map(tab => ({ ...tab, id: String(tab.index) }))
      : [...new Map(slots.map(slot => [slot.stash, poe1TabName(slot.stashName || "Stash")])).entries()].map(([id, name]) => ({ id, name }))
    : WEALTH_STASHES.map(stash => ({ id: stash.id, name: stash.name }));
  const allPoints = wealthSamples(draft);
  const lastValuation = allPoints.at(-1);
  const stashValues = waitingPrices ? lastValuation?.stashes || [] : wealthStashTotals(slots, unitForSlot);
  const totalsById = new Map(stashValues.map(row => [row.id, row.total]));
  const byStash = stashRows.map(stash => ({ name: stash.name, value: totalsById.get(stash.id) || 0 }));
  const days = WEALTH_HISTORY_PERIODS.includes(Number(draft.days)) ? Number(draft.days) : poe1 && draft.days !== "league" ? 7 : null;
  const from = days == null ? 0 : Date.now() - days * 86400000;
  const points = allPoints.filter(p => p.at >= from);
  const perHour = poe1 ? poe1WealthRate(points) : wealthPerHour(allPoints);
  let value = (poe1 ? points : allPoints).at(-1)?.total ?? 0;
  if (waitingPrices) value = lastValuation?.total;
  else if (slots.length || (poe1 && draft.completeRead)) value = wealthValue(slots, unitForSlot).total;
  const categories = new Map();
  let belowMinimum = 0;
  if (poe1 && !waitingPrices) for (const slot of slots) {
    if (ignoredWealth(slot.name, slot)) continue;
    const unit = unitForSlot(slot);
    const count = Number(slot.count);
    if (unit == null || !(count > 0)) continue;
    if (belowWealthMinimum(unit, count)) { belowMinimum++; continue; }
    const key = poe1WealthCategory(slot);
    categories.set(key, (categories.get(key) || 0) + unit * count);
  }
  const byCategory = poe1 && !waitingPrices && draft.breakdown !== "tabs";
  const breakdown = byCategory
    ? [...categories].map(([key, value]) => ({ key, name: econTypeLabel(key), value })).sort((a, b) => b.value - a.value) : byStash;
  const ignored = poe1 ? slots.filter(slot => ignoredWealth(slot.name, slot)).length : 0;
  const readStatus = `<p id="wealth-status" role="status">${esc(draft.message)}</p>`;
  return `<section class="wealth-view${poe1 ? " poe1-wealth" : ""}">
    ${poe1 ? '<div class="wealth-overview">' : ""}
    <header class="wealth-top panel">
      <div>
        <p class="wealth-kicker">${poe1 ? "PoE 1" : "PoE 2"}</p>
        <h2>Wealth</h2>
      </div>
      <div class="wealth-read">
        ${poe1
          ? `<span class="muted">${esc(draft.league)}</span>${poe1StashReadActions(draft)}`
          : `<button type="button" class="btn ghost" data-wealth-add ${draft.busy ? "disabled" : ""}>Add stash</button>
        <label for="wealth-account">Account</label>
        <input id="wealth-account" data-wealth-account aria-describedby="wealth-lookup-note" value="${esc(draft.account)}" maxlength="60" placeholder="Account#1234" ${draft.busy ? "disabled" : ""}>
        <button type="button" class="btn gold" data-wealth-read-tab ${draft.busy ? "disabled" : ""}>${draft.busy ? "Reading…" : "Read tabs"}</button>`}
      </div>
      ${poe1 ? `${readStatus}<div class="wealth-market-status">
        <span>${waitingPrices ? (lastValuation ? "Prices unavailable. Showing the last valued stash read." : "Waiting for market prices.") : poe1Prices.fetchedAt && poe1Prices.league === draft.league ? "Prices checked " + esc(formatWhen(poe1Prices.fetchedAt)) : "Prices not loaded"}</span>
        <span>${ignored} filtered items${belowMinimum ? " · " + belowMinimum + " below minimum" : ""}</span>
        ${poe1Prices.error || poe1Prices.watchError ? '<span>Some prices could not be refreshed.</span>' : ""}
      </div>` : ""}
    </header>
    ${poe1 ? "" : `<p class="poe2-guide" id="wealth-lookup-note"><strong>Account lookup is a work in progress.</strong> Read tabs searches public trade listings in ${esc(draft.league)} and may return incomplete or empty results. Choose <b>Add stash</b> for the exact public tab name, then enter your account name including #number.</p>` + readStatus}
    ${slots.length || (poe1 ? draft.completeRead || points.length : allPoints.length) ? `<div class="wealth-summary">
      <article class="panel wealth-hero">
        <div class="wealth-panel-title"><h3>Value over time</h3><div class="wealth-history-controls">
          <button type="button" class="btn ghost" data-wealth-replay ${points.length < 2 ? 'disabled title="Replay needs at least two points"' : ""}>Replay</button>
          <select data-wealth-option="days" aria-label="History period">${WEALTH_HISTORY_PERIODS.map(d => `<option value="${d}" ${days === d ? "selected" : ""}>${d} day${d > 1 ? "s" : ""}</option>`).join("")}<option value="league" ${days == null ? "selected" : ""}>League</option></select>
        </div></div>
        <p class="wealth-headline">${value == null ? "—" : wealthTotalHtml(value)}${perHour == null ? "" : `<span class="wealth-rate"${poe1 ? ' title="Estimated change per hour, including market price changes"' : ""}>${esc(wealthRateText(perHour))}</span>`}
          <span class="wealth-replay-label" hidden><span data-wealth-replay-value></span><span class="wealth-rate" data-wealth-replay-date></span></span>
        </p>
        ${wealthChart(points)}
      </article>
      <article class="panel${poe1 ? " wealth-breakdown-panel" : ""}">
        <div class="wealth-panel-title"><h3>Value breakdown</h3>${poe1 ? `<select data-wealth-option="breakdown" aria-label="Breakdown by"><option value="categories" ${draft.breakdown !== "tabs" ? "selected" : ""}>Categories</option><option value="tabs" ${draft.breakdown === "tabs" ? "selected" : ""}>Tabs</option></select>` : ""}</div>
        ${waitingPrices && lastValuation ? '<p class="muted wealth-breakdown-hint">Last valued stash read</p>' : byCategory ? '<p class="muted wealth-breakdown-hint">Items across tracked tabs</p>' : ""}
        ${wealthDonut(breakdown, byCategory ? draft.categoryFilter || "" : null)}
      </article>
    </div>` : ""}
    ${poe1 ? "</div>" : ""}
    ${poe1 ? `<div class="wealth-items-layout">${poe1WealthSidebar(draft, stashRows, totalsById)}` : ""}
    ${poe1 || slots.length ? `
    <article class="panel wealth-sheet">
      <div class="wealth-toolbar">
        <input id="wealth-find" value="${esc(draft.find || "")}" placeholder="Search items" ${draft.busy ? "disabled" : ""}>
        ${!poe1 ? `<select id="wealth-stash-filter" ${draft.busy ? "disabled" : ""}>
          <option value="">All stashes</option>
          ${stashRows.map(stash => `<option value="${esc(stash.id)}" ${draft.stashFilter === stash.id ? "selected" : ""}>${esc(stash.name)}</option>`).join("")}
        </select>` : ""}
        ${poe1 ? `<select data-wealth-option="itemFilter" aria-label="Item visibility">${itemOptions.map(([v,t]) => `<option value="${v}" ${itemFilter === v ? "selected" : ""}>${t}</option>`).join("")}</select><select data-wealth-option="sort" aria-label="Sort items">${[["value","Highest total value"],["unit-value","Highest unit value"],["quantity","Most items"],["name","Name"]].map(([v,t]) => `<option value="${v}" ${sort === v ? "selected" : ""}>${t}</option>`).join("")}</select>` : ""}
      </div>
      ${cardView && (filteredCardView || shown.length) ? `<div class="wealth-toolbar" role="group" aria-label="Divination card selection">${bulkSelection}</div>` : ""}
      <table class="rate-table wealth-counts"><thead><tr><th>Item</th><th>Stash</th><th>Units</th><th>Unit value</th><th>Total value</th></tr></thead>
        <tbody>${rows || `<tr><td colspan="5" class="muted">${poe1 && !draft.slots.length ? "Read stash to see your items." : "Nothing matches."}</td></tr>`}</tbody></table>
        ${poe1 && shown.length > limit ? `<button class="btn ghost" data-wealth-more>Show 100 more (${limit} of ${shown.length})</button>` : ""}
    </article>` : ""}
    ${poe1 ? "</div>" : ""}
    ${history.length ? `<article class="panel"><h3>History</h3>
      <table class="rate-table"><thead><tr><th>Saved</th><th>Estimated value</th><th>Change</th></tr></thead><tbody>
      ${history.map((snapshot, index) => {
        const previous = history[index + 1];
        const names = entry => (Array.isArray(entry?.counts) ? entry.counts : []).map(slot => priceKey(slot?.name)).sort().join("|");
        const comparable = previous && !snapshot.unpriced && !previous.unpriced && names(snapshot) === names(previous);
        const change = comparable ? snapshot.total - previous.total : null;
        return `<tr><td>${esc(new Date(snapshot.at).toLocaleString())}</td>
          <td>${esc(wealthAmountText(snapshot.total, wealthDisplayUnit(snapshot.total)))}${snapshot.unpriced ? " · partial" : ""}</td>
          <td>${change == null ? "—" : esc((change > 0 ? "+" : "") + formatNum(change)) + " div"}</td></tr>`;
      }).join("")}</tbody></table></article>` : ""}
  </section>`;
}

function renderWealthSetup() {
  const poe2 = activeGame() === "poe2";
  const draft = wealthDraft();
  const index = Math.min(WEALTH_STASHES.length - 1, Math.max(0, Number(draft.setupAt) || 0));
  const stash = WEALTH_STASHES[index];
  const pick = `<select id="wealth-add-stash" aria-label="Stash">${WEALTH_STASHES.map((row, rowIndex) =>
    `<option value="${rowIndex}" ${rowIndex === index ? "selected" : ""}>${esc(row.name)}</option>`).join("")}</select>`;
  return `<div class="sheet-inner wealth-setup-sheet">
    <header>
      <h2>Add stash</h2>
      <button class="close" data-wealth-setup-later type="button" aria-label="Close">×</button>
    </header>
    ${pick}
    <ol class="wealth-setup-steps">
      <li>${poe2 ? `In ${esc(draft.league)}, open the selected stash tab’s settings in PoE 2. ` : ""}<b>Make this stash tab public</b>${poe2 ? " only if you want its contents listed for trade." : ""}</li>
      <li>
        <b>Use this exact tab name</b>${poe2 ? " in game. The price in the name identifies this stash on the trade site." : ""}
        <div class="wealth-setup-name">
          <input readonly value="${esc(wealthTabName(stash))}" aria-label="Tab name">
          <button type="button" class="btn ghost" data-wealth-copy="${esc(stash.id)}" aria-label="Copy tab name">Copy</button>
        </div>
      </li>
      ${poe2 ? `<li>Save the tab in game and change zones. Click <b>Add</b> here to include it in searches. Enter Account#1234 with your own name and number, then click <b>Read tabs</b>. Listings can take time to appear.</li>` : ""}
    </ol>
    <div class="wealth-setup-actions">
      <button type="button" class="btn ghost" data-wealth-setup-later>Cancel</button>
      <button type="button" class="btn gold" data-wealth-add-confirm>Add</button>
    </div>
  </div>`;
}

function setWealthListed(id, on) {
  state.wealthTabs = { ...(state.wealthTabs || {}), [id]: !!on };
  try { save(); } catch { /* the choice still shows */ }
}

function paintWealthSetup() {
  const dialog = document.getElementById("wealth-setup");
  if (!dialog) return;
  if (!dialog.dataset.wired) {
    dialog.dataset.wired = "1";
    dialog.addEventListener("close", () => { wealthDraft().setupOpen = false; });
  }
  const draft = wealthDraft();
  if (ui.view !== "wealth" || !draft.setupOpen) {
    if (dialog.open) dialog.close();
    return;
  }
  dialog.innerHTML = renderWealthSetup();
  if (!dialog.open) dialog.showModal();
}

function repaintWealth() {
  if (ui.view !== "wealth" || wealthDraft().drawing) return;
  if (activeGame() === "poe1") hideItemTip();
  document.getElementById("main").innerHTML = renderWealth();
  paintPoe1StashWait();
  const draft = wealthDraft();
  if (draft.focus) {
    const field = document.getElementById(draft.focus);
    if (field) {
      field.focus({ preventScroll: true });
      if (typeof draft.focusAt === "number" && field.setSelectionRange) field.setSelectionRange(draft.focusAt, draft.focusAt);
    }
  }
  const capture = document.getElementById("wealth-capture");
  paintWealthSetup();
  if (!capture) return;
  capture.addEventListener("pointerdown", event => {
    if (event.button !== 0 || draft.drawing || draft.busy || (!draft.markTab && !draft.frameTab && draft.slots.length >= 48)) return;
    event.preventDefault();
    const rect = capture.getBoundingClientRect();
    const point = e => ({
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    });
    const start = point(event);
    const marker = document.createElement("span");
    marker.className = "wealth-region";
    capture.append(marker);
    capture.setPointerCapture(event.pointerId);
    draft.drawing = true;
    let region;
    const move = e => {
      if (e.pointerId !== event.pointerId) return;
      const end = point(e);
      region = { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y),
        w: Math.abs(end.x - start.x), h: Math.abs(end.y - start.y) };
      Object.assign(marker.style, { left: region.x * 100 + "%", top: region.y * 100 + "%",
        width: region.w * 100 + "%", height: region.h * 100 + "%" });
    };
    const finish = e => {
      if (e.pointerId !== event.pointerId) return;
      capture.removeEventListener("pointermove", move);
      capture.removeEventListener("pointerup", finish);
      capture.removeEventListener("pointercancel", finish);
      capture.removeEventListener("lostpointercapture", finish);
      draft.drawing = false;
      marker.remove();
      if (e.type !== "pointerup" || !region || region.w * rect.width < 5 || region.h * rect.height < 5) return;
      if (draft.frameTab) {
        readFramedCurrency(draft, region).catch(() => {
          draft.message = "Could not read that box. Draw it again along the colored border.";
          repaintWealth();
        });
        return;
      }
      if (draft.markTab) {
        markWealthTab(draft, region).catch(() => {
          draft.message = "Could not read the marked region. Try again.";
          repaintWealth();
        });
        return;
      }
      draft.slots.push({ ...region, name: "", count: "" });
      draft.dirty = true;
      repaintWealth();
    };
    capture.addEventListener("pointermove", move);
    capture.addEventListener("pointerup", finish);
    capture.addEventListener("pointercancel", finish);
    capture.addEventListener("lostpointercapture", finish);
  });
}

async function acceptWealthCapture(msg) {
  const draft = wealthDraft();
  if (msg.automatic && (!state.wealthAuto?.[draft.league]?.enabled || draft.dirty || draft.busy || draft.markTab || draft.drawing)) return;
  draft.busy = false;
  if (msg.error) {
    draft.message = msg.error;
    repaintWealth();
    return;
  }
  if (typeof msg.image !== "string" || !msg.image.startsWith("data:image/png;base64,")) {
    draft.message = "SSE did not receive a screenshot. Try marking the Currency tab again.";
    repaintWealth();
    return;
  }
  const capture = draft.capture = {};
  const image = new Image();
  image.src = msg.image;
  try { await image.decode(); }
  catch {
    if (draft.capture === capture) {
      draft.busy = false;
      draft.message = "The screenshot could not be read.";
      repaintWealth();
    }
    return;
  }
  if (draft.capture !== capture || draft !== wealthDraft()) return;
  const calibration = state.wealthCalibration?.[draft.league];
  const width = draft.width || calibration?.width;
  const height = draft.height || calibration?.height;
  if (width !== image.naturalWidth || height !== image.naturalHeight) draft.slots = [];
  draft.image = msg.image;
  draft.dirty = false;
  draft.markTab = !!msg.markTab;
  draft.width = image.naturalWidth;
  draft.height = image.naturalHeight;
  draft.busy = false;
  draft.autoCurrency = false;
  draft.frameTab = false;
  if (!draft.markTab) {
    draft.frameTab = true;
    draft.slots = [];
    draft.message = "Draw a tight box around the Currency tab, along the colored border.";
  } else {
    draft.slots.forEach(slot => { slot.count = ""; });
    draft.message = "Draw a box on the image below.";
  }
  if (ui.view !== "wealth" && (draft.markTab || !msg.automatic)) {
    ui.view = "wealth";
    render();
  } else {
    repaintWealth();
  }
  if (draft.markTab || draft.frameTab) document.querySelector(".shell")?.scrollTo({ top: 0, left: 0 });
  else if (draft.slots.length) await readWealthCounts();
}

async function readWealthCounts() {
  const draft = wealthDraft();
  if (!draft.image || draft.busy || !draft.slots.length) return;
  const source = draft.image;
  const capture = draft.capture;
  const slots = draft.slots.slice();
  draft.busy = true;
  draft.message = "Reading counts…";
  repaintWealth();
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    const crops = slots.map(slot => {
      const width = Math.max(1, Math.round(slot.w * image.naturalWidth));
      const height = Math.max(1, Math.round(slot.h * image.naturalHeight));
      const scale = Math.min(8, Math.max(4, Math.ceil(72 / height)));
      const pad = 12;
      canvas.width = Math.min(420, width * scale + pad * 2);
      canvas.height = Math.min(180, height * scale + pad * 2);
      context.fillStyle = "#000";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.imageSmoothingEnabled = false;
      context.drawImage(image, Math.round(slot.x * image.naturalWidth),
        Math.round(slot.y * image.naturalHeight), width, height, pad, pad, width * scale, height * scale);
      return canvas.toDataURL("image/png").split(",")[1];
    });
    const counts = await webviewJson({ type: "wealth-ocr", crops }, 35000, "Count recognition timed out.");
    if (draft.capture !== capture || draft !== wealthDraft()) return;
    if (!Array.isArray(counts) || counts.length !== slots.length) throw new Error("Count recognition returned an incomplete result.");
    slots.forEach((slot, index) => {
      const text = String(counts[index] || "").trim().replace(/[,\s]/g, "");
      slot.count = /^\d{1,7}$/.test(text) ? text : "";
    });
    const read = slots.filter(slot => slot.count !== "").length;
    draft.message = draft.autoCurrency
      ? `Read ${read} stack${read === 1 ? "" : "s"}. Fix any blank or wrong count, then save.`
      : "Review the counts. Enter 0 for an empty slot.";
  } catch (err) {
    if (draft.capture === capture) draft.message = err.message;
  } finally {
    if (draft.image === source) { draft.busy = false; repaintWealth(); }
  }
}

const POE2_WEALTH_REFRESH_MS = 15 * 60 * 1000;
const POE1_HOURLY_STASH_MS = 60 * 60 * 1000;
const poe1StashSessionStartedAt = Date.now();
const poe1StashScheduleFrom = new Map();
const POE1_WEALTH_TAB_LIMIT = 15;
const POE1_STASH_REPEAT_MS = 10000;
const POE1_STASH_LONG_PAUSE_MS = 5 * 60 * 1000;
const POE1_MANUAL_STASH_COOLDOWNS = [POE1_STASH_REPEAT_MS, POE1_STASH_REPEAT_MS, POE1_STASH_LONG_PAUSE_MS];
const POE1_STASH_PACING_KEY = `${STORAGE_KEY}:poe1-stash-pacing`;
const POE1_STASH_ATTEMPT_KEY = `${STORAGE_KEY}:poe1-stash-attempt`;
const poe1ManualStashPacing = loadPoe1StashPacing();
let poe1LaunchReadReady = false;
let poe1LaunchReadPending = true;
let wealthReadStarted = 0;
let wealthRetryAt = 0;
let wealthRefreshTimer = 0;
let stashCountdownTimer = 0;
let poe1SignedIn = false;
let poe1SessionAsked = false;

function loadPoe1StashPacing(now = Date.now()) {
  try {
    const saved = JSON.parse(localStorage.getItem(POE1_STASH_PACING_KEY));
    if (Number.isInteger(saved?.step) && saved.step >= 0 && saved.step < POE1_MANUAL_STASH_COOLDOWNS.length &&
        Number.isFinite(saved.lastAt) && saved.lastAt > 0 && saved.lastAt <= now && now - saved.lastAt < POE1_STASH_LONG_PAUSE_MS &&
        Number.isFinite(saved.until) && saved.until >= saved.lastAt && saved.until <= saved.lastAt + POE1_STASH_LONG_PAUSE_MS) return saved;
  } catch { /* There is no usable cooldown from the preceding session. */ }
  return { step: 0, until: 0, lastAt: 0 };
}

function advancePoe1ManualStashPacing(pacing, now) {
  if (now - pacing.lastAt >= POE1_STASH_LONG_PAUSE_MS) pacing.step = 0;
  pacing.until = now + POE1_MANUAL_STASH_COOLDOWNS[pacing.step];
  pacing.step = (pacing.step + 1) % POE1_MANUAL_STASH_COOLDOWNS.length;
  pacing.lastAt = now;
}

function poe1StashReadWasRecent(draft, now = Date.now()) {
  let attemptAt = 0;
  try { attemptAt = Number(localStorage.getItem(POE1_STASH_ATTEMPT_KEY)); }
  catch { /* The saved snapshot can still identify a recent completed read. */ }
  return [attemptAt, draft.stashReadAt, poe1ManualStashPacing.lastAt].some(at =>
    Number.isFinite(at) && at > 0 && at <= now && now - at < POE1_STASH_LONG_PAUSE_MS);
}

function askPoe1Session() {
  if (poe1SessionAsked || !window.chrome?.webview) return;
  poe1SessionAsked = true;
  webviewJson({ type: "poe1-session" }, 4000, "session")
    .then((result) => {
      poe1SignedIn = !!result?.signedIn;
      if (ui.view === "wealth" && activeGame() === "poe1") repaintWealth();
      schedulePoe1StashRetry();
    })
    .catch(() => { poe1SessionAsked = false; });
}

function wealthLastReadAt() {
  let latest = 0;
  const series = activeGame() === "poe1" ? state.poe1WealthSeries : state.wealthSeries;
  for (const row of series || []) {
    if (!row || row.league !== wealthLeague()) continue;
    const at = Number(row.at);
    if (at > latest) latest = at;
  }
  return latest;
}

function wealthHasBaseline() {
  return wealthLastReadAt() > 0;
}

function poe1WealthTabs() {
  const draft = wealthDraft();
  const tabs = Array.isArray(draft.poe1Tabs) && draft.poe1Tabs.length ? draft.poe1Tabs : savedPoe1Tabs(draft.league);
  return tabs.filter((tab) => poe1StashOn(tab.index));
}

function poe1HourlyStashEnabled(league) {
  return state.poe1HourlyStashSync?.[league] === true;
}

function poe1NextHourlyStashAt(draft) {
  const from = Math.max(poe1StashScheduleFrom.get(draft.league) ?? poe1StashSessionStartedAt, draft.stashReadAt || 0);
  return Math.max(from + POE1_HOURLY_STASH_MS, draft.nextStashReadAt || 0, draft.nextAutoStashReadAt || 0, poe1ManualStashPacing.until);
}

function poe1HourlyStashDue(draft) {
  if (!poe1HourlyStashEnabled(draft.league) || draft.stashRead || draft.tabsRetryAt) return false;
  return Date.now() >= poe1NextHourlyStashAt(draft);
}

function poe2WealthRefreshDue() {
  if (wealthRetryAt && Date.now() < wealthRetryAt) return false;
  const last = Math.max(wealthLastReadAt(), wealthReadStarted);
  return !last || Date.now() - last >= POE2_WEALTH_REFRESH_MS;
}

function schedulePoe1StashRetry() {
  clearTimeout(wealthRefreshTimer);
  if (activeGame() !== "poe1" || !poe1SignedIn) return;
  const draft = wealthDraft();
  if (draft.busy) return;
  const retryList = !!draft.tabsRetryAt;
  const resume = !!draft.stashRead;
  let due = Math.max(draft.nextStashReadAt || 0, draft.retryAt || 0);
  if (retryList) due = draft.tabsRetryAt;
  else if (!resume) {
    if (!poe1LaunchReadReady || !poe1LaunchReadPending) return;
    const tracked = poe1WealthTabs().length;
    if (!tracked || tracked > POE1_WEALTH_TAB_LIMIT || poe1StashReadWasRecent(draft)) {
      poe1LaunchReadPending = false;
      return;
    }
    due = Math.max(due, poe1ManualStashPacing.until, draft.lastStashRead?.until || 0);
  }
  wealthRefreshTimer = setTimeout(() => {
    if (activeGame() !== "poe1" || draft !== wealthDraft()) return;
    if (retryList) void listPoe1Stashes();
    else if (!resume) void readWealthTab({ auto: true, launch: true });
    else if (draft.stashRead?.selection === poe1WealthTabs().map(tab => tab.index).join(",")) {
      void readWealthTab({ auto: true });
    } else if (draft.stashRead) {
      draft.stashRead = null;
      draft.retryAt = 0;
      draft.message = "Tracked tabs changed. Click Read stash to start a new read.";
      repaintWealth();
    }
  }, Math.max(0, due - Date.now()));
}

async function signInPoe1() {
  const draft = wealthDraft();
  if (draft.busy || poe1SignedIn) return;
  if (!window.chrome?.webview) {
    draft.message = "Sign-in runs in Still Sane.";
    repaintWealth();
    return;
  }
  draft.busy = true;
  draft.message = "Sign in on the Path of Exile page. It stays open until the account page loads.";
  repaintWealth();
  try {
    await webviewJson({ type: "poe1-login" }, 660000, "Sign-in was closed.");
    if (draft === wealthDraft()) {
      poe1SignedIn = true;
      poe1SessionAsked = true;
      draft.message = "Signed in. That login stays on this PC.";
    }
  } catch (err) {
    if (draft === wealthDraft()) {
      const message = String(err?.message || "");
      draft.message = !message.trim() || /sign-in was closed/i.test(message) || message === "{\"error\":\"\"}" ? "" : message;
    }
  } finally {
    if (draft === wealthDraft()) {
      draft.busy = false;
      repaintWealth();
    }
  }
}

async function listPoe1Stashes() {
  const draft = wealthDraft();
  if (draft.busy || (draft.tabsRetryAt && Date.now() < draft.tabsRetryAt)) return;
  if (!window.chrome?.webview) {
    draft.message = "Reading the tab runs in Still Sane.";
    repaintWealth();
    return;
  }
  draft.tabsAsked = true;
  draft.tabsRetryAt = 0;
  draft.busy = true;
  draft.message = "Loading stash tabs…";
  repaintWealth();
  try {
    const result = await webviewJson(
      { type: "wealth-stash", game: "poe1", league: draft.league, list: true },
      150000,
      "The stash read timed out. Try again in a moment.",
      wait => showPoe1StashWait(draft, wait));
    if (draft !== wealthDraft()) return;
    if (result?.retryAfterMs > 0) {
      draft.tabsRetryAt = Date.now() + result.retryAfterMs;
      draft.message = `${poe1StashPauseMessage(result)} The tab list will retry automatically.`;
      return;
    }
    applyPoe1StashTabs(draft, result?.tabs);
    draft.message = draft.poe1Tabs.length ? "" : "No stash tabs in that league.";
    draft.tabsReady = draft.poe1Tabs.length > 0;
  } catch (err) {
    if (draft === wealthDraft()) {
      draft.message = err.message || "Could not load the stash tabs.";
      if (/sign in again/i.test(draft.message)) poe1SignedIn = false;
    }
  } finally {
    if (draft === wealthDraft()) {
      draft.stashWaitUntil = 0;
      draft.busy = false;
      repaintWealth();
      schedulePoe1StashRetry();
    }
  }
  if (draft !== wealthDraft() || draft.tabsRetryAt || !draft.readAfterTabList) return;
  draft.readAfterTabList = false;
  if (draft.poe1Tabs.length) await readWealthTab();
}

function poe1StashPauseMessage(result) {
  const rule = { ip: "shared network", account: "account", client: "client" }[result.rateScope];
  if (result.serverLimited === false)
    return rule ? `Waiting for room under the ${rule} limit. Retry time is estimated.` :
      "Waiting for room under the stash limit. Retry time is estimated.";
  return rule ? `Path of Exile paused stash requests (${rule} limit).` : "Path of Exile paused stash requests.";
}

function poe1StashRetryLabel(draft, now = Date.now()) {
  const lastRead = draft.lastStashRead;
  const repeatUntil = lastRead?.until > now && lastRead.selection === poe1WealthTabs().map(tab => tab.index).join(",")
    ? lastRead.until : 0;
  const until = Math.max(draft.stashWaitUntil || 0, draft.tabsRetryAt || 0, draft.stashRead ? draft.retryAt || 0 : 0,
    draft.nextStashReadAt || 0, repeatUntil, poe1ManualStashPacing.until);
  const remaining = until - now;
  if (remaining <= 0) return "";
  if (remaining > POE1_STASH_LONG_PAUSE_MS) return "Waiting for stash quota";
  const seconds = Math.ceil(remaining / 1000);
  const minutes = Math.floor(seconds / 60);
  return `Retry in ${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

function showPoe1StashWait(draft, wait) {
  if (activeGame() !== "poe1" || draft !== wealthDraft() || !draft.busy) return;
  draft.stashWaitUntil = wait.until;
  draft.stashWaitScope = wait.rateScope;
  draft.stashWaitServerLimited = wait.serverLimited;
  paintPoe1StashWait();
}

function paintPoe1StashWait() {
  clearTimeout(stashCountdownTimer);
  if (activeGame() !== "poe1" || ui.view !== "wealth") return;
  const button = document.getElementById("wealth-poe1-read");
  if (!button) return;
  const draft = wealthDraft();
  const now = Date.now();
  const retry = poe1StashRetryLabel(draft, now);
  const label = retry || (draft.busy ? "Reading…" : "Read stash");
  button.disabled = !!retry || draft.busy;
  if (button.textContent !== label) button.textContent = label;
  const status = document.getElementById("wealth-status");
  const message = draft.stashWaitUntil > now ? poe1StashPauseMessage({
    rateScope: draft.stashWaitScope, serverLimited: draft.stashWaitServerLimited,
  }) : draft.message;
  if (status && status.textContent !== message) status.textContent = message;
  if (retry) stashCountdownTimer = setTimeout(paintPoe1StashWait, 1000);
}

async function readWealthTab(opts) {
  const draft = wealthDraft();
  const auto = opts?.auto === true;
  const poe1 = activeGame() === "poe1";
  const launch = opts?.launch === true;
  if (launch && (!poe1 || !poe1LaunchReadReady || !poe1LaunchReadPending || poe1StashReadWasRecent(draft))) return;
  if (draft.busy || (poe1 && Date.now() < (draft.nextStashReadAt || 0))) return;
  if (poe1 && (!auto || launch) && Date.now() < poe1ManualStashPacing.until) return;
  if (auto && !poe1 && !poe2WealthRefreshDue()) return;
  if (auto && poe1) {
    if (!launch && !draft.stashRead && !poe1HourlyStashDue(draft)) return;
    if (!poe1SignedIn) {
      askPoe1Session();
      return;
    }
  }
  const account = draft.account.trim();
  if (!poe1 && account.length < 2) {
    if (auto) return;
    draft.message = "Enter the account name from the Path of Exile website.";
    repaintWealth();
    return;
  }
  if (!window.chrome?.webview) {
    if (auto) return;
    draft.message = "Reading the tab runs in Still Sane.";
    repaintWealth();
    return;
  }
  if (poe1 && (!Array.isArray(draft.poe1Tabs) || !draft.poe1Tabs.length)) draft.poe1Tabs = savedPoe1Tabs(draft.league);
  const poe1Tabs = poe1 ? (Array.isArray(draft.poe1Tabs) ? draft.poe1Tabs : []).filter(tab => poe1StashOn(tab.index)) : [];
  const stashes = poe1 ? [] : WEALTH_STASHES.filter(stash => wealthOn(stash.id)).map(stash => ({
    id: stash.id, name: stash.name, price: stash.price, category: stash.category || "",
  }));
  if (poe1 && !poe1Tabs.length) {
    if (auto) return;
    if (!draft.poe1Tabs.length && poe1SignedIn) {
      draft.readAfterTabList = true;
      await listPoe1Stashes();
      return;
    }
    draft.message = draft.poe1Tabs.length ? "Turn on at least one stash tab." : "Sign in to Path of Exile first.";
    repaintWealth();
    return;
  }
  if (poe1 && poe1Tabs.length > POE1_WEALTH_TAB_LIMIT) {
    if (auto) return;
    draft.message = `Choose up to ${POE1_WEALTH_TAB_LIMIT} stash tabs before reading.`;
    repaintWealth();
    return;
  }
  const tabIndices = poe1Tabs.map(tab => tab.index);
  const selection = tabIndices.join(",");
  const pending = poe1 && draft.stashRead?.selection === selection ? draft.stashRead : null;
  if (poe1 && auto && !launch && !pending && !poe1HourlyStashDue(draft)) return;
  const manualPoe1Read = poe1 && (pending?.manual ?? opts?.manual ?? (launch || !auto));
  if (poe1 && draft.stashRead && Date.now() < draft.retryAt) return;
  const lastRead = poe1 ? draft.lastStashRead : null;
  if (!pending && lastRead?.selection === selection && Date.now() < lastRead.until) {
    if (!auto && !lastRead.noticeShown) {
      lastRead.noticeShown = true;
      showToast("Stash just read. Try again in a few seconds.");
    }
    return;
  }
  if (poe1 && !pending) draft.stashRead = null;
  if (!poe1 && !stashes.length) {
    if (auto) return;
    draft.message = "Turn on at least one stash tab.";
    repaintWealth();
    return;
  }
  if (!poe1) {
    state.wealthAccount = account;
    try { save(); } catch { /* the read can still run */ }
  }
  if (poe1) {
    poe1LaunchReadPending = false;
    const now = Date.now();
    poe1StashScheduleFrom.set(draft.league, now);
    try { localStorage.setItem(POE1_STASH_ATTEMPT_KEY, String(now)); }
    catch { /* This session still tracks the attempt in memory. */ }
  }
  else wealthReadStarted = Date.now();
  draft.busy = true;
  draft.message = poe1 ? "Reading stash tabs…" : "Reading public stash tabs…";
  publishWealthLive("Reading…");
  repaintWealth();
  let retryWithUpdatedTabs = false;
  try {
    if (poe1) maybeRefreshPoe1();
    const remaining = pending ? tabIndices.filter(index => !pending.groups.has(String(index))) : tabIndices;
    const result = await webviewJson(
      poe1
        ? { type: "wealth-stash", game: "poe1", league: draft.league, tabs: remaining, resume: !!pending?.tabs, knownTabs: poe1Tabs,
          fullReadRequests: tabIndices.length + (tabIndices.includes(0) ? 0 : 1) }
        : { type: "wealth-stash", league: draft.league, account, stashes },
      poe1 ? 150000 : 90000,
      poe1 ? "The stash read timed out. Try again in a moment." : "The trade site timed out. Try again in a moment.",
      poe1 ? wait => showPoe1StashWait(draft, wait) : undefined);
    if (draft !== wealthDraft()) return;
    let groups = Array.isArray(result?.stashes) ? result.stashes : [];
    const partial = groups.some(group => group?.partial);
    if (poe1) {
      if (result?.tabsChanged && Array.isArray(result.tabs)) {
        applyPoe1StashTabs(draft, result.tabs);
        draft.stashRead = null;
        draft.retryAt = 0;
        retryWithUpdatedTabs = !opts?.tabsUpdated;
        draft.message = retryWithUpdatedTabs ? "Stash tabs updated. Reading again…" : "Stash tabs changed during the read. Click Read stash to try again.";
        return;
      }
      const selected = new Set(tabIndices.map(String));
      const read = pending?.groups || new Map();
      const tabs = result?.tabs || pending?.tabs;
      const names = new Map((tabs || poe1Tabs).map(tab => [String(tab.index), tab.name]));
      for (const group of groups) {
        const id = String(group?.id);
        if (selected.has(id) && !group.partial && Array.isArray(group.stacks))
          read.set(id, { ...group, name: names.get(id) || group.name });
      }
      if (result?.retryAfterMs > 0 && read.size < tabIndices.length) {
        draft.retryAt = Date.now() + result.retryAfterMs;
        draft.stashRead = { selection, groups: read, tabs, manual: manualPoe1Read };
        draft.message = `${poe1StashPauseMessage(result)} ${read.size}/${tabIndices.length} tabs read. SSE will resume automatically.`;
        return;
      }
      draft.stashRead = null;
      if (result?.limited || partial || read.size < tabIndices.length) {
        draft.retryAt = 0;
        const unread = poe1Tabs.filter(tab => !read.has(String(tab.index)));
        const names = unread.slice(0, 3).map(tab => tab.name).join(", ");
        const failed = names
          ? `Could not read ${names}${unread.length > 3 ? ` and ${unread.length - 3} more` : ""}.`
          : "Some selected tabs could not be read.";
        draft.message = draft.completeRead || wealthHasBaseline()
          ? `${failed} Wealth still shows the last complete read.`
          : `${failed} Try reading the stash again.`;
        return;
      }
      groups = tabIndices.map(index => read.get(String(index)));
      applyPoe1StashTabs(draft, tabs);
      draft.completeRead = true;
    }
    draft.slots = groups.flatMap(group => (Array.isArray(group?.stacks) ? group.stacks : []).filter(row => row && row.name).map(row => ({
      ...(poe1 ? { frameType: row.frameType, gemLevel: row.gemLevel, gemQuality: row.gemQuality,
        corrupted: row.corrupted, identified: row.identified, baseType: row.baseType, icon: row.icon,
        ultimatum: row.ultimatum, cardRewards: row.cardRewards, cardSetSize: row.cardSetSize, cardArtFilename: row.cardArtFilename } : {}),
      name: String(row.name),
      count: String(row.count ?? ""),
      stash: String(group.id || ""),
      stashName: String(group.name || ""),
    })));
    if (poe1) draft.stashReadAt = Date.now();
    const recorded = rememberWealthPoint(draft);
    let snapshotSaved = true;
    if (poe1) {
      const now = draft.stashReadAt;
      draft.lastStashRead = { selection, until: now + POE1_STASH_REPEAT_MS };
      if (manualPoe1Read) {
        advancePoe1ManualStashPacing(poe1ManualStashPacing, now);
        try { localStorage.setItem(POE1_STASH_PACING_KEY, JSON.stringify(poe1ManualStashPacing)); }
        catch { /* The cooldown still applies for this session. */ }
      }
      draft.nextStashReadAt = Number(result?.nextReadAt) || 0;
      draft.nextAutoStashReadAt = Number(result?.nextAutoReadAt) || 0;
      draft.retryAt = 0;
      draft.awaitingValuation = !recorded;
      snapshotSaved = savePoe1StashSnapshot(draft);
    } else {
      wealthReadStarted = Date.now();
      wealthRetryAt = 0;
    }
    draft.message = draft.slots.length
      ? `${poe1 && !manualPoe1Read ? "Hourly read" : "Read"} ${draft.slots.length} stacks${partial || result.limited ? (poe1 ? ". Some selected tabs were not read." : ". The trade site stopped before every tab finished.") : "."}`
      : (poe1 ? "Nothing in the selected stash tabs." : "Nothing listed yet. Name each tab exactly as shown, set it public, change zones, then read again.");
    if (poe1 && !recorded) draft.message += " Waiting for market prices.";
    if (!snapshotSaved) draft.message += " Could not save this stash read locally.";
  } catch (err) {
    if (draft === wealthDraft()) {
      draft.message = err.message || "Could not read the tab.";
      if (/sign in again/i.test(draft.message)) poe1SignedIn = false;
      if (poe1) draft.retryAt = draft.stashRead ? Date.now() + 2 * 60000 : 0;
      else wealthRetryAt = Date.now() + 2 * 60000;
    }
  } finally {
    if (draft === wealthDraft()) {
      if (poe1) draft.stashWaitUntil = 0;
      draft.busy = false;
      publishWealthLive();
      repaintWealth();
    }
    if (retryWithUpdatedTabs && draft === wealthDraft()) {
      await readWealthTab({ tabsUpdated: true, manual: manualPoe1Read });
    } else if (poe1) schedulePoe1StashRetry();
  }
}

function renderSettings() {
  const poe1 = activeGame() === "poe1";
  const priceHotkey = hotkeys().price;
  const priceModifier = priceHotkeyModifier(priceHotkey);
  return `
    <section class="settings">
      <div>
        <p class="wealth-kicker">${activeGame() === "poe1" ? "PoE 1" : "PoE 2"}</p>
        <h2 class="section-title">Settings</h2>
        <p class="muted">Changes save automatically.</p>
      </div>
      <div class="settings-primary">
      ${
        window.chrome?.webview
          ? `<article class="panel">
        <h3>Hotkeys</h3>
        <div class="hotkey-rows">
          <div class="hotkey-row"><span>Open app</span><button class="hotkey-btn${ui.hotkeyCapture === "open" ? " is-listening" : ""}" data-hotkey-bind="open" type="button">${ui.hotkeyCapture === "open" ? "Press a key…" : esc(hotkeys().open)}</button></div>
          <div class="hotkey-row"><span>Go to hideout</span><button class="hotkey-btn${ui.hotkeyCapture === "hideout" ? " is-listening" : ""}" data-hotkey-bind="hideout" type="button">${ui.hotkeyCapture === "hideout" ? "Press a key…" : esc(hotkeys().hideout)}</button></div>
          ${poe1 ? "" : `<div class="hotkey-row">
            <span>Log copied item</span>
            <button class="hotkey-btn${ui.hotkeyCapture === "log" ? " is-listening" : ""}" data-hotkey-bind="log" type="button">${
              ui.hotkeyCapture === "log" ? "Press a key…" : esc(hotkeys().log)
            }</button>
          </div>
          <div class="hotkey-row">
            <span>Next kill</span>
            <button class="hotkey-btn${ui.hotkeyCapture === "next" ? " is-listening" : ""}" data-hotkey-bind="next" type="button">${
              ui.hotkeyCapture === "next" ? "Press a key…" : esc(hotkeys().next)
            }</button>
          </div>`}
          <div class="hotkey-row">
            <span>Price overlay</span>
            <span class="hotkey-combo">
              <span class="hotkey-modifiers" role="group" aria-label="Price overlay modifier">
                <button class="hotkey-btn hotkey-modifier" type="button" data-price-hotkey-modifier="Ctrl" aria-pressed="${priceModifier === "Ctrl"}">Ctrl</button>
                <button class="hotkey-btn hotkey-modifier" type="button" data-price-hotkey-modifier="Alt" aria-pressed="${priceModifier === "Alt"}">Alt</button>
              </span>
              <span class="hotkey-plus">+</span>
              <button class="hotkey-btn${ui.hotkeyCapture === "price" ? " is-listening" : ""}" data-hotkey-bind="price" type="button">${
                ui.hotkeyCapture === "price" ? "Press a key…" : esc(hotkeyMainKey(priceHotkey))
              }</button>
            </span>
          </div>
        </div>
        <p class="muted">Click a key to change it. Esc cancels.</p>
        <label class="settings-check" style="margin-top:14px">
          <input type="checkbox" data-overlay-click-away ${overlayClickAway() ? "checked" : ""} />
          <span>Click outside to close price check</span>
        </label>
      </article>`
          : `<article class="panel">
        <h3>Hotkeys</h3>
        <p class="muted" style="margin-top:8px">In-game copy hotkeys need the desktop app.</p>
        <label class="settings-check" style="margin-top:14px">
          <input type="checkbox" data-overlay-click-away ${overlayClickAway() ? "checked" : ""} />
          <span>Click outside to close price check</span>
        </label>
      </article>`
      }

      <article class="panel settings-app-panel">
        <h3>App</h3>
        <p class="muted" id="update-status" style="margin-top:8px"${APP_VERSION ? "" : " hidden"}>${esc(updateVersionLabel())}</p>
        ${window.chrome?.webview ? `<label class="settings-check" style="margin-top:12px">
          <input type="checkbox" data-close-with-game ${closeWithGame ? "checked" : ""} />
          <span>Close SSE when the game closes</span>
        </label>` : ""}
        <div class="row-actions">
          ${window.chrome?.webview ? '<button class="btn ghost" id="settings-reset-data-btn" type="button">Clear all local data</button>' : ""}
          <button class="btn ghost" id="settings-check-btn" type="button"${window.chrome?.webview ? "" : " hidden"}>Check</button>
          <button class="btn gold" id="settings-update-btn" type="button" hidden>Update</button>
        </div>
      </article>
      </div>
      <div class="settings-side">
      <article class="panel">
        <h3>Interface</h3>
        <div class="ui-size-settings">
          <label class="ui-size-row">App theme
            <select id="main-window-theme">
              <option value="reliquary">SSE</option>
              <option value="dark-matter"${state.mainWindowTheme === "dark-matter" ? " selected" : ""}>SSE Dark Matter</option>
            </select>
          </label>
          ${activeGame() === "poe1" ? uiSizeSettingHtml("app", "Main window", appScaleValue()) : uiSizeSettingHtml("poe2", "Window and text", poe2UiScale())}
          ${uiSizeSettingHtml("overlay", "Trade popup", overlayScaleValue())}
        </div>
        ${tradePreviewButtonHtml()}
      </article>
      ${poe1 ? "" : `<article class="panel settings-cards">
        <h3>Card collection</h3>
        <label class="settings-check">
          <input type="checkbox" data-cards-enabled ${cardsEnabled() ? "checked" : ""}>
          <span>Enable Cards</span>
        </label>
        <button type="button" data-cards-only class="btn ghost">Switch to Cards only</button>
        <p class="muted">Restart SSE with just Cards and Settings. The in-game menu, hotkeys and price overlay stay off until you switch back.</p>
        ${cardTurnsSetting()}
        ${cardEffectsSetting()}
        ${cardBackupButtons()}
      </article>`}
      </div>

    </section>
  `;
}

function renderBossDialog(boss) {
  const kills = killCount(boss.id);
  const counts = dropCounts(boss.id);
  const hits = dropHits(boss.id);
  const progress = uniqueProgress(boss);
  const recent = logsFor(boss.id).slice(0, 8);
  const uniqueRows = (boss.uniques || [])
    .map((item) => {
      const qty = counts[item.id] || 0;
      return `
        <div class="unique-row">
          <div>
            <div class="unique-name">${itemNameHtml(item.name)} ${priceChip(item.name)}</div>
            ${item.notes ? `<div class="muted">${esc(item.notes)}</div>` : ""}
          </div>
          <span class="rarity">${esc(rarityLabel(item.rarity))}</span>
          ${rateHtml(qty, hits[item.id] || 0, kills)}
        </div>`;
    })
    .join("");
  const extraRows = extraDrops(boss)
    .map(
      (item) => `
        <div class="unique-row">
          <div><div class="unique-name">${itemNameHtml(item.name)}</div></div>
          <span class="rarity">logged</span>
          ${rateHtml(item.qty, item.hits || 0, kills)}
        </div>`
    )
    .join("");
  const copiesByUnique = new Map();
  for (const log of logsFor(boss.id)) {
    for (const drop of log.drops || []) {
      if (!drop.rolls?.length) continue;
      if (!drop.id) drop.id = uid();
      const id = drop.uniqueId || slug(drop.name);
      if (!copiesByUnique.has(id)) copiesByUnique.set(id, { name: drop.name, copies: [] });
      copiesByUnique.get(id).copies.push({ at: log.at, log, drop });
    }
  }
  const rollHistory = [...copiesByUnique.values()]
    .map(
      (group) => `<div>
        <h3>${esc(group.name)} rolls</h3>
        <p class="muted">Logged copies of this unique.</p>
        <div class="log-list" style="margin-top:10px">${group.copies
          .map(
            (copy) => `<div class="log-item"><div class="when">${esc(formatWhen(copy.at))}</div><div class="pill-block"><span class="pill">${itemNameHtml(copy.drop.name, "xs")}</span>${priceChip(copy.drop.name)}</div></div>`
          )
          .join("")}</div>
      </div>`
    )
    .join("");

  const rewards = (boss.rewards || [])
    .map((reward) => {
      const claimed = !!state.claimed[boss.id + "::" + reward];
      return `<label class="check">
        <input type="checkbox" data-claim="${esc(boss.id)}" data-reward="${esc(reward)}" ${claimed ? "checked" : ""} />
        <span>${esc(reward)}</span>
      </label>`;
    })
    .join("");

  document.getElementById("boss-dialog-body").innerHTML = `
    <div class="sheet-inner">
      <div class="sheet-art" aria-hidden="true">${bossArtHtml(boss, "sheet-art-img")}</div>
      <header>
        <div>
          <div class="tags">
            <span class="tag">${esc(boss.group || boss.category)}</span>
            ${
              progress.total && progress.have === progress.total
                ? `<span class="badge complete">All drops</span>`
                : progress.total
                  ? `<span class="badge">${progress.have}/${progress.total}</span>`
                  : ""
            }
          </div>
          <h2 style="margin-top:8px">${esc(boss.name)}</h2>
          <p class="muted">${esc(boss.area || "")}${boss.access ? " · " + esc(boss.access) : ""}</p>
        </div>
        <button class="close" data-close="boss-dialog" type="button" aria-label="Close">×</button>
      </header>
      ${
        uniqueRows
          ? `<div><h3>Drop table</h3><p class="muted">Drop % is kills that dropped it, not copies. Two of the same item on one kill is 100%, not 200%.</p><div class="unique-list" style="margin-top:10px">${uniqueRows}</div></div>`
          : `<p class="muted">No exclusive unique table for this fight. Farm it from the dashboard to log whatever dropped.</p>`
      }
      ${
        extraRows
          ? `<div><h3>Other logged drops</h3><div class="unique-list" style="margin-top:10px">${extraRows}</div></div>`
          : ""
      }
      <div class="metrics">
        <div class="metric"><span>Kills</span><strong>${kills}</strong></div>
        <div class="metric"><span>Drops found</span><strong>${
          progress.total ? `${progress.have}/${progress.total}` : "—"
        }</strong></div>
        <div class="metric"><span>Complete</span><strong>${progress.total ? esc(formatPct(progress.have, progress.total)) : "—"}</strong></div>
      </div>
      <div class="card-actions">
        <button class="btn gold" data-farm="${esc(boss.id)}" type="button">Farm this</button>
      </div>
      ${rollHistory}
      ${rewards ? `<div><h3>First-kill rewards</h3><div class="check-grid" style="margin-top:10px">${rewards}</div></div>` : ""}
      <div>
        <h3>Recent kills</h3>
        ${
          recent.length
            ? `<div class="log-list" style="margin-top:10px">${recent
                .map((log) => {
                  return `<div class="log-item"><div class="when">${esc(formatWhen(log.at))}</div>${dropPills(log.drops, log.id)}</div>`;
                })
                .join("")}</div>`
            : `<p class="muted">No kills yet.</p>`
        }
      </div>
    </div>
  `;
}

function uniqueById(id) {
  if (!id) return null;
  const aliases = new Set([id, slug(canonicalName(String(id).replace(/-/g, " ")))]);
  for (const boss of allBosses()) {
    const hit = (boss.uniques || []).find((item) => aliases.has(item.id) || item.id === id);
    if (hit) return hit;
  }
  return null;
}

function matchFrom(list, query) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const starts = [];
  const contains = [];
  for (const name of list) {
    const lower = name.toLowerCase();
    if (lower.startsWith(q)) starts.push(name);
    else if (lower.includes(q)) contains.push(name);
  }
  return starts.concat(contains).slice(0, 10);
}

function dropPriceChip(drop, logId) {
  if (drop?.quoting) return `<span class="price-chip is-empty">this roll…</span>`;
  const quote = drop?.quote;
  const league = quote?.league || leagueId();
  const listed = quote?.listings ? quote.listings.toLocaleString() + " with these rolls" : "these rolls";
  const title = `PoE 2 trade · ${league} · ${listed}`;
  const mapped = Number(quote?.mapped) || 0;
  if (quote?.url && mapped > 0 && n) {
    if (pricedHit(quote) && Number(quote.amount) > 0) {
      const label = quote.unit && Number.isFinite(quote.amount) ? formatAmount(quote.amount, quote.unit) : formatDivine(quote.divine);
      const currency = quoteCurrencyName(quote);
      return `<button type="button" class="price-chip" data-open-trade="${esc(quote.url)}" title="${esc(title)}" ${itemHoverAttr(currency)}>${itemIconHtml(currency)}${esc(label)}</button>`;
    }
    return `<button type="button" class="price-chip is-empty is-lookup" data-open-trade="${esc(quote.url)}" title="${esc(title)}">no listing</button>`;
  }
  if (drop?.rolls?.length) {
    const err = quote?.error ? ` · ${quote.error}` : "";
    return `<button type="button" class="price-chip is-empty is-lookup" data-quote-drop="${esc(drop.id || "")}" data-quote-log="${esc(logId || "")}" title="${esc("Click to search PoE 2 trade for the selected mods" + err)}">Check trade</button>`;
  }
  return priceChip(drop?.name);
}

function dropPills(drops, logId) {
  if (!drops?.length) return `<div class="muted" style="margin-top:8px">Nothing dropped</div>`;
  return `<div class="drop-pills">${drops
    .map((drop) => {
      return `<div class="pill-block"><span class="pill">${itemNameHtml(drop.name, "xs")}${drop.qty > 1 ? " ×" + drop.qty : ""}</span>${priceChip(drop.name)}</div>`;
    })
    .join("")}</div>`;
}

function dropCheckHtml(item, counts, hits, kills, nameClass) {
  const qty = counts[item.id] || 0;
  return `
    <div class="drop-block">
      <label class="check">
        <input type="checkbox" data-drop-id="${esc(item.id)}" data-drop-name="${esc(item.name)}" />
        <span class="${nameClass}">${itemNameHtml(item.name)}</span>
        <span class="pct">${esc(formatPct(hits[item.id] || 0, kills))}</span>
        <input type="number" min="1" value="1" data-qty="${esc(item.id)}" />
      </label>
    </div>`;
}

function suggestCatalog() {
  const seen = new Set();
  const items = [];
  function add(item) {
    if (!item?.name) return;
    const id = item.id || slug(item.name);
    if (seen.has(id)) return;
    seen.add(id);
    items.push({ id, name: item.name });
  }
  SEARCH_ITEMS.forEach((name) => add(typeof name === "string" ? { name } : name));
  allBosses().forEach((boss) => (boss.uniques || []).forEach(add));
  for (const hit of prices.byName.values()) add({ name: hit.name });
  return items;
}

function matchSuggest(query) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const starts = [];
  const contains = [];
  for (const item of suggestCatalog()) {
    const name = item.name.toLowerCase();
    if (name.startsWith(q)) starts.push(item);
    else if (name.includes(q)) contains.push(item);
  }
  return starts.concat(contains).slice(0, 10);
}

function renderLogDialog(boss) {
  const kills = killCount(boss.id);
  const counts = dropCounts(boss.id);
  const hits = dropHits(boss.id);
  const uniqueChecks = (boss.uniques || [])
    .map((item) => dropCheckHtml(item, counts, hits, kills, "unique-name"))
    .join("");

  document.getElementById("log-dialog-body").innerHTML = `
    <form class="panel-form" id="loot-form" data-boss="${esc(boss.id)}" data-log="${esc(ui.editLogId || "")}">
      <header style="display:flex;justify-content:space-between;align-items:flex-start">
        <div>
          <h2>What dropped?</h2>
          <p class="muted">${esc(boss.name)}</p>
        </div>
        <button class="close" data-close="log-dialog" type="button" aria-label="Close">×</button>
      </header>
      <p class="muted">Pick uniques, or type anything else that dropped.</p>
      ${uniqueChecks ? `<div><h3>From this fight</h3><div class="check-grid" style="margin-top:8px">${uniqueChecks}</div></div>` : ""}
      <div>
        <h3>Something else</h3>
        <div class="chips" id="extra-chips"></div>
        <div class="suggest-wrap">
          <input id="extra-input" type="text" autocomplete="off" spellcheck="false" placeholder="Type divine, mirror, unique name…" />
          <div class="suggest-list" id="extra-suggest" hidden></div>
        </div>
      </div>
      <p class="loot-error" id="loot-error" hidden>Pick what dropped.</p>
      <div class="row-actions">
        <button class="btn ghost" data-close="log-dialog" type="button">Cancel</button>
        <button class="btn gold" type="submit">Save kill</button>
      </div>
    </form>
  `;
  wireLootForm(document.getElementById("loot-form"));
}

function openBoss(id) {
  const boss = getBoss(id);
  if (!boss) return;
  ui.selectedId = id;
  renderBossDialog(boss);
  document.getElementById("boss-dialog").showModal();
}

function openLoot(id, logId) {
  const boss = getBoss(id);
  if (!boss) return;
  ui.logBossId = id;
  ui.editLogId = logId || "";
  renderLogDialog(boss);
  document.getElementById("log-dialog").showModal();
}

function wireLootForm(form) {
  if (!form) return;
  const error = form.querySelector("#loot-error");
  const input = form.querySelector("#extra-input");
  const list = form.querySelector("#extra-suggest");
  const chips = form.querySelector("#extra-chips");
  let active = -1;

  function hideSuggest() {
    if (list) {
      list.hidden = true;
      list.innerHTML = "";
    }
    active = -1;
  }

  function showSuggest(matches) {
    if (!list) return;
    if (!matches.length) {
      hideSuggest();
      return;
    }
    list.hidden = false;
    list.innerHTML = matches
      .map(
        (item, i) =>
          `<button type="button" class="suggest-item ${i === active ? "is-active" : ""}" data-suggest-id="${esc(item.id)}" data-suggest-name="${esc(item.name)}">${itemNameHtml(item.name)}</button>`
      )
      .join("");
    fillSuggestIcons(matches, () => showSuggest(matchSuggest(input.value)));
  }

  function addExtra(item) {
    if (!item?.name || !chips) return;
    const id = item.id || slug(item.name);
    const catalogBox = form.querySelector(`[data-drop-id="${CSS.escape(id)}"]`);
    if (catalogBox) {
      catalogBox.checked = true;
      if (error) error.hidden = true;
      if (input) {
        input.value = "";
        input.focus();
      }
      hideSuggest();
      return;
    }
    const existing = chips.querySelector(`[data-extra-id="${CSS.escape(id)}"]`);
    if (existing) {
      const qty = existing.querySelector("[data-extra-qty]");
      qty.value = String(Math.max(1, Number(qty.value || 1) + 1));
    } else {
      chips.insertAdjacentHTML(
        "beforeend",
        `<span class="extra-chip" data-extra-id="${esc(id)}" data-extra-name="${esc(item.name)}" ${itemHoverAttr(item.name)}>
          ${itemNameHtml(item.name)}
          <input type="number" min="1" value="1" data-extra-qty />
          <button type="button" class="chip-x" data-remove-chip aria-label="Remove">×</button>
        </span>`
      );
    }
    if (error) error.hidden = true;
    if (input) {
      input.value = "";
      input.focus();
    }
    hideSuggest();
  }

  form.addEventListener("change", () => {
    if (error) error.hidden = true;
  });

  form.addEventListener("click", (event) => {
    const pick = event.target.closest("[data-suggest-id]");
    if (pick) {
      addExtra({ id: pick.dataset.suggestId, name: pick.dataset.suggestName });
      return;
    }
    if (event.target.closest("[data-remove-chip]")) {
      const chip = event.target.closest("[data-extra-id]");
      const id = chip?.dataset.extraId;
      chip?.remove();
    }
  });

  input?.addEventListener("input", () => {
    if (error) error.hidden = true;
    const matches = matchSuggest(input.value);
    active = matches.length ? 0 : -1;
    showSuggest(matches);
  });

  input?.addEventListener("keydown", (event) => {
    const matches = matchSuggest(input.value);
    if (event.key === "ArrowDown" && matches.length) {
      event.preventDefault();
      active = (active + 1) % matches.length;
      showSuggest(matches);
      return;
    }
    if (event.key === "ArrowUp" && matches.length) {
      event.preventDefault();
      active = (active - 1 + matches.length) % matches.length;
      showSuggest(matches);
      return;
    }
    if (event.key === "Escape") {
      hideSuggest();
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      if (matches[active] || matches[0]) addExtra(matches[active] ?? matches[0]);
      else if (input.value.trim()) addExtra({ id: slug(input.value.trim()), name: input.value.trim() });
    }
  });

  input?.addEventListener("blur", () => {
    setTimeout(hideSuggest, 120);
  });
}

function wireFarmPad() {
  const input = document.getElementById("farm-extra");
  const list = document.getElementById("farm-extra-suggest");
  if (!input || !list) return;
  let active = -1;

  function hide() {
    list.hidden = true;
    list.innerHTML = "";
    active = -1;
  }

  function show(matches) {
    if (!matches.length) return hide();
    list.hidden = false;
    list.innerHTML = matches
      .map(
        (item, i) =>
          `<button type="button" class="suggest-item ${i === active ? "is-active" : ""}" data-farm-suggest-id="${esc(item.id)}" data-farm-suggest-name="${esc(item.name)}">${itemNameHtml(item.name)}</button>`
      )
      .join("");
    fillSuggestIcons(matches, () => show(matchSuggest(input.value)));
  }

  function pickTyped() {
    const matches = matchSuggest(input.value);
    const item = matches[active] || matches[0];
    if (item) farmPickItem(farmBossId(), item);
    else if (input.value.trim()) {
      const name = input.value.trim();
      farmPickItem(farmBossId(), { id: slug(name), name });
    }
  }

  input.addEventListener("input", () => {
    const matches = matchSuggest(input.value);
    active = matches.length ? 0 : -1;
    show(matches);
  });
  input.addEventListener("keydown", (event) => {
    const matches = matchSuggest(input.value);
    if (event.key === "ArrowDown" && matches.length) {
      event.preventDefault();
      active = (active + 1) % matches.length;
      show(matches);
    } else if (event.key === "ArrowUp" && matches.length) {
      event.preventDefault();
      active = (active - 1 + matches.length) % matches.length;
      show(matches);
    } else if (event.key === "Escape") hide();
    else if (event.key === "Enter") {
      event.preventDefault();
      pickTyped();
    }
  });
  input.addEventListener("blur", () => setTimeout(hide, 120));
}

// The standalone Cards client fetches only part of the economy. Keep a
// compact snapshot separate from the full dashboard's price store.
const CARD_FEED_KEY = "sse-poe2-card-feed-v1";
const cardFeedTypes = NINJA_ITEMS.filter(type => type.startsWith("Unique"));
function completeCardFeed(feed) {
  const tables = feed?.tables;
  return Array.isArray(tables?.Currency) && tables.Currency.some(row => row?.divine>0) &&
    (feed.exaltedPerDivine>0 || tables.Currency.some(row => row?.name==="Exalted Orb" && row.divine>0 && !row.lowConfidence)) &&
    cardFeedTypes.every(type => Array.isArray(tables[type]) &&
      tables[type].some(row => row?.name && row.baseType && Number.isFinite(row.divine) && row.divine>0));
}
function persistCardFeed() {
  try {
    const {league,fetchedAt,primary,exaltedPerDivine,chaosPerDivine} = prices;
    const tables = compactPriceTables(prices.tables,"bare");
    localStorage.setItem(CARD_FEED_KEY,JSON.stringify({league,fetchedAt,primary,exaltedPerDivine,chaosPerDivine,tables}));
  } catch { /* A full store will require a new feed on restart. */ }
}
function hydrateCardFeed() {
  selectPoe2Prices();
  try {
    const saved = JSON.parse(localStorage.getItem(CARD_FEED_KEY));
    if (saved?.league===leagueId() && Number.isSafeInteger(saved.fetchedAt) &&
        saved.fetchedAt>0 && saved.fetchedAt<=Date.now() && completeCardFeed(saved) && hydrateFromDump(saved)) return;
  } catch { /* Fall back to the dashboard's cache. */ }
  hydratePriceCache();
}

let betaPriceTimer;
function manageBetaPrices() {
  if (!cardsEnabled()) {
    clearTimeout(betaPriceTimer?.id);
    betaPriceTimer = undefined;
    return;
  }
  if (betaPriceTimer !== undefined) return;
  // Wake at the same hourly boundary (or retry deadline) shown in Cards.
  const timer = betaPriceTimer = {};
  const update = async () => {
    if (timer !== betaPriceTimer || !cardsEnabled()) return;
    if (prices.status !== "loading" && !(prices.retryAt > Date.now()) && ninjaPricesDue()) {
      await refreshPrices(false, true);
    }
    if (timer !== betaPriceTimer || !cardsEnabled()) return;
    const next = Math.max(prices.retryAt || 0, ninjaNextAt());
    timer.id = setTimeout(update, Math.max(1000, next-Date.now()));
  };
  ninjaFetch("/poe2/api/economy/leagues").then(rows => {
    if (timer !== betaPriceTimer || !Array.isArray(rows)) return;
    const ids = rows.map(row => row?.id?.trim()).filter(Boolean);
    if (ids.length && !ids.includes(leagueId())) state.league = ids[0];
  }).catch(() => {}).finally(() => {
    if (timer !== betaPriceTimer || !cardsEnabled()) return;
    if (!prices.byName.size || prices.league!==leagueId()) hydrateCardFeed();
    window.SSEVault?.refresh();
    update();
  });
}

// Standalone dimensions are physical pixels. WebView CSS pixels change with Windows scaling.
let cardsWindowActual;
function cardsWindowRequest(value) {
  const {mode, width, height} = value || {};
  if (["720", "1080", "1440"].includes(mode)) {
    return {mode, width: Math.round(Number(mode) * 16 / 9), height: Number(mode)};
  }
  if (mode === "custom" && Number.isInteger(width) && width >= 1280 && width <= 2147483647 &&
      Number.isInteger(height) && height >= 720 && height <= 2147483647) return {mode, width, height};
  return {mode:"auto", width:0, height:0};
}

function applyCardsWindowSize(value) {
  if (!standaloneBeta) return;
  const size = cardsWindowRequest(value || state.poe2CardsWindow);
  window.chrome?.webview?.postMessage({type:"cards-window-size", width:size.width, height:size.height});
  if (value) {
    state.poe2CardsWindow = size;
    save();
  }
}

function receiveCardsWindowSize({width, height, custom}) {
  if (!standaloneBeta || !Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) return;
  cardsWindowActual = {width, height};
  if (custom) {
    // A native edge drag has already resized the window. Do not request it again.
    state.poe2CardsWindow = cardsWindowRequest({mode:"custom", width:Math.max(1280,width), height:Math.max(720,height)});
    save();
  }
  const form = document.getElementById("cards-window");
  if (form) syncCardsWindowForm(form);
}

function syncCardsWindowForm(form) {
  const size = cardsWindowRequest(state.poe2CardsWindow);
  const actual = cardsWindowActual || size;
  form.elements.mode.value = size.mode;
  form.querySelector("fieldset").hidden = size.mode !== "custom";
  form.elements.width.value = Math.max(1280, size.width || actual.width);
  form.elements.height.value = Math.max(720, size.height || actual.height);
  const fitted = size.width && (size.width > actual.width || size.height > actual.height);
  form.querySelector("output").textContent = actual.width
    ? (fitted ? "Fitted to desktop" : "Current size") + " · " + actual.width + " × " + actual.height + " px"
    : "Drag an edge to resize";
}

function bindCardsWindowForm(form) {
  syncCardsWindowForm(form);
  form.elements.mode.addEventListener("change", () => {
    const mode = form.elements.mode.value;
    form.querySelector("fieldset").hidden = mode !== "custom";
    if (mode === "custom") {
      form.elements.width.select();
    } else {
      applyCardsWindowSize({mode});
      syncCardsWindowForm(form);
    }
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (form.elements.mode.value !== "custom") return;
    applyCardsWindowSize({mode:"custom", width:form.elements.width.valueAsNumber, height:form.elements.height.valueAsNumber});
  });
}

function renderBeta() {
  const cards = cardsEnabled() && ui.view === "cards";
  ui.view = cards ? "cards" : "settings";
  document.body.classList.toggle("view-cards", cards);
  manageCardClock();
  manageBetaPrices();
  syncCardTab();
  document.querySelectorAll(".menu-nav [data-view]").forEach(tab => {
    const current = tab.dataset.view === ui.view;
    tab.classList.toggle("is-active", current);
    if (current) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  });
  const main = document.getElementById("main");
  // Let the vault release its animation loop, graphics context and decoded
  // artwork while its host is still connected, just like normal navigation.
  window.SSEVault?.refresh();
  if (cards) {
    openUniqueVault(main);
  } else if (!main.querySelector("[data-beta-return]")) {
    main.innerHTML = `<section class="cards-only-settings">
      <small>Standalone mode</small><h2>Cards only</h2>
      <label><input type="checkbox" data-cards-enabled ${cardsEnabled() ? "checked" : ""}> Card collection</label>
      ${cardTurnsSetting()}
      ${cardEffectsSetting()}
      ${cardBackupButtons()}
      <form id="cards-window">
        <div class="cards-size-row">
          <div><label for="cards-window-mode">Window size</label><output aria-live="polite"></output></div>
          <select id="cards-window-mode" name="mode" data-cards-window-size>
            <option value="auto">Auto</option>
            <option value="720">720p &middot; 1280 &times; 720</option>
            <option value="1080">1080p &middot; 1920 &times; 1080</option>
            <option value="1440">1440p &middot; 2560 &times; 1440</option>
            <option value="custom">Custom</option>
          </select>
        </div>
        <fieldset hidden>
          <legend>Custom size in pixels</legend>
          <div class="cards-size-row">
            <label>Width<input type="number" name="width" min="1280" max="2147483647" required></label>
            <span aria-hidden="true">&times;</span>
            <label>Height<input type="number" name="height" min="720" max="2147483647" required></label>
            <button type="submit" class="btn gold">Apply</button>
          </div>
          <div class="cards-size-hint">Minimum 1280 &times; 720. You can also drag any window edge.</div>
        </fieldset>
      </form>
      <p>Game shortcuts, overlays and tracking are off. Your collection stays saved when you switch back.</p>
      <button type="button" data-beta-return class="btn ghost">Return to normal use</button>
      ${window.chrome?.webview ? `<div class="cards-app-row">
        <div><h3>SSE updates</h3><p id="update-status" role="status"></p></div>
        <div class="cards-app-actions">
          <button class="btn ghost" id="settings-check-btn" type="button">Check for updates</button>
          <button class="btn gold" id="settings-update-btn" type="button" hidden>Update</button>
        </div>
      </div>
      <div class="cards-app-row">
        <div><h3>Local data</h3><p id="cards-reset-scope">Reset both games’ SSE data. You can save your cards first.</p></div>
        <div class="cards-app-actions cards-reset-actions">
          <button class="btn ghost" data-cards-restore type="button">Restore cards</button>
          <button class="btn ghost" id="settings-reset-data-btn" aria-describedby="cards-reset-scope" type="button">Clear all local data</button>
        </div>
      </div>` : ""}
    </section>`;
    bindCardsWindowForm(main.querySelector("#cards-window"));
    checkAppUpdate();
  }
}

function onBetaClick(event) {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.matches("[data-cards-restore]")) {
    document.getElementById("import-file")?.click();
  } else if (button.matches("[data-title-min]")) {
    window.chrome?.webview?.postMessage({type:"window-minimize"});
  } else if (button.matches("[data-beta-return],[data-title-quit]")) {
    if (cardsEnabled()) syncCardClock(true);
    window.chrome?.webview?.postMessage({type:button.matches("[data-beta-return]") ? "beta-return" : "window-hide"});
  } else if (button.dataset.view === "settings" || (button.dataset.view === "cards" && cardsEnabled())) {
    ui.view = button.dataset.view;
    renderBeta();
  }
}

function render() {
  if (standaloneBeta) return renderBeta();
  ensurePoe2Items();
  warmPoe2Stats();
  if (ui.view === "cards" && !cardsEnabled()) ui.view = activeGame()==="poe1" ? "econ" : "dash";
  manageCardClock();
  globalThis.SSEVault?.refresh();
  if (ui.view !== "settings" && ui.hotkeyCapture) {
    ui.hotkeyCapture = "";
    syncHotkeys();
  }
  const shown = document.getElementById("item-tip")?.dataset.for || "";
  if (ui.view === "hunt" || ui.view === "bosses" || ui.view === "title" || ui.view === "decks" || ui.view === "guides") ui.view = "dash";
  if (activeGame() === "poe1" && ui.view === "dash") ui.view = "econ";
  syncCardTab();
  document.body.classList.toggle("view-cards", ui.view === "cards");
  rememberCompanionView();
  document.querySelector('[data-view="dash"]')?.toggleAttribute("hidden", activeGame() === "poe1");
  document.body.classList.toggle("view-bosses", ui.view === "bosses");
  document.body.classList.toggle("view-econ", ui.view === "econ");
  document.body.classList.toggle("view-dash", ui.view === "dash");
  const showStats = ui.view === "dash" || ui.view === "log";
  renderStats(companionVisible && showStats);
  renderDivineTape();
  renderFilters();
  const bossPicker = document.getElementById("boss-picker");
  bossPicker.hidden = ui.view !== "dash";
  document.getElementById("farm-boss").innerHTML = allBosses()
    .map((boss) => `<option value="${esc(boss.id)}" ${boss.id === farmBossId() ? "selected" : ""}>${esc(boss.name)}</option>`)
    .join("");
  syncLeagueChooser();
  if (activeGame() === "poe1") maybeRefreshPoe1();
  document.querySelectorAll("[data-view]").forEach((tab) => {
    tab.classList.toggle("is-active", tab.dataset.view === ui.view);
    if (tab.dataset.view === ui.view) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  });
  document.getElementById("boss-toolbar").style.display = ui.view === "bosses" ? "flex" : "none";
  document.getElementById("stats").style.display = showStats ? "grid" : "none";

  const focused = document.activeElement?.id;
  const selStart = document.activeElement?.selectionStart;
  const main = document.getElementById("main");
  if (ui.view === "dash") {
    main.innerHTML = renderDash();
    wireFarmPad();
  }
  scheduleBossUnids();
  if (ui.view === "cards") openUniqueVault(main);
  if (ui.view === "bosses") main.innerHTML = renderBosses();
  if (ui.view === "log") main.innerHTML = renderLogView();
  if (ui.view === "econ") {
    const page = {};
    main.innerHTML = renderEcon(page);
    // Keep the sorted snapshot only for the lifetime of this Browse list.
    if (page.rows) main.querySelector("[data-econ-more]").econRows = page.rows;
    fillEconChart();
  }
  if (ui.view === "wealth") repaintWealth();
  else document.getElementById("wealth-setup")?.close();
  if (ui.view === "settings") {
    main.innerHTML = renderSettings();
    checkAppUpdate();
  }

  if (ui.selectedId && document.getElementById("boss-dialog").open) {
    const boss = getBoss(ui.selectedId);
    if (boss) renderBossDialog(boss);
  }
  const econSearch = document.getElementById("econ-search");
  if (econSearch) {
    econSearch.value = ui.econSearch;
    if (focused === "econ-search") {
      econSearch.focus();
      if (typeof selStart === "number") econSearch.setSelectionRange(selStart, selStart);
    }
  }
  if (shown) {
    const el = [...document.querySelectorAll("[data-tip]")].find((node) => node.dataset.tip === shown);
    if (el) showItemTip(el, shown);
    else hideItemTip();
  }
  paintPriceOverlay();
  updateBossScale();
  if (ui.view === "bosses") requestAnimationFrame(updateBossScale);
  paintPriceClock();
}

function onClick(event) {
  if (handleAppAction(event.target.closest("button"))) return;
  if (standaloneBeta) return onBetaClick(event);
  if (activeGame() === "poe2" && event.target.closest("[data-cards-only]")) {
    window.chrome?.webview?.postMessage({type:"cards-only"});
    return;
  }
  const replay = event.target.closest("[data-wealth-replay]");
  if (replay) {
    toggleWealthReplay(replay);
    return;
  }
  if (activeGame() === "poe1") {
    const category = event.target.closest("[data-wealth-category]");
    if (category) {
      const draft = wealthDraft();
      const wasCardView = poe1WealthCardView(draft);
      const key = category.dataset.wealthCategory;
      const next = key === draft.categoryFilter ? "" : key;
      draft.categoryFilter = next;
      if (next && draft.stashFilter) {
        const priced = slot => {
          const unit = wealthUnit(slot.name, slot);
          const count = Number(slot.count);
          return unit != null && count > 0 ? unit * count : 0;
        };
        const rows = trackedWealthSlots(draft).filter(slot => poe1WealthCategory(slot) === next && priced(slot) > 0);
        if (!rows.some(slot => slot.stash === draft.stashFilter)) {
          const totals = new Map();
          for (const slot of rows) totals.set(slot.stash, (totals.get(slot.stash) || 0) + priced(slot));
          let best = "";
          let bestValue = 0;
          for (const [stash, value] of totals) if (value > bestValue) { best = stash; bestValue = value; }
          if (best) draft.stashFilter = best;
        }
      }
      if (wasCardView && !poe1WealthCardView(draft)) draft.itemFilter = "all";
      draft.limit = 100;
      repaintWealth();
      return;
    }
    const syncSettings = event.target.closest("[data-poe1-sync-settings]");
    if (syncSettings) {
      const open = syncSettings.dataset.poe1SyncSettings === "open";
      ui.poe1SyncSettingsOpen = open;
      repaintWealth();
      document.querySelector(".shell")?.scrollTo({ top: 0, left: 0 });
      document.querySelector(`[data-poe1-sync-settings="${open ? "close" : "open"}"]`)?.focus({ preventScroll: true });
      return;
    }
    if (event.target.closest("[data-poe1-stash-clear]")) {
      const draft = wealthDraft();
      if (draft.busy) return;
      const tabs = poe1WealthTabs();
      if (!tabs.length) return;
      const league = draft.league;
      const bag = { ...(state.poe1StashOn?.[league] || {}) };
      for (const tab of tabs) bag[tab.index] = false;
      state.poe1StashOn = { ...(state.poe1StashOn || {}), [league]: bag };
      draft.stashFilter = "";
      savePoe1WealthSelection();
      schedulePoe1StashRetry();
      return;
    }
    const tab = event.target.closest("[data-wealth-select-tab]");
    if (tab) {
      const draft = wealthDraft();
      const wasCardView = poe1WealthCardView(draft);
      draft.stashFilter = tab.dataset.wealthSelectTab;
      if (wasCardView && !poe1WealthCardView(draft)) draft.itemFilter = "all";
      draft.limit = 100;
      repaintWealth();
      return;
    }
    const selectCards = event.target.closest("[data-wealth-card-select]");
    if (selectCards) {
      const draft = wealthDraft();
      const selected = selectCards.dataset.wealthCardSelect === "all";
      if (selected !== (draft.itemFilter === "filtered-items") || !poe1WealthCardView(draft)) return;
      const query = priceKey(draft.find || "");
      const slots = trackedWealthSlots(draft);
      const waitingPrices = !!draft.completeRead && !poe1WealthPricesReady(draft, slots);
      const matching = slots.filter(slot => wealthSlotMatches(slot, draft.stashFilter, query) &&
        poe1WealthSlotVisible(slot, draft, true, waitingPrices));
      setWealthSelection(matching.map(slot => slot.name), selected, { cards: true });
      return;
    }
    if (event.target.closest("[data-wealth-export-cards]")) { exportFilteredWealthCards(); return; }
    if (event.target.closest("[data-wealth-browse-cards]")) { openWealthCardCatalog(); return; }
    if (event.target.closest("[data-wealth-import-cards]")) {
      document.getElementById("wealth-card-import-file")?.click();
      return;
    }
    if (event.target.closest("[data-wealth-more]")) { wealthDraft().limit = (wealthDraft().limit || 100) + 100; repaintWealth(); return; }
  }
  if (event.target.closest("[data-wealth-copy]")) {
    const stash = WEALTH_STASHES.find(row => row.id === event.target.closest("[data-wealth-copy]").dataset.wealthCopy);
    if (!stash) return;
    copyText(wealthTabName(stash));
    const button = event.target.closest("button");
    if (button) {
      const previous = button.textContent;
      button.textContent = "Copied";
      setTimeout(() => { if (button.isConnected) button.textContent = previous; }, 900);
    }
    return;
  }
  if (event.target.closest("[data-poe1-login]")) { signInPoe1(); return; }
  if (event.target.closest("[data-wealth-add]")) {
    const draft = wealthDraft();
    const off = WEALTH_STASHES.findIndex(stash => !wealthOn(stash.id));
    draft.setupOpen = true;
    draft.setupMode = "add";
    draft.setupAt = off >= 0 ? off : 0;
    repaintWealth();
    return;
  }
  if (event.target.closest("[data-wealth-add-confirm]")) {
    const draft = wealthDraft();
    const stash = WEALTH_STASHES[Math.min(WEALTH_STASHES.length - 1, Math.max(0, Number(draft.setupAt) || 0))];
    if (stash) setWealthListed(stash.id, true);
    draft.setupOpen = false;
    repaintWealth();
    return;
  }
  if (event.target.closest("[data-wealth-setup-later]")) {
    wealthDraft().setupOpen = false;
    repaintWealth();
    return;
  }
  if (event.target.closest("[data-wealth-read-tab]")) { readWealthTab(); return; }
  const removeRegion = event.target.closest("[data-wealth-remove]");
  if (removeRegion) {
    const draft = wealthDraft();
    if (!draft.busy) {
      draft.slots.splice(Number(removeRegion.dataset.wealthRemove), 1);
      draft.dirty = true;
      repaintWealth();
    }
    return;
  }
  const previewToggle = event.target.closest("[data-preview-enabled]");
  if (previewToggle) {
    event.preventDefault();
    event.stopPropagation();
    setTradePreviewEnabled(previewToggle.dataset.previewEnabled === "true");
    return;
  }
  const uiSize = event.target.closest("[data-ui-size]");
  if (uiSize) {
    event.preventDefault();
    event.stopPropagation();
    if (uiSize.dataset.uiSize === "app") setAppScale(uiSize.dataset.sizeValue);
    else if (uiSize.dataset.uiSize === "poe2") setPoe2UiScale(uiSize.dataset.sizeValue);
    else if (uiSize.dataset.uiSize === "overlay") setOverlayScale(uiSize.dataset.sizeValue);
    return;
  }
  if (event.target.closest("[data-title-min]")) {
    chrome.webview?.postMessage({ type: "window-minimize" });
    return;
  }
  if (event.target.closest("[data-title-quit]")) {
    if (window.chrome?.webview) chrome.webview.postMessage({ type: "window-hide" });
    else quitApp();
    return;
  }
  const toastAct = event.target.closest("[data-toast]");
  if (toastAct) {
    const toast = document.getElementById("toast");
    if (toast) toast.hidden = true;
    if (toastAct.dataset.toast === "undo") undoLastDrop();
    if (toastAct.dataset.toast === "loot") openLoot(toastAct.dataset.boss, toastAct.dataset.log);
    if (toastAct.dataset.toast === "update") startAppUpdate();
    return;
  }
  const jewelCheck = event.target.closest("[data-jewel-check]");
  if (jewelCheck) {
    event.preventDefault();
    event.stopPropagation();
    checkBossJewel(jewelCheck.closest("[data-jewel]")?.dataset.jewel);
    return;
  }
  const priceLookup = event.target.closest("[data-price-lookup]");
  if (priceLookup) {
    event.preventDefault();
    event.stopPropagation();
    lookupOnePrice(priceLookup.dataset.priceLookup);
    return;
  }
  const pickUnique = event.target.closest("[data-pick-unique]");
  if (pickUnique) {
    event.preventDefault();
    event.stopPropagation();
    const { log, drop } = overlayLogDrop(pickUnique.dataset.pickLog, pickUnique.dataset.pickDrop);
    applyUniquePick(log, drop, pickUnique.dataset.pickUnique);
    return;
  }
  const pickCorrupt = event.target.closest("[data-pick-corrupt]");
  if (pickCorrupt) {
    event.preventDefault();
    event.stopPropagation();
    const { log, drop } = overlayLogDrop(pickCorrupt.dataset.pickLog, pickCorrupt.dataset.pickCorrupt);
    if (!drop) return;
    drop.pickCorrupt = pickCorrupt.getAttribute("aria-pressed") === "true" ? false : true;
    drop.quoteTried = false;
    delete drop.quote;
    if (log?.id) save();
    if (ui.inspect) paintPriceOverlay();
    else render();
    return;
  }
  const influence = event.target.closest("[data-pick-influence],[data-pick-faction]");
  if (influence) {
    handleOverlayClick(influence.dataset);
    return;
  }
  const currencyUnit = event.target.closest("[data-currency-unit]");
  if (currencyUnit) {
    handleOverlayClick(currencyUnit.dataset);
    return;
  }
  const pickUnid = event.target.closest("[data-pick-unid]");
  if (pickUnid) {
    event.preventDefault();
    event.stopPropagation();
    const { log, drop } = overlayLogDrop(pickUnid.dataset.pickLog, pickUnid.dataset.pickUnid);
    if (!drop) return;
    drop.pickUnid = searchUnidentified(drop) === false;
    drop.quoteTried = false;
    delete drop.quote;
    if (log?.id) save();
    if (ui.inspect) paintPriceOverlay();
    else render();
    return;
  }
  const pickRaven = event.target.closest("[data-pick-raven]");
  if (pickRaven) {
    event.preventDefault();
    event.stopPropagation();
    const { log, drop } = overlayLogDrop(pickRaven.dataset.pickLog, pickRaven.dataset.pickRaven);
    if (!drop) return;
    drop.pickRaven = drop.pickRaven === false;
    drop.quoteTried = false;
    delete drop.quote;
    if (log?.id) save();
    if (ui.inspect) paintPriceOverlay();
    else render();
    return;
  }
  const pickFractured = event.target.closest("[data-pick-fractured]");
  if (pickFractured) {
    event.preventDefault();
    event.stopPropagation();
    const { log, drop } = overlayLogDrop(pickFractured.dataset.pickLog, pickFractured.dataset.pickFractured);
    if (!drop) return;
    drop.pickFractured = pickFractured.getAttribute("aria-pressed") === "true" ? false : true;
    drop.quoteTried = false;
    delete drop.quote;
    if (log?.id) save();
    if (ui.inspect) paintPriceOverlay();
    else render();
    return;
  }
  const pickRunes = event.target.closest("[data-pick-runes]");
  if (pickRunes) {
    event.preventDefault();
    event.stopPropagation();
    const { log, drop } = overlayLogDrop(pickRunes.dataset.pickLog, pickRunes.dataset.pickDrop);
    setDropRunePick(log, drop, pickRunes.dataset.pickRunes);
    return;
  }
  const pickRunesToggle = event.target.closest("[data-pick-runes-toggle]");
  if (pickRunesToggle) {
    event.preventDefault();
    event.stopPropagation();
    const { log, drop } = overlayLogDrop(pickRunesToggle.dataset.pickLog, pickRunesToggle.dataset.pickDrop);
    toggleDropRunePick(log, drop, pickRunesToggle.dataset.current);
    return;
  }
  const pickLinksToggle = event.target.closest("[data-pick-links-toggle]");
  if (pickLinksToggle) {
    event.preventDefault();
    event.stopPropagation();
    const { log, drop } = overlayLogDrop(pickLinksToggle.dataset.pickLog, pickLinksToggle.dataset.pickDrop);
    toggleDropLinkPick(log, drop, pickLinksToggle.dataset.current);
    return;
  }
  const resistanceAction = event.target.closest("[data-res-action]");
  if (resistanceAction) {
    event.preventDefault();
    event.stopPropagation();
    const { log, drop } = overlayLogDrop(resistanceAction.dataset.pickLog, resistanceAction.dataset.pickDrop);
    changeResistanceView(log, drop, resistanceAction.dataset.resAction, resistanceAction.dataset.resValue);
    return;
  }
  const pickProp = event.target.closest("[data-pick-prop]");
  if (pickProp) {
    event.preventDefault();
    event.stopPropagation();
    const { log, drop } = overlayLogDrop(pickProp.dataset.pickLog, pickProp.dataset.pickDrop);
    togglePickProp(log, drop, pickProp.dataset.pickProp, pickProp.dataset.current);
    return;
  }
  const pickDpsType = event.target.closest("[data-pick-dps-type]");
  if (pickDpsType) {
    event.preventDefault();
    event.stopPropagation();
    const { log, drop } = overlayLogDrop(pickDpsType.dataset.pickLog, pickDpsType.dataset.pickDrop);
    setDropDpsType(log, drop, pickDpsType.dataset.pickDpsType);
    return;
  }
  const pickSearch = event.target.closest("[data-pick-search]");
  if (pickSearch) {
    event.preventDefault();
    event.stopPropagation();
    const { log, drop } = overlayLogDrop(pickSearch.dataset.pickLog, pickSearch.dataset.pickDrop);
    applyDropSearchToggle(log, drop, pickSearch.dataset.pickSearch, pickSearch.dataset.current);
    return;
  }
  const pickRarity = event.target.closest("[data-pick-rarity]");
  if (pickRarity) {
    event.preventDefault();
    event.stopPropagation();
    const { log, drop } = overlayLogDrop(pickRarity.dataset.pickLog, pickRarity.dataset.pickDrop);
    applyDropRarity(log, drop, pickRarity.dataset.pickRarity);
    return;
  }
  const pickBase = event.target.closest("[data-pick-base]");
  if (pickBase) {
    event.preventDefault();
    event.stopPropagation();
    const { log, drop } = overlayLogDrop(pickBase.dataset.pickLog, pickBase.dataset.pickDrop);
    applyDropBaseMode(log, drop, pickBase.dataset.pickBase);
    return;
  }
  const overlayRate = event.target.closest("[data-overlay-rate]");
  if (overlayRate) {
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  const qStep = event.target.closest("[data-q-step]");
  if (qStep) {
    event.preventDefault();
    event.stopPropagation();
    const { log, drop } = overlayLogDrop(qStep.dataset.pickLog, qStep.dataset.pickDrop);
    if (String(qStep.dataset.spanRid || "") === "ilvl") stepDropIlvl(log, drop, qStep.dataset.qStep, false);
    else stepDropQuality(log, drop, qStep.dataset.qStep, false);
    return;
  }
  const pickHave = event.target.closest("[data-pick-have]");
  if (pickHave) {
    event.preventDefault();
    event.stopPropagation();
    const { log, drop } = overlayLogDrop(pickHave.dataset.pickLog, pickHave.dataset.pickDrop);
    setExchangeHave(log, drop, pickHave.dataset.pickHave);
    return;
  }
  const pickText = event.target.closest("[data-pick-text]");
  if (pickText) {
    if (event.target.closest("input, .price-overlay-span, .price-overlay-q-edit")) return;
    event.preventDefault();
    event.stopPropagation();
    const { log, drop } = overlayLogDrop(pickText.dataset.pickLog, pickText.dataset.pickDrop);
    toggleInspectRoll(log, drop, pickText.dataset.pickText, pickText.dataset.pickKind, pickText.dataset.pickRid, pickText.dataset.current);
    return;
  }
  const pickRoll = event.target.closest("[data-pick-roll]");
  if (pickRoll) {
    event.preventDefault();
    event.stopPropagation();
    const log = state.logs.find((item) => item.id === pickRoll.dataset.pickLog) || liveLog();
    const drop = (log?.drops || []).find((item) => item.id === pickRoll.dataset.pickDrop);
    if (!drop) return;
    drop.rolls = normalizeRolls(drop.rolls, drop);
    const i = Number(pickRoll.dataset.pickRoll);
    if (!drop.rolls[i]) return;
    drop.rolls[i].pick = !drop.rolls[i].pick;
    drop.rolls[i].pickedOff = !drop.rolls[i].pick;
    const row = drop.rolls[i];
    if (Number.isInteger(row.affix) && row.affix > 0 && drop.rolls.some((roll) => roll.affix === row.affix && roll.text !== row.text)) {
      const on = row.pick;
      const affix = row.affix;
      drop.rolls.forEach((roll) => {
        if (roll.affix === affix) {
          roll.pick = on;
          roll.pickedOff = !on;
        }
      });
    }
    drop.quoteTried = false;
    delete drop.quote;
    save();
    if (ui.inspect) paintPriceOverlay();
    else render();
    return;
  }
  const inspectDrop = event.target.closest("[data-inspect-drop]");
  if (inspectDrop) {
    event.preventDefault();
    event.stopPropagation();
    const log = state.logs.find((item) => item.id === inspectDrop.dataset.inspectLog) || liveLog();
    const drop = (log?.drops || []).find((item) => item.id === inspectDrop.dataset.inspectDrop);
    if (drop) openInspect(log, drop);
    return;
  }
  if (event.target.closest("[data-close-inspect]")) {
    event.preventDefault();
    closeInspect();
    return;
  }
  const quoteDrop = event.target.closest("[data-quote-drop]");
  if (quoteDrop) {
    event.preventDefault();
    event.stopPropagation();
    const { log, drop } = overlayLogDrop(quoteDrop.dataset.quoteLog, quoteDrop.dataset.quoteDrop);
    if (!drop) return;
    if (drop.quoting) return;
    openInspect(log, drop);
    drop.quoteTried = false;
    drop.manualQuoteRequested = true;
    quoteRolledDrop(log, drop);
    return;
  }
  const openUrlBtn = event.target.closest("[data-open-url], [data-open-trade]");
  if (openUrlBtn) {
    event.preventDefault();
    event.stopPropagation();
    const url = openUrlBtn.dataset.openUrl || openUrlBtn.dataset.openTrade;
    if (!url) return;
    if (window.chrome?.webview) chrome.webview.postMessage({ type: "open-url", url });
    else window.open(url, "_blank", "noopener");
    return;
  }
  const openTradeSite = event.target.closest("[data-open-trade-site]");
  if (openTradeSite) {
    event.preventDefault();
    event.stopPropagation();
    const { drop } = overlayLogDrop(openTradeSite.dataset.openTradeLog, openTradeSite.dataset.openTradeSite);
    openTradeWebsite(drop);
    return;
  }
  const convertMainBtn = event.target.closest("[data-convert-main]");
  if (convertMainBtn) {
    event.preventDefault();
    event.stopPropagation();
    setConvertMain(convertMainBtn.dataset.convertMain);
    return;
  }
  if (event.target.closest("[data-check-prices]")) {
    if (activeGame() === "poe1") refreshPoe1Prices(true);
    else refreshPrices(true);
    return;
  }
  const farmNext = event.target.closest("[data-farm-next]");
  if (farmNext) {
    finishFarmKill();
    return;
  }
  const farmDrop = event.target.closest("[data-farm-drop]");
  if (farmDrop) {
    const boss = getBoss(farmBossId());
    const item = (boss?.uniques || []).find((unique) => unique.id === farmDrop.dataset.farmDrop);
    if (item) farmPickItem(boss.id, item);
    return;
  }
  const farmSuggest = event.target.closest("[data-farm-suggest-id]");
  if (farmSuggest) {
    farmPickItem(farmBossId(), { id: farmSuggest.dataset.farmSuggestId, name: farmSuggest.dataset.farmSuggestName });
    return;
  }
  const farm = event.target.closest("[data-farm]");
  if (farm) {
    state.farmBossId = farm.dataset.farm;
    ui.inspect = null;
    ui.dashRollId = null;
    if (activeGame() !== "poe1") ui.view = "dash";
    clearLiveKill();
    document.getElementById("boss-dialog")?.close();
    save();
    render();
    return;
  }
  const plus = event.target.closest("[data-plus]");
  if (plus) {
    event.stopPropagation();
    finishFarmKill();
    return;
  }
  const minus = event.target.closest("[data-minus]");
  if (minus) {
    event.stopPropagation();
    undoLastDrop(minus.dataset.minus);
    return;
  }
  const clearBoss = event.target.closest("[data-clear-boss]");
  if (clearBoss) {
    event.stopPropagation();
    const id = clearBoss.dataset.clearBoss;
    const rewards = activeGame() === "poe2" ? logsFor(id).filter(log => log.uniqueBox) : [];
    const warning = collectionTradeWarning(rewards.find(log => collectionTradeWarning(log.uniqueBox))?.uniqueBox);
    if (confirm(rewards.length ? "Clear all kills for this boss, including their packs and collected uniques?" + warning : "Clear all kills for this boss?")) clearBossLogs(id);
    return;
  }
  const loot = event.target.closest("[data-loot]");
  if (loot) {
    event.stopPropagation();
    openLoot(loot.dataset.loot);
    return;
  }
  const step = event.target.closest("[data-boss-step]");
  if (step) {
    event.stopPropagation();
    stepBoss(Number(step.dataset.bossStep));
    return;
  }
  const open = event.target.closest("[data-open]");
  if (open) {
    openBoss(open.dataset.open);
    return;
  }
  const filter = event.target.closest("[data-filter]");
  if (filter) {
    ui.filter = filter.dataset.filter;
    render();
    return;
  }
  const ignore = event.target.closest("[data-wealth-ignore]");
  if (ignore && activeGame() === "poe1") {
    const name = ignore.dataset.wealthIgnore;
    setWealthSelection([name], ignore.getAttribute("aria-pressed") === "false",
      { cards: ignore.hasAttribute("data-wealth-card") });
    return;
  }
  const more = event.target.closest("[data-econ-more]");
  if (more) {
    const start = ui.econLimit || 100;
    ui.econLimit = start + 100;
    const rows = activeGame() === "poe2" && more.econRows;
    const list = more.previousElementSibling;
    if (rows && list?.classList.contains("econ-list") && list.childElementCount === start) {
      list.insertAdjacentHTML("beforeend", rows.slice(start, ui.econLimit).map(row => econRowHtml(row, row.type)).join(""));
      if (ui.econLimit >= rows.length) more.remove();
    } else {
      render();
    }
    return;
  }
  const econAll = event.target.closest("[data-econ-all]");
  if (econAll) {
    pickEconAll();
    render();
    return;
  }
  const econCat = event.target.closest("[data-econ-cat]");
  if (econCat) {
    pickEconCat(econCat.dataset.econCat);
    render();
    return;
  }
  const econMode = event.target.closest("[data-econ-mode]");
  if (econMode) {
    syncEconMode(econMode.dataset.econMode);
    render();
    return;
  }
  if (event.target.closest("[data-econ-chart-close]")) {
    ui.econChart = null;
    placeEconChart(null);
    return;
  }
  const econOpen = event.target.closest("[data-econ-open]");
  if (econOpen) {
    const type = econOpen.dataset.econType;
    const name = econOpen.dataset.econOpen;
    const ninjaId = econOpen.dataset.econId;
    const same = ui.econChart && ui.econChart.name === name && String(ui.econChart.ninjaId ?? "") === String(ninjaId ?? "");
    if (same) ui.econChart = null;
    else {
      const row = (econPrices().tables[type] || []).find((item) => item.name === name && String(item.ninjaId ?? "") === String(ninjaId ?? ""))
        || (prices.tables[type] || []).find((item) => item.name === name);
      ui.econChart = row ? { ...row, type: row.type || type } : { name, type, ninjaId, kind: econOpen.dataset.econKind };
    }
    placeEconChart(econOpen);
    return;
  }
  const tab = event.target.closest("[data-view]");
  if (tab) {
    ui.view = activeGame() === "poe1" && tab.dataset.view === "dash" ? "econ" : tab.dataset.view;
    render();
    document.querySelector(".shell")?.scrollTo({ top: 0, left: 0 });
    return;
  }
  const close = event.target.closest("[data-close]");
  if (close) {
    document.getElementById(close.dataset.close)?.close();
    return;
  }
  const del = event.target.closest("[data-delete-log]");
  if (del) {
    const box = activeGame() === "poe2" && state.logs.find(row => row.id === del.dataset.deleteLog)?.uniqueBox;
    if (box && !confirm("Remove this kill and its collection reward?" + collectionTradeWarning(box))) return;
    deleteLog(del.dataset.deleteLog);
    return;
  }
  const modifierButton = event.target.closest("[data-price-hotkey-modifier]");
  if (modifierButton) {
    const modifier = modifierButton.dataset.priceHotkeyModifier;
    const keys = hotkeys();
    const spec = modifier + "+" + hotkeyMainKey(keys.price);
    if (!assignHotkey("price", spec)) return;
    finishHotkeyEdit();
    return;
  }
  const bind = event.target.closest("[data-hotkey-bind]");
  if (bind) {
    const slot = bind.dataset.hotkeyBind;
    if (!Object.hasOwn(GAME_HOTKEY_FIELDS[activeGame()], slot)) return;
    if (ui.hotkeyCapture === slot) {
      ui.hotkeyCapture = "";
      syncHotkeys();
    } else {
      ui.hotkeyCapture = slot;
      pauseHotkeys();
    }
    render();
    return;
  }
  const backupWhere = event.target.closest("[data-backup-where]");
  if (backupWhere) {
    setBackupFolder(backupWhere.dataset.backupWhere);
    return;
  }
  if (event.target.closest("[data-card-backup-export]")) {
    exportCardBackup();
    return;
  }
  if (event.target.closest("[data-card-backup-import]")) {
    importBackup();
    return;
  }
  if (event.target.closest("#settings-export-btn")) {
    exportData();
    return;
  }
  if (event.target.closest("#settings-import-btn")) {
    importBackup();
  }
}

function onChange(event) {
  const target = event.target;
  if (target.id === "main-window-theme") {
    state.mainWindowTheme = target.value === "dark-matter" ? "dark-matter" : "reliquary";
    applyTheme();
    save();
    if (ui.tradePreviewOpen) syncTradePreview();
    return;
  }
  if (target.matches?.("[data-card-effects]")) {
    state.poe2ReducedEffects = target.checked;
    save();
    return;
  }
  if (target.matches?.("[data-card-turns]")) {
    state.poe2SmoothTurns = target.checked;
    save();
    return;
  }
  if (target.matches?.("[data-cards-enabled]")) {
    if (target.checked) confirmEnableCards();
    else setCardsEnabled(false);
    target.checked = cardsEnabled();
    return;
  }
  if (target.matches?.("[data-close-with-game]")) {
    closeWithGame = target.checked;
    window.chrome?.webview?.postMessage({ type: "close-with-game", enabled: closeWithGame });
    return;
  }
  if (activeGame() === "poe1" && (target.id === "wealth-poe1-league" || (ui.view !== "dash" && target.id === "league-input"))) {
    selectPoe1League(target.value);
    return;
  }
  if (activeGame() === "poe1" && target.id === "wealth-min-chaos") {
    state.poe1WealthMinChaos = Number(target.value);
    state.poe1WealthMinChaos = poe1WealthMinChaos();
    wealthDraft().limit = 100;
    savePoe1WealthSelection();
    return;
  }
  if (activeGame() === "poe1" && target.id === "wealth-poe1-hourly-sync") {
    const draft = wealthDraft();
    state.poe1HourlyStashSync = { ...state.poe1HourlyStashSync, [draft.league]: target.checked };
    poe1StashScheduleFrom.set(draft.league, Date.now());
    try { save(); } catch { showToast("Hourly sync applies until SSE closes. It could not be saved."); }
    repaintWealth();
    document.getElementById(target.id)?.focus?.({ preventScroll: true });
    return;
  }
  if (target.matches("[data-econ-low-confidence]")) {
    ui.econShowLowConfidence = target.checked;
    if (!target.checked && rowLowConfidence(ui.econChart)) ui.econChart = null;
    render();
    return;
  }
  if (target.dataset.wealthOption === "days") {
    wealthDraft().days = target.value;
    repaintWealth();
    return;
  }
  if (activeGame() === "poe1" && ["breakdown", "itemFilter", "sort"].includes(target.dataset.wealthOption)) {
    const draft = wealthDraft();
    const option = target.dataset.wealthOption;
    draft[option] = target.value;
    if (option === "itemFilter" && target.value !== "all" && draft.categoryFilter !== "DivinationCard") draft.categoryFilter = "";
    draft.limit = 100;
    repaintWealth();
    return;
  }
  if ((activeGame() === "poe1" ? ["gemLevel", "gemQuality", "gemCorrupt"] : ["uncutGemLevel"]).includes(target.dataset.gemFilter)) {
    ui[target.dataset.gemFilter] = target.value;
    ui.econLimit = 100;
    render();
    return;
  }
  if (activeGame() === "poe1" && target.matches("[data-poe1-stash]")) {
    if (target.disabled) return;
    const draft = wealthDraft();
    const index = target.dataset.poe1Stash;
    const tab = draft.poe1Tabs.find(tab => String(tab.index) === index);
    if (!tab || draft.busy || poe1StashUnavailable(tab)) return;
    if (target.checked && !poe1StashOn(index) && poe1WealthTabs().length >= POE1_WEALTH_TAB_LIMIT) {
      target.checked = false;
      showToast(`${POE1_WEALTH_TAB_LIMIT}-tab limit reached. Deselect a tab to make room.`);
      return;
    }
    const league = wealthLeague();
    const bag = { ...(state.poe1StashOn?.[league] || {}) };
    bag[index] = target.checked;
    state.poe1StashOn = { ...(state.poe1StashOn || {}), [league]: bag };
    if (draft.stashFilter === index && !target.checked) draft.stashFilter = "";
    savePoe1WealthSelection();
    document.querySelector(`[data-poe1-stash="${CSS.escape(index)}"]`)?.focus({ preventScroll: true });
    schedulePoe1StashRetry();
    return;
  }
  if (target.matches("[data-wealth-tab]")) {
    state.wealthTabs = { ...(state.wealthTabs || {}), [target.dataset.wealthTab]: target.checked };
    try { save(); } catch { /* the checkbox still shows */ }
    return;
  }
  if (target.id === "wealth-stash-filter" || target.id === "wealth-add-stash") {
    const draft = wealthDraft();
    if (target.id === "wealth-add-stash") draft.setupAt = Number(target.value) || 0;
    else draft.stashFilter = target.value;
    repaintWealth();
    return;
  }
  if (target.matches("[data-wealth-account]")) {
    const draft = wealthDraft();
    draft.account = target.value.trim();
    state.wealthAccount = draft.account;
    try { save(); } catch { /* keep the typed name */ }
    return;
  }
  if (target.matches("[data-wealth-name], [data-wealth-count]")) {
    const draft = wealthDraft();
    const isName = target.hasAttribute("data-wealth-name");
    const slot = draft.slots[Number(isName ? target.dataset.wealthName : target.dataset.wealthCount)];
    if (slot) {
      if (slot[isName ? "name" : "count"] !== target.value.trim()) draft.dirty = true;
      slot[isName ? "name" : "count"] = target.value.trim();
      if (!isName) {
        const valueCell = target.closest("tr")?.lastElementChild;
        const unit = wealthUnit(slot.name);
        const count = Number(slot.count);
        if (valueCell) valueCell.innerHTML = unit == null || !(count > 0) ? "—" : wealthShown(unit * count);
      }
      const total = document.getElementById("wealth-total");
      if (total) total.textContent = wealthTotalText(draft);
    }
    return;
  }
  if (event.target?.matches?.("[data-overlay-click-away]")) {
    state.overlayClickAway = !!event.target.checked;
    state._clickAwaySet = true;
    save();
    return;
  }
  const span = event.target.closest("[data-span-rid]");
  if (span) {
    if ((span.dataset.spanRid === "runes" || span.dataset.spanRid === "links") && event.type === "change") return;
    if (span.classList.contains("price-overlay-q-input") && span.value.trim() === "" && event.type === "change") return;
    if ((span.dataset.spanRid === "runes" || span.dataset.spanRid === "links") && span.value.trim() !== "") {
      span.value = String(Math.max(0, Math.min(Number(span.max), Math.round(Number(span.value) || 0))));
    }
    const { log, drop } = overlayLogDrop(span.dataset.pickLog, span.dataset.pickDrop);
    setRollWantMin(log, drop, span.dataset.spanRid, span.value);
    return;
  }
  const convertMainBox = event.target.closest("[data-convert-main]");
  if (convertMainBox) {
    setConvertMain(convertMainBox.dataset.convertMain);
    return;
  }
  if (event.target.id === "league-input") {
    const next = event.target.value;
    if (!next || next === state.league) return;
    persistPrices();
    state.league = next;
    hydratePriceCache();
    const targetPrices = prices;
    save();
    syncWealthAuto();
    publishWealthLive();
    render();
    hydratePriceDisk().then(() => {
      if (targetPrices !== prices) return;
      paintLivePrices();
      render();
      kickFirstPriceCheck();
    });
    return;
  }
  if (event.target.id === "farm-boss") {
    state.farmBossId = event.target.value;
    ui.inspect = null;
    ui.dashRollId = null;
    clearLiveKill();
    save();
    render();
    return;
  }
  if (event.target.id === "search") {
    ui.search = event.target.value;
    render();
    return;
  }
  if (event.target.id === "econ-search") {
    ui.econSearch = event.target.value;
    if (activeGame() === "poe2") ui.econLimit = 100;
    render();
    return;
  }
  const claim = event.target.closest("[data-claim]");
  if (claim) {
    const key = claim.dataset.claim + "::" + claim.dataset.reward;
    if (event.target.checked) state.claimed[key] = true;
    else delete state.claimed[key];
    save();
  }
}

document.addEventListener("visibilitychange", scheduleBossUnids);
document.addEventListener("sse-vault-visibility", scheduleBossUnids);
window.addEventListener("online", scheduleBossUnids);
window.addEventListener("offline", scheduleBossUnids);
document.addEventListener("click", onClick);
document.addEventListener("mousedown", (event) => {
  if (!event.target.closest("[data-win-drag]")) return;
  if (event.button !== 0) return;
  event.preventDefault();
  chrome.webview?.postMessage({ type: "window-drag" });
});
document.addEventListener("contextmenu", (event) => event.preventDefault());
document.addEventListener("change", onChange);
document.addEventListener("focusout", (event) => {
  if (event.target.matches('input[data-span-rid="runes"]') ||
      event.target.matches('.price-overlay-q-input[data-span-rid]') && event.target.value.trim() === "") onChange(event);
});
document.addEventListener("input", (event) => {
  if (event.target.id === "wealth-find") {
    const draft = wealthDraft();
    draft.find = event.target.value;
    draft.focus = "wealth-find";
    draft.focusAt = event.target.selectionStart;
    repaintWealth();
    return;
  }
  if (event.target.matches("[data-wealth-name], [data-wealth-count]")) { onChange(event); return; }
  const span = event.target.closest("[data-span-rid]");
  if (span) {
    if (span.classList?.contains("price-overlay-q-input")) {
      sanitizeOverlayMinInput(span);
      span.closest(".price-overlay-prop-num")?.classList.add("is-on");
      return;
    }
    paintOverlaySpanLive(span);
    const { log, drop } = overlayLogDrop(span.dataset.pickLog, span.dataset.pickDrop);
    setRollWantMin(log, drop, span.dataset.spanRid, span.value, true);
    return;
  }
  if (event.target.id === "search" || event.target.id === "econ-search") {
    onChange(event);
  }
});

document.addEventListener(
  "wheel",
  (event) => {
    const t = event.target.closest(".price-overlay-q-input, input[data-span-rid='quality']");
    if (!t) return;
    event.preventDefault();
    const min = Number(t.min);
    const max = Number(t.max);
    const cur = Number(t.value);
    if (!Number.isFinite(cur)) return;
    const step = t.dataset.spanDec ? 0.1 : 1;
    const next = Math.min(
      Number.isFinite(max) ? max : cur + step,
      Math.max(Number.isFinite(min) ? min : cur - step, Math.round((cur + (event.deltaY < 0 ? step : -step)) * 100) / 100)
    );
    if (next === cur) return;
    t.value = String(next);
    paintOverlaySpanLive(t);
    const { log, drop } = overlayLogDrop(t.dataset.pickLog, t.dataset.pickDrop);
    setRollWantMin(log, drop, t.dataset.spanRid, t.value, true);
  },
  { passive: false }
);

document.addEventListener("submit", (event) => {
  if (event.target.id === "loot-form") {
    event.preventDefault();
    const form = event.target;
    const bossId = form.dataset.boss;
    const drops = [];
    form.querySelectorAll("[data-drop-id]").forEach((box) => {
      if (!box.checked) return;
      const qtyInput = form.querySelector(`[data-qty="${box.dataset.dropId}"]`);
      drops.push({
        uniqueId: box.dataset.dropId,
        name: box.dataset.dropName,
        qty: Math.max(1, Number(qtyInput?.value || 1)),
      });
    });
    form.querySelectorAll("[data-extra-id]").forEach((chip) => {
      const qty = Math.max(1, Number(chip.querySelector("[data-extra-qty]")?.value || 1));
      drops.push({
        uniqueId: chip.dataset.extraId,
        name: chip.dataset.extraName,
        qty,
      });
    });
    const typed = form.querySelector("#extra-input")?.value?.trim();
    if (typed) drops.push({ uniqueId: slug(typed), name: typed, qty: 1 });
    if (!drops.length) {
      const error = form.querySelector("#loot-error");
      if (error) error.hidden = false;
      return;
    }
    const logId = form.dataset.log;
    if (logId) {
      const log = state.logs.find((item) => item.id === logId);
      if (log) {
        log.drops = drops;
        log.bossId = bossId;
        save();
        render();
      } else {
        addKill(bossId, { drops });
      }
    } else {
      addKill(bossId, { drops });
    }
    ui.editLogId = "";
    clearLiveKill();
    document.getElementById("log-dialog").close();
    return;
  }
});

document.getElementById("wealth-screenshot-file").addEventListener("change", async event => {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;
  const draft = wealthDraft();
  try {
    if (file.size > 24_000_000) throw new Error("Choose a screenshot under 24 MB.");
    const bitmap = await createImageBitmap(file);
    let capture;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(bitmap.width / 2);
      canvas.height = bitmap.height;
      if (canvas.width < 100 || canvas.height < 100 || canvas.width * canvas.height > 12_000_000)
        throw new Error("Choose a full-size game-window screenshot.");
      canvas.getContext("2d").drawImage(bitmap, 0, 0);
      capture = canvas.toDataURL("image/png");
    } finally {
      bitmap.close();
    }
    if (draft === wealthDraft()) await acceptWealthCapture({ image: capture, markTab: true });
  } catch (error) {
    draft.message = error.message || "Could not open the screenshot.";
    repaintWealth();
  }
});

document.getElementById("import-file").addEventListener("change", (event) => {
  const file = event.target.files?.[0];
  if (file) importData(file);
  event.target.value = "";
});

document.getElementById("wealth-card-import-file").addEventListener("change", event => {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (file) importFilteredWealthCards(file);
});

document.addEventListener("keydown", (event) => {
  if (standaloneBeta) return;
  if (ui.hotkeyCapture) {
    event.preventDefault();
    if (event.key === "Escape") {
      ui.hotkeyCapture = "";
      syncHotkeys();
      render();
      return;
    }
    if (ui.hotkeyCapture === "price") {
      if (["Control", "Shift", "Alt", "Meta"].includes(event.key) || event.repeat) return;
      let name = event.key;
      if (/^F([1-9]|1[0-2])$/i.test(name)) name = name.toUpperCase();
      else if (name === " ") name = "Space";
      else if (name.length === 1) name = name.toUpperCase();
      else return;
      if (name === "C") {
        showToast("Ctrl+C copies the item.");
        return;
      }
      const modifier = event.altKey ? "Alt" : event.ctrlKey ? "Ctrl" : priceHotkeyModifier(hotkeys().price);
      if (!assignHotkey("price", modifier + "+" + name)) return;
    } else {
      const spec = formatHotkey(event);
      if (!spec) return;
      if (!assignHotkey(ui.hotkeyCapture, spec)) return;
    }
    finishHotkeyEdit();
    return;
  }
  if (event.key === "Enter" && event.target.matches('.price-overlay-q-input[data-span-rid]')) {
    event.preventDefault();
    event.target.blur();
    return;
  }
  if (event.key === "Escape" && ui.inspect) {
    event.preventDefault();
    closeInspect();
    return;
  }
  if (event.key === "Escape") hideItemTip();
  if (ui.view === "cards" || event.target.closest("input, textarea, select, dialog")) return;
  if (document.querySelector("dialog[open]")) return;
  if (ui.view === "bosses" && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
    event.preventDefault();
    stepBoss(event.key === "ArrowRight" ? 1 : -1);
    return;
  }
  if (event.key === "k" || event.key === "K" || event.code === "Space") {
    event.preventDefault();
    finishFarmKill();
  }
});

function isCurrencyTipKind(lore) {
  const rarity = String(lore?.rarity || "");
  const base = String(lore?.baseType || "");
  return /currency|omen|socketable/i.test(rarity) || /currency|omen|socketable/i.test(base);
}

function isCurrencyTipNoise(text) {
  const t = String(text || "").trim();
  if (!t) return true;
  if (/you've found .+ pin!?$/i.test(t)) return true;
  if (/^pin:?\s/i.test(t) || /^you've found an?\b/i.test(t)) return true;
  if (/^shift click to unstack\.?$/i.test(t)) return true;
  return false;
}

function tipBaseLabel(lore, name) {
  const base = cleanMod(lore?.baseType || "");
  const rarity = cleanMod(lore?.rarity || "");
  if (!base) return rarity && !namesMatch(rarity, name) ? rarity : "";
  if (namesMatch(base, name)) return rarity && !namesMatch(rarity, name) && !namesMatch(rarity, base) ? rarity : "";
  return base;
}

function withoutItemUseInstructions(text) {
  return String(text || "")
    .replace(/(?:^|\s+)(?:right|left|middle|shift|ctrl|control)(?:\s+|-|\s*\+\s*)click\b[^.!?]*(?:[.!?]|$)/gi, "")
    .replace(/(?:^|\s+)(?:can(?:\s+only)?\s+be\s+equipped|(?:place|socket)(?:\s+this\s+item)?\s+into)\b[^.!?]*(?:[.!?]|$)/gi, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function itemTipHtml(name, lore, loading) {
  const note = catalogNoteFor(name);
  const currency = isCurrencyTipKind(lore);
  const baseLabel = tipBaseLabel(lore, name);
  const seen = new Set();
  if (baseLabel) seen.add(modFamily(baseLabel));
  if (name) seen.add(modFamily(name));
  function renderLines(list, cls) {
    return (list || [])
      .map((text) => cleanMod(withoutItemUseInstructions(text)))
      .filter((text) => {
        if (!text) return false;
        if (currency && isCurrencyTipNoise(text)) return false;
        const key = modFamily(text);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((text) => `<div class="${cls}">${esc(text)}</div>`)
      .join("");
  }
  const props = renderLines(lore?.properties, "item-tip-prop");
  const implicits = renderLines(lore?.implicits, "item-tip-mod implicit");
  const explicits = renderLines(lore?.explicits, "item-tip-mod");
  const variantNote = renderLines(lore?.variantNote ? [lore.variantNote] : [], "item-tip-mod");
  const kind = (lore?.rarity || "Unique").toLowerCase();
  const flavour = currency ? "" : lore?.flavour || "";
  let descr = lore?.descr && flavour && lore.descr.toLowerCase() === flavour.toLowerCase() ? "" : lore?.descr || "";
  descr = withoutItemUseInstructions(descr);
  if (currency && isCurrencyTipNoise(descr)) descr = "";
  const empty = !implicits && !explicits && !variantNote && !descr && !flavour && !props;
  return `<div class="item-tip-card ${esc(kind)}${currency ? " currency" : ""}">
    <div class="item-tip-head">
      ${itemIconHtml(name, "lg")}
      <div>
        <div class="item-tip-name">${esc(lore?.name || name)}</div>
        ${baseLabel ? `<div class="item-tip-base">${esc(baseLabel)}</div>` : ""}
      </div>
    </div>
    ${props}
    ${implicits}
    ${explicits}
    ${variantNote}
    ${flavour ? `<div class="item-tip-flavour">${esc(flavour)}</div>` : ""}
    ${descr ? `<div class="item-tip-descr">${esc(descr)}</div>` : ""}
    ${empty && loading ? `<div class="item-tip-descr">Looking up what this does…</div>` : ""}
    ${empty && !loading && !note ? `<div class="item-tip-descr">No extra text for this one yet.</div>` : ""}
    ${note ? `<div class="item-tip-note">${esc(note)}</div>` : ""}
  </div>`;
}

function placeItemTip(anchor, tip) {
  const pad = 8;
  const art = anchor.matches(".item-icon") ? anchor : anchor.querySelector(".item-icon");
  const rect = (art || anchor).getBoundingClientRect();
  const box = tip.getBoundingClientRect();
  const left = Math.max(pad, Math.min(rect.left + rect.width / 2 - box.width / 2, window.innerWidth - box.width - pad));
  let top = rect.top - box.height - pad;
  if (top < pad) top = rect.bottom + pad;
  top = Math.max(pad, Math.min(top, window.innerHeight - box.height - pad));
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}

function hideItemTip() {
  const tip = document.getElementById("item-tip");
  if (!tip) return;
  tip.hidden = true;
  tip.dataset.for = "";
  tip.innerHTML = "";
}

function showItemTip(anchor, name) {
  const tip = document.getElementById("item-tip");
  if (!tip || !name) return;
  if (anchor.matches(".wealth-card-preview")) {
    if (!anchor.isConnected || activeGame() !== "poe1" || ui.view !== "wealth") return;
    const slot = wealthDraft().slots.find(slot => slot.name === name && isPoe1WealthCard(slot));
    if (!slot) return;
    tip.dataset.for = name;
    tip.innerHTML = wealthCardTipHtml(slot);
    tip.hidden = false;
    placeItemTip(anchor, tip);
    return;
  }
  if (isBasicCurrency(name)) { hideItemTip(); return; }
  const lore = lookupLore(name);
  tip.hidden = false;
  tip.dataset.for = name;
  tip.innerHTML = itemTipHtml(name, lore, !loreIsRich(lore));
  placeItemTip(anchor, tip);
  if (lore?.complete) return;
  fetchDbIcon(name).then(() => {
    if (tip.dataset.for !== name || tip.hidden) return;
    tip.innerHTML = itemTipHtml(name, lookupLore(name), false);
    placeItemTip(anchor, tip);
  });
}

let tipTimer = 0;
const poe1WealthHoverPoints = new WeakMap();
let poe1WealthHoverPending = null;
let poe1WealthHoverFrame = 0;

function wealthPlotPoints(plot, poe1) {
  if (poe1 && poe1WealthHoverPoints.has(plot)) return poe1WealthHoverPoints.get(plot);
  let points = [];
  try { points = JSON.parse(decodeURIComponent(plot.dataset.wealthPts || "[]")); } catch { /* no hover data */ }
  if (poe1) poe1WealthHoverPoints.set(plot, points);
  return points;
}

function queuePoe1WealthHover(plot, event) {
  poe1WealthHoverPending = { plot, event };
  if (poe1WealthHoverFrame) return;
  poe1WealthHoverFrame = requestAnimationFrame(() => {
    poe1WealthHoverFrame = 0;
    const pending = poe1WealthHoverPending;
    poe1WealthHoverPending = null;
    if (pending?.plot.isConnected) showWealthPlotHover(pending.event);
  });
}

function wealthScreenPoint(svg, x, y) {
  const point = svg.createSVGPoint();
  point.x = x;
  point.y = y;
  const ctm = svg.getScreenCTM();
  return ctm ? point.matrixTransform(ctm) : point;
}

function placeWealthCursor(cursor, x, dotY) {
  const dot = cursor.querySelector(".wealth-cursor-dot");
  if (!dot) return;
  dot.style.left = `${x}px`;
  dot.style.top = `${dotY}px`;
}

function hideWealthPlotHover(plot) {
  if (poe1WealthHoverPending?.plot === plot) poe1WealthHoverPending = null;
  const wrap = plot?.closest(".wealth-chart-wrap");
  const hover = wrap?.querySelector(".wealth-hover");
  const cursor = wrap?.querySelector(".wealth-cursor");
  if (hover) hover.hidden = true;
  if (cursor) cursor.hidden = true;
}

function showWealthPlotHover(event) {
  const plot = event.target.closest?.(".wealth-plot");
  const wrap = plot?.closest(".wealth-chart-wrap");
  const hover = wrap?.querySelector(".wealth-hover");
  if (!plot || !hover) return false;
  const poe1 = activeGame() === "poe1";
  const pts = wealthPlotPoints(plot, poe1);
  if (!pts.length) return false;
  const svg = plot.ownerSVGElement;
  const cursor = wrap.querySelector(".wealth-cursor");
  const screen = svg.createSVGPoint();
  screen.x = event.clientX;
  screen.y = event.clientY;
  const local = svg.getScreenCTM() ? screen.matrixTransform(svg.getScreenCTM().inverse()) : screen;
  const x = Math.min(pts[pts.length - 1].x, Math.max(pts[0].x, local.x));
  let next = pts.length - 1;
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].x >= x) { next = i; break; }
  }
  const prev = pts[Math.max(0, next - 1)];
  const span = next === 0 ? 0 : pts[next].x - prev.x;
  const t = span > 0 ? (x - prev.x) / span : 0;
  const y = prev.y + (pts[next].y - prev.y) * t;
  const total = prev.total + (pts[next].total - prev.total) * t;
  const at = prev.at + (pts[next].at - prev.at) * t;
  const wrapRect = wrap.getBoundingClientRect();
  const dotPt = wealthScreenPoint(svg, x, y);
  const px = dotPt.x - wrapRect.left;
  const py = dotPt.y - wrapRect.top;
  if (cursor) {
    cursor.hidden = false;
    placeWealthCursor(cursor, px, py);
  }
  const when = hover.querySelector(".wealth-hover-when");
  const value = hover.querySelector(".wealth-hover-value");
  if (when) when.textContent = new Date(at).toLocaleString(undefined, { weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  if (value) value.textContent = "Wealth: " + wealthAmountText(total, plot.dataset.wealthUnit || "divine");
  hover.hidden = false;
  const tipW = hover.offsetWidth || 180;
  const tipH = hover.offsetHeight || 44;
  if (poe1) {
    hover.style.left = `${Math.max(8, Math.min(px - tipW / 2, wrapRect.width - tipW - 8))}px`;
    hover.style.top = `${Math.max(8, Math.min(py - tipH - 12, wrapRect.height - tipH - 8))}px`;
    return true;
  }
  const cx = px;
  const cy = py;
  let left = cx + 14;
  if (left + tipW > wrapRect.width - 8) left = cx - tipW - 14;
  hover.style.left = `${Math.max(8, left)}px`;
  hover.style.top = `${Math.max(8, Math.min(cy - tipH / 2, wrapRect.height - tipH - 8))}px`;
  return true;
}

document.addEventListener("pointermove", (event) => {
  const plot = event.target.closest?.(".wealth-plot");
  if (!plot) return;
  if (activeGame() === "poe1") queuePoe1WealthHover(plot, event);
  else showWealthPlotHover(event);
});
document.addEventListener("pointerover", (event) => {
  const plot = event.target.closest?.(".wealth-plot");
  if (plot && activeGame() === "poe1") {
    queuePoe1WealthHover(plot, event);
    return;
  }
  if (showWealthPlotHover(event)) return;
  const wealthDot = event.target.closest?.(".wealth-dot");
  if (wealthDot) {
    const hover = wealthDot.closest(".wealth-chart-wrap")?.querySelector(".wealth-hover");
    const label = wealthDot.querySelector("title")?.textContent || "";
    if (hover && label) {
      hover.hidden = false;
      hover.textContent = label;
    }
  }
  if (event.target.closest(".econ-row") && !event.target.closest(".econ-art")) {
    clearTimeout(tipTimer);
    hideItemTip();
    return;
  }
  if (event.target.closest(".drop-tile") && !event.target.closest(".drop-art")) {
    clearTimeout(tipTimer);
    hideItemTip();
    return;
  }
  const el = event.target.closest("[data-tip]");
  if (!el?.dataset.tip) return;
  const name = el.dataset.tip;
  clearTimeout(tipTimer);
  tipTimer = setTimeout(() => showItemTip(el, name), 160);
});
document.addEventListener("pointerout", (event) => {
  const plot = event.target.closest?.(".wealth-plot");
  if (plot && !(event.relatedTarget && plot.contains(event.relatedTarget))) hideWealthPlotHover(plot);
  const wealthDot = event.target.closest?.(".wealth-dot");
  if (wealthDot && !(event.relatedTarget && wealthDot.contains(event.relatedTarget))) {
    const hover = wealthDot.closest(".wealth-chart-wrap")?.querySelector(".wealth-hover");
    if (hover) hover.hidden = true;
  }
  const el = event.target.closest("[data-tip]");
  if (!el) return;
  if (event.relatedTarget && el.contains(event.relatedTarget)) return;
  if (event.relatedTarget?.closest?.("[data-tip]")) return;
  clearTimeout(tipTimer);
  hideItemTip();
});
document.addEventListener("focusin", event => {
  const card = event.target.closest?.(".wealth-card-preview");
  if (!card) return;
  clearTimeout(tipTimer);
  showItemTip(card, card.dataset.tip);
});
document.addEventListener("focusout", event => {
  if (event.target.closest?.(".wealth-card-preview")) hideItemTip();
});
document.addEventListener("scroll", hideItemTip, true);

function seedReliquaryLore() {
  const flavour = "They knew the truth, but had no choice. Generations hence, perhaps, one day, there would be a chance.";
  const descr = "Open a Reliquary portal by using this item at The Reliquary Vault. Can only be used once.";
  for (const boss of allBosses()) {
    for (const item of boss.uniques || []) {
      if (!/reliquary key/i.test(item.name)) continue;
      rememberLore(item.name, {
        name: item.name,
        baseType: "Vault Key",
        rarity: "Currency",
        flavour,
        descr,
      });
    }
  }
}

window.addEventListener("pagehide", () => { if (cardsEnabled()) syncCardClock(true); });
if (cardRestoreNotice) showToast(cardRestoreNotice);
document.addEventListener("visibilitychange", () => { if (cardsEnabled()) syncCardClock(document.hidden); });
if (standaloneBeta) {
  document.body.classList.add("cards-only", "fx-quality-" + fxQuality());
  applyCardsWindowSize();
  document.querySelectorAll('.menu-nav [data-view]:not([data-view="settings"],[data-view="cards"])').forEach(tab => tab.remove());
  ui.view = cardsEnabled() ? "cards" : "settings";
  renderBeta();
  signalUiPainted();
} else {
  seedReliquaryLore();
  try {
    document.body.classList.add("fx-quality-" + fxQuality());
  } catch (_) {}
  restoreEconPlace();
  ui.view = lastCompanionView();
  render();
  syncHotkeys();
  syncAppScale();
  syncWealthAuto();
  publishWealthLive();
  signalUiPainted();
  requestAnimationFrame(() => {
    startPriceClock();
  });
  const afterPaint = typeof requestIdleCallback === "function"
    ? (fn) => requestIdleCallback(fn, { timeout: 1800 })
    : (fn) => setTimeout(fn, 50);
  afterPaint(() => {
    startRateBar();
    hydratePriceCache();
    const diskPrices = hydratePriceDisk();
    loadPoe1Leagues();
    loadLeagues().then(() => diskPrices).then(() => {
      if (!prices.byName.size) hydratePriceCache();
      linkCatalogPrices();
      paintPriceClock();
      paintLivePrices();
      render();
      if (prices.byName.size) persistCatalogCache();
    });
  });
  setTimeout(() => kickFirstPriceCheck(), 2500);
  setTimeout(() => {
    poe1LaunchReadReady = true;
    if (activeGame() === "poe1") {
      wealthDraft();
      askPoe1Session();
      schedulePoe1StashRetry();
    }
    else readWealthTab({ auto: true });
  }, 5000);
  setTimeout(() => ensureIcons(), 1600);
  setTimeout(() => checkAppUpdate(), 2800);
}

function ninjaCurrencyPrice(name) {
  if (activeGame() === "poe1") {
    const key = poe1MarketNameKey(name);
    const cached = poe1Prices.exchangeValues?.get(key);
    if (poe1Prices.league === econLeagueName() && cached > 0) return cached;
    if (poe1Prices.league === econLeagueName()) {
      for (const type of ["Currency", "Fragment", "Invitation"]) {
        for (const row of poe1Prices.tables[type] || []) {
          if (poe1MarketNameKey(row.name) === key && row.divine > 0) return row.divine;
        }
      }
    }
    if (poe1Prices.league === econLeagueName() && poe1Prices.chaosPerDivine > 0) {
      if (namesMatch(name, "Divine Orb")) return 1;
      if (namesMatch(name, "Chaos Orb")) return 1 / poe1Prices.chaosPerDivine;
    }
    return null;
  }
  if (prices.league && prices.league !== leagueId()) return null;
  for (const type of NINJA_EXCHANGE) {
    const row = (prices.tables[type] || []).find(row => namesMatch(row.name, name));
    if (row && Number.isFinite(row.divine) && row.divine > 0) return row.divine;
  }
  const listed = lookupPrice(name);
  if (listed && Number(listed.divine) > 0) return Number(listed.divine);
  // Reference currencies may be present only in poe.ninja's core rates.
  if (prices.exaltedPerDivine > 0 && prices.fetchedAt) {
    if (namesMatch(name, "Divine Orb")) return 1;
    if (namesMatch(name, "Exalted Orb")) return 1 / prices.exaltedPerDivine;
    if (namesMatch(name, "Chaos Orb") && prices.chaosPerDivine > 0) return 1 / prices.chaosPerDivine;
  }
  return null;
}

function poe1MarketNameKey(name) {
  const key = priceKey(name);
  if (key === "originator exalted orb") return "originators exalted orb";
  return key;
}

function poe1CurrencyExchangeQuote(name) {
  if (poe1Prices.league !== econLeagueName()) return null;
  const key = poe1MarketNameKey(name);
  let fallback = null;
  for (const type of [...POE1_GENERAL_PRICES, "Invitation", "Beast"]) {
    for (const row of poe1Prices.tables[type] || []) {
      if (row.lowConfidence || !Number.isFinite(row.amount) || row.amount <= 0 || poe1MarketNameKey(row.name) !== key) continue;
      if (row.source !== "poe.watch") return row;
      fallback ??= row;
    }
  }
  return fallback;
}

function poe1ExchangeValueHtml(amount, unit) {
  const { exaltedPerDivine, chaosPerDivine } = poe1Prices;
  const divine = divineWithRates(amount, unit, exaltedPerDivine, chaosPerDivine);
  if (divine >= 1) return valueFromAmount(divine, "divine");
  if (divine > 0 && chaosPerDivine > 0) {
    const chaos = unit === "chaos" ? amount : divine * chaosPerDivine;
    return valueFromAmount(chaos, "chaos");
  }
  return valueFromAmount(amount, unit);
}

function currencyLotText(amount, unit, preserveSmallValue = false) {
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) return "";
  const shown = preserveSmallValue && n < 0.01 ? String(Number(n.toPrecision(2)))
    : n >= 100 ? String(Math.round(n)) : n >= 10 ? String(Math.round(n * 10) / 10) : String(Math.round(n * 100) / 100);
  const label = unit === "chaos" ? "chaos" : unit === "divine" ? "divine" : unit === "exalted" ? "exalted" : String(unit || "");
  return `${shown} ${label}`;
}

function currencyLotWorth(count, quote, divine, preferredUnit) {
  const n = Math.max(0, Number(count) || 0);
  if (!(n > 0)) return "";
  if (activeGame() !== "poe1") {
    if (!(divine > 0)) return "";
    const worth = divine * n;
    if (preferredUnit === "divine") return { text: currencyLotText(worth, "divine", true), unit: "divine" };
    if (preferredUnit === "exalted" && prices.exaltedPerDivine > 0) {
      return { text: currencyLotText(worth * prices.exaltedPerDivine, "exalted", true), unit: "exalted" };
    }
    if (worth >= 1 || !(prices.exaltedPerDivine > 0)) return { text: currencyLotText(worth, "divine", true), unit: "divine" };
    return { text: currencyLotText(worth * prices.exaltedPerDivine, "exalted", true), unit: "exalted" };
  }
  const rates = poe1Prices;
  let amount = 0;
  let unit = "chaos";
  if (quote && quote.amount > 0) {
    amount = quote.amount * n;
    unit = quote.unit || "chaos";
  } else if (divine > 0) {
    amount = divine * n;
    unit = "divine";
  } else return "";
  const asDivine = divineWithRates(amount, unit, rates.exaltedPerDivine, rates.chaosPerDivine);
  const chaos = unit === "chaos" ? amount : asDivine * rates.chaosPerDivine;
  if (preferredUnit === "divine" && asDivine > 0) return { text: currencyLotText(asDivine, "divine", true), unit: "divine" };
  if (preferredUnit === "chaos" && chaos > 0) return { text: currencyLotText(chaos, "chaos", true), unit: "chaos" };
  if (asDivine >= 1) return { text: currencyLotText(asDivine, "divine"), unit: "divine" };
  if (rates.chaosPerDivine > 0 && chaos > 0) return { text: currencyLotText(chaos, "chaos"), unit: "chaos" };
  if (asDivine > 0) return { text: currencyLotText(asDivine, "divine"), unit: "divine" };
  return { text: currencyLotText(amount, unit), unit };
}

function currencyRateCell(label, count, worth, sourceName, convertDropId) {
  if (!worth?.text) return "";
  const source = itemIconHtml(sourceName, "sm");
  const icon = itemIconHtml(currencyNameForUnit(worth.unit), "sm");
  const name = `<span class="item-tip-name">${esc(sourceName)}</span>`;
  const text = `${icon}${esc(worth.text)}`;
  let value = `<span class="currency-rate-worth">${text}</span>`;
  const baseUnit = activeGame() === "poe1" ? "chaos" : "exalted";
  if (convertDropId && (worth.unit === "divine" || worth.unit === baseUnit)) {
    const nextUnit = worth.unit === "divine" ? baseUnit : "divine";
    const title = nextUnit === "divine" ? "Show in Divines" : nextUnit === "chaos" ? "Show in Chaos" : "Show in Exalted Orbs";
    value = `<button type="button" class="currency-rate-worth currency-unit-toggle price-overlay-swap-control" data-currency-unit="${nextUnit}" data-pick-drop="${esc(convertDropId)}" title="${title}" aria-label="${esc(`${label}, ${worth.text}. ${title}`)}">${text}${OVERLAY_SWAP_ICON}</button>`;
  }
  return `<div class="currency-rate"><span class="currency-rate-k">${esc(label)}</span><span class="currency-rate-n"><span class="currency-rate-worth currency-rate-source">${source}${name}<span class="currency-rate-x">× ${esc(count)}</span></span><span class="currency-rate-arrow">→</span>${value}</span></div>`;
}

function currencyOverlayCanConvert(drop) {
  return activeGame() === "poe1"
    ? poe1Prices.chaosPerDivine > 0 && poe1GeneralPriceItem(drop)
    : prices.exaltedPerDivine > 0 && isClipboardCurrency(drop);
}

function currencyOverlayHtml(drop) {
  const shownName = poe1BeastPriceName(drop) || drop.name;
  const qty = Math.max(1, Number(drop.qty) || 1);
  const stackMax = Math.max(0, Number(drop.stackMax) || 0);
  const poe1 = activeGame() === "poe1";
  const card = /divination/i.test(`${drop?.rarity || ""} ${drop?.className || ""}`);
  let quote = poe1 ? poe1CurrencyExchangeQuote(shownName) : null;
  if (poe1 && card && quote && !poe1CardQuoteSupported(shownName, quote)) quote = null;
  const divine = quote || (poe1 && card) ? null : ninjaCurrencyPrice(shownName);
  const selectedUnit = ui.inspect?.dropId === drop.id ? ui.inspect?.currencyUnit : "";
  const have = currencyLotWorth(qty, quote, divine, selectedUnit);
  const stack = stackMax > 1 && stackMax !== qty ? currencyLotWorth(stackMax, quote, divine, selectedUnit) : "";
  const convertDropId = currencyOverlayCanConvert(drop) ? drop.id : "";
  const rates = currencyRateCell("You have", qty, have, shownName, convertDropId) + currencyRateCell("Stack", stackMax, stack, shownName, convertDropId);
  const at = poe1 ? (poe1Prices.league === econLeagueName() ? poe1Prices.fetchedAt : 0) : prices.fetchedAt;
  const note = at ? `Updated ${formatWhen(at)}` : "No price update received yet";
  const missing = card
    ? poe1 ? "No reliable market price for this card yet." : "No price available for this divination card in the selected league."
    : poe1 ? "No market estimate for this item in the selected league." : "No price available for this currency in the selected league.";
  const who = `<div class="currency-rate-who">${itemIconHtml(shownName, "sm")}<span class="item-tip-name">${esc(shownName)}</span></div>`;
  const summary = rates ? `<div class="currency-rates">${rates}</div>` : `${who}<p>${missing}</p>`;
  return `<article class="price-overlay-card item-tip-card is-currency" data-overlay-item="${esc(drop.id || "")}"><div class="price-overlay-shell"><div class="price-overlay-main">
    ${overlayBarHtml()}<div class="price-overlay-body">
    <div class="currency-summary">${summary}<p class="muted">${esc(note)}</p></div>
    </div></div></div></article>`;
}

window.chrome?.webview?.addEventListener("message", event => {
  if (event.data?.type === "browser-returned") {
    requestAnimationFrame(() => {
      const content = document.querySelector('.shell');
      if (content) {
        content.tabIndex = -1;
        content.focus({ preventScroll: true });
      } else document.activeElement?.blur?.();
    });
  }
});
