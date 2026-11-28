// Approximate capital or administrative-seat locations, [latitude, longitude] in degrees.
// Adapted from GeoNames cities500 and countryInfo, 2026-11-28, rounded to 0.001°.
// https://download.geonames.org/export/dump/ — https://creativecommons.org/licenses/by/4.0/
export const capitalCoordinates: Partial<Record<string, readonly [number, number]>> = {
  AD: [42.508, 1.521], // Andorra la Vella
  AE: [24.451, 54.397], // Abu Dhabi
  AF: [34.528, 69.172], // Kabul
  AG: [17.121, -61.843], // Saint John’s
  AI: [18.217, -63.058], // The Valley
  AL: [41.327, 19.819], // Tirana
  AM: [40.178, 44.513], // Yerevan
  AO: [-8.837, 13.234], // Luanda
  AR: [-34.613, -58.377], // Buenos Aires
  AS: [-14.278, -170.702], // Pago Pago
  AT: [48.208, 16.372], // Vienna
  AU: [-35.283, 149.128], // Canberra
  AW: [12.524, -70.027], // Oranjestad
  AX: [60.097, 19.935], // Mariehamn
  AZ: [40.378, 49.892], // Baku
  BA: [43.849, 18.356], // Sarajevo
  BB: [13.107, -59.620], // Bridgetown
  BD: [23.710, 90.407], // Dhaka
  BE: [50.850, 4.349], // Brussels
  BF: [12.366, -1.534], // Ouagadougou
  BG: [42.698, 23.324], // Sofia
  BH: [26.228, 50.586], // Manama
  BI: [-3.427, 29.925], // Gitega
  BJ: [6.496, 2.604], // Porto-Novo
  BL: [17.896, -62.850], // Gustavia
  BM: [32.295, -64.783], // Hamilton
  BN: [4.890, 114.940], // Bandar Seri Begawan
  BO: [-19.033, -65.263], // Sucre
  BQ: [12.150, -68.267], // Kralendijk
  BR: [-15.780, -47.930], // Brasília
  BS: [25.058, -77.343], // Nassau
  BT: [27.466, 89.642], // Thimphu
  BW: [-24.655, 25.909], // Gaborone
  BY: [53.900, 27.567], // Minsk
  BZ: [17.254, -88.764], // Belmopan
  CA: [45.411, -75.698], // Ottawa
  CC: [-12.157, 96.823], // West Island
  CD: [-4.328, 15.314], // Kinshasa
  CF: [4.361, 18.555], // Bangui
  CG: [-4.266, 15.283], // Brazzaville
  CH: [46.948, 7.447], // Bern
  CI: [6.821, -5.277], // Yamoussoukro
  CK: [-21.207, -159.775], // Avarua
  CL: [-33.457, -70.648], // Santiago
  CM: [3.867, 11.517], // Yaoundé
  CN: [39.907, 116.397], // Beijing
  CO: [4.610, -74.082], // Bogotá
  CR: [9.934, -84.085], // San José
  CU: [23.133, -82.383], // Havana
  CV: [14.932, -23.513], // Praia
  CW: [12.122, -68.886], // Willemstad
  CX: [-10.422, 105.679], // Flying Fish Cove
  CY: [35.173, 33.354], // Nicosia
  CZ: [50.088, 14.421], // Prague
  DE: [52.524, 13.411], // Berlin
  DJ: [11.589, 43.145], // Djibouti
  DK: [55.676, 12.566], // Copenhagen
  DM: [15.302, -61.388], // Roseau
  DO: [18.472, -69.892], // Santo Domingo
  DZ: [36.732, 3.087], // Algiers
  EC: [-0.230, -78.525], // Quito
  EE: [59.437, 24.754], // Tallinn
  EG: [30.063, 31.250], // Cairo
  EH: [27.142, -13.188], // Laayoune
  ER: [15.338, 38.932], // Asmara
  ES: [40.416, -3.703], // Madrid
  ET: [9.025, 38.747], // Addis Ababa
  FI: [60.170, 24.935], // Helsinki
  FJ: [-18.137, 178.425], // Suva
  FK: [-51.694, -57.857], // Stanley
  FM: [6.925, 158.161], // Palikir
  FO: [62.010, -6.772], // Tórshavn
  FR: [48.853, 2.349], // Paris
  GA: [0.392, 9.454], // Libreville
  GB: [51.509, -0.126], // London
  GD: [12.053, -61.752], // Saint George's
  GE: [41.691, 44.834], // Tbilisi
  GF: [4.938, -52.335], // Cayenne
  GG: [49.460, -2.535], // Saint Peter Port
  GH: [5.556, -0.197], // Accra
  GI: [36.145, -5.353], // Gibraltar
  GL: [64.183, -51.722], // Nuuk
  GM: [13.453, -16.578], // Banjul
  GN: [9.538, -13.677], // Conakry
  GP: [15.997, -61.732], // Basse-Terre
  GQ: [1.593, 10.824], // Ciudad de la Paz
  GR: [37.984, 23.728], // Athens
  GS: [-54.281, -36.509], // Grytviken
  GT: [14.641, -90.513], // Guatemala City
  GU: [13.476, 144.749], // Hagåtña
  GW: [11.864, -15.598], // Bissau
  GY: [6.804, -58.155], // Georgetown
  HK: [22.278, 114.175], // Hong Kong
  HN: [14.082, -87.207], // Tegucigalpa
  HR: [45.814, 15.978], // Zagreb
  HT: [18.543, -72.339], // Port-au-Prince
  HU: [47.498, 19.040], // Budapest
  ID: [-6.215, 106.845], // Jakarta
  IE: [53.333, -6.249], // Dublin
  IL: [31.769, 35.216], // Jerusalem
  IM: [54.150, -4.483], // Douglas
  IN: [28.621, 77.215], // New Delhi
  IO: [-7.262, 72.377], // Downtown
  IQ: [33.341, 44.401], // Baghdad
  IR: [35.694, 51.422], // Tehran
  IS: [64.135, -21.895], // Reykjavík
  IT: [41.892, 12.511], // Rome
  JE: [49.188, -2.105], // Saint Helier
  JM: [17.997, -76.794], // Kingston
  JO: [31.955, 35.945], // Amman
  JP: [35.690, 139.692], // Tokyo
  KE: [-1.283, 36.817], // Nairobi
  KG: [42.870, 74.590], // Bishkek
  KH: [11.562, 104.916], // Phnom Penh
  KI: [1.328, 172.977], // Tarawa
  KM: [-11.702, 43.255], // Moroni
  KN: [17.296, -62.725], // Basseterre
  KP: [39.034, 125.754], // Pyongyang
  KR: [37.566, 126.978], // Seoul
  KW: [29.367, 47.974], // Kuwait City
  KY: [19.287, -81.374], // George Town
  KZ: [51.180, 71.446], // Astana
  LA: [17.967, 102.600], // Vientiane
  LB: [33.893, 35.502], // Beirut
  LC: [13.996, -61.006], // Castries
  LI: [47.142, 9.522], // Vaduz
  LK: [6.935, 79.849], // Colombo
  LR: [6.301, -10.797], // Monrovia
  LS: [-29.317, 27.483], // Maseru
  LT: [54.689, 25.280], // Vilnius
  LU: [49.610, 6.133], // Luxembourg
  LV: [56.946, 24.106], // Riga
  LY: [32.887, 13.187], // Tripoli
  MA: [34.013, -6.833], // Rabat
  MC: [43.737, 7.421], // Monaco
  MD: [47.009, 28.859], // Chisinau
  ME: [42.441, 19.263], // Podgorica
  MF: [18.068, -63.083], // Marigot
  MG: [-18.914, 47.536], // Antananarivo
  MH: [7.090, 171.380], // Majuro
  MK: [41.996, 21.431], // Skopje
  ML: [12.609, -7.975], // Bamako
  MM: [19.745, 96.130], // Nay Pyi Taw
  MN: [47.908, 106.883], // Ulan Bator
  MO: [22.201, 113.546], // Macau
  MP: [15.212, 145.755], // Saipan
  MQ: [14.604, -61.074], // Fort-de-France
  MR: [18.086, -15.979], // Nouakchott
  MS: [16.706, -62.213], // Plymouth
  MT: [35.900, 14.515], // Valletta
  MU: [-20.162, 57.499], // Port Louis
  MV: [4.175, 73.509], // Male
  MW: [-13.967, 33.787], // Lilongwe
  MX: [19.428, -99.128], // Mexico City
  MY: [3.141, 101.687], // Kuala Lumpur
  MZ: [-25.966, 32.583], // Maputo
  NA: [-22.559, 17.083], // Windhoek
  NC: [-22.274, 166.449], // Nouméa
  NE: [13.514, 2.110], // Niamey
  NF: [-29.055, 167.966], // Kingston
  NG: [9.058, 7.495], // Abuja
  NI: [12.133, -86.250], // Managua
  NL: [52.374, 4.890], // Amsterdam
  NO: [59.913, 10.746], // Oslo
  NP: [27.702, 85.321], // Kathmandu
  NR: [-0.551, 166.925], // Yaren
  NU: [-19.053, -169.920], // Alofi
  NZ: [-41.287, 174.776], // Wellington
  OM: [23.584, 58.408], // Muscat
  PA: [8.994, -79.520], // Panama City
  PE: [-12.043, -77.028], // Lima
  PF: [-17.535, -149.568], // Papeete
  PG: [-9.477, 147.151], // Port Moresby
  PH: [14.604, 120.982], // Manila
  PK: [33.721, 73.043], // Islamabad
  PL: [52.230, 21.012], // Warsaw
  PM: [46.779, -56.177], // Saint-Pierre
  PN: [-25.066, -130.101], // Adamstown
  PR: [18.466, -66.106], // San Juan
  PS: [31.783, 35.234], // East Jerusalem
  PT: [38.725, -9.150], // Lisbon
  PW: [7.501, 134.624], // Ngerulmud
  PY: [-25.286, -57.647], // Asunción
  QA: [25.285, 51.531], // Doha
  RE: [-20.882, 55.450], // Saint-Denis
  RO: [44.432, 26.106], // Bucharest
  RS: [44.804, 20.465], // Belgrade
  RU: [55.752, 37.618], // Moscow
  RW: [-1.950, 30.059], // Kigali
  SA: [24.688, 46.722], // Riyadh
  SB: [-9.433, 159.950], // Honiara
  SC: [-4.620, 55.455], // Victoria
  SD: [15.552, 32.532], // Khartoum
  SE: [59.329, 18.069], // Stockholm
  SG: [1.290, 103.850], // Singapore
  SH: [-15.925, -5.718], // Jamestown
  SI: [46.051, 14.505], // Ljubljana
  SJ: [78.223, 15.647], // Longyearbyen
  SK: [48.148, 17.107], // Bratislava
  SL: [8.487, -13.236], // Freetown
  SM: [43.937, 12.446], // San Marino
  SN: [14.694, -17.444], // Dakar
  SO: [2.037, 45.344], // Mogadishu
  SR: [5.866, -55.167], // Paramaribo
  SS: [4.852, 31.582], // Juba
  ST: [0.338, 6.730], // São Tomé
  SV: [13.689, -89.187], // San Salvador
  SX: [18.026, -63.046], // Philipsburg
  SY: [33.510, 36.291], // Damascus
  SZ: [-26.317, 31.133], // Mbabane
  TC: [21.461, -71.142], // Cockburn Town
  TD: [12.107, 15.044], // N'Djamena
  TF: [-49.349, 70.219], // Port-aux-Français
  TG: [6.129, 1.222], // Lomé
  TH: [13.754, 100.501], // Bangkok
  TJ: [38.536, 68.779], // Dushanbe
  TL: [-8.559, 125.574], // Dili
  TM: [37.950, 58.383], // Ashgabat
  TN: [36.819, 10.166], // Tunis
  TO: [-21.137, -175.201], // Nuku‘alofa
  TR: [39.920, 32.854], // Ankara
  TT: [10.667, -61.519], // Port of Spain
  TV: [-8.524, 179.194], // Funafuti
  TW: [25.053, 121.526], // Taipei
  TZ: [-6.172, 35.739], // Dodoma
  UA: [50.455, 30.524], // Kyiv
  UG: [0.316, 32.582], // Kampala
  US: [38.895, -77.036], // Washington
  UY: [-34.903, -56.188], // Montevideo
  UZ: [41.265, 69.216], // Tashkent
  VA: [41.903, 12.454], // Vatican City
  VC: [13.155, -61.227], // Kingstown
  VE: [10.488, -66.879], // Caracas
  VG: [18.427, -64.621], // Road Town
  VI: [18.342, -64.931], // Charlotte Amalie
  VN: [21.024, 105.841], // Hanoi
  VU: [-17.736, 168.314], // Port-Vila
  WF: [-13.282, -176.175], // Mata-Utu
  WS: [-13.833, -171.767], // Apia
  XK: [42.673, 21.167], // Pristina
  YE: [15.355, 44.206], // Sanaa
  YT: [-12.782, 45.229], // Mamoudzou
  ZA: [-25.745, 28.188], // Pretoria
  ZM: [-15.407, 28.287], // Lusaka
  ZW: [-17.828, 31.053], // Harare
};
