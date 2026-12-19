// OpenStreetMap POI nodes, projected into the same coordinates as chisapani.json.
// Devanagari names are renderings for the scene. The POIs list English labels.
export const mappedBusinesses=[
  [4260791792,-525.7,300.29,"Paradise Hotel","प्याराडाइज होटल"],
  [9597497430,-400.21,-50.1,"Pratik Swastha Sewa Clinic","प्रतीक स्वास्थ्य सेवा क्लिनिक"],
  [9597497452,-412.08,-111.24,"Aarambha Health Clinic","आरम्भ हेल्थ क्लिनिक"],
  [9793134833,-519.5,65.92,"New Shrestha Hotel & Restaurant","न्यु श्रेष्ठ होटल एण्ड रेस्टुरेन्ट"],
  [9793134834,-515.12,76.39,"Hotel Indreni & Restaurant","होटल इन्द्रेणी एण्ड रेस्टुरेन्ट"],
  [9793134835,-484.36,41.17,"US Dhamala Hotel & Restaurant","यु एस धमला होटल एण्ड रेस्टुरेन्ट"],
  [9793134836,-463.6,57.79,"New Laxmi Hotel & Restaurant","न्यु लक्ष्मी होटल एण्ड रेस्टुरेन्ट"],
  [9793134837,-471.95,15.47,"Bipin Paudel Hotel & Restaurant","विपिन पौडेल होटल एण्ड रेस्टुरेन्ट"],
  [9793134838,-487.41,15.20,"Dhamala Hotel and Lodge","धमला होटल एण्ड लज"],
  [9793134839,-501.65,-13.75,"Royal Quality Restaurant","रोयल क्वालिटी रेस्टुरेन्ट"],
  [9793134840,-447.86,4.61,"Sanam Hotel and Restaurant","सनम होटल एण्ड रेस्टुरेन्ट"],
  [9793134841,-422.28,9.46,"Hotel Rubi & Restaurant","होटल रुबी एण्ड रेस्टुरेन्ट"],
  [9793134842,-406.15,28.91,"Look Hotel and Lodge","लुक होटल एण्ड लज"],
  [9793134843,-390.64,8.8,"Surkhet Prakash Hotel & Restaurant","सुर्खेत प्रकाश होटल एण्ड रेस्टुरेन्ट"],
  [9793134844,-454.14,-27.72,"New Dolphin Hotel & Restaurant","न्यु डल्फिन होटल एण्ड रेस्टुरेन्ट"],
  [9793134845,-484.23,288.21,"Manakamana Hotel and Restaurant","मनकामना होटल एण्ड रेस्टुरेन्ट"],
  [9793134846,-541.53,290.05,"Hotel Paradise and Restaurant","होटल प्याराडाइज एण्ड रेस्टुरेन्ट"],
  [9793134847,-528.97,345.55,"Panchakochi Restaurant","पञ्चकोशी रेस्टुरेन्ट"],
  [9793134849,-367.49,-124.08,"Siddhartha Resort, Chisapani","सिद्धार्थ रिसोर्ट, चिसापानी"],
  // Public map pins and Plus Codes. Source links are in the README.
  ["new-city",-478.28,-11.39,"New City Tourist Guest House","न्यु सिटी टुरिस्ट गेस्ट हाउस"],
  ["maski",-399.74,-199.32,"Maski Hotel","मास्की होटल"],
  ["the-food",-469.40,284.98,"The Food Restaurant & Bar","द फुड रेस्टुरेन्ट एण्ड बार"],
  ["siddha-baba",-520.27,541.26,"Siddha Baba Guest House","सिद्ध बाबा गेस्ट हाउस"],
  ["best-dish",-477.34,-1.08,"Best Dish of Chisapani","बेस्ट डिश अफ चिसापानी"],
  ["fish-station",-418.54,28.70,"Karnali Fish Station","कर्णाली फिस स्टेसन"],
  ["karnali-view",-453.66,64.04,"Karnali View Lodge","कर्णाली भ्यू लज"],
];

// A vertex of each matched OSM shell keeps businesses tied to the reference
// building when another nearby pin is added. Exterior details use listing photos.
export const businessPlacements=new Map([
  [9793134838,{vertex:[-499.78,13.81]}],
  [9793134842,{vertex:[-407.66,34.61]}],
  [9793134849,{vertex:[-374.24,-119.99],facade:{
    floors:4,wall:0xcabb9f,trim:0x694e3f,roof:0xa83932,roofHeight:1.64,stone:true,resort:true
  }}],
  ["new-city",{vertex:[-488.04,-12.01]}],
  ["maski",{vertex:[-400.76,-199.92]}],
  ["the-food",{vertex:[-476.68,297.33]}],
  ["siddha-baba",{vertex:[-512.88,544.58],facade:{
    floors:3,wall:0xb38568,trim:0x355b48,roof:0x8b8374,roofHeight:0,balcony:true
  }}],
  ["best-dish",{vertex:[-491.81,-4.50]}],
  ["fish-station",{vertex:[-415.98,34.78]}],
  ["karnali-view",{vertex:[-453.96,72.44]}],
]);

// The maternity facility uses its mapped POI. The police office uses an illustrative
// roadside footprint because its exact building was not verified.
export const civicBuildings=[
  [9597497418,-360.16,-334.76,"Prashuti Griha · Maternity Hospital","प्रसूति गृह · मातृत्व अस्पताल","hospital"],
  ["chisapani-police",-511.54,98.09,"Chisapani Area Police Office","इलाका प्रहरी कार्यालय चिसापानी","police"],
];
