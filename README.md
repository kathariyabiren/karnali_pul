# Karnali Bridge Walk

A first-person Three.js walkthrough of Karnali Bridge in Chisapani, Nepal. The scene pairs a drawing-based bridge model with measured terrain and satellite imagery.

## Play locally

From this folder, run:

```sh
python3 serve.py
```

Open http://localhost:4173/ in a WebGL-capable browser and choose **Start walking**. The local server tells the browser to fetch fresh files on each load, so a normal refresh picks up edits. Three.js ships with the game, so the preview can run offline.

- **WASD** moves and strafes. **Shift** runs.
- **Drag** to look around. The up and down arrow keys walk and the left and right arrow keys turn.
- On touchscreens, hold a direction button to walk and drag the scene to look.
- Use **Kailali**, **River**, **Tower**, or **Bardiya** to jump to a viewpoint. Click **Bridge overview** or press **Escape** to return to the aerial view.

## Fly over the bridge

Choose **Start flying** on the opening screen or **Fly** while walking. **WASD** moves horizontally, **E** ascends, **Q** descends, and **Shift** boosts. Drag to look around. **T** or **Top view** places you directly above the bridge and points the camera straight down. **F** toggles flight during exploration. **Land on bridge** returns to the last walking position. Touchscreens have on-screen movement and altitude controls.

## Drive the roads

Choose **Drive car** from the opening screen or while exploring. Use **W/S** to drive or reverse, **A/D** to steer, and **Space** to brake. Drag to look around the cockpit. Touch screens use the direction and brake buttons. **Exit car** returns you to Walk mode at the car’s position.

## Take a boat ride

