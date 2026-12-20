"""Build the static guides, search metadata and sitemap. No third-party dependencies."""
from hashlib import sha256
from html import escape
from pathlib import Path
import json
import sys
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"
BASE = "https://karnali-bridge.pages.dev"
SITE = "Karnali Bridge Walk"
CHECK = "--check" in sys.argv
stale = []

# Short navigation label, heading, search title, introduction and image.
PAGES = {
    "/": (SITE, SITE, "Karnali Bridge (Karnali Pul) – Chisapani, Nepal | 3D Virtual Tour",
          "Explore Karnali Bridge (कर्णाली पुल), Chisapani Bazar and the Karnali River in Nepal. Walk, drive, fly or ride a boat in this free interactive 3D tour.", "preview"),
    "/karnali-bridge/": ("Bridge", "Karnali Bridge", "Karnali Bridge, Nepal | History, spans and cable design",
                         "One tower, two unequal spans. Explore the history of Karnali Pul at Chisapani and compare the playable bridge with Nepal’s engineering drawings.", "deck"),
    "/chisapani/": ("Chisapani", "Chisapani Bazar", "Chisapani Bazar, Kailali | The west bank of Karnali Bridge",
                    "Follow the Mahendra Highway into Chisapani Bazar in western Nepal. Find the market streets, riverside steps and irrigation intake in the 3D tour.", "market"),
    "/karnali-river/": ("River", "Karnali River", "Karnali River at Chisapani | From the hills to the Terai",
                        "See how the Karnali Nadi changes at Chisapani. Follow the river from the hills beneath Karnali Bridge to the gravel bars and channels of the Terai.", "boat"),
    "/gallery/": ("Gallery", "The crossing in 3D", "Karnali Bridge 3D gallery | Chisapani from the air and river",
                  "Explore Karnali Bridge Walk in seven screenshots, including the view from a raft, the irrigation intake and a sunset drive across the bridge.", "preview"),
    "/compare": ("Drawings", "Drawing comparison", "Karnali Bridge drawings | Compare the tower and deck in 3D",
                 "Overlay Nepal’s Department of Roads drawings on a 3D model of Karnali Bridge at a shared scale. Compare the tower, deck section and Bardiya anchorage.", "flight"),
    "/ne/": ("नेपाली", "कर्णाली पुल", "कर्णाली पुल, चिसापानी | कर्णाली नदी र बजारको ३डी भ्रमण",
             "चिसापानीको कर्णाली पुलमा हिँड्नुहोस्, गाडी चलाउनुहोस् वा कर्णाली नदीमा डुङ्गा चढ्नुहोस्। चिसापानी बजार र वरपरका पहाडहरू आकाशबाट हेर्नुहोस्।", "preview"),
}
IMAGES = {
    "preview": "Karnali Bridge between the market and the eastern gravel bar, looking upstream",
    "deck": "The tower and stay cables seen from the road",
    "flight": "The tower standing on the gravel bar towards the Bardiya end",
    "market": "Chisapani Bazar above the intake and the riverside steps",
    "intake": "Irrigation gates and riverside steps below Chisapani Bazar",
    "boat": "Looking up at the steel trusses from a raft on the Karnali River",
    "drive": "The view through the windscreen from the Bardiya end at sunset",
}
NE_NAV = ["३डी भ्रमण", "पुल", "चिसापानी", "नदी", "तस्बिरहरू", "रेखाचित्र", "नेपाली"]


def write(path, content):
    if path.exists() and path.read_text(encoding="utf8") == content:
        return
    if CHECK:
        stale.append(str(path.relative_to(ROOT)))
    else:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf8")


def image_path(key):
    path = "/preview.jpg" if key == "preview" else f"/views/{key}.jpg"
    version = sha256((DIST / path.lstrip("/")).read_bytes()).hexdigest()[:12]
    return f"{path}?v={version}"


