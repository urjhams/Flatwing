// What stands around the three sample houses, read on 22 December 2026. Offsets in metres from the house: east, north.
// Kitas and schools: Berlin geoportal. Shops and parks: OpenStreetMap contributors. Stops and trips: BVG timetable,
// Tuesday 12 January 2027, 8:30. Safety area: Berlin's police areas. A copy: the product does not import the prototype.
export const PLACES = {
  kreuzberg: {
    shops: [["EDEKA",81,-186],["Eurogida",-23,-192],["REWE",-156,-177],["Kraut & Rüben, organic",144,-44],["Inter Gida",-269,-202],["Norma",-315,-224],["Lidl",-443,121],["LPG BioMarkt",209,-433]],
    parks: [["Mariannenplatz",292,318],["Bethanien",172,305],["Oranienplatz",-358,137],["Çetin-Mert-Park",163,-166],["Rosengarten",-222,429]],
    kitas: [["Schokokids",129,30,23],["AWO Wassertropfen",100,-98,54],["KOTTI e.V.",-98,100,50],["Affentanz",175,-40,26],["Langer Rüssel",181,-26,18],["Kinderhaus Waldemar",93,225,85],["Modell Florian",93,225,34],["Kita KOTTI",-257,-10,38],["Bande",229,-147,15],["INA.KINDER.Garten",-264,-66,150],["Europa-Kita Oranienstr.",296,-152,82],["Kreuzberg-Nord",200,273,54],["Leuschnerdamm",-231,268,123],["Europa-Kita Reichenberger",188,-314,70],["Till Eulenspiegel",78,381,22],["Muskauer Str.",344,235,12],["Muko",386,212,18],["Kunterbunt 2",385,-241,30],["Bethaniendamm",-49,490,120]],
    school: ["Hunsrück-Grundschule",369,-360],
    trip: {"walk":408,"min":13,"legs":[["U8","#0a4c9e",[["Kottbusser Tor",6,-221,-219],["Moritzplatz",8,-682,303],["Heinrich-Heine-Str.",10,-331,1062],["Jannowitzbrücke",11,-202,1612],["Alexanderplatz",13,-660,2280]]]]},
    area: ["Nördliche Luisenstadt","588,828;432,508;398,524;278,457;150,438;46,451;-96,518;-130,453;-180,449;-224,356;-404,443;-426,430;-388,242;-451,104;-423,90;-480,-50;-227,-179;-211,-145;-193,-155;-147,-194;-158,-246;-59,-232;289,-232;362,-272;383,-234;472,-223;598,-213;642,-243;1350,-91;1390,-116;1425,-61;1476,-40;1576,-70;1611,-63;1639,-22;1393,181;1103,370;993,494;588,828"],
  },
  karlshorst: {
    shops: [["Netto",-406,128],["Aldi",366,-269],["EDEKA",-275,394],["Bio Company",-474,226],["Denns BioMarkt",-473,355],["PENNY",-510,335]],
    parks: [["Rheinsteinpark",-36,424]],
    kitas: [["Am Carlsgarten",-178,-26,121],["Pepe Rakete",-205,236,32],["Karlskids",-300,309,30],["Treskowallee",-456,-114,180],["Papagei",-477,21,25]],
    school: ["Richard-Wagner-Schule",174,-12],
    trip: {"walk":509,"min":23,"legs":[["S3","#0066ad",[["Karlshorst",7,-382,216],["Betriebsbahnhof Rummelsburg",10,-2289,1646],["Rummelsburg",12,-3579,2453],["Ostkreuz",14,-4222,2665],["Warschauer Str.",16,-5582,2960]]],["S9","#992746",[["Warschauer Str.",17,-5582,2960],["Ostbahnhof",19,-6536,3468],["Jannowitzbrücke",21,-7693,4043],["Alexanderplatz",23,-8151,4711]]]]},
    area: ["Karlshorst","937,1566;917,1797;874,1847;893,1878;766,2108;739,2114;-1226,1370;-1441,1335;-1623,1352;-1628,1337;-1705,1366;-1350,1093;-1062,777;-1084,770;-1062,754;-1363,612;-1745,629;-2045,513;-1996,420;-1847,-78;-1615,-441;-1266,-364;-1154,-363;-1025,-401;-771,-551;-682,-426;-543,-579;-74,-1248;558,-477;707,-591;1135,-674;1109,-612;1421,-642;1384,-631;1310,-266;1153,45;1115,46;1123,350;1148,346;1206,485;1261,562;1284,644;1031,1381;933,1544;937,1566"],
  },
  marzahn: {
    shops: [["Ledo",50,188],["REWE",-13,219],["Sam Markt",156,183],["Netto",223,162]],
    parks: [["Bruno-Baum-Grünzug",-52,-347]],
    kitas: [["Katz und Maus",83,366,200]],
    school: ["Peter-Pan-Grundschule",470,623],
    trip: {"walk":399,"min":28,"legs":[["S7","#7b68a8",[["Marzahn",6,-258,90],["Poelchaustr.",7,-631,-858],["Springpfuhl",9,-572,-1815],["Friedrichsfelde Ost",12,-1777,-3218],["Lichtenberg",15,-3180,-3536],["Nöldnerplatz",17,-4132,-4341],["Ostkreuz",19,-5152,-4377],["Warschauer Str.",22,-6511,-4082],["Ostbahnhof",24,-7463,-3574],["Jannowitzbrücke",26,-8618,-2999],["Alexanderplatz",28,-9076,-2331]]]]},
    area: ["Marzahn Mitte","1675,2014;1300,2068;1216,2098;918,2267;898,2232;870,2239;620,2382;659,2439;332,2608;298,2603;246,2557;8,2724;-140,2642;-235,2619;-731,2010;-1060,1686;-1315,1470;-1325,1458;-1204,1116;-1034,245;-998,139;-974,-61;-917,-308;-893,-332;-940,-347;-933,-369;-960,-377;-940,-410;-543,-276;-227,-211;-54,-134;310,55;822,275;1015,279;1247,232;1456,260;1742,372;1773,410;1821,409;2011,483;2000,513;2164,577;2238,598;2246,579;2303,616;2663,745;2793,755;2843,976;2893,1105;2903,1292;2880,1473;2824,1639;2772,1721;2740,1713;2544,1819;2245,2039;2146,2061;2042,1948;1993,1974;1675,2014"],
  },
};

/** The nearest shop of a sample, { name, metres }, from the list its tile is built from. js/flats.js takes its figure from here. */
export const nearestShop = (id) => PLACES[id].shops
  .map(([name, east, north]) => ({ name, metres: Math.round(Math.hypot(east, north)) }))
  .sort((a, b) => a.metres - b.metres)[0];
