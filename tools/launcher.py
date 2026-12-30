"""Private preview index. Keep the key order stable across partial builds."""
from html import escape

# Slug, physical key shortcut, task, SVG silhouette.
KEYS = [
    ('spin-draw','1','Draw a line-up and cue the next two acts','M3 10L17 2M4 17L20 7M7 22L21 14'),
    ('cut','2','Time a sequence against the beat','M2 9V15M7 4V20M12 7V17M17 2V22M22 9V15'),
    ('sleeve','3','Trace a remix back to its credits','M3 3H15V15H3ZM9 19V21H21V9H19'),
    ('top-nine','4','Turn nine favourites into a poster','M2 4H6M10 4H14M18 4H22M2 12H6M10 12H14M18 12H22M2 20H6M10 20H14M18 20H22'),
    ('launch-kit','5','Cut a set of icons from one image','M3 10V3H10M14 3H21V10M21 14V21H14M10 21H3V14M9 9H15V15H9Z'),
    ('link-check','6','Check a link preview using saved HTML','M9 7L12 4A6 6 0 0 1 20 12L17 15M7 9L4 12A6 6 0 0 0 12 20L15 17M8 16L16 8'),
    ('migration-map','7','Plan redirects and spot conflicts','M2 20H5Q12 20 12 12T19 4H22M2 4H5L8 6M16 18L19 20H22'),
    ('usage-explainer','8','Compare usage across two periods','M3 21V11H9V21ZM15 21V3H21V21Z'),
    ('this-or-that','9','Write a pack of either-or questions','M2 5H7V19H2ZM10 22L14 2M17 5H22V19H17Z'),
    ('pass-the-phone','0','Host a quiz, party round or bracket','M3 7H20L15 2M21 17H4L9 22'),
    ('dock-drop','-','Land cargo or build a harbour route','M12 1V8M7 8H17V16H7ZM2 18V21H22V18'),
    ('stage-relay','=','Time a changeover and cue the next two acts','M3 2L15 12L3 22ZM20 2V22'),
]


def launcher(titles):
    rows = []
    for slug, key, task, path in KEYS:
        if slug not in titles:
            continue
        rows.append(f'''<a href="/{slug}/" aria-keyshortcuts="{key}">
          <kbd aria-hidden="true">{key}</kbd>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="{path}"/></svg>
          <span><strong>{escape(titles[slug])}</strong>{task}</span>
          <b aria-hidden="true">↗</b></a>''')
    if len(rows) != len(titles):
        raise ValueError('Add a launcher key for each new application')
    return SHELL.replace('<!--keys-->', ''.join(rows))


SHELL = '''<!doctype html><html lang=en><title>Mycelium · Private trials</title>
<meta name=viewport content="width=device-width,initial-scale=1">
<style>
*{box-sizing:border-box}
body{margin:0;background:#e5e7ea;color:#18191b;font:16px system-ui}
main{max-width:1080px;margin:auto;padding:clamp(12px,3vw,38px)}
header{display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid;padding-bottom:14px}
h1{margin:0;font:700 clamp(36px,7vw,74px)/1 Arial,sans-serif;letter-spacing:-.058em}
small,kbd{font:700 13px ui-monospace,monospace}
small{background:#191b20;color:#dcff62;padding:10px;border-radius:4px;text-transform:uppercase}
nav{display:grid;gap:10px;margin:22px 0;grid-template-columns:repeat(2,minmax(0,1fr))}
a{display:flex;gap:14px;align-items:center;padding:12px;background:#f9fafb;color:inherit;text-decoration:none;
border-radius:9px;border:1px solid #c2c6ca;box-shadow:0 3px #adb2b8,0 5px 5px #14192022;min-height:78px}
a:active{transform:translateY(3px);box-shadow:0 1px #999}
a:first-child{background:#2448da;color:white}
a:focus-visible{outline:4px solid #17191c;outline-offset:2px}
a:hover b,a:focus-visible b{background:#dbff62;color:#121619}
kbd{align-self:flex-start}
svg{width:32px;height:32px;fill:none;stroke:currentColor;stroke-width:2.7;flex:none}
strong{display:block;font-size:20px;letter-spacing:-.04em;line-height:1.25;margin-bottom:3px}
label:not([hidden]){display:inline-flex;align-items:center;min-height:44px;gap:6px}input{width:20px;height:20px}span,p,footer{font-size:14px;line-height:1.42}
b{margin-left:auto;padding:6px;border-radius:50%;font-size:18px}
@media(max-width:820px){nav{grid-template-columns:1fr}a{gap:10px}kbd{display:none}}
@media(max-width:380px){b{display:none}small{font-size:11px;padding:6px}}
@media(forced-colors:active){a:focus-visible{outline-color:Highlight}}
</style><main><header><h1>Mycelium</h1><small>Local preview</small></header>
<p>Open an app to try it. Save your work before closing the tab.</p>
<nav aria-label="Applications"><!--keys--></nav>
<footer>These previews share browser storage. Use sample data. Agent calls need an Oyster installation.
<label hidden><input type=checkbox> Enable keyboard shortcuts</label></footer></main>
<script>
const toggle=document.querySelector('input');
toggle.parentElement.hidden=false;
document.addEventListener('keydown',event=>{
 if(!toggle.checked||event.repeat||event.ctrlKey||event.altKey||event.metaKey||event.shiftKey)return;
 for(const link of document.links)if(event.key===link.getAttribute('aria-keyshortcuts'))link.click();
});
</script></html>'''
