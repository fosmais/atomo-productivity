STOPS=[50,100,200,300,400,500,600,700,800,900,950]
def R(s): return dict(zip(STOPS,s.split()))
P={
'stone':R("#fafaf9 #f5f5f4 #e7e5e4 #d6d3d1 #a8a29e #78716c #57534e #44403c #292524 #1c1917 #0c0a09"),
'orange':R("#fff7ed #ffedd5 #fed7aa #fdba74 #fb923c #f97316 #ea580c #c2410c #9a3412 #7c2d12 #431407"),
'teal':R("#f0fdfa #ccfbf1 #99f6e4 #5eead4 #2dd4bf #14b8a6 #0d9488 #0f766e #115e59 #134e4a #042f2e"),
'tealgray':R("#f0f7f5 #dcebe7 #bcd6cf #93bab0 #6a978c #4c7a70 #3a6159 #2d4c46 #1d3531 #132824 #0b1a17"),
'sand':R("#fdfbf7 #f7f1e8 #ece3d5 #ddd0bd #b8a994 #8f8273 #6e6358 #564d44 #3d3630 #2b2520 #1c1814"),
'coral':R("#fff4f0 #ffe4da #fdc5b3 #f9a086 #f27858 #e85d3f #d1472b #ad3620 #8a2c1c #6f2619 #3c110a"),
'emerald':R("#ecfdf5 #d1fae5 #a7f3d0 #6ee7b7 #34d399 #10b981 #059669 #047857 #065f46 #064e3b #022c22"),
'amber':R("#fffbeb #fef3c7 #fde68a #fcd34d #fbbf24 #f59e0b #d97706 #b45309 #92400e #78350f #451a03"),
'rose':R("#fff1f2 #ffe4e6 #fecdd3 #fda4af #fb7185 #f43f5e #e11d48 #be123c #9f1239 #881337 #4c0519"),
'sky':R("#f0f9ff #e0f2fe #bae6fd #7dd3fc #38bdf8 #0ea5e9 #0284c7 #0369a1 #075985 #0c4a6e #082f49"),
'red':R("#fef2f2 #fee2e2 #fecaca #fca5a5 #f87171 #ef4444 #dc2626 #b91c1c #991b1b #7f1d1d #450a0a"),
'zinc':R("#fafafa #f4f4f5 #e4e4e7 #d4d4d8 #a1a1aa #71717a #52525b #3f3f46 #27272a #18181b #09090b"),
'cyan':R("#ecfeff #cffafe #a5f3fc #67e8f9 #22d3ee #06b6d4 #0891b2 #0e7490 #155e75 #164e63 #083344"),
'blue':R("#eff6ff #dbeafe #bfdbfe #93c5fd #60a5fa #3b82f6 #2563eb #1d4ed8 #1e40af #1e3a8a #172554"),
'yellow':R("#fefce8 #fef9c3 #fef08a #fde047 #facc15 #eab308 #ca8a04 #a16207 #854d0e #713f12 #422006"),
'pink':R("#fdf2f8 #fce7f3 #fbcfe8 #f9a8d4 #f472b6 #ec4899 #db2777 #be185d #9d174d #831843 #500724"),
'gray':R("#f9fafb #f3f4f6 #e5e7eb #d1d5db #9ca3af #6b7280 #4b5563 #374151 #1f2937 #111827 #030712"),
'neutral':R("#fafafa #f5f5f5 #e5e5e5 #d4d4d4 #a3a3a3 #737373 #525252 #404040 #262626 #171717 #0a0a0a"),
'lime':R("#f7fee7 #ecfccb #d9f99d #bef264 #a3e635 #84cc16 #65a30d #4d7c0f #3f6212 #365314 #1a2e05"),
'green':R("#f0fdf4 #dcfce7 #bbf7d0 #86efac #4ade80 #22c55e #16a34a #15803d #166534 #14532d #052e16"),
}
ACCENT_HUES=['violet','purple','indigo','fuchsia']
def ramp(hue,src,invert=False):
    out=[]
    for i,s in enumerate(STOPS):
        v=src[STOPS[len(STOPS)-1-i]] if invert else src[s]
        out.append(f"--color-{hue}-{s}:{v};")
    return ''.join(out)