Use the **Boat** selector during the ride to switch between the faster wooden motorboat and a blue Saturn RD365XL-inspired inflatable raft. The 12 ft × 5 ft 3 in proportions, 17 in tubes, two thwarts, black rub strake, and 140 mm air floor follow the [RD365XL specifications](https://www.boatstogo.com/12-river-inflatable-rafts-rd365xl.asp).

Select **Boat ride** to start downstream facing the bridge and the mountains upstream. Hold **W** to go forward, **S** to reverse, and **A/D** to steer. Hold **Shift** to boost and drag to look around, including up at the bridge as you pass beneath it. Touch controls are available. **Back to bridge** returns to your last walking position.

## Bridge references

- [Karnali Cable-Stayed Bridge engineering study](https://www.nepjol.info/index.php/JIE/article/view/10873/8857)
- [Chisapani bridge photographs](https://commons.wikimedia.org/wiki/File:Karnali_Bridge.JPG)
- [Ganesh Paudel’s roadway-level photograph](https://commons.wikimedia.org/wiki/File:Karnali_Bridge_5.JPG)
- [Shilapatra’s Chisapani bridge photo essay](https://shilapatra.com/detail/169801)


## Terrain and reconstruction

- Elevation comes from zoom-14 [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/). The bundled 256 × 320 grid resamples Terrarium elevations at about 34 m spacing. Height uses a 196 m local datum. The roadway approaches blend into the elevation grid.
- The terrain texture is a mosaic of 20 [EOxCloudless](https://cloudless.eox.at/) tiles by EOX IT Services GmbH, containing modified Copernicus Sentinel data 2024. The stitched image is licensed [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/).
- The active-channel mask was extracted from a geographically registered [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9) reference of the central valley. The rendered river stage is approximate and the imagery represents a different date from the elevation survey.
- Downstream of the bridge, the mask follows the supplied top-view map after alignment to Mahendra Highway on both banks. The existing bridge and intake reach blends into the mapped braided channels, and the 2024 Sentinel mosaic guides the exposed gravel. The earlier shoreline comparison used OpenStreetMap river polygons [12538230](https://www.openstreetmap.org/relation/12538230) and [4089440](https://www.openstreetmap.org/relation/4089440) (ODbL). The blue mask channel identifies exposed gravel separately from vegetated islands. **Downstream aerial view** in Flight mode shows the reach as it spreads onto the plain. The [Chisapani reach survey](https://doi.org/10.1002/esp.4953) describes a gravel and cobble channel with exposed bars, vegetated islands, and a typical gravel-reach gradient of 0.001–0.002 m/m. The scene gradually approaches a grade of 0.0015 below the intake and uses visual estimates for underwater depth and current. [Nepal DHM station 280](https://www.dhm.gov.np/hydrology/hms-Single/258) and the [bifurcation study](https://doi.org/10.1029/2024WR039351) provide seasonal context. Mean discharge is about 570 m³/s outside the monsoon and 2,900 m³/s during it. The top-view reference shows a broader mapped water extent than the low-flow image. The scene reaches the edge of the existing terrain mosaic.
- The pylon position and deck bearing were estimated from imagery. Figure 2 and Appendix I of the engineering study provide the span layout and all 30 horizontal cable projections per plane. The 60 stays occupy two mirrored vertical planes of 30. Deck pins and tower sockets use the Point B and Point D coordinates from the Department of Roads cable geometry sheet (Part 2, PDF page 9), rounded to the precision readable in the scan and registered to the local deck datum. Crossbeams and roadside details remain approximate.

## Department of Roads as-built drawings

The [official archive](https://dor.gov.np/home/publication/qrdc-standard-and-other-drawings/force/karnali-cable-stayed-bridge-ew-highway) contains five scanned PDFs. Part 5 identifies the set as the Karnali River Bridge as-built drawings prepared by Kawasaki Heavy Industries.

- **Part 5, PDF pages 4, 13 and 15.** General plan and elevation, tower stress sheet, and tower views and sections. The model follows the inward-battered rectangular legs, widened upper anchor housings, two different-depth portal crossbeams and the braced tie below the deck. Individual tower and beam dimensions are scaled from the scan.
- **Part 2, PDF page 14.** The erection sequence shows the final profile with a 300 m vertical curve between +1.5% and −1.5% grades. The in-game deck uses that profile with a local elevation datum.
- **Part 3, PDF pages 7, 10 and 11.** Railing details, typical truss elevation, and typical cross-section. The deck is 11.30 m overall, with 10 m between truss centerlines, a crowned surface, separate pedestrian and traffic railings, and transverse bracing below the slab. The game uses simplified connections and an approximate rail profile.

- **Part 2, PDF pages 19–20, and Part 3, PDF pages 12–13.** The deck stay anchors use the illustrated top-chord gussets, transverse pins, protected U-bolt legs, socket collars, and separate cable protection covers. The finish follows the [2020 bridge inspection photos](https://www.iot.ac.jp/building/ohgaki/info/3359/). The PP96–99 elevation (Part 3, PDF page 20) shows the compact, upright gussets at the Bardiya end, with inclined sockets following the stays above the pins. The U-bolt legs sit above and below the stay axis in the vertical plane through each cable. Small dimensions and the cover lengths are visual estimates.

The deck truss and tower share the same photo-matched pale green steel finish. Typical modeled section envelopes, in depth × width, are approximately 470 × 460 mm for upper chords, 360 × 440 mm for lower chords, 350 × 250 mm for diagonals, and 700 × 280 mm for floor beams. The Part 3 elevation and split section supply the visible proportions and the 3.0 m typical truss depth. Flanges, webs and member-to-member section differences are simplified where the scans are unclear.

### Side-by-side verification

Open **Compare with the drawings** from the game’s opening screen, or visit http://localhost:4173/compare.html while the local server is running. The viewer uses orthographic cuts of the same model used in the game.

The comparison led to a shallower tower-leg batter above the upper portal beam, a revised cable housing transition, two missing deck stringers, and gusset plates at the ends of the transverse braces. Part 3 pages 16 and 20 and part 2 page 1 also show a second, 3.6 m truss tier under the east anchor bays. The game now models its diagonal transition from PP94 to PP95 and the lower tier through PP99. The scan-derived tower profile and small joints are still approximate.

### Same-scale overlay

The comparison opens in overlay mode. The red layer is the original scan with its paper background removed. Use **Drawing opacity** to fade between the scan and model, or **Side by side** to see the unaltered scan crop. Each orthographic view uses one uniform scale. Tower views use the 120 m tower height, the deck view uses the 11.30 m slab width, and the Bardiya view uses the 15 m spacing from PP96 to PP99.

The overlays led to a lower upper crossbeam, a deeper cable housing with lower stay exits, revised railing and floor-beam proportions, and a descending final upper chord at Bardiya. Registration uses visible scan landmarks. Scan skew, blurred linework and the deck sheet’s split-section convention can leave residual offsets.

### Straightened scan measurements

The original PDF crops were regenerated before applying a rigid rotation. Positive rotation is counterclockwise as viewed. The original proportions are preserved within each crop.

| View | Rotation | Reference used |
| --- | ---: | --- |
| Tower front | −0.08° | Crossbeam edges and deck-level tie |
| Tower side | +0.63° | Top and bottom truss chords at the tower |
| Deck section | +0.61° | Lower transverse chord, checked against the slab underside and floor beam |
| Bardiya anchor | +0.37° | Intermediate and lower truss chords |

The registered tower-front scan places the upper crossbeam edges roughly 87.0–91.5 m above deck and the lower crossbeam edges roughly 39.7–45.7 m above deck. The leg centerlines are approximately 14.8 m apart at deck level and 9.7 m at the top. The deck view indicates a floor-beam underside about 0.99 m below the crown a lower chord centerline about 3.5 m below the crown, and transverse brace connections about 4.2 m off center. These values are approximate readings from the scan linework. The 120 m tower height and 11.30 m overall slab width are the scale controls.

## Mahendra Highway and Chisapani Bazar

Mahendra Highway (NH01) now reaches the edges of the terrain mosaic, about 3.2 km west and 6.0 km east of the bridge. The original bazar streets connect to the mapped road network, with 40 additional streets, tracks, and paths covering another 24.3 km. Use **West highway** and **East highway** in Walk mode to jump near either end. Shared OpenStreetMap nodes define the mapped junctions. A narrow access street connects the highway to the irrigation staircase.

The [Department of Roads national highway map](https://dor.gov.np/home/publication/statistics-of-national-highway-snh/force/snh-2-2-21) identifies NH01 and Chisapani Bazar on the Kailali bank. Road centerlines and 694 west-bank building footprints come from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under the Open Database License. The [Lamkichuha municipal planning map](https://www.lamkichuhamun.gov.np/sites/lamkichuhamun.gov.np/files/Lamkichuha.pdf) confirms the local road context. The extracts are bundled in `dist/map/chisapani.json` and `dist/map/road-network.json`. The road ends blend into the modeled bridge abutments. Away from the abutments, road grades and nearby terrain use [Copernicus GLO-30](https://doi.org/10.5270/ESA-c5d3d65) elevation samples, with smoothing and separate spans at mapped bridges. These are estimates from a 30 m surface model. The road elevation grid was produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The model uses approximate façades on the mapped building footprints. Bilingual signs cover about 70% of modeled storefront bays. Named OpenStreetMap businesses use nearby mapped buildings, with Devanagari renderings prepared for the scene. Other sign names are fictional, including several playful names. The source node IDs are recorded in `dist/map/bazar-businesses.js`. The corrugated roofs draw on the [Nepal Film Development Board’s Chisapani gallery](https://film.gov.np/destination/15). Storefront boards sit close to the façades, with open space between buildings and pavement.

The Naya Basti grid, lanes off Kune Sadak, and lower bazar links supplement the OpenStreetMap network. Their alignments were traced from the supplied map screenshot after registration against the highway and building footprints. Where the references differ, the road follows the nearest clear corridor through the scene. The rendered pavement and junction outlines constrain nearby building footprints to keep walls out of the carriageway. Business signs are associated with the original mapped properties. The second northbound entrance and its links use the same Copernicus-informed terrain triangles for the road surface and player height, with short transitions at adjoining streets. The [Department of Roads district map](https://dor.gov.np/home/page/force/62#page=15) identifies the highway connection at Chisapani. Select **Bazar aerial view** in Flight mode to see the full street pattern.

The public business pins added to the bazar use mapped building footprints. Listings provide the coordinates or Plus Codes for [New City Tourist Guest House and Maski Hotel](https://searchnepal.biz/region/chisapani/), [The Food Restaurant & Bar, Dhamala Hotel and Best Dish of Chisapani](https://evendo.com/locations/nepal/seti-zone/shop/seti-karnali-traders/best-restaurants), [Karnali Fish Station](https://evendo.com/locations/nepal/lumbini-zone/shop/lumbini-store/best-restaurants), [Look Hotel and Lodge](https://www.aircharged.com/en/charging-stations-in-nepal), [Siddha Baba Guest House](https://www.google.com/travel/hotels/entity/CgsIn-6N5sufu5yXARAB?gsas=1), and [Karnali View Lodge](https://www.travelmyth.gr/chisapani/%CE%BE%CE%B5%CE%BD%CE%BF%CE%B4%CE%BF%CF%87%CE%B5%CE%B9%CE%B1/karnali-view-lodge_tmid9670102). The [Siddhartha Resort exterior photographs](https://www.booking.com/hotel/np/siddhartha-resort.html) and [Siddha Baba exterior photographs](https://esewahotels.com/hotel/siddha-baba-guest-house) inform their façades. The locations and building matches are estimates where the pin is on a forecourt or the public listing lacks an entrance survey. Buildings without exterior photographs use the existing storefront models.

## Chisapani irrigation intake

Choose **Irrigation intake** from the bridge route or flight panel for an aerial view of the Rani Jamara Kulariya headworks. The built side intake lies downstream on the Kailali bank and feeds the irrigation canal through a gated regulator. The [government environmental assessment](https://documents1.worldbank.org/curated/en/349051468059672710/pdf/E27710v20P11810mitted0by0Government.pdf) locates the intake just below Karnali Bridge, and the [detailed-design consultant](https://fbc.com.np/project/detailed-engineering-design-works-of-rani-jamara-kulariya-irrigation-project/) describes the intake, river-training works, and covered canal. Radio Nepal [reported the first-phase inauguration in July 2025](https://radionepalonline.com/en/2025/07/29/413922.html).

The 3D model uses the footprints of OpenStreetMap ways [506335410](https://www.openstreetmap.org/way/506335410), [506335409](https://www.openstreetmap.org/way/506335409), [506335408](https://www.openstreetmap.org/way/506335408), and [506335411](https://www.openstreetmap.org/way/506335411) under the ODbL. The fourth footprint is the roughly 86 m river-facing primary intake. Its fourteen bays, concrete piers, service deck, and stepped wing wall are distinct from the shorter regulator behind it. The gate count follows the [engineering field-visit report](https://www.academia.edu/21684592/WATER_RESOURCES_ENGINEERING_I_FIELD_VISIT_REPORT_OF_SIKTA_BABAI_AND_RANIJAMARA_KULARIYA_IRRIGATION_PROJECT_NEPAL). A [2025 field visit report, section 3.4](https://www.scribd.com/document/1011206314/Irrigation-2) also describes fourteen intake gates feeding the pond and eight gates at the cross regulator. The game follows this sequence. The lifting trolley, rails, gate reinforcement, canal portals, joints and local turbulence are illustrative. The concrete lining, gate deck, and metalwork are visual approximations informed by [intake photographs in Annex 6](https://elibrary.tucl.edu.np/JQ99OgQIizUxyjI9nB0on9OyLkqsGIf4/api/core/bitstreams/0480419a-d2d7-4edd-a316-0aba673098fb/content). The **Main canal** flight viewpoint shows the first open reach. The scene follows approximately 2.9 km of the mapped canal from the basin outlet to the edge of the terrain mosaic. Open and covered reaches follow the relevant [OpenStreetMap irrigation ways](https://www.openstreetmap.org/way/905723041), including the [first covered connector](https://www.openstreetmap.org/way/905723029). The open water runs downstream and continues beneath the covers. The canal corridor blends a local Copernicus GLO-30 elevation sample into the surrounding Mapzen terrain. Source tile N28 E081. Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The canal profile uses the relative headworks drop and the 2.55 m modeled flow depth from Figure 5 and Table 1 of the [published hydraulic study](https://ph01.tci-thaijo.org/index.php/nuej/article/download/48001/47755/134403#page=3). The longitudinal grade downstream and lateral cross-sections are visual estimates. GLO-30 resolution is too coarse to measure the actual canal bed. The downstream settling basin is documented near chainage 4+950, beyond the modeled terrain. The [proposed 10,800 MW Karnali–Chisapani Multipurpose Project](https://documents1.worldbank.org/curated/en/971271468289863838/pdf/multi-page.pdf) is a separate upstream dam scheme.

## Chisapani 132 kV crossing

Choose **Fly → 132 kV crossing** for a view from the Bazar bank looking across the Karnali.

The 32 supports in `dist/map/karnali-132kv.js` follow [OpenStreetMap way 409621334](https://www.openstreetmap.org/way/409621334) in order, clipped to the terrain mosaic. Coordinates and node identifiers © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright). The scene projects the coordinates onto the same rotated Web Mercator grid as the terrain. The span between [the west support](https://www.openstreetmap.org/node/4115172950) and [the east support](https://www.openstreetmap.org/node/4115172940) measures approximately 495 m in the model. [NEA’s transmission inventory, entry 29](https://nea.org.np/uploads/shares/publication/77022320.pdf#page=172) lists Kohalpur–Bhurigaun–Lumki as a double-circuit 132 kV line with BEAR conductors.

The six phase conductors follow the map tags. [NEA’s Kabeli Corridor study, Figure 2.5](https://documents1.worldbank.org/curated/en/166041468291683622/pdf/E26500v100P11289301public10BOX358277B.pdf#page=31) supplied the three-tier lattice reference. The [132 kV reference tower height](https://nea.org.np/admin/assets/uploads/supportive_docs/43579904.pdf#page=54) and [phase spacing example](https://tkjvc.com.np/wp-content/uploads/2022/11/Feasibility_Study_Report.pdf#page=198) come from other projects. No site-specific as-built tower schedule was verified. The 32 m standard and 36 m crossing heights, footing widths, bracing, insulators, shield wire, sag and marker positions are visual estimates. The building fitting pass reserves space for tower bases. These game coordinates and clearances are unsuitable for engineering use.

## Public pages and search

The game stays at the site root. Open **About the Karnali Bridge** for the bridge, Chisapani, river, gallery and Nepali pages. The guides work without JavaScript or WebGL. The Nepali introduction links to the English game.

Edit the articles in `guides/` and shared titles, descriptions, image selection and navigation in `build_site.py`. Keep the search markers in `dist/index.html` and `dist/compare.html`. Regenerate before publishing with Python 3.9 or newer.

```sh
python3 build_site.py
python3 build_site.py --check
python3 serve.py
```

The build writes all pages, canonical URLs, social metadata, structured data, robots.txt and sitemap.xml into `dist/`. Register a new guide in `PAGES`, add its Nepali navigation label and its matching HTML fragment. Keep generated files in version control for direct uploads. Use the included preview server for the extensionless `/compare` route.

For a Git-connected Cloudflare Pages project use `python3 build_site.py` as the build command and `dist` as the output directory. For a direct upload, publish the contents of the regenerated `dist/`. The production origin is set by `BASE`. Change it only when moving the public site, and redirect the old origin to the new one.

After publishing, check `/preview.jpg`, `/compare`, `/ne/` and `/sitemap.xml`. Submit the sitemap in Google Search Console for the canonical origin. Inspect the homepage and new URLs and track impressions and queries over time.
