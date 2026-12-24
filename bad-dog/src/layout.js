// THE SPEC. Every size and position in the city, in metres.
// West (-x) is the ocean, north is -z. Change numbers here, not in the builders.
export const L = {
  roadHalf: 8, crossHalf: 7,
  oceanX: 0,            // Ocean Bark Drive centre line
  collarX: 66,          // Collar Avenue centre line
  crossZ: [-200, -100, 0, 100, 200],
  zEnd: 211,            // roads stop here
  curb: 0.15,
  promenade: [-22, -8], sand: [-85, -22], waterY: -0.35,
  blockA: [8, 58], blockB: [74, 125],
  strip: [13, 31],      // hotels facing the beach
  back: [35, 53],       // shops facing Collar Avenue
  towers: [79, 101],
  lane: 3, parkX: 6.7,
  playerMinX: -68, playerMaxX: 100,
};
// Hand-picked buildings: [segment 0-3, slot 0-2]
export const NAMES = {
  strip: [
    ['PAWADISE', 'THE BARKLEY', 'HOTEL FETCH'],
    ['THE LEASH', 'CAT NAP MOTEL', 'WAGS'],
    ['BONE APPETIT', 'THE KENNEL CLUB', 'FLEABAG INN'],
    ['HOTEL ZOOMIES', 'TAIL LIGHTS', 'THE GOOD BOY'],
  ],
  back: [
    ['SNIFFANY & CO', 'PURR & PAWN', 'HYDRANT BAR'],
    ['24HR VET', 'SHED SALON', 'LICK ICE CREAM'],
    ['MUTTS GYM', 'CLAW & ORDER', "BAXTER'S BUTCHERS"],
    ['CHEW TOYS', 'BARK BANK', 'SQUEAKEASY'],
  ],
};
export const SEG_LEN = 78, SLOT = 26;
export const segStart = (s) => L.crossZ[s] + 11;
export const slotZ = (s, i) => segStart(s) + SLOT * (i + 0.5);
export const SPOTS = {
  motel: { x: 10.5, z: slotZ(1, 1) },
  redCar: { x: L.parkX, z: slotZ(1, 1) - 2 },
  butcher: { x: 60.8, z: slotZ(2, 2) },
  hideout: { x: 5.2, z: slotZ(1, 1) + 10 },
  vet: { x: 55.5, z: slotZ(1, 0) },
};