def head(route):
    label, heading, title, desc, key = PAGES[route]
    ne = route == "/ne/"
    lang = "ne" if ne else "en"
    url = BASE + route
    picture = BASE + image_path(key)
    alt = "चिसापानी बजार र कर्णाली पुलको हवाई दृश्य" if ne else IMAGES[key]
    data = {"@context": "https://schema.org", "@type": "WebPage", "name": heading,
            "url": url, "description": desc, "image": picture, "inLanguage": lang}
    links = []
    if route in ("/", "/ne/"):
        for code, path in [("en", "/"), ("ne", "/ne/"), ("x-default", "/")]:
            links.append(f'<link rel="alternate" hreflang="{code}" href="{BASE}{path}">')
    if route == "/":
        data.update({"@type": "WebApplication", "applicationCategory": "GameApplication",
                     "operatingSystem": "Any", "browserRequirements": "JavaScript and WebGL 2",
                     "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
                     "about": {"@type": "Bridge", "name": "Karnali Bridge",
                               "alternateName": ["Karnali Pul", "कर्णाली पुल"]}})
    elif route == "/gallery/":
        data.update({"@type": "ImageGallery", "image": [
            {"@type": "ImageObject", "contentUrl": BASE + image_path(k), "caption": v}
            for k, v in IMAGES.items()]})
    locale = "ne_NP" if ne else "en_NP"
    props = {"type": "website", "site_name": SITE, "title": title, "description": desc,
             "url": url, "locale": locale, "image": picture, "image:width": "1600",
             "image:height": "900", "image:alt": alt}
    return "\n".join([
        f"<title>{escape(title)}</title>",
        f'<meta name="description" content="{escape(desc)}">',
        '<meta name="robots" content="max-image-preview:large">',
        f'<link rel="canonical" href="{url}">', *links,
        *[f'<meta property="og:{k}" content="{escape(v)}">' for k, v in props.items()],
        '<meta name="twitter:card" content="summary_large_image">',
        '<script type="application/ld+json">',
        json.dumps(data, ensure_ascii=False, indent=2), '</script>'])


def figure(key, ne=False, lazy=False):
    path = image_path(key)
    caption = "चिसापानी बजार र कर्णाली पुलको हवाई दृश्य" if ne else IMAGES[key]
    note = "३डी दृश्य" if ne else "Simulation"
    loading = ' loading="lazy"' if lazy else ' fetchpriority="high"'
    return f'''<figure><a href="{path}"><img src="{path}" width="1600" height="900"{loading} alt="{caption}"></a>
<figcaption>{note} · {caption}</figcaption></figure>'''


def guide(route):
    key = route.strip("/")
    ne = key == "ne"
    title, desc, image = PAGES[route][1], PAGES[route][3], PAGES[route][4]
    body = (ROOT / "guides" / f"{key}.html").read_text(encoding="utf8")
    if key == "gallery":
        body += "<section>\n" + "\n".join(figure(k, lazy=True) for k in IMAGES if k != image) + "\n</section>"
    links = []
    for i, (path, item) in enumerate(PAGES.items()):
        attr = ' aria-current="page"' if path == route else ''
        if path == "/ne/":
            attr += ' lang="ne"'
        links.append(f'<a href="{path}"{attr}>{NE_NAV[i] if ne else item[0]}</a>')
    nav = "\n".join(links)
    play = "३डी भ्रमण सुरु गर्नुहोस्" if ne else "Explore in 3D"
    place = "चिसापानी · नेपाल" if ne else "Chisapani · Nepal"
    return f'''<!doctype html>
<!-- Generated by build_site.py. Edit guides/{key}.html or the shared template. -->
<html lang="{'ne' if ne else 'en'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
{head(route)}
<link rel="stylesheet" href="/guide.css">
</head>
<body>
<header><nav>{nav}</nav></header>
<main>
<div class="hero">
<div><span class="kicker">{place}</span>
<h1>{title}</h1>
<p>{desc}</p>
<a class="cta" href="/">{play} →</a></div>
{figure(image, ne)}
</div>
<article class="{key}">
{body}
<a class="cta" href="/">{play} →</a>
</article>
</main>
<footer><nav>{nav}</nav>
<p class="credit" lang="en">3D views from Karnali Bridge Walk · Modified Copernicus Sentinel data 2024 via <a href="https://cloudless.eox.at/">EOX</a> (<a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>) · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> · <a href="https://registry.opendata.aws/terrain-tiles/">Mapzen</a> · <a href="https://doi.org/10.5270/ESA-c5d3d65">Copernicus DEM</a></p>
</footer>
</body>
</html>
'''


def build():
    for route in PAGES:
        if route in ("/", "/compare"):
            path = DIST / ("index.html" if route == "/" else "compare.html")
            source = path.read_text(encoding="utf8")
            before, rest = source.split("<!-- search -->")
            _, after = rest.split("<!-- /search -->")
            write(path, before + "<!-- search -->\n" + head(route) + "\n<!-- /search -->" + after)
        else:
            write(DIST / route.strip("/") / "index.html", guide(route))
    sitemap = ET.Element("urlset", xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
    for route in PAGES:
        ET.SubElement(ET.SubElement(sitemap, "url"), "loc").text = BASE + route
    ET.indent(sitemap)
    write(DIST / "sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n' +
          ET.tostring(sitemap, encoding="unicode") + "\n")
    write(DIST / "robots.txt", f"User-agent: *\nAllow: /\nSitemap: {BASE}/sitemap.xml\n")
    if stale:
        sys.exit("Run python3 build_site.py to refresh " + ", ".join(stale))


if __name__ == "__main__":
    build()