PAGE_HEX=["#070b1a","#0C0816","#0b1124","#08061a","#100d22","#081321","#0d1029","#0d0a22","#101b30","#0c0816"]
CARD_HEX=["#120f2a","#302a48","#160f33","#111629","#110B22","#15132e","#15132c","#140f2e","#120d26","#1a1540","#1A1230","#171936","#201633","#1d0f2e","#26104d","#151330","#160d2b","#15112e","#120a2e","#140D24","#2a1060","#1F1533"]
import re, glob, colorsys
def lum(h):
    h=h.lstrip('#'); h=''.join(c*2 for c in h) if len(h)==3 else h[:6]
    r,g,b=(int(h[i:i+2],16)/255 for i in (0,2,4)); return 0.2126*r+0.7152*g+0.0722*b,(r,g,b)
def pastel(h):
    _,(r,g,b)=lum(h); hh,l,sat=colorsys.rgb_to_hls(r,g,b)
    if sat<0.08: return '#f7f1e8'
    r2,g2,b2=colorsys.hls_to_rgb(hh,0.93,min(0.55,sat*0.8))
    return '#%02x%02x%02x'%(round(r2*255),round(g2*255),round(b2*255))
found=set()
for f in glob.glob('src/**/*.tsx',recursive=True)+glob.glob('src/**/*.ts',recursive=True):
    for m in re.finditer(r'(?:bg|from|via|to)-\[(#[0-9a-fA-F]{3,8})\]',open(f).read()): found.add(m.group(1))
DARK_HEX=sorted((h.lower(),h) for h in found if lum(h)[0]<0.22)
PAGE_SET={h.lower() for h in PAGE_HEX}
THEMES={
 'grafite':dict(neutral='stone',accent='orange',bg='#121110',card='#1c1a18',inv=False,meta='#121110'),
 'verde':dict(neutral='tealgray',accent='teal',bg='#0b1a17',card='#11241f',inv=False,meta='#0b1a17'),
 'areia':dict(neutral='sand',accent='coral',bg='#fdfbf7',card='#f7f1e8',inv=True,meta='#fdfbf7'),
}
css=["/* === Paletas escolhidas pelo usuário (html[data-theme]). Gerado por scripts/gen-themes.py; o padrão MYRYRA não usa data-theme. === */"]
for name,t in THEMES.items():
    sel=f'html[data-theme="{name}"]'
    decl=ramp('slate',P[t['neutral']],t['inv'])
    for h in ACCENT_HUES: decl+=ramp(h,P[t['accent']],t['inv'])
    if t['inv']:
        for h in ['emerald','amber','rose','sky','orange','red','zinc','cyan','green','blue','yellow','pink','gray','neutral','lime','stone','teal']: decl+=ramp(h,P[h],True)
        decl+="--color-white:#2b2520;color-scheme:light;"
    decl+=f"--theme-bg:{t['bg']};--theme-card:{t['card']};--background:{t['bg']};--foreground:{'#2b2520' if t['inv'] else '#f4f2ee'};background:{t['bg']};"
    css.append(f"{sel}{{{decl}}}")
    css.append(f"{sel} body{{background:var(--theme-bg);}}")
    for hexv,cls in DARK_HEX:
        if t['inv']:
            _,(r,g,b)=lum(hexv); hue=colorsys.rgb_to_hls(r,g,b)[0]
            # page backgrounds -> cream; purple cards (the old brand) -> sand card; tinted cards keep a pale tint of their hue
            rep=t['bg'] if hexv in PAGE_SET else (t['card'] if 0.62<=hue<=0.9 else pastel(hexv))
        else:
            rep='var(--theme-bg)' if hexv.lower() in PAGE_SET else 'var(--theme-card)'
        sels=",".join(f'{sel} [class*="{p}-[{cls}]"]' for p in ("bg",))
        css.append(f"{sels}{{background-color:{rep};}}")
        gsel=",".join(f'{sel} [class*="{p}-[{cls}]"]' for p in ("from","via","to"))
        css.append(f"{gsel}{{--tw-gradient-from:{rep};--tw-gradient-via:{rep};--tw-gradient-to:{rep if t['inv'] else 'var(--theme-bg)'};}}")
open('src/app/themes.generated.css','w').write("\n".join(css)+"\n/* === fim das paletas === */\n")
print(len("\n".join(css)))
